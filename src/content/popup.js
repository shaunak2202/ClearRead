import { mountApp, notifyReset } from "../popup-ui/App.jsx";

let popupHost = null;

const STYLES = `
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

:host { all: initial; display: block; }

#cr-root { display: contents; }

.cr-trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: #534AB7;
  color: #fff;
  border: none;
  cursor: pointer;
  font-weight: 700;
  font-size: 13px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  box-shadow: 0 2px 8px rgba(0,0,0,0.25);
  pointer-events: all;
  outline: none;
  position: relative;
  flex-shrink: 0;
  transition: transform 0.15s, box-shadow 0.15s, background 0.15s;
}
.cr-trigger:hover { transform: scale(1.08); box-shadow: 0 4px 14px rgba(83,74,183,0.45); }
.cr-trigger.is-open { background: #4840a0; }
.cr-trigger.is-loading { animation: cr-pulse 1.6s ease-in-out infinite; }

@keyframes cr-pulse {
  0%,100% { box-shadow: 0 2px 8px rgba(0,0,0,0.2); }
  50%      { box-shadow: 0 2px 20px rgba(83,74,183,0.55), 0 0 0 5px rgba(83,74,183,0.12); }
}

.cr-btn-label { font-size: 13px; font-weight: 700; letter-spacing: 0.03em; color: #fff; user-select: none; }

.cr-done-dot {
  position: absolute; top: 3px; right: 3px;
  width: 11px; height: 11px; border-radius: 50%;
  background: #22c55e; border: 2px solid #fff;
}

.cr-spinner {
  display: block; width: 18px; height: 18px;
  border: 2.5px solid rgba(255,255,255,0.3);
  border-top-color: #fff; border-radius: 50%;
  animation: cr-spin 0.65s linear infinite;
}
@keyframes cr-spin { to { transform: rotate(360deg); } }

.cr-panel {
  position: absolute;
  bottom: 52px;
  right: 0;
  width: 360px;
  max-height: 480px;
  background: #fff;
  border-radius: 14px;
  box-shadow: 0 8px 32px rgba(0,0,0,0.15), 0 2px 8px rgba(0,0,0,0.07);
  border: 1px solid rgba(0,0,0,0.07);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  pointer-events: all;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 14px;
  color: #1a1a1a;
  line-height: 1.5;
  animation: cr-slide-in 0.18s ease-out;
}
@keyframes cr-slide-in {
  from { transform: translateY(10px); opacity: 0; }
  to   { transform: translateY(0);    opacity: 1; }
}

.cr-panel-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 11px 14px 9px; border-bottom: 1px solid #f0f0f0; flex-shrink: 0;
}
.cr-header-right { display: flex; align-items: center; gap: 6px; }
.cr-user-btn {
  background: none; border: none; cursor: pointer; font-size: 11px;
  color: #aaa; font-family: inherit; padding: 2px 6px; border-radius: 4px;
  transition: color 0.15s, background 0.15s;
}
.cr-user-btn:hover { color: #555; background: #f0f0f0; }
.cr-panel-body {
  overflow-y: auto; padding: 12px 14px 14px;
  display: flex; flex-direction: column; gap: 10px; flex: 1;
}

.cr-badge {
  display: inline-block; padding: 3px 9px; border-radius: 100px;
  font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em;
}
.cr-badge-wrap { display: flex; align-items: center; gap: 6px; }
.cr-classify-hint { font-size: 10px; color: #bbb; font-weight: 400; letter-spacing: 0; text-transform: none; }

.cr-account-wrap { position: relative; }
.cr-account-dropdown {
  position: absolute; top: calc(100% + 4px); right: 0;
  background: #fff; border: 1px solid #e8e8e8; border-radius: 10px;
  box-shadow: 0 4px 16px rgba(0,0,0,0.12); padding: 6px;
  min-width: 180px; z-index: 10; display: flex; flex-direction: column; gap: 2px;
}
.cr-account-email {
  font-size: 11px; color: #999; padding: 4px 8px 6px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  border-bottom: 1px solid #f0f0f0; margin-bottom: 2px;
}
.cr-account-item {
  background: none; border: none; cursor: pointer; font-size: 13px;
  font-family: inherit; color: #1a1a1a; padding: 7px 8px; border-radius: 6px;
  text-align: left; transition: background 0.15s; width: 100%;
}
.cr-account-item:hover { background: #f5f5f5; }
.cr-account-item-danger { color: #ef4444; }
.cr-account-item-danger:hover { background: #fff5f5; }

.cr-setup-title { font-size: 14px; font-weight: 600; color: #1a1a1a; margin-bottom: 2px; }

.cr-close {
  background: none; border: none; cursor: pointer; font-size: 18px;
  color: #999; line-height: 1; padding: 2px 4px; border-radius: 4px; outline: none;
}
.cr-close:hover { color: #333; background: #f0f0f0; }

.cr-preview-text { font-size: 12px; color: #888; font-style: italic; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.cr-shimmer-wrap { display: flex; flex-direction: column; gap: 8px; }
.cr-shimmer {
  background: linear-gradient(90deg,#f0f0f0 25%,#e4e4e4 50%,#f0f0f0 75%);
  background-size: 200% 100%; animation: cr-shimmer 1.4s infinite; border-radius: 6px; height: 14px;
}
.cr-shimmer-title { height: 16px; width: 55%; }
.cr-shimmer-line  { width: 100%; }
.cr-shimmer-short { width: 70%; }
@keyframes cr-shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }

.cr-streaming-text { font-size: 14px; color: #1a1a1a; white-space: pre-wrap; word-break: break-word; line-height: 1.65; }
.cr-cursor {
  display: inline-block; width: 2px; height: 1em; background: #534AB7;
  margin-left: 2px; vertical-align: text-bottom; animation: cr-blink 0.9s step-end infinite;
}
@keyframes cr-blink { 0%,100% { opacity: 1; } 50% { opacity: 0; } }

.cr-risk { display: flex; flex-direction: column; gap: 4px; }
.cr-risk-bar { height: 3px; border-radius: 2px; width: 100%; }
.cr-risk-reason { font-size: 12px; color: #666; }

.cr-plain-english { font-size: 14px; color: #1a1a1a; line-height: 1.65; }

.cr-terms { display: flex; flex-wrap: wrap; gap: 6px; }
.cr-pill {
  display: inline-block; padding: 3px 10px; border-radius: 100px;
  background: #f3f0ff; color: #534AB7; font-size: 12px; font-weight: 500;
  cursor: help; border: 1px solid #e4e0f7; transition: background 0.15s;
}
.cr-pill:hover { background: #eae6ff; }

.cr-action-box {
  padding: 8px 12px; background: #fffbeb; border: 1px solid #fde68a;
  border-radius: 8px; font-size: 13px; color: #78350f; line-height: 1.5;
}

.cr-footer { display: flex; align-items: center; justify-content: flex-start; padding-top: 6px; border-top: 1px solid #f0f0f0; gap: 6px; }

.cr-btn {
  padding: 6px 14px; border-radius: 8px; border: none; font-size: 13px;
  font-weight: 500; cursor: pointer; font-family: inherit; transition: background 0.15s; outline: none;
}
.cr-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.cr-btn-copy { background: #f3f0ff; color: #534AB7; }
.cr-btn-copy:hover { background: #eae6ff; }
.cr-btn-primary { background: #534AB7; color: #fff; width: 100%; }
.cr-btn-primary:hover { background: #4840a0; }

.cr-setup { display: flex; flex-direction: column; gap: 10px; }
.cr-setup-label { font-size: 13px; color: #444; line-height: 1.55; }
.cr-setup-label a { color: #534AB7; text-decoration: none; }
.cr-setup-label a:hover { text-decoration: underline; }
.cr-sign-in-error { font-size: 12px; color: #ef4444; text-align: center; }

.cr-input {
  width: 100%; padding: 8px 10px; border: 1px solid #ddd;
  border-radius: 8px; font-size: 13px; font-family: inherit; outline: none; transition: border-color 0.15s;
}
.cr-input:focus { border-color: #534AB7; }

.cr-center { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 20px 8px; gap: 12px; }
.cr-limit-text, .cr-error-text { font-size: 14px; color: #555; }

.cr-qna-btn { background: #f3f0ff; color: #534AB7; font-size: 13px; }
.cr-qna-btn:hover { background: #eae6ff; }

.cr-qna-section { display: flex; flex-direction: column; gap: 8px; }
.cr-qna-divider { height: 1px; background: #f0f0f0; margin: 2px 0 4px; }

.cr-qna-msg { font-size: 13px; line-height: 1.55; padding: 8px 10px; border-radius: 8px; }
.cr-qna-msg-user { background: #f3f0ff; color: #1a1a1a; margin-left: 20px; }
.cr-qna-msg-assistant { background: #f7f7f7; color: #1a1a1a; margin-right: 20px; }

.cr-qna-spinner {
  display: inline-block; width: 14px; height: 14px;
  border: 2px solid rgba(83,74,183,0.2); border-top-color: #534AB7;
  border-radius: 50%; animation: cr-spin 0.65s linear infinite;
}

.cr-qna-input-row { display: flex; gap: 6px; align-items: center; margin-top: 2px; }
.cr-qna-input {
  flex: 1; padding: 7px 10px; border: 1px solid #ddd; border-radius: 8px;
  font-size: 13px; font-family: inherit; outline: none; transition: border-color 0.15s;
  background: #fff; color: #1a1a1a;
}
.cr-qna-input:focus { border-color: #534AB7; }
.cr-qna-input:disabled { opacity: 0.6; }
.cr-qna-send {
  width: 32px; height: 32px; background: #534AB7; color: #fff; border: none;
  border-radius: 8px; font-size: 15px; cursor: pointer; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  transition: background 0.15s; padding: 0;
}
.cr-qna-send:hover { background: #4840a0; }
.cr-qna-send:disabled { opacity: 0.45; cursor: not-allowed; }
`;

