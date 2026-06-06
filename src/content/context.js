const CONTAINER_SELECTOR = "p, div, section, article, li, td, blockquote";
const MAX_SELECTED = 1500;
const CONTEXT_RADIUS = 300;
const MIN_WORDS = 1;

function countWords(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function trimToWordBoundary(text, maxLen, fromEnd = false) {
  if (text.length <= maxLen) return text;
  if (fromEnd) {
    const sliced = text.slice(text.length - maxLen);
    const space = sliced.indexOf(" ");
    return space === -1 ? sliced : sliced.slice(space + 1);
  }
  const sliced = text.slice(0, maxLen);
  const space = sliced.lastIndexOf(" ");
  return space === -1 ? sliced : sliced.slice(0, space);
}

export function extractContext(selection) {
  if (!selection || selection.isCollapsed) return null;

  let selectedText = selection.toString().trim();
  if (countWords(selectedText) < MIN_WORDS) return null;

  if (selectedText.length > MAX_SELECTED) {
    selectedText = selectedText.slice(0, MAX_SELECTED) + "...";
  }

  let container = null;

  try {
    const range = selection.getRangeAt(0);
    let ancestor = range.commonAncestorContainer;
    if (ancestor.nodeType === Node.TEXT_NODE) ancestor = ancestor.parentElement;
    container = ancestor.closest(CONTAINER_SELECTOR) ?? ancestor;
  } catch (_e) {
    const anchor = selection.anchorNode;
    if (!anchor) return null;
    const el = anchor.nodeType === Node.TEXT_NODE ? anchor.parentElement : anchor;
    container = el?.closest(CONTAINER_SELECTOR) ?? el;
  }

  if (!container) return null;

  const fullText = container.innerText ?? container.textContent ?? "";
  const idx = fullText.indexOf(selection.toString().trim().slice(0, 60));

  let surroundingContext;
  if (idx !== -1) {
    const before = trimToWordBoundary(fullText.slice(0, idx), CONTEXT_RADIUS, true);
    const after = trimToWordBoundary(fullText.slice(idx + selectedText.length), CONTEXT_RADIUS);
    surroundingContext = (before + " " + selectedText + " " + after).trim();
  } else {
    surroundingContext = trimToWordBoundary(fullText, CONTEXT_RADIUS * 2);
  }

  return {
    selectedText,
    surroundingContext,
    docTitle: document.title,
    url: document.URL,
  };
}

export function extractPDFContext(selection) {
  const textLayer = document.querySelector(".textLayer");
  if (!textLayer) return null;

  const spans = textLayer.querySelectorAll("span");
  const pageText = Array.from(spans)
    .map((s) => s.textContent)
    .join(" ")
    .trim();

  const selectedText = selection?.toString().trim() ?? "";

  return {
    isPDF: true,
    pageText: pageText.slice(0, 1600),
    selectedText: selectedText.length > MAX_SELECTED
      ? selectedText.slice(0, MAX_SELECTED) + "..."
      : selectedText,
    docTitle: document.title,
    url: document.URL,
  };
}
