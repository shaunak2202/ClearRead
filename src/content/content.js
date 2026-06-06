import { getDocumentType } from "./classifier.js";
import { extractContext, extractPDFContext } from "./context.js";
import { injectPopup, dismissPopup } from "./popup.js";
import { notifyChunk, notifyDone, notifyError, notifyQnaChunk, notifyQnaDone, notifyQnaError, closePanel } from "../popup-ui/App.jsx";

const PDF_EXTENSION_PREFIX = "chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai";
let lastSelectedText = "";
let lastLevel = "";
let lastLength = "";

if (document.readyState !== "loading") {
  getDocumentType();
} else {
  document.addEventListener("DOMContentLoaded", () => getDocumentType());
}

document.addEventListener("mouseup", (e) => {
  try {
    chrome.storage.local.get(["cr_enabled", "cr_level", "cr_length"], (res) => {
      if (res.cr_enabled === false) return;
      const level = res.cr_level || "standard";
      const length = res.cr_length || "balanced";
      handleMouseUp(e, level, length);
    });
  } catch (_e) {}
});

function handleMouseUp(e, level, length) {
  const selection = window.getSelection();
  const text = selection ? selection.toString().trim() : "";

  const host = document.getElementById("clearread-host");
  if (host && e.composedPath().includes(host)) {
    return;
  }

  if (!selection || selection.isCollapsed) {
    return;
  }
  if (!text) {
    return;
  }
  if (text === lastSelectedText && level === lastLevel && length === lastLength) {
    return;
  }

  const isPDF = document.URL.startsWith(PDF_EXTENSION_PREFIX);
  const contextData = isPDF ? extractPDFContext(selection) : extractContext(selection);
  if (!contextData) {
    return;
  }

  lastSelectedText = text;
  lastLevel = level;
  lastLength = length;
  const { docType, method, score } = getDocumentType();

  function fireExplain() {
    try {
      chrome.runtime.sendMessage({
        action: "explain",
        docType,
        selectedText: contextData.selectedText,
        surroundingContext: contextData.surroundingContext ?? contextData.pageText ?? "",
        docTitle: contextData.docTitle,
        url: contextData.url,
      }).catch(() => {
        notifyError("error");
      });
    } catch (_e) {
      notifyError("error");
    }
  }

  function handleClose() {
    dismissPopup();
    lastSelectedText = "";
    lastLevel = "";
    lastLength = "";
  }

  try {
    injectPopup(contextData, docType, method, score, fireExplain, handleClose);
  } catch (_e) {
    return;
  }
  fireExplain();
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closePanel();
});

document.addEventListener("mousedown", (e) => {
  const host = document.getElementById("clearread-host");
  if (host && !e.composedPath().includes(host)) closePanel();
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.action === "explain_chunk") {
    notifyChunk(msg.text);
  } else if (msg.action === "explain_done") {
    notifyDone(msg.result);
  } else if (msg.action === "explain_error") {
    notifyError(msg.error);
  } else if (msg.action === "qna_chunk") {
    notifyQnaChunk(msg.text);
  } else if (msg.action === "qna_done") {
    notifyQnaDone(msg.text);
  } else if (msg.action === "qna_error") {
    notifyQnaError(msg.error);
  } else if (msg.action === "get_doc_type") {
    sendResponse({ type: getDocumentType().docType });
  }
});
