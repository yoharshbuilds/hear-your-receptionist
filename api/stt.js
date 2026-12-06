import { cors } from './_lib.js';
import { stt, sarvamEnabled, limited, readJson } from './_sarvam.js';

// Transcribes one recorded caller turn with Sarvam Saaras (auto-detects language).
export default async function handler(req, res) {
  if (!cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!sarvamEnabled()) return res.status(503).json({ error: 'Sarvam is not configured' });
  if (limited(req, 40)) return res.status(429).json({ error: 'Too many requests' });
  const { audio, mime, language } = readJson(req);
  if (typeof audio !== 'string' || audio.length > 3_000_000) return res.status(400).json({ error: 'audio must be base64, under ~2MB' });
  try {
    const out = await stt({ audio: Buffer.from(audio, 'base64'), mime: String(mime || 'audio/webm'), language: /^[a-z]{2,3}-IN$/.test(language || '') ? language : undefined });
    res.status(200).json({ transcript: out.transcript || '', language: out.language_code || null });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
}
