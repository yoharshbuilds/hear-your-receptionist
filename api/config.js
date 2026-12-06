import { cors, enabled, FROM, JOIN_CODE } from './_lib.js';

// Tells the page whether live WhatsApp is switched on, and how to join the sandbox.
export default function handler(req, res) {
  if (!cors(req, res)) return;
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ enabled: enabled(), whatsappNumber: enabled() ? FROM : null, joinCode: enabled() ? JOIN_CODE : null });
}
