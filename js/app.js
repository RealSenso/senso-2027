/* Page switching, the one shared animation loop, table colour and toast. */
window.App = (() => {
  const $ = s => document.querySelector(s), body = document.body, root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const VIEWS = { today: () => Book, dashboard: () => Dashboard, year: () => Year, goals: () => Pages.goals, lists: () => Pages.lists };
  const mounted = new Set();
  let view = null, ready = false, raf = 0, last = 0, busy = false, wanted = null;

  /* ---- the live world behind every page but the book: it gathers from dust as that page fills up ---- */
  const share = (n, of) => of ? n / of : 0, all = () => Store.stats('all').overall;
  const SKY = { dashboard: ['r', all], year: ['h', all], goals: ['c', () => share(Object.values(Store.goals()).filter(Boolean).length, GOALS.length)], lists: ['l', () => { const L = Store.lists().flatMap(l => l.items); return share(L.filter(x => x.on).length, L.length); }] };
  const sky = $('#sky'), sg = sky.getContext('2d'), so = { t: 0, p: 0, x: -9, y: -9, hot: 0, lx: 0, ly: 0, px: 1 };
  let goal = 0, drawn = 0, stirred = 0;
  function backdrop(now) {
    if (!SKY[view]) return false;
    if (now - drawn < 30) return true; // half the frames: the grains drift too slowly to tell
    const [k] = SKY[view], w = innerWidth, h = innerHeight; if (sky.width != w || sky.height != h) { sky.width = w; sky.height = h; sky.dataset.k = ''; }
    const b = sky.getBoundingClientRect(), x = (ctx.sx - b.left) / b.width, m = view == 'year' ? -1 : 1; // css moves and mirrors the picture
    so.p = App.calm ? goal : so.p + (goal - so.p) * Math.min(1, (now - drawn) / 500); drawn = now;
    so.t = App.calm ? 3 : ctx.t; so.px = Math.max(.8, h / 760); so.x = m < 0 ? 1 - x : x; so.y = 1 - (ctx.sy - b.top) / b.height; so.hot = App.calm ? 0 : ctx.heat; so.lx = -ctx.lx * .03 * m; so.ly = ctx.ly * .03;
    if (Scenes.render(k, w, h, so)) sg.drawImage(Scenes.canvas, 0, 0, w, h, 0, 0, w, h);
    else if (sky.dataset.k != k) { const s = Scenes.still(k, w, h); sg.drawImage(s, 0, 0); s.width = 0; } sky.dataset.k = k;
    return !App.calm && now - stirred < 20000; // rests after 20 quiet seconds
  }

  /* ---- shared loop: runs only while something moves ---- */
  const ctx = { t: 0, dt: 0, lx: 0, ly: 0, mx: -1, my: -1, sx: -1, sy: -1, moved: 0, heat: 0 }; // sx, sy trail the pointer; heat is how hard it stirs the dust, quick to rise and slow to settle
  let tx = 0, ty = 0;
  function frame(now) {
    raf = 0;
    if (document.hidden) return;
    ctx.dt = Math.min(.05, (now - last) / 1000); last = now; ctx.t += ctx.dt;
    const k = App.calm ? 1 : 1 - Math.exp(-5 * ctx.dt);
    ctx.lx += (tx - ctx.lx) * k; ctx.ly += (ty - ctx.ly) * k; ctx.sx += (ctx.mx - ctx.sx) * k; ctx.sy += (ctx.my - ctx.sy) * k; const stir = Math.min(1, Math.hypot(ctx.mx - ctx.sx, ctx.my - ctx.sy) / 140); ctx.heat += (stir - ctx.heat) * (1 - Math.exp(-(stir > ctx.heat ? 12 : 2) * ctx.dt)); ctx.moved *= Math.exp(-2.5 * ctx.dt);
    const live = view && VIEWS[view]().frame?.(ctx);
    if (backdrop(now) || live) wake();
  }
  function wake() { if (!raf && ready && !document.hidden) { if (!last || performance.now() - last > 200) last = performance.now(); raf = requestAnimationFrame(frame); } }
  addEventListener('pointermove', e => { if (ctx.mx < 0 || e.pointerType == 'touch' && !e.buttons) { ctx.sx = e.clientX; ctx.sy = e.clientY; } ctx.mx = e.clientX; ctx.my = e.clientY; if (e.pointerType != 'touch' && !App.calm) { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; } ctx.moved = 1; stirred = performance.now(); wake(); }, { passive: true });
  root.addEventListener('pointerleave', () => { tx = ty = 0; });
  document.addEventListener('visibilitychange', wake);
  addEventListener('resize', wake);
  motion.addEventListener('change', () => { App.calm = motion.matches; tx = ty = 0; wake(); });

  /* ---- views: one breaks into dust the colour of the table, the next forms out of it ---- */
  const DOT = 2, dc = $('#dust'), dg = dc.getContext('2d');
  let grain, dots;
  function sift(W, H) { // each dot's moment to appear: soft clumps, a sweep from the left, and loose grains
    dc.width = W; dc.height = H; dots = dg.createImageData(W, H); grain = new Uint8Array(W * H);
    const N = 64, r = Float32Array.from({ length: N * N }, Math.random), s = x => x * x * (3 - 2 * x);
    const noise = (x, y) => { const a = x | 0, b = y | 0, u = s(x - a), v = s(y - b), at = (i, j) => r[(j % N) * N + i % N]; return (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v; };
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) grain[i] = 254 * (.32 * noise(x / 34, y / 34) + .13 * noise(x / 9, y / 9) + .25 * x / W + .3 * Math.random());
  }
  function dust(from, to, ms) {
    const W = Math.ceil(innerWidth / DOT), H = Math.ceil(innerHeight / DOT);
    if (dc.width != W || dc.height != H || !grain) sift(W, H);
    const px = new Uint32Array(dots.data.buffer), n = px.length, t0 = performance.now();
    return new Promise(done => (function step() {
      const k = Math.min(1, (performance.now() - t0) / ms), th = 255 * (from + (to - from) * k * k * (3 - 2 * k)), [r, g, b] = getComputedStyle(body).backgroundColor.match(/\d+/g), c = (255 << 24 | b << 16 | g << 8 | r) >>> 0, up = (k * 14 | 0) * W;
      for (let i = 0; i < n; i++) px[i] = grain[(i + up) % n] < th ? c : 0;
      dg.putImageData(dots, 0, 0);
      k < 1 ? requestAnimationFrame(step) : done();
    })());
  }
  function swap(v, first) {
    const mod = VIEWS[v]();
    if (view) { VIEWS[view]().hide(); $('#v-' + view).hidden = true; }
    view = v; body.dataset.v = v;
    const el = $('#v-' + v); el.hidden = false;
    document.querySelectorAll('#top nav button').forEach(b => b.dataset.v == v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    stirred = performance.now(); sky.width = sky.height = 0; // frees the backdrop, and starts the next one clean
    if (SKY[v]) { const s = Scenes.S[SKY[v][0]]; App.table(s.sky[0], true); root.style.setProperty('--veil', s.veil); so.p = 0; goal = SKY[v][1](); }
    if (!mounted.has(v)) { mounted.add(v); mod.mount(el); }
    mod.show(); if (!first) scrollTo(0, 0); wake();
  }
  async function show(v) {
    if (v == view) return;
    if (busy) { wanted = v; return; }
    if (App.calm || !view) return swap(v, !view);
    busy = true; await dust(0, 1, 520); swap(v); await dust(1, 0, 760);
    busy = false; if (wanted) { const n = wanted; wanted = null; show(n); }
  }
  const fromHash = () => { const v = location.hash.slice(1); return Object.hasOwn(VIEWS, v) ? v : 'today'; };
  $('#top nav').addEventListener('click', e => { const v = e.target.dataset.v; if (v && v != view) location.hash = v; });
  $('#brand').addEventListener('click', () => App.open(Book.day ?? Store.startIndex(), -1));
  addEventListener('hashchange', () => ready && show(fromHash()));

  /* ---- a fresh copy of the site every ten minutes, back at the same page. The private copy gets changes live, so it needs none ---- */
  const AGE = 6e5, QUIET = 3e4, HERE = 'senso27-at', born = Date.now(); let touched = born, back = null;
  try { back = JSON.parse(sessionStorage.getItem(HERE)); sessionStorage.removeItem(HERE); } catch { }
  if (!Number.isInteger(back?.day) || !Number.isInteger(back?.page)) back = null;
  for (const t of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove']) addEventListener(t, () => { touched = Date.now(); }, { passive: true, capture: true });
  // Not while something is being written, cropped, dragged or added, and not when the site can't be reached.
  const engaged = () => document.activeElement?.matches('input:not([type=checkbox]),textarea,[contenteditable]') || document.querySelector('dialog[open],.editing,#toast.on') || !document.hidden && Date.now() - touched < QUIET;
  async function refresh() {
    if (window.claude || Date.now() - born < AGE || !ready || engaged()) return;
    try { if (!(await fetch(location.pathname, { cache: 'no-store' })).ok) return; } catch { return; }
    if (engaged()) return;
    again();
  }
  function again() { try { sessionStorage.setItem(HERE, JSON.stringify({ day: Book.day ?? Store.startIndex(), page: view == 'today' ? Book.page : 0, y: scrollY })); } catch { } location.reload(); }
  setInterval(refresh, 15000);

  /* ---- linking devices, on the public copy only ---- */
  const syncing = $('#sync'), box = $('#link'), KEYED = /^#k=(.+)$/.exec(location.hash)?.[1];
  if (KEYED) history.replaceState(null, '', location.pathname); // the key must not stay in the address bar
  function linkBox(kind, key) {
    const say = { off: ['Sync your devices', 'No account needed. Your planner is locked on this device, then passed to your other devices through free public relays that can’t read it.', [['Not now'], ['Start syncing', () => { Sync.begin(Store.KEY); reopen(); }]]],
      join: ['Link this device?', 'This link joins this browser to a synced planner. Anything you already added here comes along. Only say yes if the link is your own.', [['Not now'], ['Link it', () => { Sync.join(key, Store.KEY); again(); }]]],
      on: ['Link another device', 'Scan this with your phone, or open the link on another device. Anyone who has it can see and change your planner, so keep it to yourself.', [['Stop syncing here', () => { Sync.stop(Store.KEY); again(); }], ['Copy link', copy], ['Done']]] }[kind];
    box.innerHTML = '<h2 id="link-h"></h2><p></p><canvas hidden></canvas><input readonly hidden aria-label="Link for your other devices"><div></div>'; const [h, p, cv, field, row] = box.children; h.textContent = say[0]; p.textContent = say[1];
    if (kind == 'on') { const q = Keys.qr(Sync.link()), n = q.length + 8, g = cv.getContext('2d'); cv.hidden = field.hidden = false; field.value = Sync.link(); cv.width = cv.height = n * 8; g.fillStyle = '#fff'; g.fillRect(0, 0, n * 8, n * 8); g.fillStyle = '#000'; q.forEach((r, y) => r.forEach((on, x) => on && g.fillRect((x + 4) * 8, (y + 4) * 8, 8, 8))); }
    say[2].forEach(([t, fn], i) => { const b = document.createElement('button'); b.className = i && i == say[2].length - 1 ? 'pill' : 'pill ghost'; b.textContent = t; b.onclick = () => fn ? fn(b, field) : box.close(); row.append(b); });
    if (!box.open) box.showModal();
  }
  async function copy(b, field) { try { await navigator.clipboard.writeText(field.value); b.textContent = 'Copied'; } catch { field.select(); } }
  const reopen = () => { try { sessionStorage.setItem('senso27-link', '1'); } catch { } again(); };
  box.addEventListener('click', e => { if (e.target == box) box.close(); });
  syncing.addEventListener('click', () => linkBox(Sync.on ? 'on' : 'off'));
  function linked() {
    if (window.claude || !window.crypto?.subtle) return; syncing.hidden = false; const face = () => { syncing.dataset.on = Sync.on; syncing.title = Store.status.text; }; face(); Store.subscribe(e => e.kind == 'status' && face());
    if (KEYED && Sync.valid(KEYED) && !Sync.same(KEYED)) linkBox('join', KEYED); else try { if (sessionStorage.getItem('senso27-link')) { sessionStorage.removeItem('senso27-link'); linkBox('on'); } } catch { }
  }

  let toastTimer;
  const App = {
    calm: motion.matches, wake, back,
    async open(day, page) { if (view != 'today') { location.hash = 'today'; await show('today'); } Book.open(day, page); wake(); },
    table(color, dark) { root.style.setProperty('--table', color); body.classList.toggle('dark', !!dark); },
    toast(message, undo) {
      const t = $('#toast'), b = t.lastElementChild; t.firstElementChild.textContent = message; b.hidden = !undo;
      b.onclick = () => { undo(); t.classList.remove('on'); }; t.classList.add('on');
      clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 6000);
    }
  };

  addEventListener('DOMContentLoaded', async () => {
    Scenes.start();
    try { await Store.load(); } catch { $('#load').textContent = 'Your year didn’t load. Reload the page to try again.'; return; }
    ready = true; Store.subscribe(() => { if (SKY[view]) { goal = SKY[view][1](); stirred = performance.now(); wake(); } }); $('#load').remove(); show(fromHash()); if (back) scrollTo(0, back.y || 0); linked();
  });
  return App;
})();
