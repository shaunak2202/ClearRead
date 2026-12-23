import { h, render, Fragment } from "preact";
import { useState, useEffect, useRef } from "preact/hooks";
import { BADGE_COLORS, RISK_COLORS } from "../shared/constants.js";

// Module-level callbacks — replaced on each mount
let _onChunk = null;
let _onDone = null;
let _onError = null;
let _onReset = null;
let _closePanel = null;
let _onQnaChunk = null;
let _onQnaDone = null;
let _onQnaError = null;
let _shadowRoot = null;
let _currentRequestId = 0;

export function setCurrentRequestId(id) { _currentRequestId = id; }

// Show only the explanation text while the JSON response is still streaming in
function partialExplanation(raw) {
  const m = raw.match(/"plain_english"\s*:\s*"((?:[^"\\]|\\.)*)/);
  if (!m) return "";
  try { return JSON.parse('"' + m[1].replace(/\\$/, "") + '"'); } catch (_e) { return m[1]; }
}

export function notifyChunk(text) { _onChunk?.(text); }
export function notifyDone(result) { _onDone?.(result); }
export function notifyError(error) { _onError?.(error); }
export function notifyReset(docType, method, score, text, onRetrigger) { _onReset?.(docType, method, score, text, onRetrigger); }
export function closePanel() { _closePanel?.(); }
export function notifyQnaChunk(text) { _onQnaChunk?.(text); }
export function notifyQnaDone(text) { _onQnaDone?.(text); }
export function notifyQnaError(error) { _onQnaError?.(error); }

function DomainBadge({ type }) {
  const c = BADGE_COLORS[type] || BADGE_COLORS.general;
  return <span class="cr-badge" style={{ background: c.bg, color: c.text }}>{type}</span>;
}

function RiskBar({ level, reason }) {
  if (!level) return null;
  const color = RISK_COLORS[level] || RISK_COLORS.low;
  return (
    <div class="cr-risk">
      <div class="cr-risk-bar" style={{ background: color }} />
      {(level === "medium" || level === "high") && reason && (
        <p class="cr-risk-reason">{reason}</p>
      )}
    </div>
  );
}

function Shimmer() {
  return (
    <div class="cr-shimmer-wrap">
      <div class="cr-shimmer cr-shimmer-title" />
      <div class="cr-shimmer cr-shimmer-line" />
      <div class="cr-shimmer cr-shimmer-line cr-shimmer-short" />
      <div class="cr-shimmer cr-shimmer-line" />
    </div>
  );
}

