# ClearRead

A Chrome extension that explains confusing text where you find it. Highlight a clause in a contract, a lab report or a tax form, click the button that appears, and a popup gives you a plain-English version, a risk level (low, medium or high), definitions for the jargon, and a note if you need to do something. You can ask follow-up questions in the same popup.

## Install from source

```bash
git clone https://github.com/shaunak2202/ClearRead.git
cd ClearRead
cp src/background/config.example.js src/background/config.js
npm install
npm run build
```

Open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and pick the `ClearRead` folder. Then click the toolbar icon, sign in with Google, highlight something and click the ClearRead button.

You don't need an API key. The extension talks to a hosted backend that holds it. The free tier is 40 requests a month, counting explanations and follow-up questions.

## How a highlight becomes an explanation

1. `src/content/classifier.js` works out what kind of document the page is. It checks the hostname and URL first (sec.gov is financial, for example) and falls back to scoring the first 1,200 characters against a keyword list. There are ten types: legal, medical, financial, insurance, regulatory, software terms, tax, privacy, academic and immigration. Anything else is treated as general.
2. When you click the button, the selection and some surrounding text go to the backend with your Google token. Nothing is sent before that.
3. The backend (`backend/`, Vercel edge functions) checks the token, adds one to your monthly count in Supabase, and calls Llama 3.3 70B on Groq with a prompt for that document type. If the model call fails, the request is refunded.
4. The answer streams back into the popup, which is a Preact app inside a Shadow DOM so the page's CSS can't affect it.

The usage counter is a single SQL function (`backend/supabase/schema.sql`), so two requests at once can't both take the last free slot.

## Privacy

The backend does not store highlighted text. The last 30 days of lookups are kept in `chrome.storage.local` on your machine. The full policy is [here](https://shaunak2202.github.io/clearread-privacy/).

## Running your own backend

Deploy `backend/` to Vercel with the variables in `backend/.env.example`, run `backend/supabase/schema.sql` in Supabase, and set `BACKEND_URL` in `config.js`. You also need your own Google OAuth client: its ID goes in `manifest.json` and in `backend/api/_shared.js`, next to the allowed extension IDs. If the backend is on a new domain, add it to `connect-src` in the manifest.

## Limits

- Explanations come from a language model and can be wrong. This is not legal, medical or financial advice.
- Keyword detection is English only.
- There are no automated tests yet.
