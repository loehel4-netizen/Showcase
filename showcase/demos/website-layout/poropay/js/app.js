const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const store = { get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
                set(k,v){ try { localStorage.setItem(k,v); } catch(e){} } };
const reduced = () => document.documentElement.dataset.motion === 'reduced';

/* ---- Count-up numbers (0 -> exact value) ---- */
function countUp(el){
  const to = parseFloat(el.dataset.count), dec = +(el.dataset.dec ?? 2);
  const from = parseFloat(el.dataset.from || 0); delete el.dataset.from;
  const pre = el.dataset.pre || '', suf = el.dataset.suf || '';
  const f = v => pre + v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + suf;
  cancelAnimationFrame(el._r);
  if (reduced()) { el.textContent = f(to); return; }
  const dur = +(el.dataset.dur || 1100), t0 = performance.now();
  (function tick(t){
    const p = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
    el.textContent = f(from + (to - from) * e);
    if (p < 1) el._r = requestAnimationFrame(tick);
  })(t0);
}
const runCounts = root => root.querySelectorAll('[data-count]').forEach(countUp);

/* ---- Settings: dark mode + reduce motion ---- */
const dark = $('#opt-dark'), calm = $('#opt-motion');
dark.checked = (store.get('dark') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? '1' : '0')) === '1';
calm.checked = (store.get('calm') ?? (matchMedia('(prefers-reduced-motion: reduce)').matches ? '1' : '0')) === '1';
function applySettings(){
  document.documentElement.dataset.theme = dark.checked ? 'dark' : 'light';
  document.documentElement.dataset.motion = calm.checked ? 'reduced' : 'full';
}
dark.onchange = () => { store.set('dark', dark.checked ? '1' : '0'); applySettings(); };
calm.onchange = () => { store.set('calm', calm.checked ? '1' : '0'); applySettings(); };
$('#open-settings').onclick = () => { location.hash = '#settings'; };
applySettings();

/* ---- Notifications ---- */
const bell = $('#bell'), panel = $('#notif');
function syncBell(){
  const n = $$('#notif .n.unread').length;
  $('#bell-dot').hidden = !n;
  $('#n-count').textContent = n ? n + ' unread' : 'You are all caught up';
}
function showPop(el){ clearTimeout(el._t); el.classList.remove('closing'); el.hidden = false; }
function hidePop(el){
  if (el.hidden || el.classList.contains('closing')) return;
  if (reduced()) { el.hidden = true; return; }
  el.classList.add('closing'); el._t = setTimeout(() => { el.hidden = true; el.classList.remove('closing'); }, 140);
}
const isOpen = el => !el.hidden && !el.classList.contains('closing');
function closeNotif(){ hidePop(panel); bell.setAttribute('aria-expanded', 'false'); }
bell.onclick = e => { e.stopPropagation(); if (isOpen(panel)) closeNotif(); else { showPop(panel); bell.setAttribute('aria-expanded', 'true'); } };
document.addEventListener('click', e => { if (isOpen(panel) && !panel.contains(e.target)) closeNotif(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeNotif(); });
$$('#notif .n').forEach(b => b.onclick = () => { b.classList.remove('unread'); syncBell(); closeNotif(); location.hash = b.dataset.go; });
$('#read-all').onclick = () => { $$('#notif .n').forEach(b => b.classList.remove('unread')); syncBell(); };
syncBell();

/* ---- Toast (demo-only actions) ---- */
const toastEl = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'toast', role: 'status' }));
let toastT;
function toast(msg){ toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2400); }
$$('[data-demo]').forEach(b => b.onclick = () => toast('Trading is not available in this demo.'));

/* ---- Sparklines ---- */
$$('svg.spark').forEach(s => {
  const v = s.dataset.spark.split(',').map(Number), mn = Math.min(...v), r = (Math.max(...v) - mn) || 1, W = 88, H = 32;
  const pts = v.map((n, i) => `${(i * W / (v.length - 1)).toFixed(1)},${(H - 2 - (n - mn) / r * (H - 4)).toFixed(1)}`).join(' ');
  s.setAttribute('viewBox', `0 0 ${W} ${H}`);
  s.innerHTML = `<polygon points="0,${H} ${pts} ${W},${H}"/><polyline points="${pts}" pathLength="1"/>`;
});

