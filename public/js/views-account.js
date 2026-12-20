// Account views: auth, onboarding, guardian consent, dashboard, profile, educator sharing.
import { t, currentLanguage, errorMessage, LANGS } from './i18n.js';
import { store, signUp, signIn, signInGoogle, resetPassword, setNewPassword, updateProfile, completeOnboarding, redeemSchoolCode,
  requestGuardianEmail, withdrawConsent, myAssessments, assessmentMatches, mySaved, myShares, grantShare, revokeShare, sharedResults,
  deleteAssessment, saveCareer, unsaveCareer, refreshSession } from './api.js';
import { h, raw, mount, $, $$, toast, ikigaiDiagram, DIM_COLOR } from './ui.js';
import { ENABLE_GOOGLE } from './config.js';
import { DIMS } from './engine.js';
import { dimLabels, dimLabel, careerTitle, categoryLabel, stageLabel, stageSelect, fmtDate, lastResult } from './views-common.js';

const go = (p) => { location.hash = `#/${p}`; };
const EDUCATOR_STAGE = { teacher: 'teacher', mentor: 'mentor', counsellor: 'counsellor' };
const showErr = (e) => { const el = $('#err'); if (el) { el.hidden = false; el.textContent = errorMessage(e); } else toast(errorMessage(e), 'error'); };
const busy = (btn, on) => { if (!btn) return; btn.disabled = on; };

const field = (id, label, type = 'text', extra = {}) => h`<div class="field"><label for="${id}">${label}</label>
  <input id="${id}" name="${id}" type="${type}" ${extra.req === false ? '' : raw('required')} ${extra.auto ? raw(`autocomplete="${extra.auto}"`) : ''} ${extra.min ? raw(`minlength="${extra.min}"`) : ''}>${extra.hint ? h`<span class="hint">${extra.hint}</span>` : ''}</div>`;

// ---------------------------------------------------------------- login / signup / reset
export async function login({ root }) {
  mount(root, h`<div class="view narrow section"><form class="card" id="f" novalidate><h1 style="font-size:1.6rem">${t('auth.login_title')}</h1>
    ${field('email', t('auth.email'), 'email', { auto: 'email' })}${field('password', t('auth.password'), 'password', { auto: 'current-password' })}
    <p class="err" id="err" role="alert" hidden></p>
    <button class="btn block" id="go">${t('nav.login')}</button>
    ${ENABLE_GOOGLE ? h`<button type="button" class="btn ghost block" id="g" style="margin-top:10px">${t('auth.google')}</button>` : ''}
    <p class="small" style="margin-top:14px"><a href="#/forgot">${t('auth.forgot')}</a> · <a href="#/signup">${t('auth.no_account')}</a></p></form></div>`);
  $('#f').onsubmit = async (e) => {
    e.preventDefault(); const b = $('#go'); busy(b, true);
    try { await signIn($('#email').value.trim(), $('#password').value); } catch (er) { showErr(er); busy(b, false); }
  };
  $('#g')?.addEventListener('click', () => signInGoogle().catch(showErr));
}

