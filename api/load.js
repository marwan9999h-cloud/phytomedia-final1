// GET /api/load: the public catalog (mentors and jobs) shared by all visitors.
// Never returns student, booking or account data. Inert ({}) until DATABASE_URL is set.
// Private mentor fields (bank details, earnings) are removed from the public response.
// Only a valid admin token (Authorization: Bearer ...) receives the full records.
import { sql, ensureTable, verifyAdminToken } from './_lib.js';

const PRIVATE_MENTOR_FIELDS = ['bank_iban', 'bank_holder', 'bank_name', 'earnings', 'instapay_phone', 'idProof', 'syndicateCard', 'email', 'phone'];

function publicMentor(m) {
  if (!m || typeof m !== 'object') return m;
  const c = { ...m };
  for (const k of PRIVATE_MENTOR_FIELDS) delete c[k];
  return c;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({});
  if (!process.env.DATABASE_URL) return res.status(200).json({});
  try {
    await ensureTable();
    const rows = await sql("SELECT value FROM kv WHERE key = 'catalog'");
    const v = (rows[0] && rows[0].value) || {};
    const auth = String(req.headers.authorization || '');
    const isAdmin = auth.startsWith('Bearer ') && verifyAdminToken(auth.slice(7));
    return res.status(200).json({
      mentors: Array.isArray(v.mentors) ? (isAdmin ? v.mentors : v.mentors.map(publicMentor)) : undefined,
      jobs: Array.isArray(v.jobs) ? v.jobs : undefined
    });
  } catch (e) {
    return res.status(200).json({});
  }
}