function App({ docType: initialDocType, method: initialMethod, score: initialScore, selectedText: initialText, onClose, onRetrigger: initialRetrigger }) {
  const [phase, setPhase] = useState("idle");
  const [panelHidden, setPanelHidden] = useState(false);
  const [docType, setDocType] = useState(initialDocType || "general");
  const [classifyMethod, setClassifyMethod] = useState(initialMethod || "keywords");
  const [classifyScore, setClassifyScore] = useState(initialScore ?? 0);
  const [selectedText, setSelectedText] = useState(initialText || "");
  const [streamText, setStreamText] = useState("");
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [user, setUser] = useState(null);
  const [signingIn, setSigningIn] = useState(false);
  const [signInError, setSignInError] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [qnaInput, setQnaInput] = useState("");
  const [qnaPhase, setQnaPhase] = useState("idle"); // idle | sending | streaming | error
  const [qnaStreamText, setQnaStreamText] = useState("");
  const [errorMessage, setErrorMessage] = useState(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [signOutStep, setSignOutStep] = useState(0);
  const retriggerRef = useRef(initialRetrigger);
  const accountMenuRef = useRef(null);

  const panelOpen = !panelHidden && phase !== "idle" && (phase !== "loading" || streamText.length > 0);

  useEffect(() => {
    if (!accountOpen) return;
    const root = _shadowRoot;
    if (!root) return;
    function onOutside(e) {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) {
        setAccountOpen(false);
        setSignOutStep(0);
      }
    }
    root.addEventListener("mousedown", onOutside);
    return () => root.removeEventListener("mousedown", onOutside);
  }, [accountOpen]);

  // Load stored user on mount — show sign-in if no user record
  useEffect(() => {
    chrome.storage.local.get(["cr_user"], (res) => {
      if (res.cr_user) setUser(res.cr_user);
    });

    const onStorageChanged = (changes) => {
      if (changes.cr_user?.newValue) setUser(changes.cr_user.newValue);
      if (changes.cr_user && !changes.cr_user.newValue) setUser(null);
    };
    chrome.storage.onChanged.addListener(onStorageChanged);
    return () => chrome.storage.onChanged.removeListener(onStorageChanged);
  }, []);

  useEffect(() => {
    _onChunk = (text) => {
      setPhase("streaming");
      setStreamText((prev) => prev + text);
    };
    _onDone = (r) => {
      setPhase("done");
      setResult(r);
      setPanelHidden(false);
    };
    _onError = (err) => {
      if (err === "not_signed_in") {
        setUser(null);
        setPhase("not_signed_in");
      } else if (err === "limit_reached") {
        setPhase("limit_reached");
      } else if (err === "text_too_long") {
        setErrorMessage("Selected text is too long. Try highlighting a smaller section.");
        setPhase("error");
      } else if (err === "service_unavailable") {
        setErrorMessage("Service temporarily unavailable. Please try again.");
        setPhase("error");
      } else {
        setErrorMessage(null);
        setPhase("error");
      }
      setPanelHidden(false);
    };
    _onReset = (newDocType, newMethod, newScore, newText, newRetrigger) => {
      setDocType(newDocType);
      setClassifyMethod(newMethod || "keywords");
      setClassifyScore(newScore ?? 0);
      setSelectedText(newText);
      setPhase("idle");
      setStreamText("");
      setResult(null);
      setChatOpen(false);
      setMessages([]);
      setQnaInput("");
      setQnaPhase("idle");
      setQnaStreamText("");
      setErrorMessage(null);
      setPanelHidden(false);
      retriggerRef.current = newRetrigger;
    };
    _closePanel = () => { setPanelHidden(true); setAccountOpen(false); setSignOutStep(0); };
    _onQnaChunk = (text) => {
      setQnaPhase("streaming");
      setQnaStreamText((prev) => prev + text);
    };
    _onQnaDone = (text) => {
      setMessages((prev) => [...prev, { role: "assistant", content: text, id: Date.now() }]);
      setQnaPhase("idle");
      setQnaStreamText("");
    };
    _onQnaError = (err) => {
      if (err === "not_signed_in") {
        setUser(null);
        setPhase("not_signed_in");
        setPanelHidden(false);
      } else if (err === "limit_reached") {
        setPhase("limit_reached");
        setPanelHidden(false);
      } else {
        setQnaPhase("error");
      }
    };

    return () => {
      _onChunk = null;
      _onDone = null;
      _onError = null;
      _onReset = null;
      _closePanel = null;
      _onQnaChunk = null;
      _onQnaDone = null;
      _onQnaError = null;
    };
  }, []);

  function signIn() {
    setSigningIn(true);
    setSignInError(null);
    chrome.runtime.sendMessage({ action: "sign_in" }, (res) => {
      setSigningIn(false);
      if (res?.success) {
        setUser(res.user);
        setSignInError(null);
        setPhase("loading");
        setStreamText("");
        setResult(null);
        retriggerRef.current?.();
      } else {
        setSignInError(res?.error === "Auth cancelled" ? "Sign-in cancelled." : "Sign-in failed. Please try again.");
      }
    });
  }

  function openAccountMenu() {
    setAccountOpen((v) => !v);
    setSignOutStep(0);
  }

  function handleSignOut() {
    if (signOutStep === 0) {
      setSignOutStep(1);
      return;
    }
    chrome.runtime.sendMessage({ action: "sign_out" }, () => {
      setUser(null);
      setPhase("not_signed_in");
      setAccountOpen(false);
      setSignOutStep(0);
    });
  }

  function switchAccount() {
    setAccountOpen(false);
    chrome.runtime.sendMessage({ action: "switch_account" }, (res) => {
      if (res?.success) {
        setUser(res.user);
        setPhase("loading");
        setStreamText("");
        setResult(null);
        retriggerRef.current?.();
      } else {
        setUser(null);
        setPhase("not_signed_in");
      }
    });
  }

  function openChat() {
    setChatOpen(true);
  }

  function sendQna() {
    const question = qnaInput.trim();
    if (!question || qnaPhase === "sending" || qnaPhase === "streaming") return;
    const newMessage = { role: "user", content: question, id: Date.now() };
    const allMessages = [...messages, newMessage];
    setMessages(allMessages);
    setQnaInput("");
    setQnaPhase("sending");
    setQnaStreamText("");
    const payload = allMessages.slice(-6).map(({ role, content }) => ({ role, content }));
    chrome.runtime.sendMessage({
      action: "qna",
      requestId: _currentRequestId,
      messages: payload,
      context: result?.plain_english ?? "",
    }).catch(() => {
      setQnaPhase("error");
    });
  }

  function retry() {
    setPhase("loading");
    setStreamText("");
    setResult(null);
    retriggerRef.current?.();
  }

  function copyText() {
    const text = result?.plain_english;
    if (!text) return;
    const finish = () => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(finish).catch(() => execCopy(text, finish));
    } else {
      execCopy(text, finish);
    }
  }

  function execCopy(text, cb) {
    const el = document.createElement("textarea");
    el.value = text;
    Object.assign(el.style, { position: "fixed", opacity: "0", pointerEvents: "none" });
    const root = _shadowRoot ?? document.body;
    root.appendChild(el);
    el.focus();
    el.select();
    try { document.execCommand("copy"); cb(); } catch (_e) {}
    el.remove();
  }

  const isLoading = phase === "loading" || phase === "streaming";
  const isDone = phase === "done";
  const preview = selectedText.length > 40 ? selectedText.slice(0, 40) + "…" : selectedText;
  const userLabel = user?.email ? user.email.split("@")[0] : null;

  let classifyHint = null;
  if (classifyMethod === "url") {
    classifyHint = "detected from URL";
  } else if (classifyScore >= 3 && classifyScore < 6) {
    classifyHint = "· general context";
  }

  return (
    <>
      <button
        class={`cr-trigger${isLoading ? " is-loading" : ""}${panelOpen ? " is-open" : ""}`}
        onClick={() => {
          if (phase === "idle") {
            setPhase("loading");
            setPanelHidden(false);
            retriggerRef.current?.();
          } else {
            setPanelHidden((h) => !h);
          }
        }}
        aria-label={phase === "idle" ? "Explain selection with ClearRead" : "ClearRead"}
        title={phase === "idle" ? "Explain selection" : "ClearRead"}
      >
        {isLoading
          ? <span class="cr-spinner" />
          : <img src={chrome.runtime.getURL('icons/icon48.png')} alt="ClearRead" style={{ width: '100%', height: '100%', borderRadius: '50%', display: 'block', objectFit: 'cover' }} />
        }
        {isDone && <span class="cr-done-dot" />}
      </button>

      {panelOpen && (
        <div class="cr-panel">
          <div class="cr-panel-header">
            <div class="cr-badge-wrap">
              <DomainBadge type={docType} />
              {classifyHint && <span class="cr-classify-hint">{classifyHint}</span>}
            </div>
            <div class="cr-header-right">
              {userLabel && (
                <div class="cr-account-wrap" ref={accountMenuRef}>
                  <button class="cr-user-btn" onClick={openAccountMenu} title={user.email}>
                    {userLabel}
                  </button>
                  {accountOpen && (
                    <div class="cr-account-dropdown">
                      <span class="cr-account-email">{user.email}</span>
                      <button class="cr-account-item" onClick={switchAccount}>Switch account</button>
                      <button
                        class={`cr-account-item${signOutStep === 1 ? " cr-account-item-danger" : ""}`}
                        onClick={handleSignOut}
                      >
                        {signOutStep === 1 ? "Confirm sign out" : "Sign out"}
                      </button>
                    </div>
                  )}
                </div>
              )}
              <button class="cr-close" onClick={onClose} aria-label="Close">×</button>
            </div>
          </div>

          <div class="cr-panel-body">
            {phase === "loading" && (
              <>
                {preview && <p class="cr-preview-text">"{preview}"</p>}
                <Shimmer />
              </>
            )}

            {phase === "streaming" && (
              <p class="cr-streaming-text">
                {partialExplanation(streamText)}<span class="cr-cursor" />
              </p>
            )}

            {phase === "done" && result && (
              <>
                <RiskBar level={result.risk_level} reason={result.risk_reason} />
                <p class="cr-plain-english">{result.plain_english}</p>
                {result.key_terms?.length > 0 && (
                  <div class="cr-terms">
                    {result.key_terms.map((kt) => (
                      <span key={kt.term} class="cr-pill" title={kt.definition}>{kt.term}</span>
                    ))}
                  </div>
                )}
                {result.action_required && result.action_text && (
                  <div class="cr-action-box">
                    <strong>Action needed:</strong> {result.action_text}
                  </div>
                )}

                {chatOpen && (
                  <div class="cr-qna-section">
                    <div class="cr-qna-divider" />
                    {messages.map((m) => (
                      <div key={m.id} class={`cr-qna-msg cr-qna-msg-${m.role}`}>{m.content}</div>
                    ))}
                    {(qnaPhase === "sending" || qnaPhase === "streaming") && (
                      <div class="cr-qna-msg cr-qna-msg-assistant">
                        {qnaPhase === "sending"
                          ? <span class="cr-spinner cr-qna-spinner" />
                          : <>{qnaStreamText}<span class="cr-cursor" /></>
                        }
                      </div>
                    )}
                    {qnaPhase === "error" && (
                      <p class="cr-sign-in-error">Couldn't get a response. Try again.</p>
                    )}
                    <div class="cr-qna-input-row">
                      <input
                        class="cr-qna-input"
                        placeholder="Ask a follow-up…"
                        value={qnaInput}
                        onInput={(e) => setQnaInput(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && sendQna()}
                        disabled={qnaPhase === "sending" || qnaPhase === "streaming"}
                      />
                      <button
                        class="cr-qna-send"
                        onClick={sendQna}
                        disabled={!qnaInput.trim() || qnaPhase === "sending" || qnaPhase === "streaming"}
                      >↑</button>
                    </div>
                  </div>
                )}

                <div class="cr-footer">
                  {!chatOpen && (
                    <button class="cr-btn cr-qna-btn" onClick={openChat}>Ask a follow-up</button>
                  )}
                  <button class="cr-btn cr-btn-copy" style={{ marginLeft: "auto" }} onClick={copyText}>{copied ? "Copied!" : "Copy"}</button>
                </div>
              </>
            )}

            {phase === "not_signed_in" && (
              <div class="cr-setup">
                <p class="cr-setup-title">Sign in to use ClearRead</p>
                <p class="cr-setup-label">A Google sign-in is used only to count your free monthly explanations.</p>
                <button class="cr-btn cr-btn-primary" onClick={signIn} disabled={signingIn}>
                  {signingIn ? "Opening sign-in…" : "Sign in with Google"}
                </button>
                {signInError && <p class="cr-sign-in-error">{signInError}</p>}
              </div>
            )}

            {phase === "limit_reached" && (
              <div class="cr-center">
                <p class="cr-limit-text">You've used all 40 free interactions this month (explains + follow-up questions).</p>
              </div>
            )}

            {phase === "error" && (
              <div class="cr-center">
                <p class="cr-error-text">{errorMessage ?? "Something went wrong."}</p>
                {!errorMessage && <button class="cr-btn cr-btn-primary" onClick={retry}>Retry</button>}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export function mountApp(rootEl, docType, method, score, selectedText, onClose, onRetrigger, shadowRoot) {
  _shadowRoot = shadowRoot ?? null;
  render(
    <App
      docType={docType}
      method={method}
      score={score}
      selectedText={selectedText}
      onClose={onClose}
      onRetrigger={onRetrigger}
    />,
    rootEl
  );
}