/* ---- Markets filter ---- */
$$('#seg-mk button').forEach(b => b.onclick = () => {
  $$('#seg-mk button').forEach(x => x.setAttribute('aria-pressed', x === b));
  $$('#mk-list .mk').forEach(li => {
    const c = parseFloat(li.dataset.chg), f = b.dataset.f;
    li.classList.toggle('off', (f === 'up' && c <= 0) || (f === 'down' && c >= 0));
  });
});

/* ---- Payments: Pay now ---- */

/* ---- Analytics ---- */
const fmt0 = n => '$' + Math.round(n).toLocaleString('en-US');
const fmt = n => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const CATS = [
  { n: 'Property Tax',   v: 739.65, c: '#8b3dff' },
  { n: 'Water & Sewage', v: 473.85, c: '#b98cff' },
  { n: 'Electricity',    v: 406.27, c: '#f08be6' },
  { n: 'Internet',       v: 169.43, c: '#7fb4ff' },
  { n: 'Transfers',      v: 797.07, c: '#c9c0e6' }
];
const SCALE = { week: .23, month: 1, year: 12 };
const TREND = {
  week:  { l: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], v: [120,85,240,60,310,95,150] },
  month: { l: ['Wk 1','Wk 2','Wk 3','Wk 4'], v: [710,540,890,446] },
  year:  { l: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], v: [2100,1980,2450,2300,2586,2200,2380,2150,2500,2420,2610,2700] }
};
let type = 'donut', period = 'month';