export async function signup({ root }) {
  let role = 'student';
  const draw = () => {
    const educator = role !== 'student';
    mount(root, h`<div class="view narrow section"><form class="card" id="f" novalidate><h1 style="font-size:1.6rem">${t('auth.signup_title')}</h1>
      <div class="field"><label for="role">${t('auth.role')}</label><select id="role">${['student', 'teacher', 'mentor', 'counsellor'].map((r) => h`<option value="${r}" ${r === role ? raw('selected') : ''}>${t(`role.${r}`)}</option>`)}</select></div>
      ${field('name', t('auth.name'), 'text', { auto: 'nickname', hint: t('auth.name_hint') })}
      ${field('email', t('auth.email'), 'email', { auto: 'email' })}
      ${field('password', t('auth.password'), 'password', { auto: 'new-password', min: 8, hint: t('auth.password_hint') })}
      ${educator ? '' : h`<div class="field"><label for="age">${t('auth.age_band')}</label><select id="age"><option value="under18">${t('auth.under18')}</option><option value="18plus">${t('auth.18plus')}</option></select>
        <span class="hint">${t('auth.age_hint')}</span></div>
        <div class="field"><label for="stage">${t('assess.stage_q')}</label>${stageSelect('stage', '', { onlyStudent: true })}</div>`}
      <p class="note small" id="minor-note" ${educator ? raw('hidden') : ''}>${t('auth.minor_note')}</p>
      <label class="check" style="margin:12px 0"><input type="checkbox" id="ack" required><span>${t('auth.ack')} <a href="#/privacy" target="_blank" rel="noopener">${t('legal.privacy_policy')}</a>, <a href="#/terms" target="_blank" rel="noopener">${t('legal.terms')}</a>, <a href="#/guardian-info" target="_blank" rel="noopener">${t('legal.guardian_info')}</a></span></label>
      <p class="err" id="err" role="alert" hidden></p><button class="btn block" id="go">${t('nav.signup')}</button>
      <p class="small" style="margin-top:14px"><a href="#/login">${t('auth.have_account')}</a></p></form></div>`);
    $('#role').onchange = (e) => { role = e.target.value; draw(); };
    $('#f').onsubmit = async (e) => {
      e.preventDefault();
      const err = $('#err'); err.hidden = true;
      const v = { name: $('#name').value.trim(), email: $('#email').value.trim(), password: $('#password').value };
      const stage = educator ? EDUCATOR_STAGE[role] : $('#stage').value;
      if (!v.name || !v.email || v.password.length < 8 || !stage) { err.hidden = false; err.textContent = t('auth.fill_all'); return; }
      if (!$('#ack').checked) { err.hidden = false; err.textContent = t('assess.need_ack'); return; }
      const b = $('#go'); busy(b, true);
      try {
        const res = await signUp({ email: v.email, password: v.password, display_name: v.name, age_band: educator ? '18plus' : $('#age').value, edu_stage: stage, language: currentLanguage(), role });
        try { localStorage.setItem('cd_accept', '1'); } catch { /* ignore */ }
        if (res.session) { await refreshSession(); go(store.profile?.consent_status === 'pending' ? 'consent' : 'dashboard'); }
        else mount(root, h`<div class="view narrow section"><div class="card center"><h1>${t('auth.check_email')}</h1><p>${t('auth.check_email_p', { email: v.email })}</p></div></div>`);
      } catch (er) { showErr(er); busy(b, false); }
    };
  };
  draw();
}

export async function forgot({ root }) {
  mount(root, h`<div class="view narrow section"><form class="card" id="f"><h1 style="font-size:1.5rem">${t('auth.forgot')}</h1>${field('email', t('auth.email'), 'email', { auto: 'email' })}
    <p class="err" id="err" hidden role="alert"></p><button class="btn block">${t('auth.send_link')}</button></form></div>`);
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    try { await resetPassword($('#email').value.trim()); } catch { /* never reveal whether an address exists */ }
    mount(root, h`<div class="view narrow section"><div class="card center"><p>${t('auth.reset_sent')}</p></div></div>`);
  };
}

export async function reset({ root }) {
  mount(root, h`<div class="view narrow section"><form class="card" id="f"><h1 style="font-size:1.5rem">${t('auth.new_password')}</h1>${field('p', t('auth.password'), 'password', { auto: 'new-password', min: 8 })}
    <p class="err" id="err" hidden role="alert"></p><button class="btn block">${t('common.save')}</button></form></div>`);
  $('#f').onsubmit = async (e) => { e.preventDefault(); try { await setNewPassword($('#p').value); toast(t('toast.password_changed'), 'ok'); go('dashboard'); } catch (er) { showErr(er); } };
}

