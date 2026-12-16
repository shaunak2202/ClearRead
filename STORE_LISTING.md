# Chrome Web Store listing: ClearRead

Paste these into the developer dashboard. Upload `clearread-extension.zip`.

## Store listing tab

**Name:** ClearRead

**Summary (132 chars max):**
Highlight confusing legal, medical, or financial text on any page and get a plain-English explanation with a risk level.

**Category:** Tools (or Education)

**Language:** English

**Description:**
Terms of service, medical forms, insurance policies, SEC filings, visa documents. They all seem written to be hard to read.

Highlight the confusing part and ClearRead explains it in plain English right on the page. No copy-pasting, no new tabs.

What you get for each highlight:
• A plain-English explanation
• A risk level (low, medium, high) with the reason
• Definitions for the jargon inside your selection
• A heads-up if the text requires you to do something
• Follow-up questions about the explanation

ClearRead recognizes the kind of document you are reading (legal, medical, financial, insurance, regulatory, tax, privacy, academic, immigration, software terms) and adjusts the explanation to fit. A liability waiver gets explained differently than a drug interaction warning.

You choose the reading level (simplified, standard, detailed) and the length.

Free: 40 interactions per month. Sign in with Google, no API key needed.

Privacy: highlighted text is sent to our backend only to generate the explanation and is not stored on our servers. We do not track the sites you visit. Your recent lookups stay in your browser.

ClearRead gives general explanations. It is not legal, medical, or financial advice.

## Privacy tab

**Single purpose:**
ClearRead explains text the user highlights on a web page in plain English.

**Permission justifications**

- **storage:** Saves the user's settings (reading level, response length, on/off), sign-in state, and a local 30-day list of recent lookups.
- **identity:** Signs the user in with Google so the backend can enforce the free monthly usage limit per account.
- **clipboardWrite:** Lets the user copy an explanation with the copy button in the panel.
- **Host permission (all URLs):** Users can highlight confusing text on any website (contracts, medical portals, government forms, PDFs), so the content script that detects a selection and shows the explanation panel must be able to run on any page. It only reads the selected text and its surrounding paragraph at the moment the user makes a selection.

**Remote code:** No, the extension does not use remote code.

**Data usage disclosures (check these):**
- Personally identifiable information: yes (Google account ID and email, for sign-in)
- Authentication information: yes (Google OAuth token)
- Website content: yes (the text the user highlights and nearby context, sent to generate the explanation)
- Web history: no. Everything else: no.

Certify all three statements (no selling data, no unrelated use, no creditworthiness use).

**Privacy policy URL:** https://shaunak2202.github.io/clearread-privacy/

## Assets you still need to make

- At least one screenshot, 1280x800 or 640x400
- Small promo tile, 440x280
- Store icon 128x128 (use `icons/icon128.png`)
