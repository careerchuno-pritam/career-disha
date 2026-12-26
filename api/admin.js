// Admin API. The secret admin link carries a long random token that is compared with the ADMIN_TOKEN environment
// variable (set in Vercel only). The service role key is used here, on the server, and never reaches the browser.
// The admin sees aggregate analytics and configuration. There is no action that returns an individual's answers.
import { timingSafeEqual } from 'node:crypto';
import { rpc, rest, sha256, json, readBody } from './_lib.js';

const fails = new Map(); // best-effort per-instance throttle on wrong tokens
const DIMS = ['love_w', 'skills_w', 'world_w', 'paid_w'];

function tokenOk(given) {
  const want = process.env.ADMIN_TOKEN;
  if (!want || want.length < 24 || typeof given !== 'string') return false;
  return timingSafeEqual(Buffer.from(sha256(given)), Buffer.from(sha256(want)));
}
const uuid = (v) => /^[0-9a-f-]{36}$/i.test(String(v)) ? String(v) : (() => { throw new Error('bad_input'); })();
const code = (v) => /^[a-z]{2,3}$/.test(String(v)) ? String(v) : (() => { throw new Error('bad_input'); })();

const ACTIONS = {
  analytics: (a) => rpc('admin_analytics_svc', { p_from: a.from || null, p_to: a.to || null, p_stage: a.stage || null, p_role: a.role || null, p_lang: a.lang || null, p_career_category: a.category || null }),
  careers: () => rest('GET', 'careers?select=id,slug,title,category,love_w,skills_w,world_w,paid_w,active&order=title'),
  career_update: (a) => {
    const w = {}; for (const [k, f] of [['love', 'love_w'], ['skills', 'skills_w'], ['world', 'world_w'], ['paid', 'paid_w']]) { const n = Number(a[k]); if (!Number.isInteger(n) || n < 0 || n > 100) throw new Error('bad_input'); w[f] = n; }
    return rest('PATCH', `careers?id=eq.${uuid(a.id)}`, { ...w, weights_updated_at: new Date().toISOString() });
  },
  translations: (a) => rest('GET', `translations?lang=eq.${code(a.lang)}&select=namespace,key,value,review_status&limit=1000`),
  translation_set: (a) => {
    const value = String(a.value || '').slice(0, 2000); const key = String(a.key || '').slice(0, 120);
    if (!value || !/^[\w.\-]+$/.test(key)) throw new Error('bad_input');
    return rest('POST', 'translations?on_conflict=namespace,key,lang', { namespace: 'ui', key, lang: code(a.lang), value, review_status: 'draft', updated_at: new Date().toISOString() }, 'resolution=merge-duplicates');
  },
  language_status: (a) => { if (!['draft', 'reviewed'].includes(a.status)) throw new Error('bad_input'); return rest('PATCH', `languages?code=eq.${code(a.code)}`, { review_status: a.status }); },
  codes: () => rest('GET', 'school_codes?select=id,label,max_uses,uses,expires_at,revoked,created_at&order=created_at.desc&limit=200'),
  code_create: async (a) => ({ code: await rpc('svc_create_school_code', { p_label: String(a.label || '').slice(0, 80) || 'School', p_max_uses: Math.min(1000, Math.max(1, Number(a.max) || 100)), p_days: Math.min(365, Math.max(1, Number(a.days) || 90)) }) }),
  code_revoke: (a) => rest('PATCH', `school_codes?id=eq.${uuid(a.id)}`, { revoked: true }),
  audit: () => rest('GET', 'audit_logs?select=id,action,target_type,created_at&order=created_at.desc&limit=100'),
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  const f = fails.get(ip) || { n: 0, t: Date.now() };
  if (Date.now() - f.t > 600e3) { f.n = 0; f.t = Date.now(); }
  if (f.n >= 8) return json(res, 429, { error: 'too_many_attempts' });
  const body = await readBody(req);
  if (!tokenOk(body.token)) { f.n += 1; fails.set(ip, f); await new Promise((r) => setTimeout(r, 400)); return json(res, 401, { error: 'unauthorised' }); }
  const fn = ACTIONS[body.action];
  if (!fn) return json(res, 400, { error: 'unknown_action' });
  try { return json(res, 200, { data: await fn(body.args || {}) ?? null }); }
  catch (e) { const m = String(e.message || ''); console.error('admin api', body.action, m.slice(0, 200)); return json(res, m === 'bad_input' ? 400 : 500, { error: m === 'bad_input' ? 'bad_input' : 'server_error' }); }
}