function donut(d, tot){
  const C = 2 * Math.PI * 70; let off = 0;
  const segs = d.map((x, i) => {
    const len = x.v / tot * C;
    const s = `<circle class="slice" tabindex="0" style="--i:${i}" cx="100" cy="100" r="70" fill="none" stroke="${x.c}" stroke-width="26" stroke-dasharray="${len - 2} ${C - len + 2}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"><title>${x.n}: ${fmt(x.v)}</title></circle>`;
    off += len; return s;
  }).join('');
  return `<svg viewBox="0 0 200 200" class="donut" role="img" aria-label="Spending by category">${segs}<text x="100" y="96" text-anchor="middle" class="dl">Total</text><text x="100" y="120" text-anchor="middle" class="dv" data-count="${tot}" data-dec="0" data-pre="$"></text><text x="100" y="138" text-anchor="middle" class="dp"></text></svg>`;
}
function bars(d){
  const max = Math.max(...d.map(x => x.v));
  return '<div class="bars">' + d.map((x, i) => `<div class="bar"><span>${x.n}</span><div class="track"><i style="width:${x.v / max * 100}%;background:${x.c};animation-delay:${i * 60}ms"></i></div><b data-count="${x.v}" data-dec="0" data-pre="$"></b></div>`).join('') + '</div>';
}
function line(t){
  const W = 400, H = 200, pl = 18, pr = 18, pt = 12, pb = 28, vals = t.v, max = Math.max(...vals) * 1.1;
  const x = i => pl + i * (W - pl - pr) / (vals.length - 1), y = v => pt + (1 - v / max) * (H - pt - pb);
  const path = vals.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
  const area = path + `L${x(vals.length - 1)} ${H - pb}L${x(0)} ${H - pb}Z`;
  const grid = [0, 1, 2, 3].map(i => { const g = pt + i * (H - pt - pb) / 3; return `<line x1="${pl}" x2="${W - pr}" y1="${g}" y2="${g}" class="grid"/>`; }).join('');
  const dots = vals.map((v, i) => `<circle style="--i:${i}" cx="${x(i)}" cy="${y(v)}" r="3.5" class="pt"><title>${t.l[i]}: $${v.toLocaleString('en-US')}</title></circle><text style="--i:${i}" x="${x(i)}" y="${H - 8}" text-anchor="middle" class="xl">${t.l[i]}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="linechart" role="img" aria-label="Spending over time">${grid}<line class="guide" x1="0" x2="0" y1="${pt}" y2="${H - pb}"/><path d="${area}" class="area"/><path d="${path}" class="ln" pathLength="1"/>${dots}</svg>`;
}
function renderChart(){
  const f = SCALE[period], d = CATS.map(x => ({ ...x, v: Math.round(x.v * f * 100) / 100 }));
  const tot = d.reduce((a, x) => a + x.v, 0), t = TREND[period];
  $('#a-total').dataset.count = type === 'line' ? t.v.reduce((a, b) => a + b, 0) : tot;
  $('#a-total').dataset.pre = '$';
  $('#chart').innerHTML = type === 'donut' ? donut(d, tot) : type === 'bar' ? bars(d) : line(t);
  $('#legend').innerHTML = type === 'donut' ? d.map(x => `<li><i style="background:${x.c}"></i><span>${x.n}</span><b data-count="${x.v}" data-pre="$"></b><small data-count="${Math.round(x.v / tot * 100)}" data-dec="0" data-suf="%"></small></li>`).join('') : '';
  $('#chart-wrap').classList.toggle('has-legend', type === 'donut');
  bindChartHover(d, tot, t);
  runCounts($('[data-view=analytics]'));
}
$$('#seg-type button').forEach(b => b.onclick = () => { setChartType(b.dataset.type); renderChart(); });
$$('#seg-period button').forEach(b => b.onclick = () => { period = b.dataset.period; $$('#seg-period button').forEach(x => x.setAttribute('aria-pressed', x === b)); renderChart(); });

/* ---- Chart tooltip + hover ---- */
const ctip = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'ctip' }));
function tipShow(e, html){
  ctip.innerHTML = html; ctip.classList.add('show');
  let x = e.clientX + 16; if (x + ctip.offsetWidth > innerWidth - 8) x = e.clientX - ctip.offsetWidth - 16;
  ctip.style.left = x + 'px'; ctip.style.top = Math.max(8, e.clientY - ctip.offsetHeight - 14) + 'px';
}
function tipHide(){ ctip.classList.remove('show'); }
function setChartType(t){ type = t; $$('#seg-type button').forEach(x => x.setAttribute('aria-pressed', x.dataset.type === t)); }
function bindChartHover(d, tot, t){
  const chart = $('#chart');
  if (type === 'donut'){
    const svg = chart.querySelector('svg'), segs = [...svg.querySelectorAll('.slice')], lis = $$('#legend li');
    const dl = svg.querySelector('.dl'), dv = svg.querySelector('.dv'), dp = svg.querySelector('.dp');
    const show = i => {
      svg.classList.add('hov'); segs.forEach((s, j) => s.classList.toggle('on', j === i)); lis.forEach((l, j) => l.classList.toggle('on', j === i));
      cancelAnimationFrame(dv._r); dl.textContent = d[i].n; dv.textContent = fmt0(d[i].v); dp.textContent = Math.round(d[i].v / tot * 100) + '% of total';
    };
    const hide = () => {
      svg.classList.remove('hov'); segs.forEach(s => s.classList.remove('on')); lis.forEach(l => l.classList.remove('on'));
      cancelAnimationFrame(dv._r); dl.textContent = 'Total'; dv.textContent = fmt0(tot); dp.textContent = '';
    };
    segs.forEach((s, i) => { s.onmouseenter = s.onfocus = () => show(i); s.onmouseleave = s.onblur = hide; });
    lis.forEach((l, i) => { l.onmouseenter = () => show(i); l.onmouseleave = hide; });
  } else if (type === 'bar'){
    const wrap = chart.querySelector('.bars'), rows = [...wrap.querySelectorAll('.bar')];
    rows.forEach((r, i) => {
      const x = d[i];
      r.onmousemove = e => { wrap.classList.add('hov'); rows.forEach((o, j) => o.classList.toggle('on', j === i));
        tipShow(e, `<b><i style="background:${x.c}"></i>${x.n}</b><span>${fmt(x.v)} · ${Math.round(x.v / tot * 100)}% of total</span>`); };
      r.onmouseleave = () => { wrap.classList.remove('hov'); r.classList.remove('on'); tipHide(); };
    });
  } else {
    const svg = chart.querySelector('svg'), pts = [...svg.querySelectorAll('.pt')], guide = svg.querySelector('.guide'), n = t.v.length;
    svg.onmousemove = e => {
      const r = svg.getBoundingClientRect(), xv = (e.clientX - r.left) / r.width * 400;
      const i = Math.max(0, Math.min(n - 1, Math.round((xv - 18) / 364 * (n - 1))));
      const gx = 18 + i * 364 / (n - 1);
      guide.setAttribute('x1', gx); guide.setAttribute('x2', gx); svg.classList.add('hov');
      pts.forEach((p, j) => p.classList.toggle('on', j === i));
      const ch = i ? (t.v[i] - t.v[i - 1]) / t.v[i - 1] * 100 : null;
      tipShow(e, `<b>${t.l[i]}</b><span>${fmt0(t.v[i])}${ch === null ? '' : ' · ' + (ch >= 0 ? '+' : '−') + Math.abs(ch).toFixed(1) + '% vs previous'}</span>`);
    };
    svg.onmouseleave = () => { svg.classList.remove('hov'); pts.forEach(p => p.classList.remove('on')); tipHide(); };
  }
}

