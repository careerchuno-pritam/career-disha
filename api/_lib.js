// Server-side helpers. SUPABASE_SERVICE_ROLE_KEY exists ONLY here, as a Vercel environment variable.
import { createHash, randomBytes } from 'node:crypto';

export const SUPABASE_URL = process.env.SUPABASE_URL || 'https://nqohymvufwqkfznroskq.supabase.co';
export const PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_q3v9tU8SPdSUPivIzrO0IA_Ff8ArlYI';
export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');

const serviceKey = () => {
  const k = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!k) throw new Error('server_not_configured');
  return k;
};

export async function rpc(name, args) {
  const k = serviceKey();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { apikey: k, Authorization: `Bearer ${k}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`rpc_${name}_failed:${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

export async function select(path) {
  const k = serviceKey();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: k, Authorization: `Bearer ${k}` } });
  if (!res.ok) throw new Error('select_failed');
  return res.json();
}

/** Verifies the caller's own session token with Supabase Auth. Returns the user or null. */
export async function userFromRequest(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: PUBLISHABLE_KEY, Authorization: auth } });
  return res.ok ? res.json() : null;
}

export const json = (res, status, body) => { res.status(status).setHeader('Cache-Control', 'no-store').json(body); };

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}

export async function rest(method, path, body, prefer) {
  const k = serviceKey();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method, headers: { apikey: k, Authorization: `Bearer ${k}`, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`rest_failed:${res.status}`);
  return text ? JSON.parse(text) : null;
}
