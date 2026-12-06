import { cors } from './_lib.js';
import { sarvamEnabled } from './_sarvam.js';

export default function handler(req, res) {
  if (!cors(req, res)) return;
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ sarvam: sarvamEnabled() });
}
