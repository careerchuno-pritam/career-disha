// UI helpers: safe HTML templating (everything is escaped unless marked raw), toasts, SVG charts.

export class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(String(s));

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

function render(v) {
  if (v === null || v === undefined || v === false || v === true) return '';
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(render).join('');
  return esc(v);
}
/** Tagged template: interpolated values are HTML-escaped unless they are h`` results or raw(). */
export function h(strings, ...vals) {
  let out = '';
  strings.forEach((s, i) => { out += s + (i < vals.length ? render(vals[i]) : ''); });
  return new Raw(out);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function mount(root, view) { root.innerHTML = view instanceof Raw ? view.s : String(view); }

export function toast(msg, kind = 'info') {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 4200);
}

// ---------- tooltip (hover/focus on [data-tip]) ----------
let tipEl;
export function initTooltips() {
  tipEl = document.createElement('div');
  tipEl.id = 'tip';
  tipEl.setAttribute('role', 'tooltip');
  document.body.appendChild(tipEl);
  const show = (e) => {
    const t = e.target.closest('[data-tip]');
    if (!t) { tipEl.classList.remove('on'); return; }
    tipEl.textContent = t.getAttribute('data-tip');
    tipEl.classList.add('on');
    const r = t.getBoundingClientRect();
    const x = Math.min(window.innerWidth - tipEl.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - tipEl.offsetWidth / 2));
    tipEl.style.left = `${x}px`;
    tipEl.style.top = `${Math.max(8, r.top - tipEl.offsetHeight - 8 + window.scrollY)}px`;
  };
  document.addEventListener('mouseover', show);
  document.addEventListener('focusin', show);
  document.addEventListener('mouseout', () => tipEl.classList.remove('on'));
  document.addEventListener('focusout', () => tipEl.classList.remove('on'));
}

export const DIM_COLOR = { love: '#E5527A', skills: '#3B6FE0', world: '#2E9E6B', paid: '#E0990B' };
export const PALETTE = ['#4B3FD6', '#E5527A', '#2E9E6B', '#E0990B', '#3B6FE0', '#8B5CF6', '#0EA5A5', '#D9622B', '#64748B', '#B4348E'];

// ---------- Ikigai diagram: shows the four actual assessment scores ----------
export function ikigaiDiagram(scores, labels) {
  const spots = {
    love: { cx: 180, cy: 108, lx: 180, ly: 58 },
    skills: { cx: 108, cy: 180, lx: 62, ly: 186 },
    world: { cx: 252, cy: 180, lx: 298, ly: 186 },
    paid: { cx: 180, cy: 252, lx: 180, ly: 312 },
  };
  const parts = Object.entries(spots).map(([d, s], i) => {
    const sc = Number(scores[d]) || 0;
    return `<g class="ik-circle" style="--i:${i}">
      <circle cx="${s.cx}" cy="${s.cy}" r="84" fill="${DIM_COLOR[d]}" fill-opacity="${(0.2 + 0.5 * sc / 100).toFixed(2)}" stroke="${DIM_COLOR[d]}" stroke-width="2"/>
    </g>`;
  }).join('');
  const texts = Object.entries(spots).map(([d, s]) => {
    const sc = Number(scores[d]) || 0;
    return `<text x="${s.lx}" y="${s.ly - 8}" text-anchor="middle" class="ik-label">${esc(labels[d])}</text>
      <text x="${s.lx}" y="${s.ly + 12}" text-anchor="middle" class="ik-score" fill="${DIM_COLOR[d]}">${Math.round(sc)}%</text>`;
  }).join('');
  const alt = Object.keys(spots).map((d) => `${labels[d]} ${Math.round(scores[d])}%`).join(', ');
  return raw(`<svg class="ikigai" viewBox="0 0 360 370" role="img" aria-label="${esc(alt)}">${parts}${texts}</svg>`);
}