/* ---- Search ---- */
const P = (t, s, i, go, kw = '', fn) => ({ t, s, k: 'Page', i, go, kw, fn });
const INDEX = [
  P('Dashboard', 'Balance, markets and activity', 'home', '#dashboard', 'home overview'),
  P('Wallet', 'Cards and accounts', 'wallet', '#wallet', 'cards accounts'),
  P('Payments', 'Scheduled bills', 'card', '#payments', 'bills pay'),
  P('Analytics', 'Spending charts', 'chart', '#analytics', 'spending reports'),
  P('Markets', 'Token prices', 'trend', '#markets', 'crypto tokens trading'),
  P('Settings', 'Appearance and preferences', 'gear', '#settings', 'preferences'),
  { t: 'Dark mode', s: 'Settings · Appearance', k: 'Setting', i: 'gear', go: '#settings', kw: 'theme night' },
  { t: 'Reduce motion', s: 'Settings · Appearance', k: 'Setting', i: 'gear', go: '#settings', kw: 'animation accessibility' },
  ...['donut', 'bar', 'line'].map(c => ({ t: c[0].toUpperCase() + c.slice(1) + ' chart', s: 'Analytics', k: 'Chart', i: 'chart', go: '#analytics', kw: 'graph', fn: () => setChartType(c) })),
  ...[['Bitcoin', 'BTC', '$97,420.50'], ['Ethereum', 'ETH', '$3,412.18'], ['Solana', 'SOL', '$214.67'], ['BNB', 'BNB', '$688.30'], ['Cardano', 'ADA', '$0.92'], ['USD Coin', 'USDC', '$1.00']]
    .map(([n, k, p]) => ({ t: n, s: k + ' · ' + p, k: 'Token', i: 'trend', go: '#markets', kw: k })),
  ...[['Property Tax', '$739.65 · Due on the 1st'], ['Water & Sewage', '$473.85 · Due on the 5th'], ['Electricity', '$406.27 · Due on the 10th'], ['Internet', '$169.43 · Due on the 15th']]
    .map(([n, s]) => ({ t: n, s, k: 'Payment', i: 'card', go: '#payments', kw: 'bill' })),
  ...['Guy Hawkins', 'Savannah', 'Devon Lane', 'Cody Fisher'].map(n => ({ t: n, s: 'Quick send contact', k: 'Contact', i: 'user', go: '#dashboard', kw: 'send transfer' })),
  { t: 'Cody Fisher', s: '−$396.84 · 5/27/2026', k: 'Transaction', i: 'transfer', go: '#dashboard', kw: 'transaction' },
  { t: 'Devon Lane', s: '−$400.23 · 5/27/2026', k: 'Transaction', i: 'transfer', go: '#dashboard', kw: 'transaction' },
  { t: 'Savannah', s: '+$351.02 · 5/25/2026', k: 'Transaction', i: 'transfer', go: '#dashboard', kw: 'transaction' },
  { t: 'Checking', s: '•••• 4821', k: 'Account', i: 'wallet', go: '#wallet', kw: 'account debit' },
  { t: 'Savings', s: '•••• 1093', k: 'Account', i: 'wallet', go: '#wallet', kw: 'account' },
  ...['Emergency Fund', 'New Laptop', 'Travel'].map(n => ({ t: n, s: 'Savings goal', k: 'Goal', i: 'chart', go: '#dashboard', kw: 'goal saving' }))
];
const q = $('#q'), box = $('#results'), clr = $('#q-clear'), mic = $('#q-mic');
let hits = [], act = 0;
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
function mark(t, s){ const i = t.toLowerCase().indexOf(s); return i < 0 || !s ? esc(t) : esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + s.length)) + '</mark>' + esc(t.slice(i + s.length)); }
function find(s){
  if (!s) return INDEX.filter(x => x.k === 'Page').slice(0, 6);
  const r = [];
  INDEX.forEach((x, n) => {
    const t = x.t.toLowerCase(); let sc = -1;
    if (t.startsWith(s)) sc = 0; else if (t.split(/\s+/).some(w => w.startsWith(s))) sc = 1; else if (t.includes(s)) sc = 2;
    else if ((x.kw + ' ' + x.s + ' ' + x.k).toLowerCase().includes(s)) sc = 3;
    if (sc >= 0) r.push([sc, n, x]);
  });
  return r.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 8).map(a => a[2]);
}
function paint(){
  const s = q.value.trim().toLowerCase(); hits = find(s); act = 0;
  box.innerHTML = hits.length
    ? (s ? '' : '<div class="rhead">Quick links</div>') + hits.map((x, i) => `<button class="res${i ? '' : ' active'}" role="option" data-i="${i}"><span class="tile"><svg class="ic"><use href="#i-${x.i}"/></svg></span><span class="rt"><b>${mark(x.t, s)}</b><small>${esc(x.s)}</small></span><span class="kind">${x.k}</span></button>`).join('')
    : `<div class="empty">No results for “${esc(q.value.trim())}”</div>`;
  showPop(box); q.setAttribute('aria-expanded', 'true'); clr.hidden = !q.value;
}
function closeSearch(){ hidePop(box); q.setAttribute('aria-expanded', 'false'); }
function mark1(i){ act = i; $$('#results .res').forEach((b, j) => b.classList.toggle('active', j === i)); const el = $$('#results .res')[i]; if (el) el.scrollIntoView({ block: 'nearest' }); }
function pick(i){
  const x = hits[i]; if (!x) return;
  q.value = ''; clr.hidden = true; closeSearch(); q.blur();
  if (x.fn) x.fn();
  if (x.go === '#analytics' && location.hash === '#analytics') renderChart(); else location.hash = x.go;
}
q.addEventListener('input', paint);
q.addEventListener('focus', paint);
q.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') { e.preventDefault(); if (hits.length) mark1((act + 1) % hits.length); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); if (hits.length) mark1((act - 1 + hits.length) % hits.length); }
  else if (e.key === 'Enter') { e.preventDefault(); pick(act); }
  else if (e.key === 'Escape') { q.value = ''; clr.hidden = true; closeSearch(); q.blur(); }
});
box.addEventListener('mousemove', e => { const b = e.target.closest('.res'); if (b && +b.dataset.i !== act) mark1(+b.dataset.i); });
box.addEventListener('mousedown', e => { const b = e.target.closest('.res'); if (b) { e.preventDefault(); pick(+b.dataset.i); } });
clr.onclick = () => { q.value = ''; clr.hidden = true; q.focus(); paint(); };
document.addEventListener('click', e => { if (!$('#searchbox').contains(e.target)) closeSearch(); });
document.addEventListener('keydown', e => {
  const typing = /input|textarea/i.test(document.activeElement.tagName);
  if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); q.focus(); q.select(); }
});
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
mic.onclick = () => {
  if (!SR) { toast('Voice search is not supported in this browser.'); return; }
  const r = new SR(); r.lang = 'en-US';
  r.onresult = e => { q.value = e.results[0][0].transcript.replace(/[.?!]$/, ''); q.focus(); paint(); };
  r.onerror = () => toast('Could not access the microphone.');
  r.onend = () => mic.classList.remove('live');
  mic.classList.add('live'); try { r.start(); } catch (e) { mic.classList.remove('live'); }
};
$('#open-profile').onclick = () => { location.hash = '#settings'; };

