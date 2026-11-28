// /api/community: posts and comments for the Phyto community.
// Who can post: mentor/company accounts (account token from /api/accounts) and students (device member token from op=join).
// Badge, name and photo of mentor/company accounts always come from the accounts table (set by the admin).
// Admin (Bearer admin token): list all, hide/unhide, remove, ban/unban.
// GET ?avatar=<accountId>: the account photo as an image (kept out of the feed JSON to keep it small).
import crypto from 'node:crypto';
import { sql, verifyAdminToken } from './_lib.js';

const joinTries = new Map();

function readAcctToken(token) {
  try {
    const [body, sig] = String(token || '').split('.');
    const want = crypto.createHmac('sha256', process.env.ADMIN_TOKEN_SECRET + ':acct').update(body).digest('base64url');
    const a = Buffer.from(sig || ''), b = Buffer.from(want);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.exp > Date.now() ? p : null;
  } catch (e) { return null; }
}
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const adminOk = (req) => { const a = String(req.headers.authorization || ''); return a.startsWith('Bearer ') && verifyAdminToken(a.slice(7)); };

async function ensure() {
  await sql('CREATE TABLE IF NOT EXISTS community_members (id text PRIMARY KEY, name text NOT NULL, token_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now())');
  await sql('CREATE TABLE IF NOT EXISTS community_posts (id bigserial PRIMARY KEY, author_key text NOT NULL, author_name text NOT NULL, body text NOT NULL, hidden boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now())');
  await sql('CREATE TABLE IF NOT EXISTS community_comments (id bigserial PRIMARY KEY, post_id bigint NOT NULL, author_key text NOT NULL, author_name text NOT NULL, body text NOT NULL, hidden boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now())');
  await sql('CREATE TABLE IF NOT EXISTS community_bans (author_key text PRIMARY KEY, author_name text, created_at timestamptz NOT NULL DEFAULT now())');
}

// Resolve who is calling: { key, name, kind, verified } or null.
async function who(body) {
  if (body.acctToken) {
    const p = readAcctToken(body.acctToken);
    if (!p) return null;
    const r = await sql('SELECT id, name, role, verified FROM accounts WHERE id = $1', [p.id]);
    if (!r[0]) return null;
    return { key: 'a:' + r[0].id, name: r[0].name, kind: r[0].role, verified: !!r[0].verified };
  }
  if (body.memberToken && body.memberId) {
    const r = await sql('SELECT id, name, token_hash FROM community_members WHERE id = $1', [String(body.memberId)]);
    if (!r[0]) return null;
    const a = Buffer.from(r[0].token_hash), b = Buffer.from(sha(body.memberToken));
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    return { key: 's:' + r[0].id, name: r[0].name, kind: 'student', verified: false };
  }
  return null;
}

// Attach live author info (role, verified, avatar) for account authors.
async function decorate(rows) {
  const ids = [...new Set(rows.filter((r) => r.author_key.startsWith('a:')).map((r) => r.author_key.slice(2)))];
  const info = {};
  if (ids.length) {
    const acc = await sql("SELECT id, name, role, verified, (photo IS NOT NULL AND photo <> '') AS has_photo FROM accounts WHERE id IN (" + ids.map((_, i) => '$' + (i + 1)).join(',') + ')', ids);
    acc.forEach((a) => { info[a.id] = a; });
  }
  return rows.map((r) => {
    const a = r.author_key.startsWith('a:') ? info[r.author_key.slice(2)] : null;
    return {
      id: r.id, authorKey: r.author_key,
      name: a ? a.name : r.author_name,
      kind: a ? a.role : 'student',
      verified: a ? !!a.verified : false,
      avatar: a && a.has_photo ? a.id : '',
      body: r.body, hidden: !!r.hidden, createdAt: r.created_at, postId: r.post_id
    };
  });
}

