// Public views: home, assessment, results, career library, legal pages, deletion request.
import { t, tc, currentLanguage, errorMessage, nf } from './i18n.js';
import { store, saveAssessment, beginAssessment, acceptPrivacy, saveCareer, unsaveCareer, mySaved, myAssessments, assessmentMatches, requestDeletion, myDeletionRequests, logGuestTest } from './api.js';
import { h, raw, mount, $, $$, toast, ikigaiDiagram, countUp, DIM_COLOR } from './ui.js';
import { DIMS, computeResults, bandForStage } from './engine.js';
import { GRIEVANCE_EMAIL } from './config.js';
import { dimLabels, dimLabel, careerTitle, careerSummary, categoryLabel, stageLabel, questionText, optionLabel, draft, lastResult, roadmapView, disclaimer, stageSelect, fmtDate } from './views-common.js';

const go = (p) => { location.hash = `#/${p}`; };
const dimChip = (d) => h`<span class="chip ${d}">${dimLabel(d)}</span>`;

// ---------------------------------------------------------------- home
export async function home({ root }) {
  mount(root, h`<div class="view wrap">
    <section class="hero">
      <div>
        <span class="kicker">✦ ${t('home.kicker')}</span>
        <h1>${raw(t('home.title_html'))}</h1>
        <p class="lead">${t('home.lead')}</p>
        <div class="row" style="margin-top:18px"><a class="btn" href="#/assessment">${t('home.cta')}</a><a class="btn ghost" href="#/careers">${t('home.cta2')}</a></div>
        <p class="small muted" style="margin-top:12px">${t('home.time_note', { n: store.questions.length })}</p>
      </div>
      <div>${ikigaiDiagram({ love: 78, skills: 64, world: 52, paid: 70 }, dimLabels())}<p class="small muted center">${t('home.sample')}</p></div>
    </section>
    <section class="section"><h2 class="center">${t('home.how_title')}</h2>
      <div class="grid g2" style="margin-top:18px">${DIMS.map((d) => h`<div class="card"><span class="chip ${d}">${dimLabel(d)}</span><p style="margin:10px 0 0">${t(`home.dim.${d}`)}</p></div>`)}</div></section>
    <section class="section"><div class="grid g3">
      <div class="card"><h3>${t('home.f1.t')}</h3><p>${t('home.f1.p')}</p></div>
      <div class="card"><h3>${t('home.f2.t')}</h3><p>${t('home.f2.p')}</p></div>
      <div class="card"><h3>${t('home.f3.t')}</h3><p>${t('home.f3.p')}</p></div>
    </div></section>
    <section class="section">${disclaimer()}</section>
  </div>`);
}

// ---------------------------------------------------------------- assessment
function noticeBlock() {
  return h`<div class="note"><p style="margin:0 0 8px">${t('privacy.notice')}</p>
    <p class="small" style="margin:0"><a href="#/privacy" target="_blank" rel="noopener">${t('legal.privacy_policy')}</a> · <a href="#/terms" target="_blank" rel="noopener">${t('legal.terms')}</a> ·
    <a href="#/guardian-info" target="_blank" rel="noopener">${t('legal.guardian_info')}</a> · <a href="#/delete-data" target="_blank" rel="noopener">${t('legal.delete_request')}</a></p></div>`;
}

