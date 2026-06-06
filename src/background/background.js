import { buildPrompt } from "../shared/prompts.js";
import { BACKEND_URL } from "./config.js";
import { signInWithGoogle, signOut, getToken, refreshToken } from "./auth.js";

const REQUEST_TIMEOUT_MS = 30_000;
const HISTORY_MAX_ENTRIES = 500;
const HISTORY_MAX_TERM_CHARS = 300;
const HISTORY_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_TEXT_LENGTH = 1500;

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    chrome.storage.local.set({ cr_is_new_user: true });
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "explain") {
    handleExplain(msg, sender).then(sendResponse).catch((err) => {
      sendResponse({ error: "unexpected", message: err.message });
    });
    return true;
  }

  if (msg.action === "sign_in") {
    signInWithGoogle()
      .then((result) => {
        sendResponse({ success: true, user: result.user });
      })
      .catch((err) => {
        sendResponse({ success: false, error: err.message });
      });
    return true;
  }

  if (msg.action === "sign_out") {
    signOut().then(() => sendResponse({ success: true }));
    return true;
  }

  if (msg.action === "switch_account") {
    handleSwitchAccount()
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }

  if (msg.action === "qna") {
    handleQna(msg, sender).then(sendResponse).catch((err) => {
      sendResponse({ error: "unexpected", message: err.message });
    });
    return true;
  }
});

async function handleExplain(msg, sender) {
  const tabId = sender.tab?.id;
  if (!tabId) return { error: "no_tab" };

  const { token } = await getToken();
  if (!token) {
    sendToTab(tabId, { action: "explain_error", error: "not_signed_in" });
    return { error: "not_signed_in" };
  }

  if (msg.selectedText?.length > MAX_TEXT_LENGTH) {
    sendToTab(tabId, { action: "explain_error", error: "text_too_long" });
    return { error: "text_too_long" };
  }

  saveSearchHistory(msg.selectedText, msg.url);
  incrementDailyCount();
  incrementWordsCount(msg.selectedText);

  const settings = await new Promise((resolve) =>
    chrome.storage.local.get(["cr_level", "cr_length"], resolve)
  );
  const level = settings.cr_level || "standard";
  const length = settings.cr_length || "balanced";

  const { systemPrompt, userMessage } = buildPrompt(
    msg.docType,
    msg.selectedText,
    msg.surroundingContext,
    msg.docTitle,
    level,
    length
  );

  streamSSE({
    token,
    url: `${BACKEND_URL}/api/explain`,
    body: { systemPrompt, userMessage },
    tabId,
    actionPrefix: "explain",
    onAccumulated: (text) => {
      const result = parseGroqResponse(text);
      sendToTab(tabId, { action: "explain_done", result });
    },
  });
  return { started: true };
}

async function handleQna(msg, sender) {
  const tabId = sender.tab?.id;
  if (!tabId) return { error: "no_tab" };

  const { token } = await getToken();
  if (!token) {
    sendToTab(tabId, { action: "qna_error", error: "not_signed_in" });
    return { error: "not_signed_in" };
  }

  incrementDailyQnaCount();
  streamSSE({
    token,
    url: `${BACKEND_URL}/api/qna`,
    body: { messages: msg.messages, context: msg.context },
    tabId,
    actionPrefix: "qna",
    onAccumulated: (text) => {
      sendToTab(tabId, { action: "qna_done", text });
    },
  });
  return { started: true };
}

async function handleSwitchAccount() {
  console.log("[CR-SWITCH] handler called");

  const { token: oldToken } = await getToken();
  console.log("[CR-SWITCH] current token from storage:", oldToken ? oldToken.slice(0, 10) + "..." : "none");

  if (oldToken) {
    console.log("[CR-SWITCH] removeCachedAuthToken called");
    await new Promise((resolve) =>
      chrome.identity.removeCachedAuthToken({ token: oldToken }, resolve)
    );
    console.log("[CR-SWITCH] clearAllCachedAuthTokens called");
  }
  await new Promise((resolve) => chrome.storage.local.remove(["cr_user"], resolve));

  console.log("[CR-SWITCH] getAuthToken called");
  const token = await new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive: true }, (t) => {
      console.log("[CR-SWITCH] lastError:", chrome.runtime.lastError?.message);
      console.log("[CR-SWITCH] getAuthToken result:", t ? t.slice(0, 10) + "..." : "none");
      if (chrome.runtime.lastError || !t) {
        reject(new Error(chrome.runtime.lastError?.message ?? "Auth cancelled"));
      } else {
        resolve(t);
      }
    });
  });

  const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch user info");

  const { sub, email } = await res.json();
  console.log("[CR-SWITCH] userinfo fetch result:", { sub, email });

  const user = { id: sub, email: email ?? "" };
  await new Promise((resolve) => chrome.storage.local.set({ cr_user: user }, resolve));

  console.log("[CR-SWITCH] sending response success");
  return { success: true, user };
}

