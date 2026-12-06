# Hear Your Receptionist (unofficial Broccoli demo)

Three pages, all static. No build step and no API keys.

| Page | What it is |
|---|---|
| `/` | Paste a home-service company's website, then call its AI receptionist in your browser |
| `/report/` | UK & Dubai customer analysis, with sources |
| `/weather/` | Weather-triggered Outbound prototype |

## How the receptionist works
1. The website is read through the free [r.jina.ai](https://r.jina.ai) reader, which returns any page as text.
2. Rules in `receptionist.js` pull out the name, phone, trades, services, service area, hours, plans and proof points.
3. A scripted receptionist runs in the browser. It speaks using the Web Speech API and listens through the mic in Chrome, Edge or Safari, or you can type.

The sample businesses in `samples.js` are fictional.

## Run locally
`python3 -m http.server 8000`, then open http://localhost:8000

Unofficial. Not affiliated with Broccoli.

## Live WhatsApp updates (optional)
`/api` holds a small WhatsApp relay for Vercel. It sends the booking texts to the visitor's real WhatsApp through the Twilio sandbox and reads their replies back into the page. To switch it on:

1. Create a Twilio account and open Messaging → Try it out → Send a WhatsApp message to get the sandbox number and join code.
2. Deploy this repo to Vercel and set these environment variables: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM` (e.g. `+14155238886`), `TWILIO_SANDBOX_JOIN_CODE`, and optionally `ALLOWED_ORIGINS`.
3. Use the Vercel URL, or point `config.js` → `window.API_BASE` at it from GitHub Pages.

Without the relay the page runs in page-only mode.

## Ava live receptionist (`/live/`, powered by Sarvam AI)
A newer page where the receptionist runs on Sarvam AI: its chat model handles the conversation, Bulbul provides the voice, and Saaras transcribes the caller. Callers can speak English, Hindi or other Indian languages and Ava replies in the same language. The booking card and texts update as the call goes.

- **Run it with Sarvam:** create a `.env` file containing `SARVAM_API_KEY=...` (git ignores it), run `node server.mjs`, then open http://localhost:8787/live/
- **Without a key** (including on GitHub Pages) it falls back to a scripted English receptionist using the browser's voice.
- **For a shareable link with Sarvam on:** deploy to Vercel and set `SARVAM_API_KEY` there.
- **Optional overrides:** `SARVAM_CHAT_MODEL` (default `sarvam-105b-conversations`) and `SARVAM_TTS_MODEL` (default `bulbul:v3`).
