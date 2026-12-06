// Server-side Sarvam client. The key lives only in the SARVAM_API_KEY env var.
const BASE = 'https://api.sarvam.ai';
export const sarvamEnabled = () => Boolean(process.env.SARVAM_API_KEY);

async function call(path, init) {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, ...(init.headers || {}) },
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
  if (!res.ok) throw Object.assign(new Error(json?.error?.message || json?.message || `Sarvam ${res.status}`), { status: res.status });
  return json;
}

export const chat = body => call('/v1/chat/completions', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
export const tts = body => call('/text-to-speech', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
export function stt({ audio, mime, language }) {
  const fd = new FormData();
  const ext = /wav/.test(mime) ? 'wav' : /mp4|m4a/.test(mime) ? 'm4a' : /ogg/.test(mime) ? 'ogg' : 'webm';
  fd.append('file', new Blob([audio], { type: mime.split(';')[0] }), `speech.${ext}`);
  fd.append('model', 'saaras:v4');
  fd.append('mode', 'transcribe');
  if (language) fd.append('language_code', language);
  return call('/speech-to-text', { method: 'POST', body: fd });
}

// Best-effort per-instance rate limit so a public demo can't burn the key.
const hits = new Map();
export function limited(req, perMinute = 40) {
  const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim();
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 60e3);
  arr.push(now); hits.set(ip, arr);
  return arr.length > perMinute;
}
export const readJson = req => typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
