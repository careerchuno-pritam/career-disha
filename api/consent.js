// Guardian e-mail consent. The one-time token is created and hashed here, so a student can never approve their own consent.
//   POST {action:'request', guardian_email}   (signed-in student; bearer token)  -> e-mails a private link to the guardian
//   POST {action:'info',    token}            (guardian, no login)               -> {student_name, status, expires_at}
//   POST {action:'decide',  token, decision}  (guardian, no login)               -> decision 'granted' | 'denied'
import nodemailer from 'nodemailer';
import { rpc, select, sha256, newToken, userFromRequest, json, readBody } from './_lib.js';

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

async function sendMail(to, link, studentName, hours) {
  if (!process.env.SMTP_URL || !process.env.MAIL_FROM) throw new Error('mail_not_configured');
  const tx = nodemailer.createTransport(process.env.SMTP_URL);
  const name = studentName || 'a student';
  await tx.sendMail({
    from: process.env.MAIL_FROM, to, subject: 'Career Disha: guardian consent request',
    text: `Hello,\n\n${name} would like to use Career Disha, a career-exploration tool run with MBLM School, and has named you as their parent or guardian.\n\n`
      + `Because the student is under 18, we need your decision before their results are saved. Please read the privacy information and choose here (the link works once and expires in ${hours} hours):\n\n${link}\n\n`
      + `If you do not know this student, you can ignore this email; nothing will be saved.\n`,
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' });
  const body = await readBody(req);
  try {
    if (body.action === 'request') {
      const user = await userFromRequest(req);
      if (!user) return json(res, 401, { error: 'not_authenticated' });
      const email = String(body.guardian_email || '').trim();
      if (!EMAIL_RE.test(email)) return json(res, 400, { error: 'invalid_email' });
      if (email.toLowerCase() === String(user.email || '').toLowerCase()) return json(res, 400, { error: 'invalid_email' });
      const [profile] = await select(`profiles?id=eq.${user.id}&select=age_band,consent_status,display_name,deletion_requested_at`);
      if (!profile || profile.age_band !== 'under18') return json(res, 400, { error: 'not_required' });
      if (profile.consent_status === 'granted') return json(res, 400, { error: 'already_granted' });
      if (profile.deletion_requested_at) return json(res, 400, { error: 'deletion_pending' });
      const since = new Date(Date.now() - 3600e3).toISOString();
      const recent = await select(`guardian_consents?student_id=eq.${user.id}&requested_at=gte.${since}&select=id`);
      if (recent.length >= 3) return json(res, 429, { error: 'too_many_requests' });
      const token = newToken();
      await rpc('create_consent_request', { p_student: user.id, p_email: email, p_token_hash: sha256(token) });
      const base = (process.env.SITE_URL || `https://${req.headers.host}`).replace(/\/$/, '');
      await sendMail(email, `${base}/guardian.html?t=${token}`, profile.display_name, 72);
      return json(res, 200, { ok: true });
    }
    if (body.action === 'info' || body.action === 'decide') {
      const token = String(body.token || '');
      if (token.length < 20 || token.length > 100) return json(res, 400, { error: 'invalid_token' });
      const hash = sha256(token);
      if (body.action === 'info') {
        const info = await rpc('consent_request_info', { p_token_hash: hash });
        return info ? json(res, 200, info) : json(res, 404, { error: 'not_found' });
      }
      if (!['granted', 'denied'].includes(body.decision)) return json(res, 400, { error: 'invalid_decision' });
      const out = await rpc('decide_consent', { p_token_hash: hash, p_decision: body.decision });
      return json(res, 200, { ok: true, decision: out });
    }
    return json(res, 400, { error: 'unknown_action' });
  } catch (e) {
    console.error('consent api', String(e.message || e).slice(0, 300));
    const m = String(e.message || '');
    return json(res, m.includes('not_configured') ? 503 : 500, { error: m.includes('not_configured') ? 'not_configured' : 'server_error' });
  }
}
