import { cors, enabled, e164, inbound } from './_lib.js';

// Returns WhatsApp messages this number sent to the sandbox since a timestamp,
// so the page can show replies (C, R, STOP…) in real time.
export default async function handler(req, res) {
  if (!cors(req, res)) return;
  if (!enabled()) return res.status(503).json({ error: 'WhatsApp is not configured' });
  const from = e164(req.query.from);
  const since = Number(req.query.since) || Date.now() - 10 * 60e3;
  if (!from) return res.status(400).json({ error: 'from must be in +countrycode format' });
  res.setHeader('Cache-Control', 'no-store');
  try {
    res.status(200).json({ messages: await inbound(from, Math.max(since, Date.now() - 60 * 60e3)) });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
}
