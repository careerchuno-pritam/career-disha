// Shell, router and boot. Views live in views-*.js and receive a small context object.
import { t, LANGS, setLanguage, currentLanguage, initialLanguage, isDraft, onLanguageChange, errorMessage } from './i18n.js';
import { store, sb, loadStatic, loadOverrides, refreshSession, updateProfile, acceptPrivacy, signOut } from './api.js';
import { h, raw, mount, $, $$, toast, initTooltips } from './ui.js';
import { BRAND } from './config.js';
import * as pub from './views-public.js';
import * as acct from './views-account.js';
import * as adm from './views-admin.js';

const root = () => $('#app');
const ICON = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8v9a2 2 0 0 1-2 2h-4v-6H9v6H5a2 2 0 0 1-2-2z"/></svg>',
  test: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  careers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  me: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  globe: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
};
const LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#3F35C8"/><g fill-opacity=".72"><circle cx="32" cy="22" r="13" fill="#E5527A"/><circle cx="22" cy="32" r="13" fill="#3B6FE0"/><circle cx="42" cy="32" r="13" fill="#2E9E6B"/><circle cx="32" cy="42" r="13" fill="#F5B73B"/></g></svg>';

const ROUTES = {
  '': pub.home, assessment: pub.assessment, results: pub.results, careers: pub.careers, career: pub.careerDetail,
  privacy: pub.legal('privacy'), terms: pub.legal('terms'), 'guardian-info': pub.legal('guardian'), 'delete-data': pub.deleteData,
  login: acct.login, signup: acct.signup, forgot: acct.forgot, reset: acct.reset, onboarding: acct.onboarding,
  consent: acct.consent, dashboard: acct.dashboard, profile: acct.profile, shared: acct.shared, admin: adm.admin,
};
const PROTECTED = new Set(['dashboard', 'profile', 'shared', 'consent', 'admin', 'onboarding']);

export function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const [name, ...rest] = path.split('/');
  return { name: name || '', rest, query: new URLSearchParams(query) };
}
export const go = (path) => { location.hash = `#/${path}`; };

let navToken = 0;
export async function renderRoute() {
  const my = ++navToken;
  const r = parseHash();
  const view = ROUTES[r.name] || pub.notFound;
  if (PROTECTED.has(r.name) && !store.session) {
    try { sessionStorage.setItem('cd_return', location.hash); } catch { /* ignore */ }
    return go('login');
  }
  if (r.name === 'admin' && !store.isAdmin) return mount(root(), pub.noAccess());
  // A minor without guardian consent cannot reach screens that process personal data.
  document.title = `${t('brand.name')} | ${t(`title.${(r.name || 'home').replace('-', '_')}`)}`;
  highlightNav(r.name);
  const ctx = { root: root(), go, params: r.rest, query: r.query, rerender: renderRoute, shell: renderShell, isCurrent: () => my === navToken };
  root().innerHTML = '<div class="loader"><div class="spin" role="status"></div></div>';
  try {
    await view(ctx);
  } catch (e) {
    console.error(e);
    if (my === navToken) mount(root(), h`<div class="narrow section"><div class="note bad">${errorMessage(e)}</div></div>`);
  }
  if (my === navToken) { window.scrollTo({ top: 0 }); root().focus?.(); }
}