// ---------------------------------------------------------------- onboarding (OAuth users, or profiles missing age band)
export async function onboarding({ root }) {
  const p = store.profile;
  if (p?.onboarded_at) return go(p.consent_status === 'pending' ? 'consent' : 'dashboard');
  mount(root, h`<div class="view narrow section"><form class="card" id="f"><h1 style="font-size:1.5rem">${t('onb.title')}</h1><p>${t('onb.sub')}</p>
    <div class="field"><label for="age">${t('auth.age_band')}</label><select id="age"><option value="under18">${t('auth.under18')}</option><option value="18plus">${t('auth.18plus')}</option></select></div>
    <div class="field"><label for="stage">${t('assess.stage_q')}</label>${stageSelect('stage', '')}</div>
    <p class="err" id="err" hidden role="alert"></p><button class="btn block">${t('common.continue')}</button></form></div>`);
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const stage = $('#stage').value; if (!stage) return showErr(new Error('x'));
    const role = EDUCATOR_STAGE[stage] ? stage : 'student';
    try { await completeOnboarding({ p_age_band: $('#age').value, p_edu_stage: stage, p_language: currentLanguage(), p_role: role }); go(store.profile?.consent_status === 'pending' ? 'consent' : 'dashboard'); } catch (er) { showErr(er); }
  };
}

// ---------------------------------------------------------------- guardian consent gate
export async function consent({ root }) {
  const p = store.profile;
  if (!p) return go('login');
  const status = p.consent_status;
  if (status === 'granted' || status === 'not_required') {
    return mount(root, h`<div class="view narrow section"><div class="card center"><h1 style="font-size:1.5rem">${status === 'granted' ? t('consent.granted') : t('consent.not_required')}</h1>
      <a class="btn" href="#/dashboard">${t('nav.dashboard')}</a></div></div>`);
  }
  mount(root, h`<div class="view narrow section"><div class="card"><h1 style="font-size:1.5rem">${t('consent.title')}</h1>
    <p>${t(`consent.status.${status}`)}</p><p>${t('consent.why')}</p>
    <div class="note warn small">${t('consent.testing')}</div>
    <h3>${t('consent.opt_school')}</h3><p class="small muted">${t('consent.opt_school_p')}</p>
    <div class="row"><input id="code" style="flex:1;min-width:160px" autocomplete="off" aria-label="${t('consent.code')}" placeholder="${t('consent.code')}"><button class="btn" id="redeem">${t('consent.redeem')}</button></div>
    <h3 style="margin-top:22px">${t('consent.opt_email')}</h3><p class="small muted">${t('consent.opt_email_p')}</p>
    <div class="row"><input id="gem" type="email" style="flex:1;min-width:200px" aria-label="${t('consent.guardian_email')}" placeholder="${t('consent.guardian_email')}"><button class="btn soft" id="send">${t('consent.send')}</button></div>
    <p class="err" id="err" role="alert" hidden></p><p class="small muted" id="ok" hidden></p></div></div>`);
  $('#redeem').onclick = async () => {
    try { await redeemSchoolCode($('#code').value.trim()); await refreshSession(); toast(t('consent.granted'), 'ok'); go('dashboard'); } catch (e) { showErr(e); }
  };
  $('#send').onclick = async () => {
    const em = $('#gem').value.trim(); if (!em) return;
    if (em.toLowerCase() === store.session.user.email.toLowerCase()) return showErr(new Error('x'));
    const b = $('#send'); busy(b, true);
    try { await requestGuardianEmail(em); $('#ok').hidden = false; $('#ok').textContent = t('consent.sent', { hours: store.settings.consent_link_hours || 72 }); $('#err').hidden = true; }
    catch (e) { showErr(e); }
    busy(b, false);
  };
}