export async function assessment(ctx) {
  const { root } = ctx;
  const qs = store.questions;
  let d = draft.get();
  d.answers = d.answers || {};
  d.stage = d.stage || store.profile?.edu_stage || '';
  d.i = Number.isInteger(d.i) ? d.i : -1; // -1 = intro
  const save = () => draft.set(d);

  const intro = () => {
    mount(root, h`<div class="view narrow section"><div class="card">
      <h1 style="font-size:1.6rem">${t('assess.title')}</h1><p>${t('assess.intro', { n: qs.length })}</p>
      <div class="field"><label for="stage">${t('assess.stage_q')}</label>${stageSelect('stage', d.stage)}<span class="hint">${t('assess.stage_hint')}</span></div>
      ${noticeBlock()}
      <label class="check" style="margin:14px 0"><input type="checkbox" id="ack" ${d.ack ? raw('checked') : ''}><span>${t('assess.ack')}</span></label>
      ${!store.session ? h`<p class="small muted">${t('assess.guest_note')}</p>` : ''}
      <button class="btn block" id="start">${d.i >= 0 ? t('assess.resume') : t('assess.start')}</button>
      <p class="err" id="err" role="alert" hidden></p></div></div>`);
    $('#start').onclick = () => {
      const stage = $('#stage').value; const ack = $('#ack').checked;
      const err = $('#err');
      if (!stage || !ack) { err.hidden = false; err.textContent = t(!stage ? 'assess.need_stage' : 'assess.need_ack'); return; }
      d.stage = stage; d.ack = true; if (d.i < 0) d.i = 0; save(); question();
    };
  };

  const question = () => {
    const q = qs[d.i];
    const cur = d.answers[q.id];
    mount(root, h`<div class="view narrow section">
      <div class="row between small muted" style="margin-bottom:8px"><span>${t('assess.progress', { i: d.i + 1, n: qs.length })}</span><span>${stageLabel(d.stage)}</span></div>
      <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${qs.length}" aria-valuenow="${d.i}"><i style="width:${(d.i / qs.length) * 100}%"></i></div>
      <div class="card qcard" style="margin-top:16px" role="radiogroup" aria-labelledby="qt">
        <div class="qdim" style="color:${DIM_COLOR[q.dimension]}">${dimLabel(q.dimension)}</div>
        <h2 id="qt" style="font-size:1.25rem;margin:6px 0 0">${questionText(q)}</h2>
        <div class="opts">${q.options.map((o) => h`<button class="opt" role="radio" aria-checked="${cur === o.value}" data-v="${o.value}"><span class="dot"></span><span>${optionLabel(q, o)}</span></button>`)}</div>
        <div class="row between" style="margin-top:18px"><button class="btn ghost" id="back">${t('common.back')}</button>
          <button class="btn" id="next" ${cur ? '' : raw('disabled')}>${d.i === qs.length - 1 ? t('assess.finish') : t('common.next')}</button></div>
        <p class="err" id="err" role="alert" hidden></p></div></div>`);
    $$('.opt', root).forEach((b) => { b.onclick = () => {
      d.answers[q.id] = Number(b.dataset.v); save();
      $$('.opt', root).forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      $('#next').disabled = false;
    }; });
    $('#back').onclick = () => { if (d.i === 0) { d.i = -1; save(); intro(); } else { d.i -= 1; save(); question(); } };
    $('#next').onclick = async () => { if (d.i < qs.length - 1) { d.i += 1; save(); question(); } else await finish(); };
  };

  const finish = async () => {
    const btn = $('#next'); btn.disabled = true; btn.textContent = t('common.loading');
    const language = currentLanguage();
    let result; let saved = false; let note = '';
    try {
      if (store.session) {
        const p = store.profile;
        if (p && (!p.privacy_accepted_at || p.privacy_notice_version !== store.settings.privacy_notice_version)) await acceptPrivacy();
        result = await saveAssessment(d.answers, language);
        saved = true;
      }
    } catch (e) {
      // Signed in but not allowed to save yet (e.g. guardian consent pending): keep the result on-device.
      note = String(e?.message || '').includes('guardian_consent_required') ? 'consent' : 'error';
      if (note === 'error') { $('#err').hidden = false; $('#err').textContent = errorMessage(e); btn.disabled = false; btn.textContent = t('assess.finish'); return; }
    }
    if (!result) {
      result = computeResults(qs, store.careers, d.answers);
      if (!store.session) logGuestTest?.();
    }
    lastResult.set({ ...result, stage: d.stage, saved, note, at: Date.now() });
    draft.clear();
    go('results');
  };

  if (d.i < 0) intro(); else if (d.i >= qs.length) { d.i = qs.length - 1; question(); } else question();
}

