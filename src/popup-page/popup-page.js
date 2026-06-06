import { BADGE_COLORS } from "../shared/constants.js";

const HISTORY_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("enabled-toggle").addEventListener("change", onToggle);
  document.getElementById("recent-toggle").addEventListener("click", onRecentToggle);

  chrome.storage.local.get(["cr_is_new_user", "cr_user"], (res) => {
    const isNewUser = !!res.cr_is_new_user;
    const user = res.cr_user || null;

    if (isNewUser && !user) {
      showOnboarding();
    } else if (isNewUser && user) {
      showWelcome(user);
    } else {
      showNormalScreen(user);
    }
  });
});

// ── Screen management ────────────────────────────────────────

function showScreen(name) {
  for (const id of ["screen-onboarding", "screen-welcome", "screen-normal"]) {
    document.getElementById(id).style.display = "none";
  }
  document.getElementById(`screen-${name}`).style.display = "block";
  document.getElementById("toggle-wrapper").style.display = name === "normal" ? "" : "none";
}

function showOnboarding() {
  showScreen("onboarding");
  const btn = document.getElementById("onboard-signin-btn");
  const errEl = document.getElementById("onboard-signin-error");

  btn.addEventListener("click", () => {
    btn.disabled = true;
    btn.textContent = "Opening sign-in…";
    errEl.style.display = "none";
    chrome.runtime.sendMessage({ action: "sign_in" }, (res) => {
      btn.disabled = false;
      btn.textContent = "Sign in with Google";
      if (res?.success) {
        showWelcome(res.user);
      } else {
        errEl.style.display = "block";
      }
    });
  });
}

function showWelcome(user) {
  showScreen("welcome");
  chrome.storage.local.set({ cr_is_new_user: false });

  const gotItBtn = document.getElementById("welcome-got-it-btn");
  const timer = setTimeout(() => showNormalScreen(user), 4000);
  gotItBtn.addEventListener("click", () => {
    clearTimeout(timer);
    showNormalScreen(user);
  });
}

function showNormalScreen(user) {
  showScreen("normal");
  loadToggle();
  loadSettings();
  loadRecentSearches();

  if (user) {
    loadAnalytics();
    showAccountInHeader(user);
  } else {
    showSigninBanner();
  }
}

// ── Header account dropdown ──────────────────────────────────

let headerReady = false;

function showAccountInHeader(user) {
  const headerAccount = document.getElementById("header-account");
  const userBtn = document.getElementById("header-user-btn");
  const emailEl = document.getElementById("dropdown-email");

  headerAccount.style.display = "flex";
  userBtn.textContent = (user.email || "").split("@")[0] || "Account";
  emailEl.textContent = user.email || "";

  if (headerReady) return;
  headerReady = true;

  const dropdown = document.getElementById("header-dropdown");
  const switchBtn = document.getElementById("popup-switch-btn");
  const signoutBtn = document.getElementById("popup-signout-btn");
  let signOutStep = 0;

  function openDropdown() {
    dropdown.style.display = "block";
    signOutStep = 0;
    signoutBtn.textContent = "Sign out";
    signoutBtn.classList.remove("is-confirm");
  }

  function closeDropdown() {
    dropdown.style.display = "none";
    signOutStep = 0;
    signoutBtn.textContent = "Sign out";
    signoutBtn.classList.remove("is-confirm");
  }

  userBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    dropdown.style.display === "none" ? openDropdown() : closeDropdown();
  });

  document.addEventListener("click", closeDropdown);
  dropdown.addEventListener("click", (e) => e.stopPropagation());

  switchBtn.addEventListener("click", () => {
    console.log("[CR-SWITCH] switch account button clicked in popup");
    closeDropdown();
    console.log("[CR-SWITCH] sending switch_account message");
    chrome.runtime.sendMessage({ action: "switch_account" }, (res) => {
      console.log("[CR-SWITCH] response:", res);
      if (res?.success) {
        userBtn.textContent = (res.user.email || "").split("@")[0] || "Account";
        emailEl.textContent = res.user.email || "";
        loadAnalytics();
      } else {
        headerAccount.style.display = "none";
        showSigninBanner();
      }
    });
  });

  signoutBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (signOutStep === 0) {
      signOutStep = 1;
      signoutBtn.textContent = "Confirm sign out";
      signoutBtn.classList.add("is-confirm");
    } else {
      chrome.runtime.sendMessage({ action: "sign_out" }, () => {
        closeDropdown();
        headerAccount.style.display = "none";
        showSigninBanner();
      });
    }
  });
}

// ── Sign-in banner (returning user, signed out) ──────────────

let signinBannerReady = false;

function showSigninBanner() {
  const banner = document.getElementById("signin-banner");
  const btn = document.getElementById("popup-signin-btn");
  const errEl = document.getElementById("signin-banner-error");

  banner.style.display = "block";

  if (signinBannerReady) return;
  signinBannerReady = true;

  btn.addEventListener("click", () => {
    btn.disabled = true;
    btn.textContent = "Opening sign-in…";
    errEl.style.display = "none";
    chrome.runtime.sendMessage({ action: "sign_in" }, (res) => {
      btn.disabled = false;
      btn.textContent = "Sign in with Google";
      if (res?.success) {
        banner.style.display = "none";
        if (res.cr_is_new_user) {
          showWelcome(res.user);
        } else {
          showAccountInHeader(res.user);
          loadAnalytics();
        }
      } else {
        errEl.style.display = "block";
      }
    });
  });
}

// ── Toggle ───────────────────────────────────────────────────

function loadToggle() {
  chrome.storage.local.get("cr_enabled", (res) => {
    const enabled = res.cr_enabled !== false;
    setToggleUI(enabled);
  });
}