export function injectPopup(contextData, docType, method, score, onRetrigger, onClose) {
  console.log("[CR] injectPopup called, existing host:", !!popupHost);
  if (popupHost) {
    notifyReset(docType, method, score, contextData.selectedText, onRetrigger);
    return;
  }

  popupHost = document.createElement("div");
  popupHost.id = "clearread-host";

  // Host is sized to the button and sits at bottom-right.
  // The panel uses position:absolute and overflows upward.
  // pointer-events:none on host; button/panel override with pointer-events:all.
  Object.assign(popupHost.style, {
    position: "fixed",
    bottom: "24px",
    right: "24px",
    width: "44px",
    height: "44px",
    overflow: "visible",
    pointerEvents: "none",
    zIndex: "2147483647",
  });

  const shadowRoot = popupHost.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = STYLES;

  const root = document.createElement("div");
  root.id = "cr-root";

  shadowRoot.appendChild(style);
  shadowRoot.appendChild(root);
  document.body.appendChild(popupHost);
  console.log("[CR] host appended to body, styles:", popupHost.style.cssText);
  console.log("[CR] host in DOM:", !!document.getElementById("clearread-host"));
  mountApp(root, docType, method, score, contextData.selectedText, onClose, onRetrigger);
  console.log("[CR] mountApp called, shadow children:", shadowRoot.children.length);
}

export function dismissPopup() {
  if (popupHost) {
    popupHost.remove();
    popupHost = null;
  }
}