// ---------------------------------------------------------------- dashboard
export async function dashboard({ root, rerender }) {
  const p = store.profile;
  if (!p) return go('onboarding');
  if (!p.onboarded_at) return go('onboarding');
  const [list, saved, shares] = await Promise.all([myAssessments().catch(() => []), mySaved().catch(() => []), p.role === 'student' ? myShares().catch(() => []) : []]);
  const savedCareers = saved.map((s) => store.careers.find((c) => c.id === s.career_id)).filter(Boolean);
  const pending = p.consent_status === 'pending' || p.consent_status === 'denied' || p.consent_status === 'withdrawn';
  mount(root, h`<div class="view wrap section">
    <h1 style="font-size:1.7rem">${t('dash.hello', { name: p.display_name || '' })}</h1>
    ${pending ? h`<div class="note warn" style="margin:12px 0">${t(`consent.status.${p.consent_status}`)} <a href="#/consent">${t('consent.open')}</a></div>` : ''}
    ${p.deletion_requested_at ? h`<div class="note bad" style="margin:12px 0">${t('dash.deletion_pending')}</div>` : ''}
    ${p.role === 'student' ? h`<div class="row" style="margin:12px 0"><a class="btn" href="#/assessment">${list.length ? t('results.retake') : t('home.cta')}</a></div>` : h`<div class="row"><a class="btn" href="#/shared">${t('nav.shared')}</a></div>`}
    ${p.role === 'student' ? h`<div class="grid g2">
      <div class="card"><h2 style="margin-top:0;font-size:1.2rem">${t('dash.history')}</h2>
        ${list.length ? h`<ul style="list-style:none;padding:0;display:grid;gap:10px">${list.map((a) => h`<li class="row between"><span>${fmtDate(a.completed_at)} · ${stageLabel(a.edu_stage)} · ${dimLabel(a.strongest)}</span>
          <span class="row"><button class="btn sm soft" data-view="${a.id}">${t('common.view')}</button><button class="btn sm ghost" data-del="${a.id}" aria-label="${t('common.delete')}">✕</button></span></li>`)}</ul>` : h`<p class="muted">${t('dash.no_history')}</p>`}</div>
      <div class="card"><h2 style="margin-top:0;font-size:1.2rem">${t('dash.saved')}</h2>
        ${savedCareers.length ? h`<ul style="list-style:none;padding:0;display:grid;gap:8px">${savedCareers.map((c) => h`<li class="row between"><a href="#/career/${c.slug}">${careerTitle(c)}</a><button class="btn sm ghost" data-unsave="${c.id}">✕</button></li>`)}</ul>` : h`<p class="muted">${t('dash.no_saved')}</p>`}</div>
    </div>
    <div class="card" style="margin-top:16px"><h2 style="margin-top:0;font-size:1.2rem">${t('share.title')}</h2><p class="small muted">${t('share.sub')}</p>
      <form class="row" id="sf"><input id="se" type="email" required style="flex:1;min-width:200px" placeholder="${t('share.email')}" aria-label="${t('share.email')}">
        <select id="sd" aria-label="${t('share.days')}">${[7, 30, 90].map((d) => h`<option value="${d}">${t('share.n_days', { n: d })}</option>`)}</select><button class="btn">${t('share.grant')}</button></form>
      <p class="err" id="err" role="alert" hidden></p>
      <ul style="list-style:none;padding:0;margin-top:12px;display:grid;gap:8px">${shares.map((s) => h`<li class="row between"><span>${s.name || '—'} (${t(`role.${s.role}`)}) · ${s.active ? t('share.until', { d: fmtDate(s.expires_at) }) : t('share.ended')}</span>
        ${s.active ? h`<button class="btn sm ghost" data-rev="${s.id}">${t('share.revoke')}</button>` : ''}</li>`)}</ul></div>` : ''}
  </div>`);
  $$('[data-view]', root).forEach((b) => { b.onclick = async () => {
    const a = list.find((x) => x.id === b.dataset.view); const m = await assessmentMatches(a.id);
    lastResult.set({ scores: { love: a.score_love, skills: a.score_skills, world: a.score_world, paid: a.score_paid }, strongest: a.strongest,
      matches: m.map((x) => x.detail), stage: a.edu_stage, saved: true }); go('results');
  }; });
  $$('[data-del]', root).forEach((b) => { b.onclick = async () => { if (!confirm(t('dash.confirm_delete'))) return; try { await deleteAssessment(b.dataset.del); lastResult.clear(); rerender(); } catch (e) { showErr(e); } }; });
  $$('[data-unsave]', root).forEach((b) => { b.onclick = async () => { try { await unsaveCareer(b.dataset.unsave); rerender(); } catch (e) { showErr(e); } }; });
  $$('[data-rev]', root).forEach((b) => { b.onclick = async () => { try { await revokeShare(b.dataset.rev); rerender(); } catch (e) { showErr(e); } }; });
  $('#sf')?.addEventListener('submit', async (e) => { e.preventDefault(); try { await grantShare($('#se').value.trim(), Number($('#sd').value)); rerender(); } catch (er) { showErr(er); } });
}