async function streamSSE({ token, url, body, tabId, actionPrefix, onAccumulated, retried = false }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (_e) {
    clearTimeout(timeout);
    sendToTab(tabId, { action: `${actionPrefix}_error`, error: "network_error" });
    return;
  }
  clearTimeout(timeout);

  if (!response.ok) {
    if (response.status === 401 && !retried) {
      const newToken = await refreshToken(token);
      if (newToken) {
        return streamSSE({ token: newToken, url, body, tabId, actionPrefix, onAccumulated, retried: true });
      }
      chrome.storage.local.remove(["cr_user"]);
      sendToTab(tabId, { action: `${actionPrefix}_error`, error: "not_signed_in" });
      return;
    }
    let errorCode = "api_error";
    if (response.status === 401) {
      chrome.storage.local.remove(["cr_user"]);
      errorCode = "not_signed_in";
    } else if (response.status === 429) {
      errorCode = "limit_reached";
    } else if (response.status === 503) {
      errorCode = "service_unavailable";
    }
    sendToTab(tabId, { action: `${actionPrefix}_error`, error: errorCode });
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let accumulated = "";
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data: ")) continue;
        const data = trimmed.slice(6).trim();
        if (data === "[DONE]") continue;

        let parsed;
        try { parsed = JSON.parse(data); } catch (_e) { continue; }

        const delta = parsed.choices?.[0]?.delta?.content;
        if (delta) {
          accumulated += delta;
          sendToTab(tabId, { action: `${actionPrefix}_chunk`, text: delta });
        }
      }
    }
  } catch (_e) {
    sendToTab(tabId, { action: `${actionPrefix}_error`, error: "stream_error" });
    return;
  }

  onAccumulated(accumulated);
}

function parseGroqResponse(raw) {
  const text = raw.trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return fallbackResult(text);

  try {
    const parsed = JSON.parse(text.slice(start, end + 1));
    if (
      typeof parsed.plain_english === "string" &&
      ["low", "medium", "high"].includes(parsed.risk_level)
    ) {
      return {
        plain_english: parsed.plain_english,
        risk_level: parsed.risk_level,
        risk_reason: parsed.risk_reason ?? null,
        key_terms: Array.isArray(parsed.key_terms) ? parsed.key_terms.slice(0, 3) : [],
        action_required: Boolean(parsed.action_required),
        action_text: parsed.action_text ?? null,
      };
    }
    return fallbackResult(text);
  } catch (_e) {
    return fallbackResult(text);
  }
}

function fallbackResult(rawText) {
  return {
    plain_english: rawText,
    risk_level: "low",
    risk_reason: null,
    key_terms: [],
    action_required: false,
    action_text: null,
  };
}

function sendToTab(tabId, msg) {
  chrome.tabs.sendMessage(tabId, msg).catch(() => {});
}

function saveSearchHistory(text, url) {
  const term = text.trim().slice(0, HISTORY_MAX_TERM_CHARS);
  if (!term) return;
  const cutoff = Date.now() - HISTORY_RETENTION_MS;
  chrome.storage.local.get("cr_recent_searches", (res) => {
    const list = (res.cr_recent_searches || []).filter((s) => s.ts > cutoff);
    const entry = { term, ts: Date.now(), url: url || "" };
    const updated = [entry, ...list.filter((s) => s.term !== term)].slice(0, HISTORY_MAX_ENTRIES);
    chrome.storage.local.set({ cr_recent_searches: updated });
  });
}

function incrementDailyCount() {
  const today = new Date().toDateString();
  chrome.storage.local.get("cr_daily", (res) => {
    const daily = res.cr_daily || {};
    const count = daily.date === today ? (daily.count || 0) + 1 : 1;
    chrome.storage.local.set({ cr_daily: { date: today, count } });
  });
}

function incrementDailyQnaCount() {
  const today = new Date().toDateString();
  chrome.storage.local.get("cr_daily_qna", (res) => {
    const daily = res.cr_daily_qna || {};
    const count = daily.date === today ? (daily.count || 0) + 1 : 1;
    chrome.storage.local.set({ cr_daily_qna: { date: today, count } });
  });
}

function incrementWordsCount(text) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  chrome.storage.local.get("cr_words_simplified", (res) => {
    chrome.storage.local.set({ cr_words_simplified: (res.cr_words_simplified || 0) + words });
  });
}