function onToggle(e) {
  const enabled = e.target.checked;
  setToggleUI(enabled);
  chrome.storage.local.set({ cr_enabled: enabled });
}

function setToggleUI(enabled) {
  document.getElementById("enabled-toggle").checked = enabled;
  document.getElementById("toggle-text").textContent = enabled ? "ON" : "OFF";
  const body = document.getElementById("popup-body");
  body.classList.toggle("is-disabled", !enabled);
}

// ── Recent toggle ────────────────────────────────────────────

function onRecentToggle() {
  const btn = document.getElementById("recent-toggle");
  const list = document.getElementById("recent-list");
  const open = btn.classList.toggle("is-open");
  list.classList.toggle("is-open", open);
  btn.setAttribute("aria-expanded", open);
}

// ── Analytics ────────────────────────────────────────────────

function loadAnalytics() {
  chrome.storage.local.get(["cr_daily", "cr_daily_qna", "cr_words_simplified"], (res) => {
    const today = new Date().toDateString();
    const daily = res.cr_daily || {};
    const count = daily.date === today ? (daily.count || 0) : 0;
    document.getElementById("usage-today").textContent = count;
    const dailyQna = res.cr_daily_qna || {};
    const qnaCount = dailyQna.date === today ? (dailyQna.count || 0) : 0;
    document.getElementById("qna-today").textContent = qnaCount;
    document.getElementById("words-count").textContent = res.cr_words_simplified || 0;
  });

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0]) return;
    chrome.tabs.sendMessage(tabs[0].id, { action: "get_doc_type" }, (resp) => {
      if (chrome.runtime.lastError || !resp) return;
      const type = resp.type;
      if (!type) return;
      const badge = document.getElementById("doc-badge");
      const colors = BADGE_COLORS[type] || { bg: "#7F77DD", text: "#fff" };
      badge.textContent = type;
      badge.style.background = colors.bg;
      badge.style.color = colors.text;
      badge.classList.replace("empty", "filled");
    });
  });
}

// ── Settings ─────────────────────────────────────────────────

function loadSettings() {
  chrome.storage.local.get(["cr_level", "cr_length"], (res) => {
    initSettingGroup("level-group", "cr_level", res.cr_level || "standard");
    initSettingGroup("length-group", "cr_length", res.cr_length || "balanced");
  });
}

function initSettingGroup(groupId, storageKey, activeValue) {
  const group = document.getElementById(groupId);
  if (!group) return;
  group.querySelectorAll(".setting-option").forEach((btn) => {
    const val = btn.dataset.value;
    btn.classList.toggle("is-active", val === activeValue);
    btn.addEventListener("click", () => {
      group.querySelectorAll(".setting-option").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      chrome.storage.local.set({ [storageKey]: val });
    });
  });
}

// ── Recent searches ───────────────────────────────────────────

const EXTERNAL_LINK_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
  <polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
</svg>`;

function loadRecentSearches() {
  const cutoff = Date.now() - HISTORY_RETENTION_MS;
  chrome.storage.local.get("cr_recent_searches", (res) => {
    const searches = (res.cr_recent_searches || []).filter((s) => s.ts > cutoff);
    const list = document.getElementById("recent-list");
    if (searches.length === 0) {
      list.innerHTML = '<div class="recent-empty">No searches in the last 30 days</div>';
      return;
    }

    const groups = groupByDate(searches);
    list.innerHTML = groups.map(({ label, items }) => {
      const itemsHtml = items.map(({ term, ts, url }) => {
        const headline = firstSentence(term);
        const host = hostname(url);
        const safe = safeUrl(url);
        const linkBtn = safe
          ? `<a class="recent-link" href="${esc(safe)}" target="_blank" rel="noopener noreferrer" title="Open source page">${EXTERNAL_LINK_SVG}</a>`
          : "";
        return `<div class="recent-item">
          <div class="recent-item-top">
            <span class="recent-term" title="${esc(term)}">${esc(headline)}</span>
            ${linkBtn}
          </div>
          <div class="recent-item-bottom">
            <span class="recent-host">${esc(host)}</span>
            <span class="recent-time">${timeLabel(ts)}</span>
          </div>
        </div>`;
      }).join("");
      return `<div class="recent-date-header">${esc(label)}</div>${itemsHtml}`;
    }).join("");
  });
}

function groupByDate(entries) {
  const map = new Map();
  for (const entry of entries) {
    const key = dateKey(entry.ts);
    if (!map.has(key)) map.set(key, { label: dateLabel(entry.ts), items: [] });
    map.get(key).items.push(entry);
  }
  return Array.from(map.values());
}

function dateKey(ts) {
  return new Date(ts).toDateString();
}

function dateLabel(ts) {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function timeLabel(ts) {
  const d = new Date(ts);
  const diff = Date.now() - ts;
  if (d.toDateString() === new Date().toDateString()) {
    if (diff < 60_000) return "just now";
    if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
    return `${Math.floor(diff / 3_600_000)}h ago`;
  }
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function firstSentence(text) {
  const line = text.split("\n").find((l) => l.trim()) || text;
  const trimmed = line.trim();
  const end = trimmed.search(/[.!?]\s/);
  const result = end > 0 ? trimmed.slice(0, end + 1) : trimmed;
  return result.length > 72 ? result.slice(0, 72) + "…" : result;
}

function hostname(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); }
  catch { return ""; }
}

function safeUrl(url) {
  try {
    const u = new URL(url);
    return (u.protocol === "http:" || u.protocol === "https:") ? url : "";
  } catch { return ""; }
}

function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
