// Admin console. Analytics are aggregate-only: the database returns counts for groups of at least `min_group_size`
// people and hides the rest, so nothing here can reveal an individual.
import { t, errorMessage, LANGS, nf } from './i18n.js';
import { store, analytics, adminCareers, updateCareerWeights, adminTranslations, upsertTranslation, setLanguageStatus,
  createSchoolCode, listSchoolCodes, revokeSchoolCode, listDeletionRequests, executeDeletion, listAudit, sb } from './api.js';
import { h, raw, mount, $, $$, toast, barChart, donutChart, lineChart, PALETTE, DIM_COLOR, countUp } from './ui.js';
import { DIMS } from './engine.js';
import { dimLabel, careerTitle, categoryLabel, stageLabel, fmtDate } from './views-common.js';

const TABS = ['analytics', 'careers', 'translations', 'codes', 'deletions', 'audit'];
const err = (e) => toast(errorMessage(e), 'error');

export async function admin({ root, query }) {
  let tab = TABS.includes(query.get('tab')) ? query.get('tab') : 'analytics';
  const draw = async () => {
    mount(root, h`<div class="view wrap section"><h1 style="font-size:1.6rem">${t('admin.title')}</h1>
      <div class="tabs" role="tablist">${TABS.map((x) => h`<button role="tab" aria-selected="${x === tab}" data-t="${x}">${t(`admin.tab.${x}`)}</button>`)}</div><div id="pane"><div class="loader"><div class="spin"></div></div></div></div>`);
    $$('[data-t]', root).forEach((b) => { b.onclick = () => { tab = b.dataset.t; draw(); }; });
    try { await PANES[tab]($('#pane')); } catch (e) { $('#pane').innerHTML = h`<div class="note bad">${errorMessage(e)}</div>`.toString(); }
  };
  await draw();
}

const slugTitle = (slug) => { const c = store.careers.find((x) => x.slug === slug); return c ? careerTitle(c) : slug; };
const block = (title, body, sub = '') => h`<div class="card"><h3 style="margin:0 0 4px;font-size:1.05rem">${title}</h3>${sub ? h`<p class="small muted" style="margin:0 0 10px">${sub}</p>` : ''}${body}</div>`;
const hiddenNote = (d) => (d && d.hidden ? h`<p class="small muted">${t('admin.hidden_groups', { n: d.hidden, k: store.settings.min_group_size })}</p>` : '');
const withLabels = (d, fn) => (d?.items || []).map((i) => ({ ...i, label: fn(i.label) }));

