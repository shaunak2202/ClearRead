import domains from "../shared/domains.json";

const KEYWORD_SCORES = {
  legal: {
    "indemnification": 3, "subrogation": 3, "arbitration": 2, "plaintiff": 2,
    "defendant": 2, "tort": 2, "jurisdiction": 1, "liability": 1, "waiver": 1, "breach": 1,
  },
  medical: {
    "troponin": 3, "lymphocyte": 3, "qtc": 3, "contraindicated": 2, "etiology": 2,
    "prognosis": 2, "diagnosis": 2, "pathology": 2, "dosage": 1, "chronic": 1,
  },
  financial: {
    "ebitda": 3, "dilutive": 3, "drag-along": 3, "covenant": 2, "pro-rata": 2,
    "amortization": 2, "derivative": 2, "hedge": 1, "equity": 1, "dividend": 1,
  },
  insurance: {
    "subrogation": 3, "actuarial": 3, "deductible": 3, "underwriting": 2,
    "policyholder": 2, "exclusion": 2, "rider": 2, "premium": 2, "beneficiary": 1, "claim": 1,
  },
  regulatory: {
    "promulgate": 3, "pursuant": 2, "notwithstanding": 2, "hereinafter": 2,
    "compliance": 2, "mandate": 2, "enacted": 1, "statute": 1,
  },
  eula: {
    "perpetual license": 3, "limitation of liability": 3, "sublicense": 2,
    "irrevocable": 2, "intellectual property": 2, "as is": 2,
    "arbitration": 2, "indemnify": 2,
  },
  tax: {
    "tax return": 2, "w-2": 2, "1099": 2, "irs": 2, "refund": 2, "taxable income": 2,
    "deduction": 2, "filing status": 2, "adjusted gross income": 2, "form 1040": 2,
    "withholding": 1, "exemption": 1, "liability": 1, "fiscal": 1, "revenue": 1,
  },
  privacy: {
    "personal data": 2, "data collection": 2, "cookies": 2, "gdpr": 2, "ccpa": 2,
    "opt out": 2, "data retention": 2, "third party sharing": 2, "consent": 2, "data controller": 2,
    "tracking": 1, "analytics": 1, "advertising": 1, "profile": 1, "delete your data": 1,
  },
  academic: {
    "abstract": 2, "methodology": 2, "hypothesis": 2, "peer reviewed": 2,
    "literature review": 2, "findings": 2, "statistical significance": 2, "citation": 2, "doi": 2, "journal": 2,
    "study": 1, "research": 1, "analysis": 1, "conclusion": 1, "participants": 1,
    "experiment": 1, "data suggests": 1,
  },
  immigration: {
    "visa": 2, "i-20": 2, "f-1": 2, "green card": 2, "citizenship": 2, "uscis": 2,
    "immigration": 2, "deportation": 2, "work authorization": 2, "opt": 2, "cpt": 2,
    "passport": 1, "border": 1, "alien": 1, "petition": 1, "sponsor": 1,
  },
};

// Higher index = more specific (wins ties within 2 points)
const SPECIFICITY = {
  general: 0, legal: 1, regulatory: 2, financial: 3, eula: 4,
  insurance: 5, medical: 6, academic: 7, tax: 8, privacy: 9, immigration: 10,
};

function checkUrlPath(url) {
  const lower = url.toLowerCase();
  if (lower.includes("privacy-policy") || lower.includes("privacy_policy") || lower.includes("data-policy")) {
    return "privacy";
  }
  if (lower.includes("terms-of-service") || lower.includes("terms_of_service") ||
      lower.includes("/tos") || lower.includes("?tos") ||
      lower.includes("eula") || lower.includes("terms-and-conditions")) {
    return "eula";
  }
  return null;
}

function scoreKeywords(text) {
  const lower = text.toLowerCase();
  const scores = {};
  for (const [category, terms] of Object.entries(KEYWORD_SCORES)) {
    let score = 0;
    for (const [term, weight] of Object.entries(terms)) {
      if (lower.includes(term)) score += weight;
    }
    scores[category] = score;
  }
  return scores;
}

export function classifyDocument(url, bodyText) {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, "");

    if (domains.hostnames[hostname]) {
      return { docType: domains.hostnames[hostname], method: "url", score: 10 };
    }

    for (const { pattern, type } of domains.patterns) {
      if (hostname.includes(pattern)) {
        return { docType: type, method: "url", score: 8 };
      }
    }

    const pathType = checkUrlPath(url);
    if (pathType) {
      return { docType: pathType, method: "url", score: 8 };
    }
  } catch (_) {}

  const scores = scoreKeywords(bodyText.slice(0, 1200));
  const entries = Object.entries(scores)
    .filter(([, s]) => s > 0)
    .sort(([, a], [, b]) => b - a);

  if (entries.length === 0 || entries[0][1] < 3) {
    return { docType: "general", method: "keywords", score: entries[0]?.[1] ?? 0 };
  }

  const [topType, topScore] = entries[0];

  if (entries.length > 1) {
    const [secondType, secondScore] = entries[1];
    if (topScore - secondScore <= 2) {
      if ((SPECIFICITY[secondType] ?? 0) > (SPECIFICITY[topType] ?? 0)) {
        return { docType: secondType, method: "keywords", score: secondScore };
      }
    }
  }

  return { docType: topType, method: "keywords", score: topScore };
}

export function getDocumentType() {
  if (window.__clearread_doctype) return window.__clearread_doctype;
  const result = classifyDocument(document.URL, document.body?.innerText ?? "");
  window.__clearread_doctype = result;
  return result;
}
