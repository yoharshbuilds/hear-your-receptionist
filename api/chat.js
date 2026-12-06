import { cors } from './_lib.js';
import { chat, sarvamEnabled, limited, readJson } from './_sarvam.js';

// Runs one receptionist turn on Sarvam's chat model. Returns the model's JSON reply.
export default async function handler(req, res) {
  if (!cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!sarvamEnabled()) return res.status(503).json({ error: 'Sarvam is not configured' });
  if (limited(req)) return res.status(429).json({ error: 'Too many requests, slow down' });
  const { messages } = readJson(req);
  if (!Array.isArray(messages) || messages.length > 40) return res.status(400).json({ error: 'messages must be an array (max 40)' });
  const clean = messages
    .filter(m => ['system', 'user', 'assistant'].includes(m?.role) && typeof m.content === 'string')
    .map(m => ({ role: m.role, content: m.content.slice(0, m.role === 'system' ? 8000 : 1500) }));
  try {
    const out = await chat({
      model: process.env.SARVAM_CHAT_MODEL || 'sarvam-105b-conversations',
      messages: clean,
      temperature: 0.3,
      max_tokens: 700,
      response_format: { type: 'json_object' },
    });
    res.status(200).json({ content: out.choices?.[0]?.message?.content || '' });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
}
