// Shared helpers for the WhatsApp relay. Secrets come from environment variables only.
const SID = process.env.TWILIO_ACCOUNT_SID;
const TOKEN = process.env.TWILIO_AUTH_TOKEN;
export const FROM = (process.env.TWILIO_WHATSAPP_FROM || '').replace(/^whatsapp:/, '');
export const JOIN_CODE = process.env.TWILIO_SANDBOX_JOIN_CODE || '';
const ALLOWED = (process.env.ALLOWED_ORIGINS || 'https://yoharshbuilds.github.io').split(',').map(s => s.trim());

export const enabled = () => Boolean(SID && TOKEN && FROM);

export function cors(req, res) {
  const origin = req.headers.origin || '';
  const ok = !origin || ALLOWED.includes(origin) || /\.vercel\.app$/.test(new URL(origin).hostname) || /^http:\/\/localhost(:\d+)?$/.test(origin);
  if (origin && ok) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.status(204).end(); return false; }
  if (!ok) { res.status(403).json({ error: 'Origin not allowed' }); return false; }
  return true;
}

// E.164: + then 8–15 digits.
export function e164(raw) {
  const d = String(raw || '').replace(/[^\d+]/g, '');
  return /^\+\d{8,15}$/.test(d) ? d : null;
}

async function twilio(path, { method = 'GET', form } = {}) {
  const url = `https://api.twilio.com/2010-04-01/Accounts/${SID}${path}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${SID}:${TOKEN}`).toString('base64'),
      ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    },
    body: form ? new URLSearchParams(form) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.message || `Twilio ${res.status}`), { status: res.status, code: json.code });
  return json;
}

export const sendWhatsApp = (to, body) =>
  twilio('/Messages.json', { method: 'POST', form: { From: `whatsapp:${FROM}`, To: `whatsapp:${to}`, Body: body } });

export async function inbound(from, sinceMs) {
  const day = new Date(sinceMs - 864e5).toISOString().slice(0, 10);
  const q = new URLSearchParams({ From: `whatsapp:${from}`, To: `whatsapp:${FROM}`, 'DateSent>': day, PageSize: '30' });
  const json = await twilio('/Messages.json?' + q);
  return (json.messages || [])
    .map(m => ({ sid: m.sid, body: m.body, at: Date.parse(m.date_created) }))
    .filter(m => m.at >= sinceMs)
    .sort((a, b) => a.at - b.at);
}
