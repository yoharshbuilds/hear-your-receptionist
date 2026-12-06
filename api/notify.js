import { cors, enabled, e164, sendWhatsApp } from './_lib.js';

// Sends one WhatsApp message. Twilio's sandbox only delivers to numbers that have
// joined it themselves, so this can't be used to message strangers.
export default async function handler(req, res) {
  if (!cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!enabled()) return res.status(503).json({ error: 'WhatsApp is not configured' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const to = e164(body.to);
  const text = String(body.text || '').trim();
  if (!to) return res.status(400).json({ error: 'Phone must be in +countrycode format' });
  if (!text || text.length > 700) return res.status(400).json({ error: 'Message must be 1–700 characters' });
  try {
    const m = await sendWhatsApp(to, text);
    res.status(200).json({ sid: m.sid, status: m.status });
  } catch (e) {
    // 63015/63016 etc: number hasn't joined the sandbox or the 24h window closed.
    res.status(e.status === 400 ? 409 : 502).json({ error: e.message, code: e.code });
  }
}