// ---------------------------------------------------------------- profile / settings
export async function profile({ root, rerender }) {
  const p = store.profile; if (!p) return go('onboarding');
  const stages = EDUCATOR_STAGE[p.edu_stage] ? [] : null;
  mount(root, h`<div class="view narrow section"><div class="card"><h1 style="font-size:1.5rem">${t('profile.title')}</h1>
    <form id="f"><div class="field"><label for="dn">${t('auth.name')}</label><input id="dn" value="${p.display_name || ''}" maxlength="60"></div>
      <div class="field"><label for="lg">${t('lang.choose')}</label><select id="lg">${LANGS.map((l) => h`<option value="${l.code}" ${l.code === p.language ? raw('selected') : ''}>${l.native} (${l.name})</option>`)}</select></div>
      ${stages === null ? h`<div class="field"><label for="stage">${t('assess.stage_q')}</label>${stageSelect('stage', p.edu_stage, { onlyStudent: true })}</div>` : ''}
      <button class="btn">${t('common.save')}</button></form>
    <p class="err" id="err" role="alert" hidden></p><hr style="margin:22px 0">
    <h3>${t('profile.privacy')}</h3><p class="small">${t(`consent.status.${p.consent_status}`)}</p>
    <div class="row"><button class="btn soft sm" id="dl">${t('profile.download')}</button>
      ${p.consent_status === 'granted' ? h`<button class="btn ghost sm" id="wd">${t('profile.withdraw')}</button>` : ''}
      <a class="btn danger sm" href="#/delete-data">${t('legal.delete_request')}</a></div></div></div>`);
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const patch = { display_name: $('#dn').value.trim(), language: $('#lg').value };
    if ($('#stage')) patch.edu_stage = $('#stage').value || p.edu_stage;
    try { await updateProfile(patch); toast(t('toast.saved'), 'ok'); if (patch.language !== currentLanguage()) { const { changeLanguage } = await import('./app.js'); await changeLanguage(patch.language); } else rerender(); } catch (er) { showErr(er); }
  };
  $('#wd')?.addEventListener('click', async () => { if (!confirm(t('profile.withdraw_confirm'))) return; try { await withdrawConsent(); rerender(); } catch (e) { showErr(e); } });
  $('#dl').onclick = async () => {
    const list = await myAssessments().catch(() => []); const saved = await mySaved().catch(() => []);
    const out = { exported_at: new Date().toISOString(), profile: p, assessments: list, saved_careers: saved };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
    a.download = 'career-disha-my-data.json'; a.click(); URL.revokeObjectURL(a.href);
  };
}

// ---------------------------------------------------------------- educator: results shared with me
export async function shared({ root }) {
  const list = await sharedResults().catch(() => []);
  mount(root, h`<div class="view wrap section"><h1 style="font-size:1.6rem">${t('nav.shared')}</h1><p class="muted">${t('shared.sub')}</p>
    ${list.length ? h`<div class="grid g2">${list.map((s) => h`<div class="card"><h3 style="margin-top:0">${s.student_name || '—'} · ${stageLabel(s.edu_stage)}</h3>
      <p class="small muted">${t('share.until', { d: fmtDate(s.expires_at) })}</p>
      ${s.assessment ? h`${ikigaiDiagram(s.assessment.scores, dimLabels())}<p><b>${t('results.matches')}:</b></p><ol class="small">${(s.assessment.matches || []).map((m) => h`<li>${m.title} — ${Math.round(m.score)}%</li>`)}</ol>` : h`<p class="muted">${t('shared.none_yet')}</p>`}</div>`)}</div>` : h`<p class="muted">${t('shared.empty')}</p>`}</div>`);
}
