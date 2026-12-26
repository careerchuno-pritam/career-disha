// Daily job (Vercel Cron): anonymises old signed-in results, purges expired device results and stale consent links.
import { rpc, json } from './_lib.js';

export default async function handler(req, res) {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return json(res, 401, { error: 'unauthorised' });
  try { return json(res, 200, { accounts: await rpc('run_retention'), devices: await rpc('anon_purge') }); } catch (e) { console.error('retention', String(e.message).slice(0, 200)); return json(res, 500, { error: 'server_error' }); }
}
