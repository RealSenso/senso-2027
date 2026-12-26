/* The year as twelve ridges on another world, January farthest back. Every day lifts its own bit of ground. */
window.Year = (() => {
  // from the hazy horizon to the dark ground at your feet
  const MONTHS = [['January', '#666dab'], ['February', '#6962a6'], ['March', '#74579e'], ['April', '#7f4e91'], ['May', '#844680'], ['June', '#803f6c'], ['July', '#6f395f'], ['August', '#593458'], ['September', '#453056'], ['October', '#332b53'], ['November', '#222449'], ['December', '#121736']];
  const FULL = { weekday: 'long', day: 'numeric', month: 'long' };
  let root, stage, cv, g, pin, slider, labels, bar, size, unsub, grain, grainFill, shown = -1;
  let T = 0, drift, W = 0, H = 0, left = 0, k = 1, age = 0, pick = 0, reached = -1, sunDay = 0, sunR = 0, sunGlow, lean = 0, tilt = 0, dirty = true;
  let up, to, bump, xs, ys; // one number per day
  const ridges = MONTHS.map(() => ({ from: 0, n: 0, y: 0, lift: 0, roll: 0, path: null, paint: null, done: null, stale: true }));
  const at = { x: 0, y: 0 }, aim = { on: false, x: 0, y: 0, v: 0, t: 0 };

  const date = (d, o) => { const [y, m, n] = d.split('-'); return new Date(y, m - 1, n).toLocaleDateString('en-GB', o); };
  // the last days of 2026 are the foot of January's ridge
  const month = i => { const d = Store.DAYS[i].d; return d < '2027' ? 0 : +d.slice(5, 7) - 1; };
  const roll = (x, m) => (Math.sin(x * .0048 + m * 2.3) * .62 + Math.sin(x * .0112 + m * 4.1) * .38) * ridges[m].roll * Math.min(1, .12 + Math.max(0, x) / left * .5); // calmer on the left, where the names sit

  function mount(el) {
    root = el;
    el.innerHTML = `<div class="yr"><canvas width="0" height="0" role="slider" tabindex="0" aria-label="Day of the year" aria-valuemin="1"></canvas>
      <div class="yr-title"><h1>The lay of the <em>year</em></h1><p></p></div>
      <div class="yr-names" aria-hidden="true">${MONTHS.map(([n]) => `<span><b>${n.slice(0, 3)}</b>${n.length > 3 ? `<i>${n.slice(3)}</i>` : ''}</span>`).join('')}</div>
      <i class="yr-pin" aria-hidden="true"></i>
      <div class="yr-bar"><p><b></b><span></span></p><button class="pill">Open this day</button></div></div>`;
    stage = el.firstElementChild; cv = slider = el.querySelector('canvas'); g = cv.getContext('2d'); pin = el.querySelector('.yr-pin'); labels = [...el.querySelectorAll('.yr-names span')]; bar = el.querySelector('.yr-bar p');
    const n = Store.DAYS.length; up = new Float32Array(n); to = new Float32Array(n); bump = new Float32Array(n); xs = new Float32Array(n); ys = new Float32Array(n);
    for (let i = 0; i < n; i++) { const r = ridges[month(i)]; if (!r.n++) r.from = i; }
    slider.setAttribute('aria-valuemax', n);
    const spot = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    cv.addEventListener('pointermove', e => {
      if (e.pointerType != 'mouse') return;
      // a quick sweep down is someone heading for the button, so it must not change the pick on the way
      const [x, y] = spot(e), dt = Math.max(1, e.timeStamp - aim.t); aim.v = Math.max(aim.v * .5, (y - aim.y) / dt); aim.t = e.timeStamp; aim.x = x; aim.y = y; aim.on = true; App.wake();
    });
    cv.addEventListener('pointerleave', () => { aim.on = false; });
    cv.addEventListener('click', e => { choose(nearest(...spot(e))); if (e.pointerType == 'mouse') App.open(pick, 0); });
    el.querySelector('.yr-bar button').addEventListener('click', () => App.open(pick, 0));
    size = new ResizeObserver(() => { layout(); App.wake(); });
  }

  function keys(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input,textarea,select')) return;
    const m = month(pick), r = ridges[m], jump = d => { const q = ridges[m + d]; return q ? q.from + Math.round((pick - r.from) / (r.n - 1) * (q.n - 1)) : pick; };
    const next = { ArrowLeft: () => pick - 1, ArrowRight: () => pick + 1, ArrowUp: () => jump(-1), ArrowDown: () => jump(1) }[e.key];
    if (next) { e.preventDefault(); aim.on = false; choose(Math.max(0, Math.min(Store.DAYS.length - 1, next()))); }
    else if (e.key == 'Enter' && e.target == slider) App.open(pick, 0);
  }

  function choose(i, force) {
    if (i == pick && !force) return;
    pick = i; const p = Math.round(Store.dayScore(i) * 100), day = date(Store.DAYS[i].d, FULL), [name, note] = bar.children;
    const word = i > reached && !p ? 'not reached yet' : i == Store.todayIndex() ? `today, ${p}% done` : `${p}% done`;
    name.textContent = W < 700 ? date(Store.DAYS[i].d, { ...FULL, weekday: 'short' }) : day; note.textContent = word; bar.style.setProperty('--p', p + '%');
    slider.setAttribute('aria-valuenow', i + 1); slider.setAttribute('aria-valuetext', `${day}, ${word}`); App.wake();
  }

  // the ridge whose paper is under the pointer, then the closest day on it
  function nearest(x, y) {
    let m = 0;
    for (let q = 11; q >= 0; q--) { const r = ridges[q], j = Math.max(0, Math.min(r.n - 1, (x - xs[r.from]) / (xs[r.from + 1] - xs[r.from]))), a = r.from + Math.floor(j), b = Math.min(a + 1, r.from + r.n - 1), f = j % 1; if (ys[a] * (1 - f) + ys[b] * f - 5 <= y) { m = q; break; } }
    const r = ridges[m]; return r.from + Math.max(0, Math.min(r.n - 1, Math.round((x - xs[r.from]) / (xs[r.from + 1] - xs[r.from]))));
  }

  function refresh() {
    const t = Store.todayIndex(); sunDay = Store.startIndex(); reached = t < 0 && !sunDay ? -1 : sunDay;
    let any = false; for (let i = 0; i < to.length; i++) { to[i] = Store.dayScore(i); any ||= to[i] > 0; }
    root.querySelector('.yr-title p').textContent = any ? 'Each ridge is a month. What you finish lifts the ground.' : 'Each ridge is a month, still low and quiet. What you finish lifts the ground.';
    choose(pick, true);
  }

  function layout() {
    W = stage.clientWidth; H = stage.clientHeight; if (!W) return;
    k = Math.min(1.5, devicePixelRatio); const w = Math.round(W * k), h = Math.round(H * k); if (cv.width != w || cv.height != h) { cv.width = w; cv.height = h; }
    const narrow = W < 700, top = H * (narrow ? .3 : .325), low = H - (narrow ? 112 : 122); left = narrow ? 66 : 138; const right = W - (narrow ? 18 : 46);
    sunR = narrow ? 5 : 7;
    sunGlow = g.createRadialGradient(0, 0, 0, 0, 0, sunR * 14); sunGlow.addColorStop(0, 'rgba(214,230,255,.85)'); sunGlow.addColorStop(.35, 'rgba(140,170,255,.26)'); sunGlow.addColorStop(1, 'rgba(140,170,255,0)');
    ridges.forEach((r, m) => {
      r.y = top + (low - top) * Math.pow(m / 11, 1.1); r.stale = true;
      const depth = .62 + m * .05; r.lift = Math.min(86, H * .115) * depth; r.roll = (narrow ? 11 : 17) * depth;
      // starlit at the crest, then falling into shadow, so each ridge stands off the one behind it
      r.paint = g.createLinearGradient(0, r.y - r.lift, 0, r.y + 46 + m * 3); r.paint.addColorStop(0, 'rgba(223,228,255,.26)'); r.paint.addColorStop(.45, 'rgba(120,120,200,0)'); r.paint.addColorStop(1, 'rgba(14,14,48,.55)');
      for (let j = 0; j < r.n; j++) xs[r.from + j] = left + (right - left) * j / (r.n - 1);
      labels[m].style.top = r.y - roll(60, m) + 'px';
    });
    dirty = true; choose(pick, true); // a narrow bar takes a shorter date
  }

  // smooth hills through every day: slopes flatten at tops and bottoms so no day overshoots its own height
  function shape(r, m) {
    // what was earned is solid ground, the rest stays dust
    const last = r.from + r.n - 1; r.done = g.createLinearGradient(xs[r.from], 0, xs[last], 0);
    for (let j = 0; j < r.n; j++) r.done.addColorStop(j / (r.n - 1), MONTHS[m][1] + Math.round(up[r.from + j] * 255).toString(16).padStart(2, '0'));
    const p = r.path = new Path2D(), step = (xs[r.from + r.n - 1] - left) / (r.n - 1), a = r.from, lead = W < 700 ? 13 : 30, pre = Math.ceil((left + 60) / lead), post = Math.ceil((W - xs[a + r.n - 1] + 60) / 40), n = pre + r.n + post;
    for (let j = 0; j < r.n; j++) { const i = a + j; ys[i] = r.y - roll(xs[i], m) - up[i] * r.lift - bump[i]; }
    const X = j => j < pre ? left - (pre - j) * lead : j < pre + r.n ? xs[a + j - pre] : xs[a + r.n - 1] + (j - pre - r.n + 1) * 40;
    // past the first and last day the ground runs out gently
    const Y = j => j < pre ? r.y - roll(X(j), m) - up[a] * r.lift * (.24 ** (pre - j)) : j < pre + r.n ? ys[a + j - pre] : r.y - roll(X(j), m) - up[a + r.n - 1] * r.lift * (.6 ** (j - pre - r.n + 1));
    let x0 = X(0), y0 = Y(0), d0 = 0, s0 = 0; p.moveTo(x0, H + 200); p.lineTo(x0, y0);
    for (let j = 1; j < n; j++) {
      const x1 = X(j), y1 = Y(j), s = (y1 - y0) / (x1 - x0), s1 = j + 1 < n ? (Y(j + 1) - y1) / (X(j + 1) - x1) : 0, d1 = s * s1 > 0 ? 2 * s * s1 / (s + s1) : 0, h = (x1 - x0) / 3;
      p.bezierCurveTo(x0 + h, y0 + d0 * h, x1 - h, y1 - d1 * h, x1, y1);
      x0 = x1; y0 = y1; d0 = d1;
    }
    p.lineTo(x0, H + 200); p.closePath(); r.stale = false;
  }

  const back = t => t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.1 * (t - 1) ** 3 + 1.1 * (t - 1) ** 2; // rises a touch too far, then settles
  const slide = m => lean * (m - 4) * 1.5;
  const rise = m => (1 - back((age - .15 - m * .085) / .95)) * (H - ridges[m].y + ridges[m].lift + 80);

  function draw() {
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H);
    drift.e = Math.sin(T * .05) * 60 + T * 2.4; drift.f = -T * 1.1; grainFill.setTransform(drift);
    const sunRidge = month(sunDay);
    ridges.forEach((r, m) => {
      if (r.stale) shape(r, m);
      const dx = slide(m), dy = rise(m) + tilt * (m - 4) * .5;
      if (m == sunRidge) sun(xs[sunDay] + dx, ys[sunDay] + dy);
      // three faint copies above the edge read as one soft shadow on the ridge behind
      g.fillStyle = 'rgba(4,3,18,.13)'; for (let q = 3; q; q--) { g.setTransform(k, 0, 0, k, (dx - lean * q * 1.5 + q) * k, (dy - q * 3.2) * k); g.fill(r.path); }
      g.setTransform(k, 0, 0, k, dx * k, dy * k); for (const f of [MONTHS[m][1], grainFill, r.done, r.paint]) { g.fillStyle = f; g.fill(r.path); } g.strokeStyle = 'rgba(214,224,255,.6)'; g.lineWidth = 1.2; g.stroke(r.path);
    });
  }
  // today: a star just clearing the ridge
  function sun(x, y) {
    const r = sunR; g.setTransform(k, 0, 0, k, x * k, (y - r * 1.6) * k); g.fillStyle = sunGlow; g.fillRect(-r * 14, -r * 14, r * 28, r * 28);
    g.fillStyle = '#f4f8ff'; g.beginPath(); g.arc(0, 0, r, 0, 7); for (const [a, b] of [[7, .5], [.5, 7]]) { g.moveTo(-r * a, 0); g.quadraticCurveTo(0, 0, 0, -r * b); g.quadraticCurveTo(0, 0, r * a, 0); g.quadraticCurveTo(0, 0, 0, r * b); g.quadraticCurveTo(0, 0, -r * a, 0); } g.fill();
  }

  function frame(c) {
    if (!W) return false;
    const calm = App.calm, ease = calm ? 1 : 1 - Math.exp(-9 * c.dt), slow = calm ? 1 : 1 - Math.exp(-4 * c.dt); age = calm ? 9 : age + c.dt;
    let busy = age < 2.3;
    if (aim.on) { aim.v *= Math.exp(-14 * c.dt); if (aim.v < .55) { choose(nearest(aim.x - slide(5), aim.y)); aim.on = false; } else busy = true; }
    const pm = month(pick);
    for (let m = 0; m < 12; m++) {
      const r = ridges[m];
      for (let i = r.from, e = r.from + r.n; i < e; i++) {
        const b = m == pm && Math.abs(i - pick) < 5 ? 11 * Math.exp(-((i - pick) ** 2) / 2.6) : 0, db = b - bump[i], du = to[i] - up[i];
        if (Math.abs(db) > .05) { bump[i] += db * ease; r.stale = true; } if (Math.abs(du) > .002 && age > .5 + m * .085) { up[i] += du * slow; r.stale = true; }
      }
      if (r.stale) busy = dirty = true;
    }
    const lx = calm ? 0 : c.lx, ly = calm ? 0 : c.ly; if (Math.abs(lx - lean) + Math.abs(ly - tilt) > .002) { lean = lx; tilt = ly; dirty = true; busy = true; }
    if (!calm) T += c.dt;
    if (dirty || busy || T - shown > .045) { draw(); dirty = false; shown = T; } // the grains drift too slowly to need every frame
    const x = xs[pick] + slide(pm), y = ys[pick] + rise(pm) + tilt * (pm - 4) * .5;
    if (Math.abs(x - at.x) + Math.abs(y - at.y) > .1) { const q = age < 2.3 ? 1 : calm ? 1 : 1 - Math.exp(-20 * c.dt); at.x += (x - at.x) * q; at.y += (y - at.y) * q; pin.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px)`; busy = true; }
    return busy;
  }

  function dustGrain() {
    grain = document.createElement('canvas'); grain.width = grain.height = 256; const q = grain.getContext('2d'); q.fillStyle = 'rgba(16,15,46,.62)'; q.fillRect(0, 0, 256, 256); q.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 8600; i++) { if (i == 6800) { q.globalCompositeOperation = 'source-over'; q.fillStyle = '#d3cdff'; } const x = Math.random() * 256, y = Math.random() * 256, s = .5 + Math.random() ** 2 * 1.1; q.globalAlpha = .35 + Math.random() * .65; for (const a of [x, x - 256]) for (const b of [y, y - 256]) if (a > -3 && b > -3) { q.beginPath(); q.arc(a, b, s, 0, 7); q.fill(); } }
    return g.createPattern(grain, 'repeat');
  }

  return {
    mount, frame,
    show() {
       age = 0; up.fill(0); bump.fill(0); aim.on = false; pick = Store.startIndex(); grainFill = dustGrain(); drift = new DOMMatrix(); shown = -1;
      stage.classList.remove('yr-on'); void stage.offsetWidth; stage.classList.add('yr-on'); // restarts the entrance
      layout(); refresh(); size.observe(stage); addEventListener('keydown', keys); unsub = Store.subscribe(e => { if (e.kind == 'day') { refresh(); App.wake(); } });
    },
    hide() {
      unsub?.(); unsub = null; removeEventListener('keydown', keys); size.disconnect(); cv.width = cv.height = 0; if (grain) grain.width = grain.height = 0;
      grain = grainFill = sunGlow = null; for (const r of ridges) { r.path = r.paint = r.done = null; r.stale = true; }
    }
  };
})();
