// "My results": everything saved for this browser. No account; the device key in localStorage is the only link.
import { t, errorMessage } from './i18n.js';
import { store, hasDevice, myAssessments, mySaved, deleteAssessment, setSaved, redeemSchoolCode } from './api.js';
import { h, mount, $, $$, toast } from './ui.js';
import { dimLabel, careerTitle, stageLabel, fmtDate, lastResult } from './views-common.js';

const go = (p) => { location.hash = `#/${p}`; };

export async function myResults({ root, rerender }) {
  if (!hasDevice()) {
    return mount(root, h`<div class="view narrow section"><div class="card center"><h1 style="font-size:1.5rem">${t('my.title')}</h1><p>${t('my.empty')}</p><a class="btn" href="#/assessment">${t('home.cta')}</a></div></div>`);
  }
  const [list, savedIds] = await Promise.all([myAssessments().catch(() => []), mySaved().catch(() => [])]);
  const saved = savedIds.map((id) => store.careers.find((c) => c.id === id)).filter(Boolean);
  const dev = store.device || {};
  const needsCode = dev.age_band === 'under18' && dev.consent_status !== 'granted';
  mount(root, h`<div class="view wrap section">
    <h1 style="font-size:1.7rem">${t('my.title')}</h1><p class="muted">${t('my.sub')}</p>
    ${needsCode ? h`<div class="card" style="margin-bottom:16px"><h2 style="margin-top:0;font-size:1.15rem">${t('my.code_title')}</h2><p class="small">${t('my.code_p')}</p>
      <div class="row"><input id="code" style="flex:1;min-width:160px" autocomplete="off" aria-label="${t('assess.code_label')}" placeholder="${t('assess.code_label')}"><button class="btn" id="redeem">${t('consent.redeem')}</button></div>
      <p class="err" id="err" role="alert" hidden></p></div>` : ''}
    <div class="grid g2">
      <div class="card"><h2 style="margin-top:0;font-size:1.2rem">${t('dash.history')}</h2>
        ${list.length ? h`<ul style="list-style:none;padding:0;display:grid;gap:10px">${list.map((a) => h`<li class="row between"><span>${fmtDate(a.completed_at)} · ${stageLabel(a.edu_stage)} · ${dimLabel(a.strongest)}</span>
          <span class="row"><button class="btn sm soft" data-view="${a.id}">${t('common.view')}</button><button class="btn sm ghost" data-del="${a.id}" aria-label="${t('common.delete')}">✕</button></span></li>`)}</ul>` : h`<p class="muted">${t('dash.no_history')}</p>`}
        <a class="btn sm" href="#/assessment" style="margin-top:10px">${list.length ? t('results.retake') : t('home.cta')}</a></div>
      <div class="card"><h2 style="margin-top:0;font-size:1.2rem">${t('dash.saved')}</h2>
        ${saved.length ? h`<ul style="list-style:none;padding:0;display:grid;gap:8px">${saved.map((c) => h`<li class="row between"><a href="#/career/${c.slug}">${careerTitle(c)}</a><button class="btn sm ghost" data-unsave="${c.id}" aria-label="${t('common.delete')}">✕</button></li>`)}</ul>` : h`<p class="muted">${t('dash.no_saved')}</p>`}</div>
    </div>
    <div class="card" style="margin-top:16px"><h2 style="margin-top:0;font-size:1.2rem">${t('profile.privacy')}</h2><p class="small">${t('my.device_note')}</p>
      <div class="row"><button class="btn soft sm" id="dl">${t('profile.download')}</button><a class="btn danger sm" href="#/delete-data">${t('delete.now')}</a></div></div>
  </div>`);
  $$('[data-view]', root).forEach((b) => { b.onclick = () => {
    const a = list.find((x) => x.id === b.dataset.view);
    lastResult.set({ scores: a.scores, strongest: a.strongest, matches: a.matches, stage: a.edu_stage, saved: true }); go('results');
  }; });
  $$('[data-del]', root).forEach((b) => { b.onclick = async () => { if (!confirm(t('dash.confirm_delete'))) return; try { await deleteAssessment(b.dataset.del); lastResult.clear(); rerender(); } catch (e) { toast(errorMessage(e), 'error'); } }; });
  $$('[data-unsave]', root).forEach((b) => { b.onclick = async () => { try { await setSaved(b.dataset.unsave, false); rerender(); } catch (e) { toast(errorMessage(e), 'error'); } }; });
  $('#redeem')?.addEventListener('click', async () => {
    const err = $('#err');
    try { const r = await redeemSchoolCode($('#code').value.trim()); if (r.ok) { toast(t('consent.granted'), 'ok'); rerender(); } else { err.hidden = false; err.textContent = t('err.invalid_code'); } }
    catch (e) { err.hidden = false; err.textContent = errorMessage(e); }
  });
  $('#dl').onclick = () => {
    const out = { exported_at: new Date().toISOString(), settings: { age_band: dev.age_band, edu_stage: dev.edu_stage, language: dev.language }, assessments: list, saved_careers: saved.map((c) => c.slug) };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
    a.download = 'career-disha-my-data.json'; a.click(); URL.revokeObjectURL(a.href);
  };
}