/* ---- Money: balances, transactions, forms ---- */
const r2 = n => Math.round(n * 100) / 100;
const ord = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const ini = n => n.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
const ST = { checking: 8240.15, savings: 4240.35, spend: 2586.27 };
const CONTACTS = ['Guy Hawkins', 'Savannah', 'Devon Lane', 'Cody Fisher'];
const BILLS = [{ n: 'Property Tax', a: 739.65, d: 1 }, { n: 'Water & Sewage', a: 473.85, d: 5 }, { n: 'Electricity', a: 406.27, d: 10 }, { n: 'Internet', a: 169.43, d: 15 }];
const TX = [
  { n: 'Cody Fisher', g: 'Yesterday', t: '5/27/2026', a: -396.84 }, { n: 'Devon Lane', g: 'Yesterday', t: '5/27/2026', a: -400.23 },
  { n: 'Savannah', g: '25 May', t: '5/25/2026', a: 351.02 }, { n: 'Electricity', g: '25 May', t: '5/25/2026', a: -406.27 },
  { n: 'Guy Hawkins', g: '22 May', t: '5/22/2026', a: -120 }, { n: 'Salary', g: '20 May', t: '5/20/2026', a: 2400 },
  { n: 'Internet', g: '20 May', t: '5/20/2026', a: -169.43 }, { n: 'Water & Sewage', g: '18 May', t: '5/18/2026', a: -473.85 }
];
function setNum(sel, v){
  const el = $(sel); if (!el) return;
  el.dataset.from = el.dataset.count || 0; el.dataset.count = r2(v); countUp(el);
}
function refreshBalances(){
  setNum('.hero .bal strong', ST.checking + ST.savings); setNum('#acc-checking', ST.checking);
  setNum('#chip-spend', ST.spend); setNum('#avail', ST.checking);
}
const txRow = t => {
  const o = t.a < 0, v = Math.abs(t.a);
  return `<li><span class="avatar sm">${esc(ini(t.n))}</span><div><b>${esc(t.n)}</b><small>${t.t}</small></div><em class="${o ? 'out' : 'in'}" data-count="${v.toFixed(2)}" data-pre="${o ? '−' : '+'}$">${o ? '−' : '+'}${fmt(v)}</em></li>`;
};
function txHTML(list){
  const gs = [];
  list.forEach(t => { let g = gs.find(x => x.g === t.g); if (!g) gs.push(g = { g: t.g, items: [] }); g.items.push(t); });
  return gs.map(g => `<h3>${g.g}</h3><ul class="tx">${g.items.map(txRow).join('')}</ul>`).join('');
}
let txFilter = 'all';
function renderTx(){
  $('#recent').innerHTML = txHTML(TX.slice(0, 5));
  const l = TX.filter(t => txFilter === 'all' || (txFilter === 'out' ? t.a < 0 : t.a > 0));
  $('#tx-all').innerHTML = l.length ? txHTML(l) : '<div class="empty">No transactions to show</div>';
}
function addTx(n, a){ TX.unshift({ n, g: 'Today', t: new Date().toLocaleDateString('en-US'), a }); renderTx(); }
function spend(a){ ST.checking = r2(ST.checking - a); ST.spend = r2(ST.spend + a); refreshBalances(); }
$$('#seg-tx button').forEach(b => b.onclick = () => {
  txFilter = b.dataset.f; $$('#seg-tx button').forEach(x => x.setAttribute('aria-pressed', x === b)); renderTx(); runCounts($('#tx-all'));
});

