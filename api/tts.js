import { cors } from './_lib.js';
import { tts, sarvamEnabled, limited, readJson } from './_sarvam.js';

const LANGS = new Set(['en-IN', 'hi-IN', 'bn-IN', 'gu-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'od-IN', 'pa-IN', 'ta-IN', 'te-IN']);

// Turns one receptionist line into speech with Sarvam Bulbul.
export default async function handler(req, res) {
  if (!cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!sarvamEnabled()) return res.status(503).json({ error: 'Sarvam is not configured' });
  if (limited(req, 60)) return res.status(429).json({ error: 'Too many requests' });
  const { text, language, speaker } = readJson(req);
  const t = String(text || '').trim();
  if (!t || t.length > 600) return res.status(400).json({ error: 'text must be 1–600 characters' });
  try {
    const out = await tts({
      text: t,
      language_code: LANGS.has(language) ? language : 'en-IN',
      model: process.env.SARVAM_TTS_MODEL || 'bulbul:v3',
      speaker: /^[a-z_]{2,40}$/.test(speaker || '') ? speaker : 'priya',
      pace: 1.05,
      output_audio_codec: 'mp3',
    });
    res.status(200).json({ audio: out.audios?.[0] || '', mime: 'audio/mpeg' });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
}