// ---------------------------------------------------------------- results
export async function results(ctx) {
  const { root } = ctx;
  let r = lastResult.get();
  if (!r && store.session) {
    const list = await myAssessments().catch(() => []);
    if (list[0]) {
      const a = list[0];
      const m = await assessmentMatches(a.id);
      r = { scores: { love: a.score_love, skills: a.score_skills, world: a.score_world, paid: a.score_paid }, strongest: a.strongest,
        developing: DIMS.filter((x) => a[`score_${x}`] < 60), matches: m.map((x) => x.detail), stage: a.edu_stage, saved: true, assessment_id: a.id };
    }
  }
  if (!r) { go('assessment'); return; }
  const stage = r.stage || store.profile?.edu_stage || 'class_11';
  const saved = new Set(store.session ? (await mySaved().catch(() => [])).map((x) => x.career_id) : []);
  const sc = r.scores;
  const spread = Math.max(...DIMS.map((d) => sc[d])) - Math.min(...DIMS.map((d) => sc[d]));
  const strongest = r.strongest || DIMS.reduce((a, b) => (sc[b] > sc[a] ? b : a));
  const developing = r.developing || DIMS.filter((d) => sc[d] < 60);

  mount(root, h`<div class="view wrap section">
    <div class="row between"><div><h1 style="font-size:1.7rem;margin:0">${t('results.title')}</h1><p class="muted" style="margin:4px 0 0">${stageLabel(stage)}</p></div>
      <div class="row"><a class="btn ghost sm" href="#/assessment" id="retake">${t('results.retake')}</a><button class="btn soft sm" id="print">${t('results.print')}</button></div></div>
    ${!store.session ? h`<div class="note warn" style="margin-top:14px">${t('results.guest_banner')} <a href="#/signup">${t('nav.signup')}</a></div>` : ''}
    ${store.session && !r.saved ? h`<div class="note warn" style="margin-top:14px">${t(r.note === 'consent' ? 'results.not_saved_consent' : 'results.not_saved')} ${r.note === 'consent' ? h`<a href="#/consent">${t('consent.open')}</a>` : ''}</div>` : ''}
    <div class="grid g2" style="margin-top:18px;align-items:center">
      <div class="card center">${ikigaiDiagram(sc, dimLabels())}<p class="small muted">${t('results.diagram_note')}</p></div>
      <div class="card"><h2 style="margin-top:0">${t('results.scores')}</h2>
        <div class="scorebars">${DIMS.map((d) => h`<div class="sb"><span>${dimLabel(d)}</span><b>${Math.round(sc[d])}%</b><div class="track"><i data-w="${sc[d]}" style="background:${DIM_COLOR[d]}"></i></div></div>`)}</div>
        <p style="margin:16px 0 6px"><b>${t('results.strongest')}:</b> ${dimChip(strongest)}</p>
        <p style="margin:0"><b>${t('results.developing')}:</b> ${developing.length ? developing.map(dimChip) : t('results.none_developing')}</p>
        ${spread < 8 ? h`<div class="note warn" style="margin-top:12px">${t('results.low_signal')}</div>` : ''}</div>
    </div>
    <h2 style="margin-top:30px">${t('results.matches')}</h2><p class="muted">${t('results.matches_sub')}</p>
    <div class="grid" id="matches">${r.matches.map((m) => matchCard(m, stage, saved.has(m.career_id)))}</div>
    <div style="margin-top:22px">${disclaimer()}</div>
  </div>`);

  requestAnimationFrame(() => $$('.track i', root).forEach((i) => { i.style.width = `${i.dataset.w}%`; }));
  $$('.pct b', root).forEach((b) => countUp(b, Number(b.dataset.to)));
  $('#print').onclick = () => window.print();
  $$('[data-save]', root).forEach((b) => { b.onclick = async () => {
    if (!store.session) { go('signup'); return; }
    const id = b.dataset.save; const on = b.getAttribute('aria-pressed') === 'true';
    try { on ? await unsaveCareer(id) : await saveCareer(id); b.setAttribute('aria-pressed', String(!on)); b.textContent = t(on ? 'career.save' : 'career.saved'); }
    catch (e) { toast(errorMessage(e), 'error'); }
  }; });
}

function matchCard(m, stage, isSaved) {
  const c = store.careers.find((x) => x.id === m.career_id) || { slug: m.slug, title: m.title, id: m.career_id };
  return h`<article class="card match" id="m-${m.slug}">
    <div class="top"><div class="pct" style="--p:${m.score}" aria-label="${t('results.match_pct')}: ${Math.round(m.score)}%"><b data-to="${Math.round(m.score)}">0</b></div>
      <div style="flex:1"><div class="row between"><h3 style="margin:0">${m.rank}. ${careerTitle(c)}</h3><span class="chip">${categoryLabel(m.category)}</span></div>
        <p class="small muted" style="margin:4px 0 0">${t('results.match_pct')} · ${careerSummary(c)}</p></div></div>
    <div><b>${t('results.why')}</b>
      <ul class="small" style="margin:6px 0 0;padding-inline-start:18px">
        ${m.aligned.length ? m.aligned.map((d) => h`<li>${t('results.why_aligned', { dim: dimLabel(d) })}</li>`) : h`<li>${t('results.why_general')}</li>`}
        ${m.develop.map((d) => h`<li>${t('results.why_develop', { dim: dimLabel(d) })}</li>`)}</ul></div>
    <details><summary><b>${t('results.roadmap')}</b> <span class="muted small">(${stageLabel(stage)})</span></summary><div style="margin-top:10px">${roadmapView(m, stage)}</div></details>
    <div class="row"><a class="btn sm ghost" href="#/career/${m.slug}">${t('career.details')}</a>
      <button class="btn sm soft" data-save="${m.career_id}" aria-pressed="${isSaved}">${t(isSaved ? 'career.saved' : 'career.save')}</button></div>
  </article>`;
}

