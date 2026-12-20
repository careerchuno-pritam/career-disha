// Helpers shared by the view modules.
import { t, tc } from './i18n.js';
import { store } from './api.js';
import { h, raw } from './ui.js';
import { bandForStage, pickRoadmap, DIMS } from './engine.js';

export const dimLabel = (d) => t(`dim.${d}`);
export const dimLabels = () => Object.fromEntries(DIMS.map((d) => [d, dimLabel(d)]));
export const careerTitle = (c) => tc(`career.${c.slug}.title`, c.title);
export const careerSummary = (c) => tc(`career.${c.slug}.summary`, c.summary || '');
export const categoryLabel = (c) => tc(`cat.${c}`, c);
export const stageLabel = (code) => {
  const s = store.stages.find((x) => x.code === code);
  return tc(`stage.${code}`, s ? s.label_en : code);
};
export const questionText = (q) => tc(`q.${q.id}.text`, q.text_en);
export const optionLabel = (q, o) => (q.kind === 'rating' ? t(`opt.agree.${o.value}`) : tc(`q.${q.id}.o.${o.value}`, o.label_en));

/** Draft state survives language switches and reloads within the tab; it never leaves the device. */
export const draft = {
  get() { try { return JSON.parse(sessionStorage.getItem('cd_draft') || '{}'); } catch { return {}; } },
  set(v) { try { sessionStorage.setItem('cd_draft', JSON.stringify(v)); } catch { /* ignore */ } },
  clear() { try { sessionStorage.removeItem('cd_draft'); } catch { /* ignore */ } },
};
export const lastResult = {
  get() { try { return JSON.parse(sessionStorage.getItem('cd_result') || 'null'); } catch { return null; } },
  set(v) { try { sessionStorage.setItem('cd_result', JSON.stringify(v)); } catch { /* ignore */ } },
  clear() { try { sessionStorage.removeItem('cd_result'); } catch { /* ignore */ } },
};

const HORIZONS = ['short', 'medium', 'long'];

/** Stage-aware roadmap for one career. Only steps of the learner's own stage band are ever shown. */
export function roadmapView(career, stageCode) {
  const band = bandForStage(store.stages, stageCode);
  const plan = pickRoadmap(store.steps, career.career_id || career.id, band);
  const title = careerTitle(career);
  const col = (hz) => (plan[hz].length ? h`<div class="tl"><h3>${t(`rm.horizon.${hz}`)}</h3><ul>
    ${plan[hz].map((s) => h`<li><span class="chip ${s.requirement === 'required' ? 'req' : 'opt'}">${t(s.requirement === 'required' ? 'rm.required' : 'rm.optional')}</span>
      <span>${tc(s.text_key, s.text_en).replaceAll('{career}', title)}</span></li>`)}</ul></div>` : '');
  const any = HORIZONS.some((hz) => plan[hz].length);
  return h`<div class="timeline" data-band="${band}">${any ? HORIZONS.map(col) : h`<p class="muted">${t('rm.none')}</p>`}</div>`;
}

export function disclaimer() {
  return h`<p class="disclaimer">${t('results.disclaimer')}</p>`;
}

export const stageSelect = (id, value, { onlyStudent = false } = {}) => h`<select id="${id}" name="${id}">
  <option value="">${t('common.choose')}</option>
  ${store.stages.filter((s) => !onlyStudent || s.is_student).map((s) => h`<option value="${s.code}" ${s.code === value ? raw('selected') : ''}>${stageLabel(s.code)}</option>`)}
</select>`;

export const fmtDate = (iso) => { try { return new Date(iso).toLocaleDateString(document.documentElement.lang || 'en', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return iso; } };