function highlightNav(name) {
  const map = { '': 'home', assessment: 'test', results: 'test', careers: 'careers', career: 'careers', dashboard: 'me', profile: 'me', login: 'me', signup: 'me', consent: 'me', shared: 'me', admin: 'me' };
  $$('[data-nav]').forEach((a) => { if (a.dataset.nav === (map[name] || '')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}

export function renderShell() {
  const p = store.profile;
  const lang = LANGS.find((l) => l.code === currentLanguage());
  const testing = store.settings.testing_mode === true || store.settings.testing_mode === 'true';
  const meHref = store.session ? '#/dashboard' : '#/login';
  mount($('#shell'), h`
    ${testing ? h`<div class="banner"><div class="wrap"><span aria-hidden="true">🧪</span><span>${t('banner.testing')}</span></div></div>` : ''}
    <header class="topbar"><div class="wrap">
      <a class="brand" href="#/">${raw(LOGO)}<span>${t('brand.name')}<small>${t('brand.with')} ${BRAND.partner}</small></span></a>
      <nav class="nav" aria-label="Main">
        <a href="#/" data-nav="home">${t('nav.home')}</a><a href="#/assessment" data-nav="test">${t('nav.test')}</a>
        <a href="#/careers" data-nav="careers">${t('nav.careers')}</a><a href="${meHref}" data-nav="me">${store.session ? t('nav.dashboard') : t('nav.login')}</a>
        ${store.isAdmin ? h`<a href="#/admin">${t('nav.admin')}</a>` : ''}
        ${store.profile && store.profile.role !== 'student' ? h`<a href="#/shared">${t('nav.shared')}</a>` : ''}
      </nav>
      <span class="spacer"></span>
      <button class="lang-btn" id="lang-btn" aria-haspopup="dialog">${raw(ICON.globe)}<span>${lang.native}</span></button>
      ${store.session ? h`<button class="btn sm ghost" id="logout">${t('nav.logout')}</button>` : h`<a class="btn sm" href="#/signup">${t('nav.signup')}</a>`}
    </div></header>
    <main id="app" tabindex="-1"></main>
    <footer class="site"><div class="wrap">
      <nav aria-label="Legal"><a href="#/privacy">${t('legal.privacy_policy')}</a><a href="#/terms">${t('legal.terms')}</a><a href="#/guardian-info">${t('legal.guardian_info')}</a><a href="#/delete-data">${t('legal.delete_request')}</a></nav>
      <p>${t('footer.line')}</p>
      <p class="mblm">${t('brand.with')} ${BRAND.partner}</p>
    </div></footer>
    <nav class="tabbar" aria-label="Main">
      <a href="#/" data-nav="home">${raw(ICON.home)}${t('nav.home')}</a><a href="#/assessment" data-nav="test">${raw(ICON.test)}${t('nav.test_short')}</a>
      <a href="#/careers" data-nav="careers">${raw(ICON.careers)}${t('nav.careers')}</a><a href="${meHref}" data-nav="me">${raw(ICON.me)}${store.session ? t('nav.me') : t('nav.login')}</a>
    </nav>`);
  $('#lang-btn').addEventListener('click', openLanguagePicker);
  $('#logout')?.addEventListener('click', async () => { await signOut(); renderShell(); go(''); toast(t('toast.signed_out'), 'ok'); });
  highlightNav(parseHash().name);
}

function openLanguagePicker() {
  let dlg = $('#lang-dlg');
  if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'lang-dlg'; dlg.setAttribute('aria-labelledby', 'lang-h'); document.body.appendChild(dlg); }
  const cur = currentLanguage();
  mount(dlg, h`<div class="dlg-h"><h2 id="lang-h" style="margin:0;font-size:1.2rem">${t('lang.choose')}</h2><button class="btn sm soft" id="lang-x">${t('common.close')}</button></div>
    <div class="dlg-b"><div class="langs">${LANGS.map((l) => h`<button data-l="${l.code}" ${l.code === cur ? raw('aria-current="true"') : ''} lang="${l.code}">${l.native}<small>${l.name}${l.status === 'draft' ? ` · ${t('lang.draft')}` : ''}</small></button>`)}</div>
    <p class="small muted" style="margin-top:14px">${t('lang.draft_note')}</p></div>`);
  dlg.showModal();
  $('#lang-x', dlg).onclick = () => dlg.close();
  $$('[data-l]', dlg).forEach((b) => { b.onclick = async () => { dlg.close(); await changeLanguage(b.dataset.l); }; });
}

export async function changeLanguage(code) {
  const overrides = await loadOverrides(code).catch(() => ({}));
  await setLanguage(code, overrides);
  if (store.session && store.profile && store.profile.language !== code) { updateProfile({ language: code }).catch(() => {}); }
  renderShell();
  await renderRoute(); // assessment progress lives in memory + sessionStorage, so it survives this re-render
}

async function boot() {
  initTooltips();
  mount($('#shell'), h`<div class="loader"><div class="spin" role="status"></div></div>`);
  const pre = initialLanguage(null);
  await setLanguage(pre, {});
  try {
    await loadStatic();
    await refreshSession();
  } catch (e) {
    console.error(e);
    mount($('#shell'), h`<div class="narrow section"><div class="card center"><h2>${t('err.load_title')}</h2><p>${t('err.load_body')}</p><button class="btn" id="retry">${t('common.retry')}</button></div></div>`);
    $('#retry').onclick = () => location.reload();
    return;
  }
  const lang = initialLanguage(store.profile?.language);
  await setLanguage(lang, await loadOverrides(lang).catch(() => ({})));
  // Privacy notice acknowledged during sign-up becomes effective on the first signed-in session.
  try {
    if (store.profile && !store.profile.privacy_accepted_at && localStorage.getItem('cd_accept') === '1') {
      await acceptPrivacy(); localStorage.removeItem('cd_accept');
    }
  } catch { /* ignore */ }
  renderShell();
  window.addEventListener('hashchange', renderRoute);
  onLanguageChange(() => {});
  sb.auth.onAuthStateChange(async (event) => {
    if (event === 'TOKEN_REFRESHED') return;
    if (event === 'PASSWORD_RECOVERY') { await refreshSession(); renderShell(); return go('reset'); }
    if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
      await refreshSession(); renderShell();
      if (event === 'SIGNED_IN' && ['login', 'signup'].includes(parseHash().name)) {
        let back = '#/dashboard';
        try { back = sessionStorage.getItem('cd_return') || back; sessionStorage.removeItem('cd_return'); } catch { /* ignore */ }
        location.hash = back;
      } else if (event === 'SIGNED_OUT') { /* leave the user where they are */ }
    }
  });
  await renderRoute();
}
boot();
