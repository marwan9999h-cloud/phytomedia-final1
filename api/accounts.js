// POST /api/accounts: mentor and company accounts, created by the admin only.
//   op=login            { email, password }                      -> { ok, token, user, mustChange }
//   op=change-password  { token, oldPassword, newPassword }      -> { ok }
//   op=list             (admin token)                            -> { ok, accounts }
//   op=create           (admin token) { role, name, email }      -> { ok, account, tempPassword }  (shown once)
//   op=reset            (admin token) { id }                     -> { ok, tempPassword }           (shown once)
//   op=me               { token }                                -> { ok, user }  (name, photo, verified as set by the admin)
//   op=update           (admin token) { id, name?, photo?, removePhoto?, verified? } -> { ok }
//   op=remove           (admin token) { id }                     -> { ok }
// Passwords are stored only as salted scrypt hashes. Needs DATABASE_URL and ADMIN_TOKEN_SECRET.
import crypto from 'node:crypto';
import { sql, verifyAdminToken } from './_lib.js';

const attempts = new Map();

function b64(s) { return Buffer.from(s).toString('base64url'); }
function sign(payload) {
  const body = b64(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', process.env.ADMIN_TOKEN_SECRET + ':acct').update(body).digest('base64url');
  return body + '.' + sig;
}
function readToken(token) {
  try {
    const [body, sig] = String(token || '').split('.');
    const want = crypto.createHmac('sha256', process.env.ADMIN_TOKEN_SECRET + ':acct').update(body).digest('base64url');
    const a = Buffer.from(sig || ''), b = Buffer.from(want);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.exp > Date.now() ? p : null;
  } catch (e) { return null; }
}
function hashPw(pw) {
  const salt = crypto.randomBytes(16);
  return salt.toString('hex') + ':' + crypto.scryptSync(pw, salt, 64).toString('hex');
}
function checkPw(pw, stored) {
  try {
    const [salt, hash] = String(stored).split(':');
    const h = crypto.scryptSync(pw, Buffer.from(salt, 'hex'), 64);
    const w = Buffer.from(hash, 'hex');
    return h.length === w.length && crypto.timingSafeEqual(h, w);
  } catch (e) { return false; }
}
const DUMMY = hashPw('x');
function tempPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 12; i++) out += chars[crypto.randomInt(chars.length)];
  return out;
}
function adminOk(req) {
  const a = String(req.headers.authorization || '');
  return a.startsWith('Bearer ') && verifyAdminToken(a.slice(7));
}
async function ensure() {
  await sql('CREATE TABLE IF NOT EXISTS accounts (id text PRIMARY KEY, email text UNIQUE NOT NULL, role text NOT NULL, name text NOT NULL, pass_hash text NOT NULL, must_change boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now())');
  await sql('ALTER TABLE accounts ADD COLUMN IF NOT EXISTS photo text');
  await sql('ALTER TABLE accounts ADD COLUMN IF NOT EXISTS verified boolean NOT NULL DEFAULT false');
}
function okPhoto(p) { return typeof p === 'string' && p.length <= 120000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(p); }
const pub = (r) => ({ id: r.id, email: r.email, role: r.role, name: r.name, photo: r.photo || '', verified: !!r.verified, mustChange: !!r.must_change, createdAt: r.created_at });

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  if (!process.env.DATABASE_URL || !process.env.ADMIN_TOKEN_SECRET) return res.status(503).json({ ok: false });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  const op = String(body.op || '');
  try {
    await ensure();
    if (op === 'login') {
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
      const rec = attempts.get(ip) || { n: 0, t: Date.now() };
      if (Date.now() - rec.t > 600000) { rec.n = 0; rec.t = Date.now(); }
      if (rec.n >= 8) return res.status(429).json({ ok: false });
      const email = String(body.email || '').trim().toLowerCase();
      const rows = await sql('SELECT * FROM accounts WHERE email = $1', [email]);
      const row = rows[0];
      const good = checkPw(String(body.password || ''), row ? row.pass_hash : DUMMY) && !!row;
      if (!good) { rec.n++; attempts.set(ip, rec); if (attempts.size > 500) attempts.clear(); return res.status(401).json({ ok: false }); }
      attempts.delete(ip);
      const token = sign({ id: row.id, role: row.role, exp: Date.now() + 8 * 3600 * 1000 });
      return res.status(200).json({ ok: true, token, user: pub(row), mustChange: !!row.must_change });
    }
    if (op === 'change-password') {
      const p = readToken(body.token);
      const np = String(body.newPassword || '');
      if (!p || np.length < 10 || np.length > 100) return res.status(400).json({ ok: false });
      const rows = await sql('SELECT * FROM accounts WHERE id = $1', [p.id]);
      if (!rows[0] || !checkPw(String(body.oldPassword || ''), rows[0].pass_hash)) return res.status(401).json({ ok: false });
      await sql('UPDATE accounts SET pass_hash = $1, must_change = false WHERE id = $2', [hashPw(np), p.id]);
      return res.status(200).json({ ok: true });
    }
    if (op === 'me') {
      const p = readToken(body.token);
      if (!p) return res.status(401).json({ ok: false });
      const rows = await sql('SELECT * FROM accounts WHERE id = $1', [p.id]);
      if (!rows[0]) return res.status(401).json({ ok: false });
      return res.status(200).json({ ok: true, user: pub(rows[0]) });
    }
    if (!adminOk(req)) return res.status(401).json({ ok: false });
    if (op === 'list') {
      const rows = await sql('SELECT id, email, role, name, photo, verified, must_change, created_at FROM accounts ORDER BY created_at DESC LIMIT 500');
      return res.status(200).json({ ok: true, accounts: rows.map(pub) });
    }
    if (op === 'create') {
      const role = body.role === 'company' ? 'company' : body.role === 'mentor' ? 'mentor' : null;
      const name = String(body.name || '').trim().slice(0, 80);
      const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
      if (!role || !name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ ok: false, error: 'invalid' });
      if (email === String(process.env.ADMIN_EMAIL || '').trim().toLowerCase()) return res.status(400).json({ ok: false, error: 'reserved' });
      const exists = await sql('SELECT 1 FROM accounts WHERE email = $1', [email]);
      if (exists.length) return res.status(409).json({ ok: false, error: 'exists' });
      const photo = body.photo ? String(body.photo) : '';
      if (photo && !okPhoto(photo)) return res.status(400).json({ ok: false, error: 'photo' });
      const pw = tempPassword();
      const id = (role === 'mentor' ? 'mentor-' : 'company-') + crypto.randomBytes(6).toString('hex');
      await sql('INSERT INTO accounts (id, email, role, name, pass_hash, photo, verified) VALUES ($1, $2, $3, $4, $5, $6, $7)', [id, email, role, name, hashPw(pw), photo, !!body.verified]);
      return res.status(200).json({ ok: true, account: { id, email, role, name }, tempPassword: pw });
    }
    if (op === 'update') {
      const id = String(body.id || '');
      const rows = await sql('SELECT * FROM accounts WHERE id = $1', [id]);
      if (!rows[0]) return res.status(404).json({ ok: false });
      const cur = rows[0];
      const name = body.name != null ? String(body.name).trim().slice(0, 80) : cur.name;
      if (!name) return res.status(400).json({ ok: false });
      let photo = cur.photo || '';
      if (body.removePhoto) photo = '';
      if (body.photo) { if (!okPhoto(String(body.photo))) return res.status(400).json({ ok: false, error: 'photo' }); photo = String(body.photo); }
      const verified = body.verified != null ? !!body.verified : !!cur.verified;
      await sql('UPDATE accounts SET name = $1, photo = $2, verified = $3 WHERE id = $4', [name, photo, verified, id]);
      return res.status(200).json({ ok: true });
    }
    if (op === 'reset') {
      const pw = tempPassword();
      const r = await sql('UPDATE accounts SET pass_hash = $1, must_change = true WHERE id = $2 RETURNING id', [hashPw(pw), String(body.id || '')]);
      if (!r.length) return res.status(404).json({ ok: false });
      return res.status(200).json({ ok: true, tempPassword: pw });
    }
    if (op === 'remove') {
      await sql('DELETE FROM accounts WHERE id = $1', [String(body.id || '')]);
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ ok: false });
  } catch (e) {
    return res.status(502).json({ ok: false });
  }
}
