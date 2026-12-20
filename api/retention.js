// Daily job (Vercel Cron): anonymises results older than the retention period and expires stale consent links.
import { rpc, json } from './_lib.js';

export default async function handler(req, res) {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return json(res, 401, { error: 'unauthorised' });
  try { return json(res, 200, await rpc('run_retention')); } catch (e) { console.error('retention', String(e.message).slice(0, 200)); return json(res, 500, { error: 'server_error' }); }
}
