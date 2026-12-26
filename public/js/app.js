// Shell, router and boot. No accounts: results are saved anonymously per device. Views live in views-*.js.
import { t, LANGS, setLanguage, currentLanguage, initialLanguage, errorMessage } from './i18n.js';
import { store, loadStatic, loadOverrides, loadDeviceCache, registerDevice } from './api.js';
import { h, raw, mount, $, $$, toast, initTooltips } from './ui.js';
import { BRAND } from './config.js';
import * as pub from './views-public.js';
import * as my from './views-my.js';
import * as adm from './views-admin.js';

const root = () => $('#app');
const ICON = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8v9a2 2 0 0 1-2 2h-4v-6H9v6H5a2 2 0 0 1-2-2z"/></svg>',
  test: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  careers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  me: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
  globe: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
};
const LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#3F35C8"/><g fill-opacity=".72"><circle cx="32" cy="22" r="13" fill="#E5527A"/><circle cx="22" cy="32" r="13" fill="#3B6FE0"/><circle cx="42" cy="32" r="13" fill="#2E9E6B"/><circle cx="32" cy="42" r="13" fill="#F5B73B"/></g></svg>';

const ROUTES = {
  '': pub.home, assessment: pub.assessment, results: pub.results, careers: pub.careers, career: pub.careerDetail,
  privacy: pub.legal('privacy'), terms: pub.legal('terms'), 'guardian-info': pub.legal('guardian'), 'delete-data': pub.deleteData,
  my: my.myResults, admin: adm.admin,
};

export function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const [name, ...rest] = path.split('/');
  return { name: name || '', rest, query: new URLSearchParams(query) };
}
export const go = (path) => { location.hash = `#/${path}`; };

let navToken = 0;
export async function renderRoute() {
  const my_ = ++navToken;
  const r = parseHash();
  // Secret admin link: #/admin/<token>. The token moves into this tab's memory and out of the address bar.
  if (r.name === 'admin' && r.rest[0]) {
    store.admin = decodeURIComponent(r.rest[0]);
    try { sessionStorage.setItem('cd_admin', store.admin); } catch { /* ignore */ }
    history.replaceState(null, '', `${location.pathname}#/admin`);
    r.rest = [];
  }
  if (r.name === 'admin' && !store.admin) { try { store.admin = sessionStorage.getItem('cd_admin'); } catch { /* ignore */ } }
  const view = ROUTES[r.name] || pub.notFound;
  document.title = `${t('brand.name')} | ${t(`title.${(r.name || 'home').replace('-', '_')}`)}`;
  highlightNav(r.name);
  const ctx = { root: root(), go, params: r.rest, query: r.query, rerender: renderRoute, shell: renderShell, isCurrent: () => my_ === navToken };
  root().innerHTML = '<div class="loader"><div class="spin" role="status"></div></div>';
  try { await view(ctx); } catch (e) {
    console.error(e);
    if (my_ === navToken) mount(root(), h`<div class="narrow section"><div class="note bad">${errorMessage(e)}</div></div>`);
  }
  if (my_ === navToken) { window.scrollTo({ top: 0 }); root().focus?.(); }
}

function highlightNav(name) {
  const map = { '': 'home', assessment: 'test', results: 'test', careers: 'careers', career: 'careers', my: 'me', 'delete-data': 'me' };
  $$('[data-nav]').forEach((a) => { if (a.dataset.nav === (map[name] || '')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}

export function renderShell() {
  const lang = LANGS.find((l) => l.code === currentLanguage());
  const testing = store.settings.testing_mode === true || store.settings.testing_mode === 'true';
  mount($('#shell'), h`
    ${testing ? h`<div class="banner"><div class="wrap"><span aria-hidden="true">🧪</span><span>${t('banner.testing')}</span></div></div>` : ''}
    <header class="topbar"><div class="wrap">
      <a class="brand" href="#/">${raw(LOGO)}<span>${t('brand.name')}<small>${t('brand.with')} ${BRAND.partner}</small></span></a>
      <nav class="nav" aria-label="Main">
        <a href="#/" data-nav="home">${t('nav.home')}</a><a href="#/assessment" data-nav="test">${t('nav.test')}</a>
        <a href="#/careers" data-nav="careers">${t('nav.careers')}</a><a href="#/my" data-nav="me">${t('nav.my')}</a>
      </nav>
      <span class="spacer"></span>
      <button class="lang-btn" id="lang-btn" aria-haspopup="dialog">${raw(ICON.globe)}<span>${lang.native}</span></button>
    </div></header>
    <main id="app" tabindex="-1"></main>
    <footer class="site"><div class="wrap">
      <nav aria-label="Legal"><a href="#/privacy">${t('legal.privacy_policy')}</a><a href="#/terms">${t('legal.terms')}</a><a href="#/guardian-info">${t('legal.guardian_info')}</a><a href="#/delete-data">${t('legal.delete_request')}</a></nav>
      <p>${t('footer.line')}</p>
      <p class="mblm">${t('brand.with')} ${BRAND.partner}</p>
    </div></footer>
    <nav class="tabbar" aria-label="Main">
      <a href="#/" data-nav="home">${raw(ICON.home)}${t('nav.home')}</a><a href="#/assessment" data-nav="test">${raw(ICON.test)}${t('nav.test_short')}</a>
      <a href="#/careers" data-nav="careers">${raw(ICON.careers)}${t('nav.careers')}</a><a href="#/my" data-nav="me">${raw(ICON.me)}${t('nav.my_short')}</a>
    </nav>`);
  $('#lang-btn').addEventListener('click', openLanguagePicker);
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
  // keep the saved device language in step, if this device is registered
  if (store.device) registerDevice({ age_band: store.device.age_band, edu_stage: store.device.edu_stage, language: code, ack: false }).catch(() => {});
  renderShell();
  await renderRoute(); // assessment progress lives in sessionStorage, so it survives this re-render
}

async function boot() {
  initTooltips();
  mount($('#shell'), h`<div class="loader"><div class="spin" role="status"></div></div>`);
  await setLanguage(initialLanguage(null), {});
  try { await loadStatic(); } catch (e) {
    console.error(e);
    mount($('#shell'), h`<div class="narrow section"><div class="card center"><h2>${t('err.load_title')}</h2><p>${t('err.load_body')}</p><button class="btn" id="retry">${t('common.retry')}</button></div></div>`);
    $('#retry').onclick = () => location.reload();
    return;
  }
  const dev = loadDeviceCache();
  const lang = initialLanguage(dev?.language);
  await setLanguage(lang, await loadOverrides(lang).catch(() => ({})));
  renderShell();
  window.addEventListener('hashchange', renderRoute);
  await renderRoute();
}
boot();