// ----------------------------------------------------------------- analytics
async function analyticsPane(pane) {
  const f = JSON.parse(sessionStorage.getItem('cd_af') || '{}');
  const stat = (n, label) => h`<div class="card"><div class="stat" data-to="${n ?? 0}">0</div><div class="small muted">${label}</div></div>`;
  const run = async () => {
    sessionStorage.setItem('cd_af', JSON.stringify(f));
    const a = await analytics(f);
    const o = a.overview; const c = a.careers; const e = a.education; const l = a.language; const ik = a.ikigai;
    const cats = [...new Set(store.careers.map((x) => x.category))].sort();
    $('#out').innerHTML = h`
      <p class="note small">${t('admin.privacy_note', { k: a.min_group_size })}</p>
      <div class="grid g3" style="margin:14px 0">${stat(o.total_users, t('admin.total_users'))}${stat(o.assessments_completed, t('admin.completed'))}
        ${stat(o.assessments_started, t('admin.started'))}${o.completion_rate != null ? stat(o.completion_rate, `${t('admin.completion_rate')} (%)`) : block(t('admin.completion_rate'), h`<p class="muted small">${t('admin.suppressed')}</p>`)}</div>
      <div class="grid g2">
        ${block(t('admin.monthly'), (o.monthly || []).length ? lineChart(o.monthly.map((m) => ({ label: m.month, n: m.n })), { hiddenLabel: t('admin.suppressed') }) : h`<p class="muted small">${t('admin.no_data')}</p>`)}
        ${block(t('admin.popular'), h`${barChart(withLabels(c.recommended, slugTitle))}${hiddenNote(c.recommended)}${!c.recommended.items.length ? h`<p class="muted small">${t('admin.no_data')}</p>` : ''}`, t('admin.popular_sub'))}
        ${block(t('admin.saved_careers'), h`${barChart(withLabels(c.saved, slugTitle))}${hiddenNote(c.saved)}${!c.saved.items.length ? h`<p class="muted small">${t('admin.no_data')}</p>` : ''}`)}
        ${block(t('admin.categories'), h`${donutChart(withLabels(c.interest_distribution, categoryLabel), { centre: t('admin.top_interest') })}${hiddenNote(c.interest_distribution)}${!c.interest_distribution.items.length ? h`<p class="muted small">${t('admin.no_data')}</p>` : ''}`)}
        ${block(t('admin.by_stage'), h`${barChart(withLabels(e.by_stage, stageLabel))}${hiddenNote(e.by_stage)}${!e.by_stage.items.length ? h`<p class="muted small">${t('admin.no_data')}</p>` : ''}`)}
        ${block(t('admin.school_college'), h`${donutChart(withLabels(e.school_vs_college, (x) => t(`admin.cat.${x}`)))}${hiddenNote(e.school_vs_college)}${!e.school_vs_college.items.length ? h`<p class="muted small">${t('admin.no_data')}</p>` : ''}`)}
        ${block(t('admin.by_language'), h`${barChart(withLabels(l.assessments_by_language, (x) => LANGS.find((y) => y.code === x)?.name || x))}${hiddenNote(l.assessments_by_language)}${!l.assessments_by_language.items.length ? h`<p class="muted small">${t('admin.no_data')}</p>` : ''}`)}
        ${block(t('admin.by_script'), h`${donutChart(withLabels(l.by_script_group, (x) => x))}${hiddenNote(l.by_script_group)}${!l.by_script_group.items.length ? h`<p class="muted small">${t('admin.no_data')}</p>` : ''}`)}
        ${block(t('admin.ikigai_avg'), ik.averages.suppressed ? h`<p class="muted small">${t('admin.suppressed')}</p>` : h`<div class="scorebars">${DIMS.map((d) => h`<div class="sb"><span>${dimLabel(d)}</span><b>${ik.averages[d]}%</b><div class="track"><i style="width:${ik.averages[d]}%;background:${DIM_COLOR[d]}"></i></div></div>`)}</div><p class="small muted">n = ${ik.averages.n}</p>`)}
        ${block(t('admin.strong_combos'), h`${barChart(withLabels(ik.strong_combinations, (x) => (x === 'none' ? t('admin.none') : x.split('+').map(dimLabel).join(' + '))))}${hiddenNote(ik.strong_combinations)}${!ik.strong_combinations.items.length ? h`<p class="muted small">${t('admin.no_data')}</p>` : ''}`)}
      </div>
      <div class="row" style="margin-top:16px"><button class="btn soft sm" id="csv">${t('admin.export_csv')}</button></div>`.toString();
    $$('.stat', $('#out')).forEach((s) => countUp(s, Number(s.dataset.to)));
    $('#csv').onclick = () => {
      const rows = [['section', 'label', 'count']];
      const add = (sec, d, fn = (x) => x) => (d?.items || []).forEach((i) => rows.push([sec, fn(i.label), i.n]));
      add('recommended_careers', c.recommended, slugTitle); add('saved_careers', c.saved, slugTitle); add('interest_categories', c.interest_distribution);
      add('stage', e.by_stage); add('language', l.assessments_by_language); add('strong_combinations', ik.strong_combinations);
      const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
      const el = document.createElement('a'); el.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); el.download = 'career-disha-aggregate.csv'; el.click(); URL.revokeObjectURL(el.href);
    };
  };
  pane.innerHTML = h`<form class="filters card" id="af" style="margin-bottom:16px">
    <div class="field" style="margin:0"><label for="f1">${t('admin.from')}</label><input id="f1" type="date" value="${f.from || ''}"></div>
    <div class="field" style="margin:0"><label for="f2">${t('admin.to')}</label><input id="f2" type="date" value="${f.to || ''}"></div>
    <div class="field" style="margin:0"><label for="f3">${t('assess.stage_q')}</label><select id="f3"><option value="">${t('common.all')}</option>${store.stages.map((s) => h`<option value="${s.code}" ${f.stage === s.code ? raw('selected') : ''}>${stageLabel(s.code)}</option>`)}</select></div>
    <div class="field" style="margin:0"><label for="f4">${t('auth.role')}</label><select id="f4"><option value="">${t('common.all')}</option>${['student', 'teacher', 'mentor', 'counsellor'].map((r) => h`<option value="${r}" ${f.role === r ? raw('selected') : ''}>${t(`role.${r}`)}</option>`)}</select></div>
    <div class="field" style="margin:0"><label for="f5">${t('lang.choose')}</label><select id="f5"><option value="">${t('common.all')}</option>${LANGS.map((l) => h`<option value="${l.code}" ${f.lang === l.code ? raw('selected') : ''}>${l.name}</option>`)}</select></div>
    <div class="field" style="margin:0"><label for="f6">${t('careers.category')}</label><select id="f6"><option value="">${t('common.all')}</option>${[...new Set(store.careers.map((x) => x.category))].sort().map((c) => h`<option value="${c}" ${f.category === c ? raw('selected') : ''}>${categoryLabel(c)}</option>`)}</select></div>
    <button class="btn">${t('admin.apply')}</button></form><div id="out"><div class="loader"><div class="spin"></div></div></div>`.toString();
  $('#af').onsubmit = (ev) => {
    ev.preventDefault();
    f.from = $('#f1').value || undefined; f.to = $('#f2').value || undefined; f.stage = $('#f3').value || undefined;
    f.role = $('#f4').value || undefined; f.lang = $('#f5').value || undefined; f.category = $('#f6').value || undefined;
    run().catch(err);
  };
  await run();
}

