// Data layer. The browser only ever holds the project URL + publishable key; every table is protected by
// row-level security and sensitive actions go through SECURITY DEFINER database functions.
import { createClient } from '/vendor/supabase.js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export const store = {
  session: null, profile: null, isAdmin: false,
  careers: [], questions: [], stages: [], steps: [], languages: [], settings: {},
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

// ----- session / profile -----
export async function refreshSession() {
  const { data } = await sb.auth.getSession();
  store.session = data.session;
  store.profile = null; store.isAdmin = false;
  if (data.session) {
    const { data: p } = await sb.from('profiles').select('*').eq('id', data.session.user.id).maybeSingle();
    store.profile = p;
    const { data: a } = await sb.rpc('is_admin');
    store.isAdmin = a === true;
  }
  return store;
}

export const signUp = async ({ email, password, display_name, age_band, edu_stage, language, role }) =>
  must(await sb.auth.signUp({
    email, password,
    options: { data: { display_name, age_band, edu_stage, language, role }, emailRedirectTo: `${location.origin}/#/dashboard` },
  }));
export const signIn = async (email, password) => must(await sb.auth.signInWithPassword({ email, password }));
export const signOut = async () => { await sb.auth.signOut(); store.session = null; store.profile = null; store.isAdmin = false; };
export const resetPassword = async (email) => must(await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/#/reset` }));
export const setNewPassword = async (password) => must(await sb.auth.updateUser({ password }));
export const signInGoogle = async () => must(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/#/onboarding` } }));

export const updateProfile = async (patch) => {
  const allowed = {};
  for (const k of ['display_name', 'language', 'edu_stage', 'stream']) if (k in patch) allowed[k] = patch[k];
  const { data, error } = await sb.from('profiles').update(allowed).eq('id', store.session.user.id).select().single();
  if (error) throw error;
  store.profile = data;
  return data;
};
export const acceptPrivacy = async () => { must(await sb.rpc('accept_privacy_notice')); await refreshSession(); };
export const completeOnboarding = async (args) => { must(await sb.rpc('complete_onboarding', args)); await refreshSession(); };

// ----- assessments -----
export const beginAssessment = async () => must(await sb.rpc('begin_assessment'));
export const saveAssessment = async (answers, language) => must(await sb.rpc('save_assessment', { p_answers: answers, p_language: language }));
export const myAssessments = async () => must(await sb.from('assessments').select('id,completed_at,edu_stage,language,score_love,score_skills,score_world,score_paid,strongest,expires_at').eq('status', 'completed').order('completed_at', { ascending: false }).limit(20));
export const assessmentMatches = async (id) => must(await sb.from('assessment_results').select('rank,match_score,detail').eq('assessment_id', id).order('rank'));
export const deleteAssessment = async (id) => must(await sb.from('assessments').delete().eq('id', id));

// ----- saved careers -----
export const mySaved = async () => must(await sb.from('saved_careers').select('career_id'));
export const saveCareer = async (career_id) => must(await sb.from('saved_careers').upsert({ user_id: store.session.user.id, career_id }));
export const unsaveCareer = async (career_id) => must(await sb.from('saved_careers').delete().eq('career_id', career_id));

// ----- consent, sharing, deletion -----
export const redeemSchoolCode = async (code) => must(await sb.rpc('redeem_school_code', { p_code: code }));
export const withdrawConsent = async () => { must(await sb.rpc('withdraw_consent')); await refreshSession(); };
export const requestDeletion = async (reason) => must(await sb.rpc('request_data_deletion', { p_reason: reason || null }));
export const myDeletionRequests = async () => must(await sb.from('data_deletion_requests').select('id,status,requested_at,due_by').order('requested_at', { ascending: false }).limit(3));
export const grantShare = async (email, days) => must(await sb.rpc('grant_share', { p_email: email, p_days: days }));
export const revokeShare = async (id) => must(await sb.rpc('revoke_share', { p_grant: id }));
export const myShares = async () => must(await sb.rpc('my_shares'));
export const sharedResults = async () => must(await sb.rpc('shared_results'));

/** Guardian email consent runs on the server (it creates and e-mails a one-time token). */
export async function requestGuardianEmail(guardianEmail) {
  const res = await fetch('/api/consent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${store.session.access_token}` },
    body: JSON.stringify({ action: 'request', guardian_email: guardianEmail }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'request_failed');
  return body;
}

// ----- admin -----
export const analytics = async (f) => must(await sb.rpc('admin_analytics', {
  p_from: f.from || null, p_to: f.to || null, p_stage: f.stage || null, p_role: f.role || null, p_lang: f.lang || null, p_career_category: f.category || null,
}));
export const adminStats = async () => must(await sb.rpc('admin_stats'));
export const adminCareers = async () => must(await sb.from('careers').select('id,slug,title,category,love_w,skills_w,world_w,paid_w,active,weights_updated_at').order('title'));
export const updateCareerWeights = async (id, w) => must(await sb.from('careers').update({ love_w: w.love, skills_w: w.skills, world_w: w.world, paid_w: w.paid }).eq('id', id));
export const adminTranslations = async (lang) => must(await sb.from('translations').select('namespace,key,value,review_status,updated_at').eq('lang', lang).order('namespace').order('key').limit(500));
export const upsertTranslation = async (row) => must(await sb.from('translations').upsert({ ...row, updated_by: store.session.user.id, updated_at: new Date().toISOString() }));
export const setLanguageStatus = async (code, review_status) => must(await sb.from('languages').update({ review_status }).eq('code', code));
export const createSchoolCode = async (label, max, days) => must(await sb.rpc('admin_create_school_code', { p_label: label, p_max_uses: max, p_days: days }));
export const listSchoolCodes = async () => must(await sb.from('school_codes').select('id,label,max_uses,uses,expires_at,revoked,created_at').order('created_at', { ascending: false }));
export const revokeSchoolCode = async (id) => must(await sb.from('school_codes').update({ revoked: true }).eq('id', id));
export const listDeletionRequests = async () => must(await sb.rpc('admin_list_deletions'));
export const executeDeletion = async (id) => must(await sb.rpc('admin_execute_deletion', { p_request: id }));
export const listAudit = async () => must(await sb.from('audit_logs').select('id,action,target_type,created_at,meta').order('created_at', { ascending: false }).limit(100));

/** Anonymous counter for on-device guest tests (no answers or identifiers are sent). */
export const logGuestTest = () => { sb.rpc('log_guest_test').then(() => {}, () => {}); };
