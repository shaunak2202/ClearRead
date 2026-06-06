# ClearRead

You're reading a terms of service. Or a medical form. Or an SEC filing. You have no idea what it actually means.

Highlight the confusing part. ClearRead explains it in plain English — right there on the page, no copy-pasting, no new tabs, no asking ChatGPT.

![ClearRead in action](https://i.imgur.com/placeholder.png)

---

## What it does

- Highlight any text on any webpage
- A popup appears instantly next to your selection
- You get a plain-English explanation, a risk level (low / medium / high), definitions for any jargon, and a heads-up if you need to do something

It knows what kind of document you're reading — legal, medical, financial, insurance, regulatory, or terms of service — and adjusts the explanation accordingly. A waiver clause gets explained differently than a drug interaction warning.

---

## Setup

You'll need a free Groq API key. It takes about 30 seconds to get one at [console.groq.com](https://console.groq.com).

```bash
git clone https://github.com/shaunak2202/ClearRead.git
cd ClearRead
npm install
npm run build
```

Then:
1. Open Chrome and go to `chrome://extensions`
2. Turn on **Developer Mode** (top right)
3. Click **Load unpacked** → select the `ClearRead` folder
4. Click the ClearRead icon in your toolbar
5. Paste your Groq API key → Save
6. Go highlight something confusing

---

## How it works

When you highlight text, the extension pulls context from the surrounding DOM, figures out what kind of document you're on, and sends it to [Groq's](https://groq.com) Llama 3.3 70B model with a prompt tuned for that document type. The response streams back in real time.

Everything runs locally except the API call to Groq. Your API key never leaves the background script.

---

## Document types it recognizes

| Type | Examples |
|------|---------|
| Legal | Terms of service, contracts, court docs |
| Medical | Clinical studies, patient forms, drug labels |
| Financial | SEC filings, earnings reports, investment agreements |
| Insurance | Policy documents, coverage summaries |
| Regulatory | IRS, FDA, OSHA, EPA guidelines |
| EULA | Software licenses, privacy policies |

It detects the type from the URL first (sec.gov → financial, nih.gov → medical, etc.), then falls back to vocabulary scanning if needed.

---

## Free tier

20 explanations per month on the free plan. Resets monthly.

---

## Stack

Vanilla JS + Preact, bundled with Webpack 5. The popup renders inside a Shadow DOM so it never conflicts with the page's styles. Groq API with streaming so the explanation appears word by word.

---

Built because legal and medical documents shouldn't require a law degree or a doctor to understand.