// ----------------------------------------------------------------- career weights
async function careersPane(pane) {
  const rows = await adminCareers();
  const draw = (q = '') => {
    $('#cl').innerHTML = rows.filter((c) => !q || c.title.toLowerCase().includes(q)).map((c) => h`<tr data-id="${c.id}"><td>${c.title}<div class="small muted">${categoryLabel(c.category)}</div></td>
      ${DIMS.map((d) => h`<td><input type="number" min="0" max="100" step="5" value="${c[`${d}_w`]}" data-d="${d}" aria-label="${c.title} ${dimLabel(d)}" style="width:72px"></td>`)}
      <td><button class="btn sm" data-save>${t('common.save')}</button></td></tr>`).join('');
  };
  pane.innerHTML = h`<p class="note small">${t('admin.weights_note')}</p><div class="field" style="margin-top:12px"><label for="cs">${t('common.search')}</label><input id="cs" type="search"></div>
    <div class="tablewrap card"><table><thead><tr><th>${t('admin.career')}</th>${DIMS.map((d) => h`<th>${dimLabel(d)}</th>`)}<th></th></tr></thead><tbody id="cl"></tbody></table></div>`.toString();
  draw();
  $('#cs').oninput = (e) => draw(e.target.value.toLowerCase());
  $('#cl').onclick = async (e) => {
    const b = e.target.closest('[data-save]'); if (!b) return;
    const tr = b.closest('tr'); const w = {};
    for (const d of DIMS) { const v = Number($(`[data-d="${d}"]`, tr).value); if (!(v >= 0 && v <= 100)) return toast(t('admin.weight_range'), 'error'); w[d] = Math.round(v); }
    try { await updateCareerWeights(tr.dataset.id, w); const c = rows.find((x) => x.id === tr.dataset.id); DIMS.forEach((d) => { c[`${d}_w`] = w[d]; }); toast(t('toast.saved'), 'ok'); } catch (er) { err(er); }
  };
}

// ----------------------------------------------------------------- translations
async function translationsPane(pane) {
  let lang = 'hi';
  const draw = async () => {
    const [saved, enRes] = await Promise.all([adminTranslations(lang), fetch('/locales/en.json').then((r) => r.json())]);
    const mine = Object.fromEntries(saved.map((r) => [`${r.namespace}|${r.key}`, r]));
    const info = store.languages.find((l) => l.code === lang);
    const keys = Object.keys(enRes).slice(0, 400);
    pane.innerHTML = h`<div class="row between" style="margin-bottom:12px"><div class="field" style="margin:0"><label for="tl">${t('lang.choose')}</label>
      <select id="tl">${LANGS.filter((l) => l.code !== 'en').map((l) => h`<option value="${l.code}" ${l.code === lang ? raw('selected') : ''}>${l.native} (${l.name})</option>`)}</select></div>
      <div class="row"><span class="chip">${t(`admin.review.${info?.review_status || 'draft'}`)}</span>
      <button class="btn sm soft" id="rv">${t('admin.mark_reviewed')}</button><button class="btn sm ghost" id="dr">${t('admin.mark_draft')}</button></div></div>
      <p class="note small">${t('admin.translations_note')}</p>
      <div class="tablewrap card" style="margin-top:12px"><table><thead><tr><th>${t('admin.key')}</th><th>English</th><th>${t('admin.override')}</th></tr></thead><tbody>
      ${keys.map((k) => h`<tr><td class="small muted">${k}</td><td class="small">${enRes[k]}</td><td><input data-k="${k}" value="${mine[`ui|${k}`]?.value || ''}" style="min-width:220px" dir="auto"></td></tr>`)}</tbody></table></div>`.toString();
    $('#tl').onchange = (e) => { lang = e.target.value; draw().catch(err); };
    $('#rv').onclick = async () => { try { await setLanguageStatus(lang, 'reviewed'); const l = store.languages.find((x) => x.code === lang); if (l) l.review_status = 'reviewed'; toast(t('toast.saved'), 'ok'); draw(); } catch (e) { err(e); } };
    $('#dr').onclick = async () => { try { await setLanguageStatus(lang, 'draft'); toast(t('toast.saved'), 'ok'); draw(); } catch (e) { err(e); } };
    pane.querySelectorAll('[data-k]').forEach((i) => { i.onchange = async () => {
      const value = i.value.trim(); if (!value) return;
      try { await upsertTranslation({ namespace: 'ui', key: i.dataset.k, lang, value, review_status: 'draft' }); toast(t('toast.saved'), 'ok'); } catch (e) { err(e); }
    }; });
  };
  await draw();
}

