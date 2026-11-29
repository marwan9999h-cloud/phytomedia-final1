// POST /api/notify-signup: sends a minimal Telegram notice when a regular user signs up.
// Payload sent to Telegram: first name, university, time. (bot token rotated) No email, phone or password.
// Env (Vercel only, never in code): TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID. Inert if either is missing.
const recent = new Map();

function clean(s, n) {
  return String(s || '').replace(/[\u0000-\u001f<>&]/g, ' ').trim().slice(0, n);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const { TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID } = process.env;
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) return res.status(200).json({ ok: false });
  // Simple per-instance throttle so nobody can flood the bot: 1 notice per 20s per caller.
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  const now = Date.now();
  if (recent.get(ip) && now - recent.get(ip) < 20000) return res.status(429).json({ ok: false });
  recent.set(ip, now);
  if (recent.size > 500) recent.clear();
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const first = clean(String((body && body.name) || '').split(/\s+/)[0], 30);
  const univ = clean(body && body.university, 60);
  if (!first) return res.status(400).json({ ok: false });
  const time = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo' });
  const text = 'New signup\nName: ' + first + '\nUniversity: ' + (univ || '-') + '\nTime: ' + time;
  try {
    const r = await fetch('https://api.telegram.org/bot' + TELEGRAM_BOT_TOKEN + '/sendMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text })
    });
    return res.status(200).json({ ok: r.ok });
  } catch (e) {
    return res.status(200).json({ ok: false });
  }
}