/* bills + contacts in the DOM */
function addPerson(n){
  const last = $('.people .person:last-child');
  last.insertAdjacentHTML('afterend', `<button class="person" data-contact="${esc(n)}"><span class="avatar">${esc(ini(n))}</span>${esc(n)}</button>`);
}
function addBill(b){
  BILLS.push(b);
  $('.bills .bill.add').insertAdjacentHTML('beforebegin', `<button class="bill" data-biller="${esc(b.n)}"><span class="tile"><svg class="ic"><use href="#i-card"/></svg></span><span><b>${esc(b.n)}</b><small>${fmt(b.a)} / month</small></span></button>`);
  $('.pay').insertAdjacentHTML('beforeend', `<li><span class="tile"><svg class="ic"><use href="#i-card"/></svg></span><div><b>${esc(b.n)}</b><small>Due on the ${ord(b.d)} · ${fmt(b.a)}</small></div><button class="paybtn" data-pay="${esc(b.n)}">Pay now</button></li>`);
  setNum('#pay-total', BILLS.reduce((a, x) => a + x.a, 0)); $('#pay-count').textContent = BILLS.length; fillSelects();
}
function markPaid(n){ $$('.paybtn[data-pay]').forEach(b => { if (b.dataset.pay === n) { b.textContent = 'Paid'; b.disabled = true; } }); }