export default async function handler(req, res) {
  if (!process.env.DATABASE_URL || !process.env.ADMIN_TOKEN_SECRET) return res.status(503).json({ ok: false });
  if (req.method === 'GET') {
    try {
      const id = String((req.query && req.query.avatar) || '');
      const r = id ? await sql('SELECT photo FROM accounts WHERE id = $1', [id]) : [];
      const m = r[0] && /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(r[0].photo || '');
      if (!m) return res.status(404).end();
      res.setHeader('Content-Type', m[1]);
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.status(200).send(Buffer.from(m[2], 'base64'));
    } catch (e) { return res.status(502).end(); }
  }
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  const op = String(body.op || '');
  try {
    await ensure();
    const isAdmin = adminOk(req);

    if (op === 'feed') {
      const posts = await sql('SELECT * FROM community_posts' + (isAdmin ? '' : ' WHERE hidden = false') + ' ORDER BY id DESC LIMIT 40');
      const ids = posts.map((p) => p.id);
      const comments = ids.length ? await sql('SELECT * FROM community_comments WHERE post_id IN (' + ids.map((_, i) => '$' + (i + 1)).join(',') + ')' + (isAdmin ? '' : ' AND hidden = false') + ' ORDER BY id ASC LIMIT 600', ids) : [];
      const dp = await decorate(posts), dc = await decorate(comments);
      const me = await who(body);
      const banned = me ? (await sql('SELECT 1 FROM community_bans WHERE author_key = $1', [me.key])).length > 0 : false;
      return res.status(200).json({
        ok: true,
        me: me ? { key: me.key, name: me.name, kind: me.kind, verified: me.verified, banned } : null,
        posts: dp.map((p) => Object.assign(p, { comments: dc.filter((c) => String(c.postId) === String(p.id)) }))
      });
    }

    if (op === 'join') {
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
      const rec = joinTries.get(ip) || { n: 0, t: Date.now() };
      if (Date.now() - rec.t > 600000) { rec.n = 0; rec.t = Date.now(); }
      rec.n++; joinTries.set(ip, rec);
      if (joinTries.size > 500) joinTries.clear();
      if (rec.n > 5) return res.status(429).json({ ok: false });
      const name = clean(body.name, 40);
      if (name.length < 2) return res.status(400).json({ ok: false, error: 'name' });
      const id = crypto.randomBytes(8).toString('hex');
      const token = crypto.randomBytes(24).toString('base64url');
      await sql('INSERT INTO community_members (id, name, token_hash) VALUES ($1, $2, $3)', [id, name, sha(token)]);
      return res.status(200).json({ ok: true, memberId: id, memberToken: token, name });
    }

    if (op === 'post' || op === 'comment' || op === 'delete-own') {
      const me = await who(body);
      if (!me) return res.status(401).json({ ok: false });
      if ((await sql('SELECT 1 FROM community_bans WHERE author_key = $1', [me.key])).length) return res.status(403).json({ ok: false, error: 'banned' });
      if (op === 'post') {
        const text = clean(body.body, 1000);
        if (text.length < 2) return res.status(400).json({ ok: false });
        const last = await sql("SELECT 1 FROM community_posts WHERE author_key = $1 AND created_at > now() - interval '20 seconds'", [me.key]);
        if (last.length) return res.status(429).json({ ok: false });
        const r = await sql('INSERT INTO community_posts (author_key, author_name, body) VALUES ($1, $2, $3) RETURNING id', [me.key, me.name, text]);
        return res.status(200).json({ ok: true, id: r[0].id });
      }
      if (op === 'comment') {
        const text = clean(body.body, 500);
        const pid = Number(body.postId);
        if (text.length < 1 || !Number.isInteger(pid)) return res.status(400).json({ ok: false });
        const p = await sql('SELECT 1 FROM community_posts WHERE id = $1 AND hidden = false', [pid]);
        if (!p.length) return res.status(404).json({ ok: false });
        const last = await sql("SELECT 1 FROM community_comments WHERE author_key = $1 AND created_at > now() - interval '8 seconds'", [me.key]);
        if (last.length) return res.status(429).json({ ok: false });
        await sql('INSERT INTO community_comments (post_id, author_key, author_name, body) VALUES ($1, $2, $3, $4)', [pid, me.key, me.name, text]);
        return res.status(200).json({ ok: true });
      }
      const tbl = body.kind === 'comment' ? 'community_comments' : 'community_posts';
      const id = Number(body.id);
      if (!Number.isInteger(id)) return res.status(400).json({ ok: false });
      if (tbl === 'community_posts') await sql('DELETE FROM community_comments WHERE post_id = $1 AND EXISTS (SELECT 1 FROM community_posts WHERE id = $1 AND author_key = $2)', [id, me.key]);
      await sql('DELETE FROM ' + tbl + ' WHERE id = $1 AND author_key = $2', [id, me.key]);
      return res.status(200).json({ ok: true });
    }

    // Everything below is admin only.
    if (!isAdmin) return res.status(401).json({ ok: false });
    const tbl = body.kind === 'comment' ? 'community_comments' : 'community_posts';
    if (op === 'hide') {
      await sql('UPDATE ' + tbl + ' SET hidden = $1 WHERE id = $2', [!!body.hidden, Number(body.id)]);
      return res.status(200).json({ ok: true });
    }
    if (op === 'remove') {
      if (tbl === 'community_posts') await sql('DELETE FROM community_comments WHERE post_id = $1', [Number(body.id)]);
      await sql('DELETE FROM ' + tbl + ' WHERE id = $1', [Number(body.id)]);
      return res.status(200).json({ ok: true });
    }
    if (op === 'ban') {
      const key = clean(body.authorKey, 40);
      if (!/^[as]:[A-Za-z0-9_-]+$/.test(key)) return res.status(400).json({ ok: false });
      if (body.banned === false) await sql('DELETE FROM community_bans WHERE author_key = $1', [key]);
      else await sql('INSERT INTO community_bans (author_key, author_name) VALUES ($1, $2) ON CONFLICT (author_key) DO NOTHING', [key, clean(body.name, 60)]);
      return res.status(200).json({ ok: true });
    }
    if (op === 'bans') {
      return res.status(200).json({ ok: true, bans: await sql('SELECT author_key, author_name, created_at FROM community_bans ORDER BY created_at DESC LIMIT 200') });
    }
    return res.status(400).json({ ok: false });
  } catch (e) {
    return res.status(502).json({ ok: false });
  }
}
