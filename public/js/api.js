// Data layer. There are no user accounts: each browser keeps a random secret key (localStorage) and only its hash is stored
// on the server. The browser holds just the project URL + publishable key; every table is protected by row-level security
// and all saving goes through SECURITY DEFINER database functions.
import { createClient } from '/vendor/supabase.js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });

export const store = {
  careers: [], questions: [], stages: [], steps: [], languages: [], settings: {},
  device: null,          // { age_band, edu_stage, language, consent_status, notice_ack } once registered
  admin: null,           // admin token for this tab (never persisted beyond the tab)
};

const must = ({ data, error }) => { if (error) throw error; return data; };

export async function loadStatic() {
  const [careers, questions, stages, steps, languages, settings] = await Promise.all([
    sb.from('careers').select('id,slug,title,category,summary,skills,education_path,exams,salary_min_lpa,salary_max_lpa,demand,first_steps,love_w,skills_w,world_w,paid_w,active').eq('active', true).order('title'),
    sb.from('assessment_questions').select('id,position,dimension,kind,text_en,options').eq('active', true).order('position'),
    sb.from('edu_stages').select('*').order('sort'),
    sb.from('roadmap_steps').select('id,career_id,band,horizon,requirement,position,text_key,text_en,active').eq('active', true),
    sb.from('languages').select('*').order('sort'),
    sb.from('app_settings').select('key,value'),
  ]);
  store.careers = must(careers); store.questions = must(questions); store.stages = must(stages);
  store.steps = must(steps); store.languages = must(languages);
  store.settings = Object.fromEntries(must(settings).map((r) => [r.key, r.value]));
}

/** Admin/translator edits to wording, as a flat key -> text map for the active language. */
export async function loadOverrides(lang) {
  const { data } = await sb.from('translations').select('namespace,key,value').eq('lang', lang);
  return Object.fromEntries((data || []).map((r) => [r.namespace === 'ui' ? r.key : `${r.namespace}.${r.key}`, r.value]));
}

// ----- this device's anonymous key -----
const KEY = 'cd_key';
let memKey = null;
const randomKey = () => { const b = new Uint8Array(32); crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); };
export function deviceKey({ create = false } = {}) {
  try {
    let k = localStorage.getItem(KEY);
    if (!k && create) { k = randomKey(); localStorage.setItem(KEY, k); }
    return k;
  } catch { if (create && !memKey) memKey = randomKey(); return memKey; }
}
export const hasDevice = () => !!deviceKey();
export function loadDeviceCache() { try { store.device = hasDevice() ? JSON.parse(localStorage.getItem('cd_dev') || 'null') : null; } catch { store.device = null; } return store.device; }
export function forgetDevice() { try { localStorage.removeItem(KEY); localStorage.removeItem('cd_dev'); } catch { /* ignore */ } memKey = null; store.device = null; }

/** Create/update this device's settings on the server (age group, class or year, language). */
export async function registerDevice({ age_band, edu_stage, language, ack }) {
  const key = deviceKey({ create: true });
  store.device = must(await sb.rpc('anon_session', { p_key: key, p_age_band: age_band, p_stage: edu_stage || null, p_language: language, p_ack: !!ack }));
  try { localStorage.setItem('cd_dev', JSON.stringify(store.device)); } catch { /* ignore */ }
  return store.device;
}
export async function redeemSchoolCode(code) {
  const r = must(await sb.rpc('anon_redeem_code', { p_key: deviceKey(), p_code: code }));
  if (r?.ok && store.device) { store.device.consent_status = 'granted'; try { localStorage.setItem('cd_dev', JSON.stringify(store.device)); } catch { /* ignore */ } }
  return r;
}

// ----- assessments / saved careers (all keyed by the device key) -----
export const saveAssessment = async (answers, language) => must(await sb.rpc('anon_save_assessment', { p_key: deviceKey(), p_answers: answers, p_language: language }));
export const myAssessments = async () => (hasDevice() ? must(await sb.rpc('anon_my_assessments', { p_key: deviceKey() })) : []);
export const deleteAssessment = async (id) => must(await sb.rpc('anon_delete_assessment', { p_key: deviceKey(), p_id: id }));
export const mySaved = async () => (hasDevice() ? must(await sb.rpc('anon_saved', { p_key: deviceKey() })) : []);
export const setSaved = async (careerId, on) => must(await sb.rpc('anon_set_saved', { p_key: deviceKey(), p_career: careerId, p_on: on }));
export const deleteAllMyData = async () => { if (hasDevice()) must(await sb.rpc('anon_delete_all', { p_key: deviceKey() })); forgetDevice(); };
export const logGuestTest = () => { sb.rpc('log_guest_test').then(() => {}, () => {}); };

// ----- admin (secret link): everything goes through /api/admin, which checks the token on the server -----
export async function adminCall(action, args = {}) {
  const res = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: store.admin, action, args }) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(body.error || 'request_failed'); e.status = res.status; throw e; }
  return body.data;
}
export const analytics = (f) => adminCall('analytics', f);
export const adminCareers = () => adminCall('careers');
export const updateCareerWeights = (id, w) => adminCall('career_update', { id, ...w });
export const adminTranslations = (lang) => adminCall('translations', { lang });
export const upsertTranslation = (row) => adminCall('translation_set', row);
export const setLanguageStatus = (code, status) => adminCall('language_status', { code, status });
export const createSchoolCode = async (label, max, days) => (await adminCall('code_create', { label, max, days })).code;
export const listSchoolCodes = () => adminCall('codes');
export const revokeSchoolCode = (id) => adminCall('code_revoke', { id });
export const listAudit = () => adminCall('audit');