/* move-money form */
const MODES = { transfer: 'Send money', pay: 'Pay now', withdraw: 'Withdraw', schedule: 'Schedule payment' };
let mode = 'transfer';
function fillSelects(){
  const r = $('#f-recipient').value, b = $('#f-biller').value;
  $('#f-recipient').innerHTML = CONTACTS.map(c => `<option>${esc(c)}</option>`).join('') + '<option value="__new">+ New recipient…</option>';
  $('#f-biller').innerHTML = BILLS.map(x => `<option>${esc(x.n)}</option>`).join('');
  if (r) $('#f-recipient').value = r; if (b) $('#f-biller').value = b;
}
$('#f-day').innerHTML = Array.from({ length: 28 }, (_, i) => `<option value="${i + 1}">${ord(i + 1)}</option>`).join('');
function syncNew(){ $('#row-newname').hidden = !(mode === 'transfer' && $('#f-recipient').value === '__new'); }
function prefill(){ const b = BILLS.find(x => x.n === $('#f-biller').value); if (b && mode === 'pay') $('#f-amount').value = b.a.toFixed(2); }
function showForm(){ $('#move-form').hidden = false; $('#seg-move').hidden = false; $('#move-done').hidden = true; }
function setMove(m, o = {}){
  mode = m; showForm();
  $$('#seg-move button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m));
  $$('#move-form .f[data-for]').forEach(f => f.hidden = !f.dataset.for.split(' ').includes(m));
  $('#f-submit').textContent = MODES[m]; $('#amt-label').textContent = m === 'schedule' ? 'Monthly amount' : 'Amount';
  $('#f-err').hidden = true; ['#f-amount', '#f-note', '#f-newname', '#f-bname'].forEach(s => $(s).value = '');
  if (o.recipient) $('#f-recipient').value = o.recipient;
  if (o.biller) $('#f-biller').value = o.biller;
  syncNew(); prefill();
}
function openMove(m, o){ setMove(m, o); if (location.hash === '#transfer') runCounts($('[data-view=transfer]')); else location.hash = '#transfer'; }
$$('#seg-move button').forEach(b => b.onclick = () => setMove(b.dataset.m));
$('#f-recipient').onchange = syncNew; $('#f-biller').onchange = prefill;
$('#done-again').onclick = () => setMove(mode);
$('#move-form').onsubmit = e => {
  e.preventDefault();
  const err = m => { const p = $('#f-err'); p.textContent = m; p.hidden = false; };
  const amt = r2(parseFloat($('#f-amount').value.replace(/,/g, '')));
  if (!(amt > 0)) return err('Enter an amount greater than $0.00.');
  if (mode !== 'schedule' && amt > ST.checking) return err(`Amount exceeds your available balance of ${fmt(ST.checking)}.`);
  let title, msg;
  if (mode === 'transfer'){
    let n = $('#f-recipient').value;
    if (n === '__new'){
      n = $('#f-newname').value.trim().replace(/\s+/g, ' ');
      if (n.length < 2) return err('Enter the recipient’s name.');
      if (!CONTACTS.includes(n)){ CONTACTS.push(n); fillSelects(); addPerson(n); }
    }
    spend(amt); addTx(n, -amt); title = 'Transfer sent'; msg = `${fmt(amt)} was sent to ${n}.`;
  } else if (mode === 'pay'){
    const n = $('#f-biller').value; spend(amt); addTx(n, -amt); markPaid(n); title = 'Payment made'; msg = `${fmt(amt)} was paid to ${n}.`;
  } else if (mode === 'withdraw'){
    spend(amt); addTx('Withdrawal', -amt); title = 'Withdrawal requested'; msg = `${fmt(amt)} will be sent to ${$('#f-dest').value}.`;
  } else {
    const n = $('#f-bname').value.trim().replace(/\s+/g, ' '), d = +$('#f-day').value;
    if (n.length < 2) return err('Enter a biller name.');
    if (BILLS.some(b => b.n.toLowerCase() === n.toLowerCase())) return err('That biller is already scheduled.');
    addBill({ n, a: amt, d }); title = 'Payment scheduled'; msg = `${n} · ${fmt(amt)} on the ${ord(d)} of each month.`;
  }
  $('#done-title').textContent = title; $('#done-msg').textContent = msg;
  $('#move-form').hidden = true; $('#seg-move').hidden = true; $('#move-done').hidden = false;
};
document.addEventListener('click', e => {
  const pb = e.target.closest('[data-pay]');
  if (pb) {
    if (pb.disabled) return;
    const bill = BILLS.find(x => x.n === pb.dataset.pay);
    if (bill.a > ST.checking) { toast('Not enough balance to pay ' + bill.n + '.'); return; }
    spend(bill.a); addTx(bill.n, -bill.a); pb.textContent = 'Paid'; pb.disabled = true; toast(`Paid ${fmt(bill.a)} to ${bill.n}.`); return;
  }
  const m = e.target.closest('[data-move]'); if (m) { e.preventDefault(); openMove(m.dataset.move); return; }
  const c = e.target.closest('[data-contact]'); if (c) { openMove('transfer', { recipient: c.dataset.contact }); return; }
  const b = e.target.closest('[data-biller]'); if (b) openMove('pay', { biller: b.dataset.biller });
});
INDEX.push(
  P('Transfer money', 'Send to a contact', 'transfer', '#transfer', 'send', () => setMove('transfer')),
  P('Pay a bill', 'Pay a scheduled biller', 'card', '#transfer', 'pay bill', () => setMove('pay')),
  P('Withdraw', 'Move money out', 'download', '#transfer', 'cash atm', () => setMove('withdraw')),
  P('Transactions', 'All account activity', 'transfer', '#transactions', 'history activity')
);
$$('[data-tip-pos=right]').forEach(el => el.addEventListener('mouseenter', () => { el.dataset.tipFit = el.getBoundingClientRect().right + 80 > innerWidth ? 'below' : ''; }));
fillSelects(); setMove('transfer'); renderTx();

/* ---- Pages (hash routing) ---- */
const views = $$('[data-view]');
function route(){
  const id = (location.hash || '#dashboard').slice(1);
  const v = views.find(x => x.dataset.view === id) || views[0];
  views.forEach(x => x.hidden = x !== v);
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === v.dataset.view));
  closeNotif(); tipHide(); scrollTo(0, 0);
  if (v.dataset.view !== 'transfer') showForm();
  if (v.dataset.view === 'analytics') renderChart(); else runCounts(v);
}
addEventListener('hashchange', route);
route();