// ---------------------------------------------------------------- careers
export async function careers({ root, query }) {
  let cat = query.get('c') || ''; let q = '';
  const cats = [...new Set(store.careers.map((c) => c.category))].sort();
  const draw = () => {
    const list = store.careers.filter((c) => (!cat || c.category === cat) && (!q || `${careerTitle(c)} ${careerSummary(c)}`.toLowerCase().includes(q.toLowerCase())));
    $('#list').innerHTML = (list.length ? list.map((c) => h`<a class="card" href="#/career/${c.slug}" style="text-decoration:none;color:inherit">
      <span class="chip">${categoryLabel(c.category)}</span><h3 style="margin:8px 0 4px">${careerTitle(c)}</h3><p class="small muted" style="margin:0">${careerSummary(c)}</p></a>`) : h`<p class="muted">${t('careers.none')}</p>`).join('');
    $('#count').textContent = t('careers.count', { n: list.length });
  };
  mount(root, h`<div class="view wrap section"><h1 style="font-size:1.7rem">${t('careers.title')}</h1><p class="muted">${t('careers.sub')}</p>
    <div class="filters" style="margin:16px 0"><div class="field" style="margin:0"><label for="s">${t('common.search')}</label><input id="s" type="search" autocomplete="off"></div>
      <div class="field" style="margin:0"><label for="c">${t('careers.category')}</label><select id="c"><option value="">${t('common.all')}</option>${cats.map((c) => h`<option value="${c}" ${c === cat ? raw('selected') : ''}>${categoryLabel(c)}</option>`)}</select></div></div>
    <p class="small muted" id="count"></p><div class="grid g3" id="list"></div></div>`);
  $('#s').oninput = (e) => { q = e.target.value; draw(); };
  $('#c').onchange = (e) => { cat = e.target.value; draw(); };
  draw();
}

export async function careerDetail({ root, params }) {
  const c = store.careers.find((x) => x.slug === params[0]);
  if (!c) return notFound({ root });
  let stage = store.profile?.edu_stage || 'class_11';
  const w = { love: c.love_w, skills: c.skills_w, world: c.world_w, paid: c.paid_w };
  const isSaved = store.session ? (await mySaved().catch(() => [])).some((x) => x.career_id === c.id) : false;
  const drawRoadmap = () => { $('#rm').innerHTML = roadmapView(c, stage).toString(); };
  const list = (a) => (Array.isArray(a) ? a : []);
  mount(root, h`<div class="view wrap section"><a href="#/careers" class="small">← ${t('nav.careers')}</a>
    <h1 style="font-size:1.8rem;margin:8px 0">${careerTitle(c)}</h1><span class="chip">${categoryLabel(c.category)}</span>
    <p style="margin-top:12px">${careerSummary(c)}</p>
    <div class="grid g2">
      <div class="card"><h3 style="margin-top:0">${t('career.values')}</h3><p class="small muted">${t('career.values_note')}</p>
        <div class="scorebars">${DIMS.map((d) => h`<div class="sb"><span>${dimLabel(d)}</span><b>${w[d]}</b><div class="track"><i style="width:${w[d]}%;background:${DIM_COLOR[d]}"></i></div></div>`)}</div></div>
      <div class="card"><h3 style="margin-top:0">${t('career.facts')}</h3>
        ${list(c.skills).length ? h`<p><b>${t('career.skills')}:</b> ${list(c.skills).join(', ')}</p>` : ''}
        ${c.education_path ? h`<p><b>${t('career.education')}:</b> ${c.education_path}</p>` : ''}
        ${list(c.exams).length ? h`<p><b>${t('career.exams')}:</b> ${list(c.exams).join(', ')}</p>` : ''}
        ${c.salary_min_lpa ? h`<p><b>${t('career.salary')}:</b> ₹${nf(c.salary_min_lpa)}–${nf(c.salary_max_lpa)} ${t('career.lpa')} <span class="muted small">(${t('career.salary_note')})</span></p>` : ''}</div></div>
    <div class="card" style="margin-top:16px"><div class="row between"><h3 style="margin:0">${t('results.roadmap')}</h3>
      <div class="field" style="margin:0"><label for="st" class="sr">${t('assess.stage_q')}</label>${stageSelect('st', stage)}</div></div><div id="rm" style="margin-top:12px"></div></div>
    <div class="row" style="margin-top:16px"><button class="btn soft" id="sv" aria-pressed="${isSaved}">${t(isSaved ? 'career.saved' : 'career.save')}</button><a class="btn" href="#/assessment">${t('home.cta')}</a></div>
    <div style="margin-top:20px">${disclaimer()}</div></div>`);
  drawRoadmap();
  $('#st').onchange = (e) => { stage = e.target.value || stage; drawRoadmap(); };
  $('#sv').onclick = async (e) => {
    if (!store.session) return go('login');
    const on = e.target.getAttribute('aria-pressed') === 'true';
    try { on ? await unsaveCareer(c.id) : await saveCareer(c.id); e.target.setAttribute('aria-pressed', String(!on)); e.target.textContent = t(on ? 'career.save' : 'career.saved'); }
    catch (er) { toast(errorMessage(er), 'error'); }
  };
}

