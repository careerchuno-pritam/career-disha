// Centralised i18n. Lookup order for every string:
//   1. reviewed/draft overrides edited by admins or translators (database table `translations`)
//   2. the locale JSON file for the active language (public/locales/<code>.json)
//   3. English (fallback)  4. the key itself
// No UI text lives in application logic; views only call t('some.key').

export const LANGS = [
  ['en', 'English', 'English', 'ltr', 'Noto Sans', 'reviewed'],
  ['as', 'Assamese', 'অসমীয়া', 'ltr', 'Noto Sans Bengali', 'draft'],
  ['bn', 'Bengali', 'বাংলা', 'ltr', 'Noto Sans Bengali', 'draft'],
  ['brx', 'Bodo', 'बड़ो', 'ltr', 'Noto Sans Devanagari', 'draft'],
  ['doi', 'Dogri', 'डोगरी', 'ltr', 'Noto Sans Devanagari', 'draft'],
  ['gu', 'Gujarati', 'ગુજરાતી', 'ltr', 'Noto Sans Gujarati', 'draft'],
  ['hi', 'Hindi', 'हिन्दी', 'ltr', 'Noto Sans Devanagari', 'draft'],
  ['kn', 'Kannada', 'ಕನ್ನಡ', 'ltr', 'Noto Sans Kannada', 'draft'],
  ['ks', 'Kashmiri', 'کٲشُر', 'rtl', 'Noto Naskh Arabic', 'draft'],
  ['kok', 'Konkani', 'कोंकणी', 'ltr', 'Noto Sans Devanagari', 'draft'],
  ['mai', 'Maithili', 'मैथिली', 'ltr', 'Noto Sans Devanagari', 'draft'],
  ['ml', 'Malayalam', 'മലയാളം', 'ltr', 'Noto Sans Malayalam', 'draft'],
  ['mni', 'Manipuri (Meitei)', 'ꯃꯩꯇꯩꯂꯣꯟ', 'ltr', 'Noto Sans Meetei Mayek', 'draft'],
  ['mr', 'Marathi', 'मराठी', 'ltr', 'Noto Sans Devanagari', 'draft'],
  ['ne', 'Nepali', 'नेपाली', 'ltr', 'Noto Sans Devanagari', 'draft'],
  ['or', 'Odia', 'ଓଡ଼ିଆ', 'ltr', 'Noto Sans Oriya', 'draft'],
  ['pa', 'Punjabi', 'ਪੰਜਾਬੀ', 'ltr', 'Noto Sans Gurmukhi', 'draft'],
  ['sa', 'Sanskrit', 'संस्कृतम्', 'ltr', 'Noto Sans Devanagari', 'draft'],
  ['sat', 'Santali', 'ᱥᱟᱱᱛᱟᱲᱤ', 'ltr', 'Noto Sans Ol Chiki', 'draft'],
  ['sd', 'Sindhi', 'सिन्धी', 'ltr', 'Noto Sans Devanagari', 'draft'],
  ['ta', 'Tamil', 'தமிழ்', 'ltr', 'Noto Sans Tamil', 'draft'],
  ['te', 'Telugu', 'తెలుగు', 'ltr', 'Noto Sans Telugu', 'draft'],
  ['ur', 'Urdu', 'اردو', 'rtl', 'Noto Nastaliq Urdu', 'draft'],
].map(([code, name, native, dir, font, status]) => ({ code, name, native, dir, font, status }));

const state = { lang: 'en', dict: {}, fallback: {}, overrides: {}, listeners: new Set() };
const cache = {};

async function loadLocale(code) {
  if (cache[code]) return cache[code];
  try {
    const res = await fetch(`/locales/${code}.json`, { cache: 'no-cache' });
    cache[code] = res.ok ? await res.json() : {};
  } catch {
    cache[code] = {};
  }
  return cache[code];
}

export function langInfo(code = state.lang) {
  return LANGS.find((l) => l.code === code) || LANGS[0];
}

function applyDocument(code) {
  const info = langInfo(code);
  document.documentElement.lang = code;
  document.documentElement.dir = info.dir;
  document.documentElement.style.setProperty('--font-script', `'${info.font}'`);
  const id = 'script-font';
  let link = document.getElementById(id);
  if (info.font !== 'Noto Sans') {
    const href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(info.font).replace(/%20/g, '+')}:wght@400;600;700&display=swap`;
    if (!link) {
      link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    if (link.href !== href) link.href = href;
  } else if (link) {
    link.remove();
  }
}

export async function setLanguage(code, overrides = {}) {
  if (!LANGS.some((l) => l.code === code)) code = 'en';
  state.fallback = await loadLocale('en');
  state.dict = code === 'en' ? state.fallback : await loadLocale(code);
  state.overrides = overrides;
  state.lang = code;
  applyDocument(code);
  try { localStorage.setItem('cd_lang', code); } catch { /* storage can be blocked */ }
  state.listeners.forEach((fn) => fn(code));
  return code;
}

export function currentLanguage() { return state.lang; }
export function onLanguageChange(fn) { state.listeners.add(fn); return () => state.listeners.delete(fn); }
export function isDraft(code = state.lang) { return langInfo(code).status !== 'reviewed'; }

export function t(key, vars) {
  let s = state.overrides[key] ?? state.dict[key] ?? state.fallback[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return s;
}

/** Translated database content (career titles, summaries) with the database English as fallback. */
export function tc(key, fallback) {
  const v = state.overrides[key] ?? state.dict[key];
  return v ?? fallback ?? state.fallback[key] ?? key;
}

export function initialLanguage(profileLang) {
  if (profileLang) return profileLang;
  try { const s = localStorage.getItem('cd_lang'); if (s) return s; } catch { /* ignore */ }
  const nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return LANGS.some((l) => l.code === nav) ? nav : 'en';
}

/** Localised number formatting (Indian digits where the language uses them). */
export function nf(n, opts) {
  try { return new Intl.NumberFormat(state.lang === 'en' ? 'en-IN' : state.lang, opts).format(n); } catch { return String(n); }
}

/** Localised error messages for the database error codes. */
export function errorMessage(err) {
  const m = String(err?.message || err || '');
  const known = ['guardian_consent_required', 'privacy_notice_required', 'deletion_pending', 'too_many_attempts',
    'invalid_answers', 'not_authenticated', 'not_allowed'];
  const hit = known.find((k) => m.includes(k));
  if (hit) return t(`err.${hit}`);
  if (/Invalid login credentials/i.test(m)) return t('err.invalid_login');
  if (/already registered|already been registered/i.test(m)) return t('err.already_registered');
  if (/Password should be at least/i.test(m)) return t('err.weak_password');
  if (/rate limit|too many/i.test(m)) return t('err.rate_limit');
  if (/email.*invalid|invalid.*email/i.test(m)) return t('err.invalid_email');
  return t('err.generic');
}
