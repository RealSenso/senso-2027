/* The book pulled apart: one sheet per section floats between the covers, and finished work closes the stack. */
window.Dashboard = (() => {
  // plates run top to bottom: 0 front cover, then a sheet per section, then the back cover
  const COUNT = Store.SECTIONS.length, N = COUNT + 2, DEPTH = 1700, RAD = Math.PI / 180, SPIN = -32, TILT = 51;
  const RANGES = [[7, '7 days'], [30, '30 days'], ['all', 'All']], SPAN = { 7: 'in the last 7 days', 30: 'in the last 30 days', all: 'so far' };
  const cx = Math.cos(SPIN * RAD), cy = -Math.sin(SPIN * RAD); // "sideways on screen" in the plates' own plane
  const side = i => i % 2 ? -1 : 1, sheet = i => i > 0 && i <= COUNT;
  const arr = () => new Float32Array(N);
  const apart = arr(), vel = arr(), slide = arr(), slideV = arr(), goal = arr(), out = arr(), lift = arr(), z = arr(), X = arr(), Y = arr(), R = arr(), want = arr(), drawn = arr();
  const pins = Array.from({ length: N }, () => ({ x: 0, y: 0 })), ends = Array.from({ length: N }, () => ({ x: 0, y: 0 })); // callout end and sheet end of each line
  let root, hero, stage, cam, plates, shades, canvases, calls, wires, counts, seen, unsub, days;
  let range = 30, empty = true, wide = true, W = 0, H = 0, ph = 0, pw = 0, gap = 0, slip = 0;
  let age = 0, hover = -1, drag = null, spin = 0, spinV = 0, tip = 0, rest = 0, heroOn = true, bandOn = false;

  const date = (d, o) => { const [y, m, n] = d.split('-'); return new Date(y, m - 1, n).toLocaleDateString('en-GB', o); };
  const pct = v => Math.round(v * 100);

  function mount(el) {
    root = el; const S = Store.SECTIONS;
    el.innerHTML = `<section class="db-hero"><h1 class="db-head"><span></span> <span></span></h1>
      <div class="db-stage" aria-hidden="true"><div class="db-cam"><i class="db-ground"></i>
        ${Array.from({ length: N }, (_, i) => `<div class="db-pl ${sheet(i) ? 'db-sheet' : 'db-board'}" data-n="${i}"><div class="db-face">${sheet(i) ? '<canvas width="0" height="0"></canvas>' : i ? '' : '<svg viewBox="0 0 80 40"><path d="M22 30a18 18 0 0 1 36 0z"/><path d="M4 32h72M14 36h52M40 2v7M27 5l3 6M53 5l-3 6M16 12l5 5M64 12l-5 5M10 22l7 2M70 22l-7 2"/></svg><b>Senso<br><em>2027</em></b><small>An almanac of one year</small>'}<i class="db-shade"></i></div></div>`).join('')}
      </div></div>
      <svg class="db-wires" aria-hidden="true"><defs><marker id="db-sq" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse"><path d="M0 0h8v8H0z"/></marker></defs>${S.map(() => '<path marker-end="url(#db-sq)"/>').join('')}</svg>
      <div class="db-foot"><p></p><div class="chips" role="group" aria-label="Range">${RANGES.map(([r, t]) => `<button class="chip" data-r="${r}">${t}</button>`).join('')}</div></div>
      <ol class="db-calls">${S.map((s, i) => `<li><button data-n="${i + 1}"><span class="db-pc">0%</span><span class="db-nm">${s.name}</span><span class="db-of"></span><svg preserveAspectRatio="none" aria-hidden="true"><path/></svg></button></li>`).join('')}</ol></section>
    <section class="db-band"><svg class="db-hill" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 61V38C150 8 270 6 420 26S700 58 860 34s240-34 340-18v45z"/></svg><div class="db-in">
      <div class="db-figs"><div><b></b><p>days in a row over half done</p></div><div><b></b><p>LeetCode problems solved</p><div class="db-weeks" role="img"></div></div><div><b></b><p>days fully done</p></div><div><b></b><p>of ${GOALS.length} goals reached</p><i class="db-goals"></i></div></div>
      <h2>Last 30 days</h2><p class="db-note"></p><div class="db-days"></div>
      <div class="db-kg" hidden><h2>Weight</h2><div class="db-line"></div></div></div></section>`;
    const q = s => el.querySelector(s), all = s => [...el.querySelectorAll(s)];
    hero = q('.db-hero'); stage = q('.db-stage'); cam = q('.db-cam'); plates = all('.db-pl'); shades = all('.db-shade'); canvases = all('.db-pl canvas');
    calls = all('.db-calls button'); wires = all('.db-wires > path'); days = q('.db-days');
    counts = [q('.db-head span'), ...all('.db-pc'), ...all('.db-figs b')].map((e, i) => ({ e, v: 0, to: 0, unit: i <= COUNT ? '%' : '', band: i > COUNT, shown: -1 }));

    const over = e => { if (!(drag?.on && drag.moved)) setHover(+(e.target.closest('[data-n]')?.dataset.n ?? -1)); };
    hero.addEventListener('pointerover', over); hero.addEventListener('focusin', over);
    hero.addEventListener('pointerleave', () => setHover(-1)); hero.addEventListener('focusout', () => setHover(-1));
    hero.addEventListener('click', e => {
      const r = e.target.closest('[data-r]'), n = +(e.target.closest('[data-n]')?.dataset.n ?? -1);
      if (r) { range = RANGES.find(x => x[0] == r.dataset.r)[0]; refresh(); }
      else if (sheet(n) && !(drag?.moved && stage.contains(e.target))) { const t = Store.todayIndex(); App.open(t < 0 ? Store.startIndex() : t, n - 1); }
    });
    stage.addEventListener('pointerdown', e => { if (e.button) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, on: true, moved: false }; spinV = 0; });
    stage.addEventListener('pointermove', e => {
      if (!drag?.on || e.pointerId != drag.id) return;
      if (!drag.moved) { if (Math.abs(e.clientX - drag.x0) < 6) return; drag.moved = true; stage.setPointerCapture(e.pointerId); setHover(-1); stage.classList.add('db-held'); }
      const d = (e.clientX - drag.x) * -.38; spin += d; spinV = spinV * .6 + d * 24; // about 60 moves a second, so this is degrees per second
      tip = Math.max(-26, Math.min(22, tip - (e.clientY - drag.y) * .2)); drag.x = e.clientX; drag.y = e.clientY; App.wake();
    });
    const drop = () => { if (!drag?.on) return; drag.on = false; rest = .9; spin = ((spin + 180) % 360 + 360) % 360 - 180; stage.classList.remove('db-held'); App.wake(); };
    stage.addEventListener('pointerup', drop); stage.addEventListener('pointercancel', drop);
    days.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) App.open(+b.dataset.i, 0); });

    seen = new IntersectionObserver(es => { for (const e of es) { if (e.target == hero) heroOn = e.isIntersecting; else if (e.isIntersecting) { bandOn = true; e.target.classList.add('db-on'); } } App.wake(); }, { threshold: .08 });
    seen.size = new ResizeObserver(() => { layout(); App.wake(); });
  }

  function setHover(n) {
    if (!sheet(n)) n = -1; if (n == hover) return;
    hover = n; hero.classList.toggle('db-pick', n > 0);
    for (let i = 0; i < N; i++) plates[i].classList.toggle('db-lit', i == n);
    for (let i = 0; i < COUNT; i++) { calls[i].classList.toggle('db-lit', i + 1 == n); wires[i].classList.toggle('db-lit', i + 1 == n); }
    App.wake();
  }

  /* ---- data ---- */
  // one path per callout; long ranges are grouped into weeks so the bars stay readable
  function bars(series) {
    let s = series; if (s.length > 45) { s = []; for (let i = 0; i < series.length; i += 7) { const w = series.slice(i, i + 7); s.push(w.reduce((a, b) => a + b, 0) / w.length); } }
    const n = Math.max(s.length, range == 'all' ? 7 : range), g = n > 20 ? 1 : 3, w = (100 - g * (n - 1)) / n; let d = '';
    for (let i = 0; i < n; i++) { const v = s[i - (n - s.length)] || 0, h = 1.5 + v * 22.5; d += `M${(i * (w + g)).toFixed(2)} 24v${-h.toFixed(1)}h${w.toFixed(2)}V24z`; }
    return d;
  }
  function refresh() {
    const s = Store.stats(range), rangeButtons = hero.querySelectorAll('[data-r]');
    empty = !Store.DAYS.some((_, i) => Store.has(i)); hero.classList.toggle('db-empty', empty);
    rangeButtons.forEach(b => b.setAttribute('aria-pressed', b.dataset.r == range));
    let D = 0, T = 0; const shares = Object.values(s.sections).filter(x => x.total).map(x => x.done / x.total), mean = shares.reduce((a, b) => a + b, 0) / (shares.length || 1);
    Store.SECTIONS.forEach(({ k }, i) => {
      const { done, total, series } = s.sections[k], p = total ? done / total : mean, b = calls[i]; // a sheet with nothing planned keeps to the middle of the others
      D += done; T += total; goal[i + 1] = .6 * (1 - p) + .4 * (1 - mean); // a finished sheet still shows its edge until the whole book is in
      want[i + 1] = p; counts[i + 1].to = pct(p); counts[i + 1].dash = !total && !empty;
      b.querySelector('.db-of').textContent = total ? `${done} of ${total} done` : empty ? 'not started' : 'nothing added yet';
      const v = b.querySelector('svg'); v.setAttribute('viewBox', '0 0 100 24'); v.firstChild.setAttribute('d', bars(series));
    });
    goal[0] = goal[N - 1] = 1 - mean; counts[0].to = pct(s.overall);
    const [a, b] = hero.querySelector('.db-head').children; b.textContent = empty ? 'pieces' : 'in place'; if (empty) a.textContent = 'All in'; for (let i = 0; i <= COUNT; i++) counts[i].shown = -1;
    hero.querySelector('.db-foot p').textContent = empty ? 'Nothing is ticked yet. Every task you tick brings the book together.' : `${D} of ${T} tasks done ${SPAN[range]}. ${T && D == T ? 'Every sheet is in and the book is closed.' : 'The sheets furthest out have the most left.'}`;
    band(); App.wake();
  }
  function band() {
    const s = Store.stats('all'), last = Store.stats(30).daily, full = { weekday: 'long', day: 'numeric', month: 'long' };
    [s.streak, s.leetcode, s.perfect, s.goals].forEach((v, i) => { counts[COUNT + 1 + i].to = v; });
    const say = root.querySelectorAll('.db-figs p'); say[0].textContent = `${s.streak == 1 ? 'day' : 'days'} in a row over half done`; say[2].textContent = `${s.perfect == 1 ? 'day' : 'days'} fully done`;
    const wk = s.leetWeekly, top = Math.max(1, ...wk.map(w => w.n)), weeks = root.querySelector('.db-weeks');
    weeks.setAttribute('aria-label', wk.length ? `Per week: ${wk.map(w => w.n).join(', ')}` : 'No weeks yet');
    weeks.replaceChildren(...(wk.length ? wk : Array(8).fill({ n: 0, label: '' })).map(w => { const i = document.createElement('i'); i.style.height = 4 + w.n / top * 96 + '%'; if (w.label) i.title = `${w.label}: ${w.n}`; return i; }));
    root.querySelector('.db-goals').style.setProperty('--g', s.goals / GOALS.length * 100 + '%');
    root.querySelector('.db-goals').style.setProperty('--of', GOALS.length);
    root.querySelector('.db-note').textContent = last.length ? 'Pick a day to open it.' : 'Your days line up here from the first one on.';
    days.innerHTML = last.map(({ i, d, p }) => { const t = `${date(d, full)}, ${pct(p)}% done`; return `<button data-i="${i}" title="${t}" aria-label="${t}"><i style="height:${3 + p * 97}%"></i><span>${+d.slice(8)}</span></button>`; }).join('') + '<span class="db-ghost"><i></i></span>'.repeat(30 - last.length);
    const w = s.weights, box = root.querySelector('.db-kg'); box.hidden = w.length < 2; if (box.hidden) return;
    const day = x => Store.indexOf(x.d), x0 = day(w[0]), xs = Math.max(1, day(w.at(-1)) - x0), lo = Math.min(...w.map(x => x.kg)), hi = Math.max(...w.map(x => x.kg)), pt = x => [(day(x) - x0) / xs * 100, 92 - (x.kg - lo) / (hi - lo || 1) * 84], pts = w.map(pt);
    root.querySelector('.db-line').innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M${pts.map(p => p.join(' ')).join('L')}"/></svg>${w.map((x, i) => `<i style="left:${pts[i][0]}%;top:${pts[i][1]}%" title="${date(x.d, full)}: ${x.kg} kg"></i>`).join('')}<p><span>${date(w[0].d, { day: 'numeric', month: 'short' })}<b>${w[0].kg} kg</b></span><span>${date(w.at(-1).d, { day: 'numeric', month: 'short' })}<b>${w.at(-1).kg} kg</b></span></p>`;
  }

  /* ---- measuring: the only place that reads layout ---- */
  function layout() {
    W = stage.clientWidth; H = stage.clientHeight; if (!W) return;
    wide = innerWidth >= 960; ph = Math.round(Math.min(H * .6, wide ? (W - 500) / 2.25 : W / 2.05)); pw = Math.round(ph * .75);
    slip = ph * .37; gap = Math.max(10, (H * .88 - ph * .78) / (COUNT - 1.1));
    cam.style.setProperty('--w', pw + 'px'); cam.style.setProperty('--h', ph + 'px');
    const k = Math.min(1.5, devicePixelRatio), w = Math.round(pw * k), h = Math.round(ph * k);
    for (const c of canvases) if (c.width != w || c.height != h) { c.width = w; c.height = h; drawn.fill(-1); }
    if (wide) { const o = hero.getBoundingClientRect(); calls.forEach((b, i) => { const r = b.getBoundingClientRect(); pins[i + 1].x = (i % 2 ? r.left : r.right) - o.left; pins[i + 1].y = r.top - o.top + 24; }); }
  }

  /* ---- one thumbnail a frame, only for sheets whose progress changed ---- */
  const look = { t: 4, p: 0, px: 1 };
  function paint() {
    for (let i = 1; i <= COUNT; i++) {
      if (Math.abs(want[i] - drawn[i]) < .004) continue;
      const c = canvases[i - 1], key = Store.SECTIONS[i - 1].k, g = c.getContext('2d'); if (!c.width) return false;
      look.p = want[i]; look.px = c.height / 520; drawn[i] = want[i];
      // the left half of the spread is where each scene keeps its sun, trees and houses
      if (Scenes.render(key, c.width * 2, c.height, look)) g.drawImage(Scenes.canvas, 0, 0, c.width, c.height, 0, 0, c.width, c.height);
      else { const s = Scenes.still(key, c.width * 2, c.height); g.drawImage(s, 0, 0); s.width = s.height = 0; }
      return true;
    }
    return false;
  }

  function frame(c) {
    const busy = paint(), calm = App.calm, dt = c.dt; age += dt;
    const counting = count(dt, calm); if (!heroOn) return busy || counting;
    const ease = k => calm ? 1 : 1 - Math.exp(-k * dt), e8 = ease(8);
    if (!drag?.on) {
      rest -= dt; spin += spinV * dt; spinV *= Math.exp(-3 * dt);
      if (rest < 0) { spin += -spin * ease(2.4); tip += -tip * ease(2.4); }
    }
    const breath = calm ? 0 : Math.sin(c.t * .85), a = (SPIN + spin + (calm ? 0 : c.lx * 15 + Math.sin(c.t * .37) * .9)), t = TILT + tip - (calm ? 0 : c.ly * 8);
    const zoom = 1.24 - .24 * Math.min(1.1, apart[0]); // the closer it is to a book, the nearer it comes
    cam.style.transform = `scale3d(${zoom},${zoom},${zoom}) rotateX(${t.toFixed(2)}deg) rotateZ(${a.toFixed(2)}deg)`;
    // the gaps between sheets are all alike and follow the whole book; how far a sheet sticks out follows its own section
    for (let i = 0; i < N; i++) {
      if (calm) { apart[i] = goal[0]; slide[i] = goal[i]; vel[i] = slideV[i] = 0; }
      else if (age > .45 + i * .045) { vel[i] += ((goal[0] - apart[i]) * 46 - vel[i] * 9.5) * dt; apart[i] += vel[i] * dt; slideV[i] += ((goal[i] - slide[i]) * 46 - slideV[i] * 9.5) * dt; slide[i] += slideV[i] * dt; }
      out[i] += ((i == hover ? 1 : 0) - out[i]) * e8; lift[i] += ((hover < 0 || i == hover ? 0 : i < hover ? 26 : -10) - lift[i]) * e8;
    }
    z[N - 1] = 0; for (let i = COUNT; i >= 0; i--) z[i] = z[i + 1] + (i % COUNT ? 3.2 : 7) + gap * Math.max(0, apart[i]) * (1 + breath * .014);
    const mid = z[0] / 2;
    for (let i = 0; i < N; i++) {
      const s = sheet(i) ? side(i) * (slip * slide[i] + out[i] * (30 + 46 * (1 - slide[i]))) : 0;
      X[i] = s * cx; Y[i] = s * cy; R[i] = sheet(i) ? side(i) * slide[i] * (2 + i % 3 * 1.6) : 0;
      plates[i].style.transform = `translate3d(${X[i].toFixed(2)}px,${Y[i].toFixed(2)}px,${(z[i] - mid + lift[i]).toFixed(2)}px) rotateZ(${R[i].toFixed(2)}deg)`;
      if (!i) continue;
      const g = z[i - 1] + lift[i - 1] - z[i] - lift[i], sh = shades[i].style;
      sh.transform = `translate(${(X[i - 1] - X[i] + g * .3).toFixed(1)}px,${(Y[i - 1] - Y[i] + g * .3).toFixed(1)}px)`; sh.opacity = Math.max(.2, .62 - g * .006).toFixed(3);
    }
    if (wide) wire(a * RAD, t * RAD, mid, zoom);
    return busy || !calm;
  }

  // same maths as the CSS transforms, so following the sheets costs no layout reads
  function wire(a, t, mid, zoom) {
    const ca = Math.cos(a), sa = Math.sin(a), ct = Math.cos(t), st = Math.sin(t), eyeY = DEPTH * st / zoom, eyeZ = DEPTH * ct / zoom;
    // is this point of sheet i behind a plate above it? Follow the line of sight up to each plate's height and look whether it lands on the plate
    const hidden = (i, x, y, h) => {
      for (let j = 0; j < i; j++) {
        const f = (z[j] - mid + lift[j] - h) / (eyeZ - h), dx = x - x * f - (X[j] * ca - Y[j] * sa), dy = y + (eyeY - y) * f - (X[j] * sa + Y[j] * ca), b = a + R[j] * RAD, c = Math.cos(b), n = Math.sin(b);
        if (Math.abs(dx * c + dy * n) < pw / 2 && Math.abs(dy * c - dx * n) < ph / 2) return true;
      }
      return false;
    };
    for (let first = 1; first < 3; first++) {
      const s = side(first); let above = -1e9, edge = -1e9;
      for (let i = first; i <= COUNT; i += 2) {
        const b = a + R[i] * RAD, cx0 = X[i] * ca - Y[i] * sa, cy0 = X[i] * sa + Y[i] * ca, h = z[i] - mid + lift[i], q = ends[i]; let ex = 0, ey = 0, spare = false;
        // the pin sits on the outer edge, sliding toward the viewer until it is in plain sight and below the pin above it: that is what keeps the lines apart
        for (let turn = .42; turn < 1.9; turn += .03) {
          const c = b - s * turn, reach = Math.min(pw / 2 / Math.abs(Math.cos(c)), ph / 2 / Math.abs(Math.sin(c))) - 4;
          const x = cx0 + s * reach * Math.cos(turn), y = cy0 + reach * Math.sin(turn), k = zoom * DEPTH / (DEPTH - (y * st + h * ct) * zoom);
          q.x = W / 2 + x * k; q.y = H / 2 + (y * ct - h * st) * k;
          if (q.y <= above + 8) continue;
          if (!hidden(i, x, y, h)) { spare = false; break; }
          if (!spare) { ex = q.x; ey = q.y; spare = true; }
        }
        if (spare) { q.x = ex; q.y = ey; } // out of sight altogether, as in the closed book: the first spot on the edge will do
        above = q.y; edge = Math.max(edge, q.x * s);
      }
      for (let i = first; i <= COUNT; i += 2) {
        const p = pins[i], q = ends[i], bend = Math.min(edge + 12, p.x * s - 26) * s;
        wires[i - 1].setAttribute('d', `M${p.x - s * 8} ${p.y}L${bend.toFixed(1)} ${q.y.toFixed(1)}H${q.x.toFixed(1)}`);
      }
    }
  }

  function count(dt, calm) {
    let busy = false;
    for (let i = 0; i < counts.length; i++) {
      const n = counts[i]; if (n.band ? !bandOn : age < .5 && !calm) { busy = true; continue; }
      n.v += (n.to - n.v) * (calm ? 1 : 1 - Math.exp(-4 * dt)); if (Math.abs(n.to - n.v) < .3) n.v = n.to; else busy = true;
      const r = Math.round(n.v); if (r != n.shown && !(empty && !i)) { n.shown = r; n.e.textContent = n.dash ? '–' : r + n.unit; }
    }
    return busy;
  }

  return {
    mount, frame,
    show() {
      age = 0; hover = -1; drag = null; spin = spinV = tip = rest = 0; heroOn = true; bandOn = false;
      apart.fill(0); vel.fill(0); slide.fill(0); slideV.fill(0); out.fill(0); lift.fill(0); drawn.fill(-1); for (const n of counts) { n.v = 0; n.shown = -1; }
      root.querySelector('.db-band').classList.remove('db-on'); refresh(); layout();
      seen.observe(hero); seen.observe(days.parentNode); seen.size.observe(hero);
      unsub = Store.subscribe(e => { if (e.kind == 'day' || e.kind == 'goals') refresh(); });
    },
    hide() { unsub?.(); unsub = null; seen.disconnect(); seen.size.disconnect(); setHover(-1); for (const c of canvases) c.width = c.height = 0; }
  };
})();