// ---------------------------------------------------------------- legal + deletion
export const legal = (kind) => async ({ root }) => {
  const base = `legal.${kind}`;
  const sections = [];
  for (let i = 1; i < 30; i += 1) { const hk = t(`${base}.s${i}.h`); if (hk === `${base}.s${i}.h`) break; sections.push(i); }
  mount(root, h`<div class="view narrow section"><h1 style="font-size:1.7rem">${t(`${base}.title`)}</h1>
    <div class="note warn">${t('legal.draft_banner')}</div>
    ${sections.map((i) => h`<h2 style="font-size:1.15rem;margin-top:22px">${t(`${base}.s${i}.h`)}</h2><p>${t(`${base}.s${i}.p`)}</p>`)}
    ${GRIEVANCE_EMAIL ? h`<p><b>${t('legal.contact')}:</b> ${GRIEVANCE_EMAIL}</p>` : h`<p class="muted">${t('legal.contact_pending')}</p>`}</div>`);
};

export async function deleteData({ root }) {
  const reqs = store.session ? await myDeletionRequests().catch(() => []) : [];
  mount(root, h`<div class="view narrow section"><div class="card"><h1 style="font-size:1.6rem">${t('legal.delete_request')}</h1><p>${t('delete.intro', { days: store.settings.deletion_grace_days || 30 })}</p>
    ${store.session ? h`<div class="field"><label for="why">${t('delete.reason')}</label><textarea id="why" rows="3" maxlength="500"></textarea></div>
      <button class="btn danger" id="go">${t('delete.submit')}</button><p class="err" id="err" hidden role="alert"></p>
      ${reqs.length ? h`<h3>${t('delete.yours')}</h3><ul>${reqs.map((r) => h`<li>${fmtDate(r.requested_at)} · ${t(`delete.status.${r.status}`)} · ${t('delete.due')} ${fmtDate(r.due_by)}</li>`)}</ul>` : ''}`
      : h`<p>${t('delete.signin')}</p><a class="btn" href="#/login">${t('nav.login')}</a>`}
    ${GRIEVANCE_EMAIL ? h`<p class="small muted">${t('legal.contact')}: ${GRIEVANCE_EMAIL}</p>` : ''}</div></div>`);
  $('#go')?.addEventListener('click', async () => {
    if (!confirm(t('delete.confirm'))) return;
    try { await requestDeletion($('#why').value); toast(t('delete.done'), 'ok'); deleteData({ root }); } catch (e) { $('#err').hidden = false; $('#err').textContent = errorMessage(e); }
  });
}

export async function notFound({ root }) {
  mount(root, h`<div class="view narrow section center"><h1>404</h1><p>${t('err.notfound')}</p><a class="btn" href="#/">${t('nav.home')}</a></div>`);
}
export const noAccess = () => h`<div class="view narrow section center"><h1>${t('err.noaccess_title')}</h1><p>${t('err.not_allowed')}</p><a class="btn" href="#/">${t('nav.home')}</a></div>`;