// ---------- charts (inline SVG, no dependencies) ----------
export function barChart(items, { fmt = (v) => v, color = PALETTE[0] } = {}) {
  if (!items.length) return raw('');
  const max = Math.max(...items.map((i) => i.n), 1);
  const row = 34;
  const rows = items.map((it, i) => {
    const w = Math.max(2, Math.round((it.n / max) * 100));
    return `<g transform="translate(0,${i * row})" class="bar-row" tabindex="0" data-tip="${esc(it.label)}: ${esc(fmt(it.n))}">
      <text x="0" y="12" class="bar-label">${esc(it.label)}</text>
      <rect x="0" y="17" width="100%" height="9" rx="4.5" class="bar-bg"/>
      <svg x="0" y="17" width="100%" height="9" preserveAspectRatio="none" viewBox="0 0 100 9"><rect x="0" y="0" width="${w}" height="9" rx="4" fill="${it.color || color}" class="bar-fill"/></svg>
      <text x="100%" y="12" text-anchor="end" class="bar-val">${esc(fmt(it.n))}</text>
    </g>`;
  }).join('');
  return raw(`<svg class="chart bars" width="100%" height="${items.length * row}" role="img">${rows}</svg>`);
}

export function donutChart(items, { total = items.reduce((s, i) => s + i.n, 0), centre = '' } = {}) {
  if (!items.length || !total) return raw('');
  const R = 54; const C = 2 * Math.PI * R;
  let off = 0;
  const segs = items.map((it, i) => {
    const len = (it.n / total) * C;
    const s = `<circle r="${R}" cx="80" cy="80" fill="none" stroke="${it.color || PALETTE[i % PALETTE.length]}" stroke-width="22"
      stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)" class="seg" tabindex="0"
      data-tip="${esc(it.label)}: ${it.n} (${Math.round((it.n / total) * 100)}%)"/>`;
    off += len;
    return s;
  }).join('');
  const legend = items.map((it, i) => `<li><span class="dot" data-c="${i}" style="background:${it.color || PALETTE[i % PALETTE.length]}"></span>${esc(it.label)} <b>${it.n}</b></li>`).join('');
  return raw(`<div class="donut"><svg viewBox="0 0 160 160" width="160" height="160" role="img">${segs}<text x="80" y="86" text-anchor="middle" class="donut-c">${esc(centre)}</text></svg><ul class="legend">${legend}</ul></div>`);
}

/** points: [{label, n}] where n may be null (hidden because the group was too small). */
export function lineChart(points, { hiddenLabel = '' } = {}) {
  if (!points.length) return raw('');
  const W = 360; const H = 160; const pad = 26;
  const vals = points.map((p) => p.n).filter((n) => n !== null && n !== undefined);
  const max = Math.max(...vals, 1);
  const step = points.length > 1 ? (W - pad * 2) / (points.length - 1) : 0;
  const xy = points.map((p, i) => [pad + i * step, p.n == null ? null : H - pad - (p.n / max) * (H - pad * 2)]);
  let path = ''; let pen = false;
  xy.forEach(([x, y]) => { if (y == null) { pen = false; return; } path += `${pen ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)} `; pen = true; });
  const dots = xy.map(([x, y], i) => y == null
    ? `<circle cx="${x}" cy="${H - pad}" r="4" class="pt hidden" data-tip="${esc(points[i].label)}: ${esc(hiddenLabel)}" tabindex="0"/>`
    : `<circle cx="${x}" cy="${y}" r="4.5" class="pt" data-tip="${esc(points[i].label)}: ${points[i].n}" tabindex="0"/>`).join('');
  const ticks = points.map((p, i) => (points.length <= 8 || i % Math.ceil(points.length / 8) === 0)
    ? `<text x="${xy[i][0]}" y="${H - 6}" text-anchor="middle" class="tick">${esc(p.label.slice(2))}</text>` : '').join('');
  return raw(`<svg class="chart line" viewBox="0 0 ${W} ${H}" width="100%" role="img"><line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" class="axis"/><path d="${path}" fill="none" class="ln"/>${dots}${ticks}</svg>`);
}

export function countUp(el, to, ms = 700) {
  if (!el) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = `${Math.round(to)}%`; return; }
  const t0 = performance.now();
  const tick = (t) => {
    const p = Math.min(1, (t - t0) / ms);
    el.textContent = `${Math.round(to * (1 - (1 - p) ** 3))}%`;
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function debounce(fn, ms = 250) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