// ----------------------------------------------------------------- school codes
async function codesPane(pane) {
  const draw = async () => {
    const list = await listSchoolCodes();
    pane.innerHTML = h`<form class="card row" id="cf"><div class="field" style="margin:0"><label for="cl1">${t('admin.code_label')}</label><input id="cl1" required maxlength="80"></div>
      <div class="field" style="margin:0"><label for="cm">${t('admin.code_max')}</label><input id="cm" type="number" min="1" max="1000" value="100"></div>
      <div class="field" style="margin:0"><label for="cd">${t('admin.code_days')}</label><input id="cd" type="number" min="1" max="365" value="90"></div><button class="btn">${t('admin.code_create')}</button></form>
      <div id="newcode"></div>
      <div class="tablewrap card" style="margin-top:14px"><table><thead><tr><th>${t('admin.code_label')}</th><th>${t('admin.uses')}</th><th>${t('admin.expires')}</th><th></th></tr></thead><tbody>
      ${list.map((c) => h`<tr><td>${c.label}</td><td>${c.uses}/${c.max_uses}</td><td>${fmtDate(c.expires_at)}</td><td>${c.revoked ? t('admin.revoked') : h`<button class="btn sm ghost" data-r="${c.id}">${t('share.revoke')}</button>`}</td></tr>`)}</tbody></table></div>`.toString();
    $('#cf').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await createSchoolCode($('#cl1').value.trim(), Number($('#cm').value), Number($('#cd').value));
        const code = typeof res === 'string' ? res : (res?.code || res?.p_code || JSON.stringify(res));
        $('#newcode').innerHTML = h`<div class="note warn" style="margin-top:12px">${t('admin.code_once')} <b style="font-size:1.2rem;letter-spacing:.08em">${code}</b></div>`.toString();
      } catch (er) { err(er); }
    };
    $$('[data-r]', pane).forEach((b) => { b.onclick = async () => { try { await revokeSchoolCode(b.dataset.r); draw(); } catch (e) { err(e); } }; });
  };
  await draw();
}

// ----------------------------------------------------------------- deletion requests
async function deletionsPane(pane) {
  const draw = async () => {
    const list = await listDeletionRequests();
    pane.innerHTML = h`<p class="note small">${t('admin.deletions_note', { days: store.settings.deletion_grace_days })}</p><div class="tablewrap card" style="margin-top:12px"><table>
      <thead><tr><th>${t('delete.due')}</th><th>${t('admin.requested')}</th><th>${t('admin.status')}</th><th></th></tr></thead><tbody>
      ${list.map((r) => h`<tr><td>${fmtDate(r.due_by)}</td><td>${fmtDate(r.requested_at)}</td><td>${t(`delete.status.${r.status}`)}</td>
        <td>${r.status === 'pending' ? h`<button class="btn sm danger" data-x="${r.id}">${t('admin.execute')}</button>` : ''}</td></tr>`)}</tbody></table></div>`.toString();
    $$('[data-x]', pane).forEach((b) => { b.onclick = async () => { if (!confirm(t('admin.execute_confirm'))) return; try { await executeDeletion(b.dataset.x); toast(t('toast.saved'), 'ok'); draw(); } catch (e) { err(e); } }; });
  };
  await draw();
}

// ----------------------------------------------------------------- audit log
async function auditPane(pane) {
  const list = await listAudit();
  pane.innerHTML = h`<div class="tablewrap card"><table><thead><tr><th>${t('admin.when')}</th><th>${t('admin.action')}</th><th>${t('admin.target')}</th></tr></thead><tbody>
    ${list.map((r) => h`<tr><td>${new Date(r.created_at).toLocaleString()}</td><td>${r.action}</td><td>${r.target_type || ''}</td></tr>`)}</tbody></table></div>`.toString();
}

const PANES = { analytics: analyticsPane, careers: careersPane, translations: translationsPane, codes: codesPane, deletions: deletionsPane, audit: auditPane };
