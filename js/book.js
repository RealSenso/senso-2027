/* The day book: a hardcover on a table, one spread per part of the day. API: CONTRACT.md.
   Everything is moved from frame(). A turning leaf is drawn as bent columns on one canvas, from the page canvases plus a print of their text,
   so the real inputs are never copied. */
window.Book = (() => {
  const { PI, min, max, abs, sin, cos, sqrt, exp, round } = Math;
  const END = Store.SECTIONS.length, P = 2200, R = 12, EDGE = 10, N = 160; // P matches the CSS perspective, R the page corner
  const HOURS = [8.5, 12, 14, 20, 21]; // when Research, LeetCode, Study, Content and Spaced review begin
  const clamp = (v, a, b) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
  const svg = (box, inner, cls = '') => `<svg class="${cls}" viewBox="0 0 ${box}" aria-hidden="true">${inner}</svg>`;
  const rays = (n, c, a, b) => Array.from({ length: n }, (_, i) => { const x = cos(i / n * 2 * PI), y = sin(i / n * 2 * PI); return `M${(c + x * a).toFixed(2)} ${(c + y * a).toFixed(2)}L${(c + x * b).toFixed(2)} ${(c + y * b).toFixed(2)}`; }).join('');
  const TICK = svg('22 22', `<circle cx="11" cy="11" r="9.5"/><circle class="sun" cx="11" cy="11" r="4.6"/><g><path d="${rays(8, 11, 6.6, 8)}"/></g>`, 'ck');
  const PANEL = 'M0 0Q0 14 14 14H88Q102 14 102 28V36Q102 50 116 50H190Q204 50 204 64V94Q204 108 218 108H240Q254 108 254 122V136Q254 150 268 150H0Z';
  const chev = d => svg('20 20', `<path d="${d}"/>`);
  const fmt = (iso, o) => { const [y, m, d] = iso.split('-'); return new Date(y, m - 1, d).toLocaleDateString('en-GB', o); };

  const PEN = svg('20 20', '<path d="M4 16l.8-3.4L13.2 4.2l2.6 2.6L7.4 15.2z"/>'), BIN = svg('20 20', '<path d="M5.5 5.5l9 9M14.5 5.5l-9 9"/>');
  const TOOLS = `<span class="tools"><button class="pen">${PEN}</button><button class="bin">${BIN}</button></span>`;
  const POLA = `<figure class="pola" hidden><div class="shot"><img hidden><button class="snap" aria-label="Add a photo">+</button><button class="trim">Crop</button><button class="drop" aria-label="Remove this photo">Remove</button></div><figcaption><i></i><i></i><i></i><div class="cap" contenteditable="plaintext-only" role="textbox" aria-multiline="true" aria-label="Lines under the photo" data-ph="Write a few lines"></div></figcaption></figure>`;
  const SPREAD = `<article class="sp" hidden><div class="pl"><canvas></canvas><div class="call"><small></small><p></p>${svg('120 104', '<path pathLength="1"/>' + '<circle r="0"/>'.repeat(3))}</div><div class="panel">${svg('268 150', `<path d="${PANEL}"/>`)}<small></small><b></b></div>${svg('1 1', `<path d="${rays(28, 0, 62, 96)}"/>`, 'burst')}<button class="plus" aria-label="Add a photo">+</button>${POLA.repeat(3)}</div>
    <div class="pr"><canvas></canvas><div class="text"><p class="meta"><span></span><span></span></p><h1 tabindex="-1"></h1><p class="sub"></p><div class="list"></div></div></div></article>`;
  const COVER = `<button class="front" aria-label="Senso 2027. Open the book"><span class="foil"></span><span class="foil"></span><span class="title"><svg viewBox="0 0 200 112" aria-hidden="true"><defs><linearGradient id="bk-foil" x2="1" y2=".6"><stop stop-color="#b98c35"/><stop offset=".4" stop-color="#f3da94"/><stop offset=".7" stop-color="#c3943c"/><stop offset="1" stop-color="#ecce80"/></linearGradient></defs><path d="M64 76a36 36 0 0 1 72 0z" fill="url(#bk-foil)"/><path d="${Array.from({ length: 13 }, (_, i) => { const a = PI * (1 + (i + .5) / 13), b = i % 2 ? 60 : 68; return `M${100 + cos(a) * 45} ${76 + sin(a) * 45}L${100 + cos(a) * b} ${76 + sin(a) * b}`; }).join('')}M14 82H186M38 90H92M100 90H168M60 98H140M80 106H122" stroke="url(#bk-foil)" stroke-width="2.6" stroke-linecap="round" fill="none"/></svg><span>Senso</span><i>2027</i><small>A year in 365 days</small></span></button><div class="in"></div>`;

  let root, stage, vol, ground, cover, front, cast, leaf, lg, dots, date, stat, now;
  let sp, cur, alt;                       // the spread on show, and the spare that becomes the next one
  const txt = [];                         // printed text for the front and the back of the leaf
  let W = 0, H = 0, LH = 0, one = false, q = 1, w = 0, h = 0; // page in CSS px, then the scene in device px
  let day = 0, page = -1, want = null, mv = null, shown = false, met = false, intro = false;
  let cov = 0, lift = 0, flap = 0, hov = 0, over = false, tx = 0, ty = 0, st = 0, awake = 0, dirty = false, stale = false;
  let off, ro, seen = [];
  const O = { t: 0, p: 0, x: -9, y: -9, hot: 0, lx: 0, ly: 0, px: 1 };

  const key = p => p < END ? Store.SECTIONS[p].k : 'z';
  const pal = p => Scenes.S[key(p)];
  const at = () => want ?? { day, page };
  const timePage = () => { if (Store.todayIndex() < 0) return 0; const d = new Date(), t = d.getHours() + d.getMinutes() / 60; return HOURS.filter(x => t >= x).length; };

  /* ---------- filling a spread ---------- */
  function rowEl(r) {
    const e = document.createElement(r.kind == 'text' ? 'div' : 'label'); e.className = 'row'; e.dataset.id = r.id; e.dataset.kind = r.kind;
    const box = '<input type="checkbox">' + TICK;
    e.innerHTML = r.kind == 'text' ? `<label>${box}</label><input type="text" class="ln" maxlength="200" autocomplete="off">` + TOOLS
      : box + `<span class="tx"><b></b><small></small></span>${r.url ? '<button class="skip">Skip</button>' : TOOLS}` + (r.kind == 'weight' ? '<input type="number" class="kg" step="0.1" min="30" max="150" inputmode="decimal" placeholder="kg" aria-label="Weight in kilograms">' : '');
    if (r.kind == 'text') { const f = e.querySelector('.ln'); f.placeholder = r.placeholder; f.setAttribute('aria-label', r.placeholder); e.querySelector('.pen').remove(); }
    else { const a = r.url ? e.querySelector('b').appendChild(document.createElement('a')) : e.querySelector('b'); if (r.url) { a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; e.classList.add('prob'); e.querySelector('[type=checkbox]').setAttribute('aria-label', 'Solved: ' + r.text); e.querySelector('.skip').setAttribute('aria-label', 'Skip ' + r.text); } name(e, r); }
    return e;
  }
  function name(e, r) {
    const b = e.querySelector('b a') ?? e.querySelector('b'), small = e.querySelector('small');
    if (b.textContent != r.text) b.textContent = r.text; if (small.textContent != r.note) small.textContent = r.note; small.hidden = !r.note;
    e.querySelector('.pen')?.setAttribute('aria-label', 'Edit ' + r.text); e.querySelector('.bin')?.setAttribute('aria-label', 'Delete ' + r.text);
  }
  // Keyed update: a row being typed in is never moved, rebuilt or overwritten.
  function syncRows(list, s) {
    const state = Store.state(s.day), k = key(s.page), focus = document.activeElement;
    let e = list.firstElementChild;
    for (const r of Store.rows(s.day, k)) {
      let row = e;
      if (e?.dataset.id != r.id) { row = list.querySelector(`[data-id="${CSS.escape(r.id)}"]`) || rowEl(r); list.insertBefore(row, e); } else e = e.nextElementSibling;
      if (row.dataset.kind != r.kind) { if (row.contains(focus)) continue; const now = rowEl(r); row.replaceWith(now); row = now; }
      const box = row.querySelector('[type=checkbox]'), field = row.querySelector('.ln,.kg'), on = !!state.done[r.id];
      box.checked = on;
      if (r.kind == 'text') { box.setAttribute('aria-label', 'Done: ' + (r.text || r.placeholder)); row.querySelector('.bin').setAttribute('aria-label', 'Delete ' + (r.text || 'this empty line')); } else name(row, r);
      const v = r.kind == 'text' ? r.text : String(state.kg ?? '');
      if (field && field != focus && field.value != v) field.value = v;
    }
    while (e && !e.matches('.add')) { const next = e.nextElementSibling; if (!e.contains(focus)) e.remove(); e = next; }
  }
  const nextUp = s => { const k = key(s.page), { done } = Store.state(s.day), r = Store.rows(s.day, k).find(r => !done[r.id] && (r.text || k == 'l')); return r && (r.text || r.placeholder); };

  function sync(s, quiet) { // quiet when the page is only being filled, so nothing on it makes an entrance
    const { d } = Store.DAYS[s.day], end = s.page == END, was = s.to, q$ = c => s.el.querySelector(c);
    const sc = end ? null : Store.score(s.day, key(s.page)), all = Store.SECTIONS.map(x => Store.score(s.day, x.k));
    const done = all.reduce((n, x) => n + x.done, 0), total = all.reduce((n, x) => n + x.total, 0), full = end ? done == total : sc.total > 0 && sc.done == sc.total;
    s.to = end ? Store.dayScore(s.day) : sc.total ? sc.done / sc.total : 0;
    s.meta[0].textContent = fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }); s.meta[1].textContent = s.page + 1;
    s.h1.textContent = end ? full ? 'All of it, done' : 'The day so far' : Store.SECTIONS[s.page].name;
    s.sub.textContent = end ? done ? `${done} of ${total} done` : 'nothing ticked yet' : Store.sub(s.day, key(s.page));
    const [label, big] = end ? ['Done', round(s.to * 100) + '%'] : full ? ['All done', `${sc.done} of ${sc.total}`] : sc.total ? ['Done', `${sc.done} of ${sc.total}`] : ['Open', 'Blank'];
    s.small.textContent = label; if (s.big.textContent != big) s.big.textContent = big;
    const left = end && Store.SECTIONS.find((_, i) => all[i].done < all[i].total);
    const next = end ? left && `${left.name}, ${Store.score(s.day, left.k).total - Store.score(s.day, left.k).done} left` : nextUp(s);
    s.next[0].textContent = next ? 'Next' : full ? 'Finished' : 'Yours to fill'; s.next[1].textContent = next || (full ? 'Nothing left here.' : 'Write the first line.');
    if (end) s.list.querySelectorAll('.line').forEach((e, i) => { e.lastChild.textContent = all[i].total ? `${all[i].done} of ${all[i].total}` : 'blank'; });
    else syncRows(s.list, s);
    polaroids(s, quiet); more(s);
    if (App.calm) s.p = s.to;
    dirty = true; awake = 14;
    return was < 1 && full;
  }
  /* ---------- polaroids: up to three on a page ---------- */
  const adding = new Set(), puffs = new Set(); // pages whose photo is still being saved, and the polaroids in flight
  const slot = (k, i) => i ? k + (i + 1) : k; // the first keeps the page's own key, as days saved with one photo have it
  const slots = (d, p) => [0, 1, 2].map(i => slot(key(p), i));
  function polaroids(s, quiet) {
    const { pics, caps } = Store.state(s.day), come = []; let moved = quiet;
    s.polas.forEach((p, i) => {
      const k = slot(key(s.page), i), id = pics[k], text = caps[k] || '', src = Store.photo(id), on = !!(id || text || p.cap == document.activeElement);
      if (on == p.el.hidden) {
        moved = true;
        if (on) come.push(p); else if (!quiet) puff(p, false);
        p.el.hidden = !on;
      }
      if (p.img.getAttribute('src') != src) src ? p.img.src = src : p.img.removeAttribute('src');
      p.img.hidden = !id; p.img.alt = id ? `Photo ${i + 1}, ${s.h1.textContent}, ${s.meta[0].textContent}` : '';
      p.snap.hidden = !!id; p.drop.hidden = p.trim.hidden = !id;
      if (p.cap != document.activeElement && p.cap.textContent != text) p.cap.textContent = text;
    });
    const wait = adding.has(s.day + key(s.page));
    s.plus.hidden = s.polas.every(p => !p.el.hidden); s.plus.disabled = wait;
    s.plus.textContent = wait ? '…' : '+'; s.plus.setAttribute('aria-label', wait ? 'Adding the photo' : s.polas.some(p => !p.el.hidden) ? 'Add another photo' : 'Add a photo');
    if (!moved) return leader(s, quiet);
    s.el.classList.toggle('shift', !quiet && !App.calm); place(s); leader(s, quiet); // the others slide over to make room
    if (!quiet) for (const p of come) puff(p, true);
  }
  // On one page, or a short book, they sit under the list, where there is room to write. Elsewhere each lands in a spot
  // of its own on the left, always the same for that page, clear of the words above, the score below and each other.
  function place(s) {
    const listed = one || H < 470, box = listed ? s.list : s.L.el, up = s.polas.filter(p => !p.el.hidden), n = up.length, lines = listed ? 3 : 4 - n;
    if (s.plus.parentNode != box) box.append(s.plus, ...s.polas.map(p => p.el)); // only then, since moving one ends any typing in it
    const pw = n < 2 ? clamp(min(W * .46, H * .4), 130, 250) : n < 3 ? clamp(min(W * .36, H - 360), 110, 200) : clamp(min(W * .31, H / 2 - 116), 105, 180), ph = pw + 5 + 28 * lines; // as built in book.css
    up.forEach((p, i) => {
      const st = p.el.style, luck = m => { const x = sin((s.day * 10 + s.page + 2) * m * (i + 1)) * 1e4; return x - Math.floor(x); };
      const deg = (luck(12.9898) - .5) * (n < 2 ? 14 : 10), a = abs(deg) * PI / 180;
      p.el.dataset.lines = lines; st.setProperty('--tilt', (listed ? deg / 2 : deg).toFixed(2) + 'deg');
      if (listed) { st.left = st.top = st.width = ''; p.at = null; return; }
      const bw = (pw * cos(a) + ph * sin(a)) / 2, bh = (ph * cos(a) + pw * sin(a)) / 2, row = n > 2 && i ? (H - 138) / 2 : 0;
      const top = 126 + (i > 1 ? row : 0) + bh, y = mix(top, max(top, (n > 1 && !i ? H - 154 : row ? 126 + row * i : H - 12) - bh), luck(78.233)), foot = H - y - bh;
      const from = n > 1 ? i ? W / 2 + 4 : 14 : foot > 150 ? 14 : foot > 100 ? 106 : foot > 42 ? 208 : 256, to = (n > 1 && !i ? W / 2 - 4 : W - 12) - bw; // alone, it dodges the score card's steps
      const x = mix(min(from + bw, to), to, luck(37.719)); p.at = [x, y, pw, ph, deg * PI / 180];
      st.width = pw + 'px'; st.left = x - pw / 2 + 'px'; st.top = y - ph / 2 + 'px';
    });
  }
  // Draws a photo cropped to the middle, as object-fit: cover does.
  function cover_(g, e, x, y, w, h) {
    if (!e.complete || !e.naturalWidth) return;
    const f = max(w / e.naturalWidth, h / e.naturalHeight), a = w / f, b = h / f;
    g.drawImage(e, (e.naturalWidth - a) / 2, (e.naturalHeight - b) / 2, a, b, x, y, w, h);
  }
  // A polaroid gathers out of scattered grains, or breaks up into them.
  async function puff(p, into) {
    if (App.calm) return;
    let dead = false, cv; const end = () => { dead = true; cv?.remove(); p.el.style.opacity = ''; puffs.delete(end); };
    puffs.add(end);
    if (into) {
      p.el.style.opacity = 0;
      if (!p.img.hidden && !(p.img.src && p.img.complete)) await Promise.race([new Promise(r => p.img.addEventListener('load', r, { once: true })), new Promise(r => setTimeout(r, 4000))]);
      if (dead) return; if (one || H < 470) p.el.scrollIntoView({ block: 'nearest' });
    }
    const w = p.el.offsetWidth, h = p.el.offsetHeight, b = p.el.getBoundingClientRect(), G = 5, far = 150, face = document.createElement('canvas'), f = face.getContext('2d'), v = w - 22;
    if (!w) return end();
    face.width = w; face.height = h; f.fillStyle = '#fbf6ea'; f.fillRect(0, 0, w, h); f.fillStyle = '#1a1530'; f.fillRect(11, 11, v, v);
    if (!p.img.hidden) cover_(f, p.img, 11, 11, v, v);
    f.fillStyle = '#d3c6ab'; for (let y = v + 42; y < h - 8; y += 28) f.fillRect(13, y, v - 4, 1);
    cv = document.createElement('canvas'); cv.className = 'puff'; cv.width = b.width + far * 2; cv.height = b.height + far * 2;
    cv.style.cssText = `left:${b.left - far}px;top:${b.top - far}px;width:${b.width + far * 2}px;height:${b.height + far * 2}px`; document.body.append(cv);
    const g = cv.getContext('2d'), cols = Math.ceil(w / G), N = cols * Math.ceil(h / G), at = new Float32Array(N * 3), tilt = parseFloat(p.el.style.getPropertyValue('--tilt')) * PI / 180;
    for (let i = 0; i < N; i++) { const a = Math.random() * 2 * PI, d = 30 + Math.random() ** 2 * (far - 30); at[i * 3] = cos(a) * d; at[i * 3 + 1] = sin(a) * d; at[i * 3 + 2] = Math.random() * .3 + (i % cols) / cols * .2; } // each grain's way out and its moment
    const t0 = performance.now(), ms = into ? 1300 : 900;
    (function step() {
      if (dead) return;
      const T = min(1, (performance.now() - t0) / ms), q = into ? T : 1 - T;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(1, 0, 0, 1, cv.width / 2, cv.height / 2); g.rotate(tilt); g.translate(-w / 2, -h / 2);
      for (let i = 0; i < N; i++) {
        const k = min(1, (q - at[i * 3 + 2]) * 2); if (k <= 0) continue;
        const e = 1 - (1 - k) ** 3, x = i % cols * G, y = (i / cols | 0) * G, z = 1.6 + (G - 1.4) * e; // a touch over size at the end, so no seam shows
        g.globalAlpha = min(1, k * 2.5); g.drawImage(face, x, y, G, G, x + at[i * 3] * (1 - e), y + at[i * 3 + 1] * (1 - e), z, z);
      }
      T < 1 ? requestAnimationFrame(step) : end();
    })();
  }
  let near = []; // the photos a page away, loaded early so they are there while the page turns
  function warm() {
    near = [-1, 1].flatMap(n => { let d = cur.day, p = cur.page + n; if (p > END) { d++; p = 0; } return p < 0 || !Store.DAYS[d] ? [] : slots(d, p).map(k => { const src = Store.photo(Store.state(d).pics[k]), i = new Image(); if (src) i.src = src; return i; }); });
  }
  async function snap(file, d, page, k) {
    const wait = d + key(page); adding.add(wait); polaroids(cur);
    try {
      let b; try { b = await createImageBitmap(file); } catch { return App.toast('That file can’t be opened as a photo here. Try a JPEG or PNG.'); }
      const blob = await Crop(b), old = Store.state(d).pics[k]; b.close(); if (!blob) return;
      await Store.addPhoto(d, k, blob); if (!old) return;
      const id = Store.state(d).pics[k]; App.toast('Photo cropped', () => { if (Store.state(d).pics[k] == id) Store.setPhoto(d, k, old); }); // file was the photo already here
      setTimeout(() => { const now = Store.state(d).pics[k]; Store.dropPhoto(now == old ? id : old).catch(() => {}); }, 7000);
    } catch (e) { console.error(e); App.toast(e?.code == 'quota_or_state' ? 'Photo storage is full. Remove a few and try again.' : 'The photo didn’t save. Try again.'); }
    finally { adding.delete(wait); if (cur.page >= 0) polaroids(cur); }
  }
  function unsnap(i) {
    const d = cur.day, k = slot(key(cur.page), i), id = Store.state(d).pics[k];
    Store.setPhoto(d, k, ''); (cur.polas[i].el.hidden ? cur.plus : cur.polas[i].snap).focus({ preventScroll: true });
    App.toast('Photo removed', () => { if (!Store.state(d).pics[k]) Store.setPhoto(d, k, id); });
    setTimeout(() => { if (Store.state(d).pics[k] != id) Store.dropPhoto(id).catch(() => {}); }, 7000); // once Undo has gone
  }
  const more = s => s.list.classList.toggle('more', s.list.scrollHeight - s.list.clientHeight - s.list.scrollTop > 6);

  // A thin line from the words at the top to each photo on the left page. No photo, no line.
  function leader(s, quiet = true) {
    if (!W) return;
    const { sun: [x, y, r] = [.27, .3, .06], night } = pal(s.page), c = s.next[0].parentNode;
    c.style.width = night && y <= .35 && !one ? x * W * 2 - r * H - c.offsetLeft - 12 + 'px' : ''; // pale words must not run over the moon
    c.style.visibility = one && c.offsetTop + c.offsetHeight > LH - s.big.parentNode.offsetHeight + 6 ? 'hidden' : ''; // no room above the score when the window is short
    s.tall = max(.5, (c.offsetTop + c.offsetHeight + 20) / (W * .72)); // the shading reaches as far down as the words do
    const up = s.polas.filter(p => !p.el.hidden && p.at), ax = 3.5, ay = c.offsetHeight + 8, ox = c.offsetLeft, oy = c.offsetTop, p = s.next[1], ex = p.offsetLeft + p.offsetWidth + 8, ey = p.offsetTop + p.offsetHeight / 2;
    const under = (x, y) => up.some(({ at: [X, Y, w, h, a] }) => { const u = x + ox - X, v = y + oy - Y; return abs(u * cos(a) + v * sin(a)) < w / 2 && abs(v * cos(a) - u * sin(a)) < h / 2; });
    const ways = up.filter(p => !p.img.hidden).flatMap(({ at: [X, Y, w, h, a] }) => {
      let best = null, least = Infinity;
      for (const [i, j] of [[0, -.5], [-.3, -.5], [.3, -.5], [-.5, -.2], [.5, -.2]]) { // spots along its top and sides, just off the edge
        const u = i * w + (abs(i) == .5 ? i * 12 : 0), v = j * h - (j == -.5 ? 6 : 0), x = X + u * cos(a) - v * sin(a) - ox, y = Y + u * sin(a) + v * cos(a) - oy;
        if (y < ay + 6) continue; // beside the words, the line would cross them
        const k = min(y, max(ay + 14, y - abs(x - ax)));
        for (const [x0, y0, x1, y1] of [[ax, ay, ax, k], [ex, ey, ex + 14, ey]]) { // down from the words, or out from their end
          let cost = Math.hypot(x - x1, y - y1) + abs(x1 - x0) + abs(y1 - y0) + (x1 > ax && x < x1 ? 400 : 0);
          for (let t = 0; t < 1; t += .05) cost += (under(mix(x0, x1, t), mix(y0, y1, t)) + under(mix(x1, x, t), mix(y1, y, t))) * 60; // better around the other photos than behind them
          if (cost < least) { least = cost; best = [x, y, `M${x0} ${y0}L${x1.toFixed(1)} ${y1.toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}`]; }
        }
      }
      return best ? [best] : [];
    });
    s.lead.setAttribute('d', ways.map(w => w[2]).join(''));
    s.tips.forEach((e, i) => { const [x, y] = ways[i] || [0, 0]; e.setAttribute('cx', x); e.setAttribute('cy', y); e.setAttribute('r', ways[i] ? 3.4 : 0); });
    if (ways.length > s.led && !quiet && !App.calm) { // drawn once the photo has gathered
      const how = { duration: 800, delay: 700, fill: 'backwards', easing: 'ease-in-out' };
      s.lead.animate([{ strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDasharray: 1, strokeDashoffset: 0 }], how); s.tips.forEach(e => e.animate([{ opacity: 0 }, { opacity: 0, offset: .7 }, { opacity: 1 }], how));
    }
    s.led = ways.length;
  }

  function fill(s, d, p) {
    const c = pal(p); s.day = d; s.page = p; drop(s);
    s.el.style.setProperty('--i', c.ink); s.el.style.setProperty('--v', c.veil);
    if (p == END) s.list.innerHTML = Store.SECTIONS.map(x => `<p class="line"><span>${x.name}</span><span></span></p>`).join('') + `<div class="ends"><button class="pill" data-go="day"${d == Store.DAYS.length - 1 ? ' disabled' : ''}>Next day</button><button class="pill ghost" data-go="close">Close the book</button></div>`;
    else s.list.innerHTML = `<button class="add">${key(p) == 'l' ? 'One more problem' : 'Add a line'}</button>`;
    s.el.hidden = false; s.list.scrollTop = 0;
    sync(s, true); s.p = s.to; tint(s);
  }
  function drop(s) { if (s.still) s.still.width = s.still.height = 0; s.still = null; }

  /* ---------- painting ---------- */
  // Gradients that depend on the page size or its colours, made once instead of every frame.
  function tint(s) {
    if (!w) return;
    const { L, R: r } = s, v = pal(s.page).veil, stops = (g, a) => { a.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
    const pw = r.cv.width, ph = r.cv.height;
    s.veil = one ? stops(r.g.createLinearGradient(0, h * .82, 0, h), [[0, v + '00'], [1, v]]) : stops(r.g.createLinearGradient(0, 0, 0, ph), [[0, v + 'e6'], [.2, v + 'f0'], [.45, v + 'ec'], [.6, v + 'dc'], [.72, v + 'b8'], [.82, v + '88'], [.91, v + '50'], [1, v + '20']]);
    s.dim = stops(r.g.createRadialGradient(0, 0, 0, 0, 0, pw * .95), [[0, v + 'b8'], [.72, v + 'b0'], [1, v + '00']]); // keeps the planet from washing out the words over it
    s.gutR = stops(r.g.createLinearGradient(0, 0, pw * .13, 0), [[0, '#1a0f2c59'], [.25, '#1a0f2c29'], [1, '#1a0f2c00']]);
    s.gutL = stops(L.g.createLinearGradient(pw, 0, pw * .84, 0), [[0, '#1a0f2c52'], [.3, '#1a0f2c1f'], [1, '#1a0f2c00']]);
  }
  function paint(s, printL, printR) {
    const k = key(s.page), sw = one ? w : w * 2;
    O.t = st; O.p = s.p;
    let src = Scenes.canvas;
    if (!Scenes.render(k, sw, h, O)) src = s.still ??= Scenes.still(k, sw, h); // no WebGL: the solid picture
    const { L, R: r } = s, pw = r.cv.width, ph = r.cv.height, dim = g => { if (s.next[0].parentNode.style.visibility) return; g.save(); g.scale(1, s.tall); g.fillStyle = s.dim; g.fillRect(0, 0, pw, h / s.tall); g.restore(); };
    if (one) {
      r.g.drawImage(src, 0, 0); dim(r.g); r.g.fillStyle = s.veil; r.g.fillRect(0, h * .82, pw, ph);
    } else {
      L.g.drawImage(src, 0, 0, w, h, 0, 0, w, h); dim(L.g); L.g.fillStyle = s.gutL; L.g.fillRect(0, 0, pw, ph);
      r.g.drawImage(src, w, 0, w, h, 0, 0, w, h); r.g.fillStyle = s.veil; r.g.fillRect(0, 0, pw, ph);
      if (printL) L.g.drawImage(printL, 0, 0);
    }
    r.g.fillStyle = s.gutR; r.g.fillRect(0, 0, pw, ph);
    if (printR) r.g.drawImage(printR, 0, 0);
  }

  // Draws what is written on a half page exactly where the browser laid it out, so the leaf can bend it.
  function print(t, halves) {
    const g = t.g, o = halves[0].getBoundingClientRect(), rg = document.createRange();
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, t.cv.width, t.cv.height); g.setTransform(q, 0, 0, q, -o.left * q, -o.top * q);
    const rounded = (r, c) => { g.beginPath(); g.roundRect(r.left, r.top, r.width, r.height, min(parseFloat(c.borderTopLeftRadius) || 0, r.height / 2)); };
    const type = c => { g.font = `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`; g.fillStyle = c.color; if ('letterSpacing' in g) g.letterSpacing = c.letterSpacing == 'normal' ? '0px' : c.letterSpacing; return g.measureText('x'); };
    const walk = (e, a) => {
      const c = getComputedStyle(e), r = e.getBoundingClientRect(); a *= c.opacity;
      if (!a || c.display == 'none' || c.visibility == 'hidden' || e.tagName == 'CANVAS' || r.bottom < o.top || r.top > o.top + H) return;
      g.globalAlpha = a;
      if (e.tagName == 'IMG') return cover_(g, e, r.left, r.top, r.width, r.height);
      const tilted = e.matches('.pola');
      if (tilted) { // measured upright, drawn at its angle, with the window left open
        const x = r.left + r.width / 2, y = r.top + r.height / 2, v = e.firstElementChild.getBoundingClientRect();
        g.save(); g.translate(x, y); g.rotate(parseFloat(c.getPropertyValue('--tilt')) * PI / 180); g.translate(-x, -y);
        g.fillStyle = c.borderTopColor; g.beginPath(); g.rect(r.left, r.top, r.width, r.height); g.rect(v.left, v.top, v.width, v.height); g.fill('evenodd');
      }
      if (e.tagName == 'svg') {
        const b = e.viewBox.baseVal, on = !e.matches('.ck') || e.previousElementSibling.checked;
        g.save(); g.translate(r.left, r.top); g.scale(r.width / b.width, r.height / b.height); g.lineCap = 'round';
        for (const x of e.querySelectorAll('path,circle')) {
          if (!on && x.matches('.sun,g *')) continue;
          const c = getComputedStyle(x), path = new Path2D(x.getAttribute('d') || undefined);
          if (x.r) path.arc(x.cx.baseVal.value, x.cy.baseVal.value, x.r.baseVal.value, 0, 7);
          if (c.fill != 'none') { g.fillStyle = c.fill; g.fill(path); }
          if (c.stroke != 'none') { g.strokeStyle = c.stroke; g.lineWidth = parseFloat(c.strokeWidth); g.stroke(path); }
        }
        return g.restore();
      }
      if (c.backgroundColor != 'rgba(0, 0, 0, 0)' && !halves.includes(e)) { g.fillStyle = c.backgroundColor; rounded(r, c); g.fill(); }
      if (c.boxShadow.includes('inset')) { g.strokeStyle = c.color; g.lineWidth = 1.5; rounded(r, c); g.stroke(); }
      if (parseFloat(c.borderBottomWidth)) { g.fillStyle = c.borderBottomColor; g.fillRect(r.left, r.bottom - parseFloat(c.borderBottomWidth), r.width, parseFloat(c.borderBottomWidth)); }
      if (e.tagName == 'INPUT') {
        if (e.type == 'checkbox') return;
        const m = type(c), s = e.value || e.placeholder; if (!e.value) g.globalAlpha = a * .82;
        g.save(); g.beginPath(); g.rect(r.left, r.top, r.width, r.height); g.clip(); g.textAlign = c.textAlign == 'right' ? 'right' : 'left';
        g.fillText(s, c.textAlign == 'right' ? r.right : r.left, r.top + (r.height - parseFloat(c.borderBottomWidth) + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
        return g.restore();
      }
      const before = getComputedStyle(e, '::before');
      if (before.content == '""' && before.width != 'auto') { g.fillStyle = c.color; g.fillRect(r.left, r.top + (r.height - 7) / 2, 7, 7); }
      if (e.matches('.cap:empty')) { const m = type(c); g.globalAlpha = a * .75; g.fillText(e.dataset.ph, r.left, r.top + (28 + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2); }
      const clip = c.overflowY == 'auto'; if (clip) { g.save(); g.beginPath(); g.rect(r.left, r.top, r.width, r.height); g.clip(); }
      for (const n of e.childNodes) {
        if (n.nodeType == 1) { walk(n, a); continue; }
        const m = type(c); g.globalAlpha = a;
        const struck = e.matches(':checked~.tx b,:checked~.tx b *');
        for (const x of n.data.matchAll(/\S+/g)) {
          rg.setStart(n, x.index); rg.setEnd(n, x.index + x[0].length); const b = rg.getBoundingClientRect();
          g.fillText(x[0], b.left, b.top + m.fontBoundingBoxAscent);
          if (struck) g.fillRect(b.left, b.top + b.height * .56, b.width + (rg.endOffset < n.length ? 5 : 0), 1.5);
        }
        if (e.matches('.add')) g.fillText('+', r.left, r.top + (r.height + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
      }
      if (clip) {
        g.restore();
        if (e.matches('.more')) { const f = g.createLinearGradient(0, r.bottom - 44, 0, r.bottom); f.addColorStop(0, '#0000'); f.addColorStop(1, '#000'); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.fillStyle = f; g.fillRect(r.left, r.bottom - 44, r.width, 45); g.globalCompositeOperation = 'source-over'; }
      }
      if (tilted) g.restore();
    };
    halves.forEach(e => walk(e, 1));
    g.globalAlpha = 1;
  }

  /* ---------- the leaf ---------- */
  // One sheet at angle th, bent so its free edge leads or trails. front and back are page canvases, or null for blank paper.
  function sheet(th, bend, front, back, blank) {
    const ds = W / N, mid = H / 2;
    let x = 0, z = 0, X = 0, px = 0, from = 0;
    for (let i = 0; i < N; i++) {
      const f = clamp(th + bend * ((i + .5) / N - .4), 0, PI), c = cos(f), s = sin(f);
      x += c * ds; z += s * ds;
      const k = P / (P - z), X2 = x * k, face = X2 >= X, to = round(X2 * q) / q; X = X2;
      if (to == px && i < N - 1) continue; // columns end on whole pixels, so no seam shows between them
      const d = W - (i + .5) * ds, cut = d < R ? R - sqrt(R * R - (R - d) * (R - d)) : 0, hh = (H - cut * 2) * k, dx = min(px, to), dw = abs(to - px), dy = mid - hh / 2, src = face ? front : back;
      if (src) lg.drawImage(src, (face ? from * ds : W - (i + 1) * ds) * q, cut * q, (i + 1 - from) * ds * q, (H - cut * 2) * q, dx, dy, dw, hh);
      else { lg.fillStyle = blank; lg.fillRect(dx, dy, dw, hh); }
      const lit = .9 - (face ? 1 : -1) * (.45 * s + .9 * c); // light comes from the upper left
      if (abs(lit) > .004) { lg.globalAlpha = lit > 0 ? min(.5, lit * .34) : -lit * 1.5; lg.fillStyle = lit > 0 ? '#1a0f2c' : '#fffbe8'; lg.fillRect(dx, dy, dw, hh); lg.globalAlpha = 1; }
      px = to; from = i + 1;
    }
  }
  const D = { one: .9, many: .62, gap: .11 };
  const angle = i => { const a = PI * ease(clamp(mv.n > 1 ? (mv.t - i * D.gap) / D.many : mv.t / D.one, 0, 1)); return mv.dir > 0 ? a : PI - a; };
  function drawLeaves() {
    const { n, dir, from, to } = mv, a = dir > 0 ? from : to, b = dir > 0 ? to : from; // a's right page is the front of the outermost leaf
    lg.setTransform(q, 0, 0, q, 0, 0); lg.clearRect(0, 0, leaf.width, leaf.height); lg.setTransform(q, 0, 0, q, -leaf.x0 * q, leaf.y0 * q);
    const one_ = i => {
      const th = angle(i), f = dir > 0 ? i : n - 1 - i; // f counts leaves from the top of the right-hand stack
      const bend = dir * 1.05 * sin(2 * PI * (dir > 0 ? th : PI - th) / PI);
      sheet(th, bend, f == 0 ? a.R.cv : null, f == n - 1 && !one ? b.L.cv : null, one && n == 1 ? pal(from.page).veil : '#fbf3e1');
    };
    // Far sheets first: the right-hand stack from the bottom up, then the left-hand one. Covered flat sheets are skipped.
    for (let f = n - 1; f >= 0; f--) { const i = dir > 0 ? f : n - 1 - f, th = angle(i); if (th < PI / 2 && (th > 0 || f == 0 || angle(dir > 0 ? f - 1 : n - f) > 0)) one_(i); }
    for (let f = 0; f < n; f++) { const i = dir > 0 ? f : n - 1 - f, th = angle(i); if (th >= PI / 2 && (th < PI || f == n - 1 || angle(dir > 0 ? f + 1 : n - 2 - f) < PI)) one_(i); }
  }
  function shade(th) {
    const s = sin(th);
    if (s < .01) { cast.style.visibility = 'hidden'; return; }
    cast.style.visibility = 'visible'; cast.style.opacity = .62 * s ** .7;
    cast.style.transform = `translateZ(3.5px) scaleX(${(cos(th) + .6 * s).toFixed(4)}) skewY(${(s * 4).toFixed(2)}deg)`;
  }

  /* ---------- pose ---------- */
  function pose() {
    const c = 1 - cov, x = one ? 0 : -W / 2 * c, a = 180 * cov + 15 * hov * c + flap, s = mix(one ? .9 : .84, 1, cov);
    vol.style.transform = `translate3d(${x.toFixed(2)}px,${(-60 * lift).toFixed(2)}px,${(560 * lift).toFixed(2)}px) rotateX(${(-ty * 3 + 38 * lift + 5 * c).toFixed(3)}deg) rotateY(${(tx * 4 - 12 * lift).toFixed(3)}deg) rotateZ(${(-3 * c - 17 * lift).toFixed(3)}deg) scale(${s.toFixed(4)})`;
    cover.style.transform = `translateZ(2px) rotateY(${-a.toFixed(3)}deg)`;
    cover.style.visibility = one && cov == 1 ? 'hidden' : 'visible';
    if (!one) for (const e of sp) e.L.el.style.transform = cov == 1 ? 'translateZ(3px)' : `rotateY(${(180 - a).toFixed(3)}deg) translateZ(3px)`;
    if (cov < 1) front.style.setProperty('--sheen', (40 + tx * 40 + ty * 12).toFixed(1) + '%');
    ground.style.transform = `translate(${(x - tx * 13 + 9 + lift * 130).toFixed(2)}px,${(16 - ty * 11 + lift * 150).toFixed(2)}px) rotate(${(-3 * c - 14 * lift).toFixed(2)}deg) scale(${s * (1 + lift * .2)})`;
    ground.style.opacity = 1 - .62 * lift;
    ground.style.setProperty('--shut', one ? 0 : (1 - max(0, -cos(PI * cov))) / 2); // how much of the left board has left the table
  }

  /* ---------- moving ---------- */
  function go(d, p) { want = { day: clamp(d | 0, 0, Store.DAYS.length - 1), page: clamp(p | 0, -1, END) }; pump(); }
  const step = dir => { const t = at(), p = t.page + dir; if (p > END) { if (t.day < Store.DAYS.length - 1) go(t.day + 1, 0); } else if (p >= -1) go(t.day, p); };

  function pump() {
    if (!shown || !W || mv || !want) return;
    const to = want, shut = page < 0; want = null;
    for (const end of [...puffs]) end();
    if (to.day == day && to.page == page) return;
    if (!intro && cur.el.contains(document.activeElement)) document.activeElement.blur(); // commits a half-typed field
    const same = to.page < 0 && shut, dir = Math.sign(to.day - day || to.page - page), far = to.day != day;
    day = to.day; page = to.page; hov = 0;
    if (page >= 0) fill(shut || App.calm ? cur : alt, day, page); else if (same) fill(cur, day, 0);
    lamp(); foot();
    if (same) return;
    if (App.calm) { cov = page < 0 ? 0 : 1; return settle(); }
    awake = 14;
    if (shut || page < 0) { cast.style.visibility = 'hidden'; mv = { kind: 'cover', t: 0, dur: 1.05, dir: shut ? 1 : -1 }; cur.el.inert = true; App.wake(); return; }
    const n = far ? 5 : 1; mv = { kind: 'leaf', t: 0, dur: n > 1 ? D.many + D.gap * (n - 1) : D.one, dir, n, from: cur, to: alt };
    const a = dir > 0 ? cur : alt, b = dir > 0 ? alt : cur; // a's right page and b's left page ride on the leaf
    vol.classList.add('flat');
    print(txt[0], one ? [a.R.el, a.L.el] : [a.R.el]); if (!one) print(txt[1], [b.L.el]);
    vol.classList.remove('flat');
    (one ? [a.R, a.L] : [a.R, b.L]).forEach(x => x.el.classList.add('away'));
    cur.el.inert = alt.el.inert = true; leaf.style.visibility = 'visible';
    draw(); App.wake();
  }
  // Ends whatever is moving in its final state.
  function settle() {
    const was = mv, first = intro; mv = null; lift = flap = 0;
    if (was?.kind == 'leaf') { [cur, alt] = [alt, cur]; alt.el.hidden = true; for (const s of sp) for (const x of [s.L, s.R]) x.el.classList.remove('away'); }
    leaf.style.visibility = cast.style.visibility = 'hidden';
    cov = page < 0 ? 0 : 1; cur.el.inert = page < 0; front.inert = page >= 0;
    if (stale) { stale = false; if (cur.day == day) sync(cur); }
    dirty = true; pose(); warm(); App.wake(); // with motion off nothing else asks for the new page's picture
    if (first && !want) endIntro();
    if (!first && shown && document.activeElement != date) (page < 0 ? front : cur.h1).focus({ preventScroll: true });
    pump();
  }
  function endIntro() { if (!intro) return; intro = false; removeEventListener('pointerdown', skip, true); removeEventListener('keydown', skip, true); }
  function skip(e) { if (e?.key?.startsWith('Arrow')) e.stopPropagation(); while (mv) { mv.t = mv.dur; advance(0); } endIntro(); App.wake(); }

  function advance(dt) {
    mv.t = min(mv.dur, mv.t + dt * (want && !intro ? 2.8 : 1)); // someone is waiting: finish this one quickly
    const t = mv.t / mv.dur, e = ease(t);
    if (mv.kind == 'land') { lift = (1 - t) ** 3; flap = 46 * sin(PI * t) * (1 - t); }
    else if (mv.kind == 'cover') { cov = mv.dir > 0 ? e : 1 - e; shade(PI * cov); }
    else { const i = mv.n >> 1; shade(angle(i)); }
    if (t == 1) settle();
  }
  function draw() {
    if (mv?.kind == 'leaf') {
      const { from, to, dir } = mv, a = dir > 0 ? from : to, b = dir > 0 ? to : from;
      paint(a, null, txt[0].cv); paint(b, one ? null : txt[1].cv, null); drawLeaves();
    } else paint(cur);
  }
  function lamp() { const c = page < 0 ? '#f1dcc0' : pal(page).table, [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); App.table(c, r * .3 + g * .59 + b * .11 < 110); }

  function frame(c) {
    if (!W) return false;
    const { dt } = c;
    if (c.moved > .05) awake = 20;
    if (App.calm) awake = 0; else awake = max(0, awake - dt);
    const ax = App.calm ? 0 : c.lx, ay = App.calm ? 0 : c.ly, hv = over && page < 0 && !mv ? 1 : 0, lean = abs(ax - tx) + abs(ay - ty) > .0006 || abs(hv - hov) > .002;
    const s = cur, ps = mv?.kind == 'leaf' ? mv.to : s, open = page >= 0 || mv?.kind == 'cover';
    if (!mv && !lean && !dirty && !(open && awake) && abs(s.to - s.p) < .002) return false;
    if (lean) { tx = ax; ty = ay; hov += (hv - hov) * (1 - exp(-7 * dt)); if (abs(hv - hov) <= .002) hov = hv; }
    const moving = mv; if (mv) advance(dt);
    if (lean || moving) pose();
    st += dt * min(1, awake / 3); // drifting dust slows to a stop when nobody is there
    ps.p += (ps.to - ps.p) * (1 - exp(-2.6 * dt)); if (abs(ps.to - ps.p) < .002) ps.p = ps.to;
    if (!App.calm) {
      const b = stage.getBoundingClientRect(), pw = one ? W : W * 2, x = (c.sx - b.left - b.width / 2) / pw + .5, y = 1 - (c.sy - b.top - (b.height - H) / 2) / (one ? LH : H);
      O.x = x; O.y = y; O.hot = c.heat;
    }
    O.lx = -tx * .02; O.ly = ty * .02;
    if (open || dirty) draw();
    dirty = false;
    return true;
  }

  /* ---------- size ---------- */
  const size = (cv, a, b) => { cv.width = a; cv.height = b; };
  function layout() {
    const full = root.clientWidth, a = stage.clientWidth, b = stage.clientHeight; if (!full || !b || W && full == seen[0] && b == seen[1]) return;
    if (mv) skipMove();
    seen = [full, b];
    one = full < 700; q = min(devicePixelRatio || 1, 1.5);
    H = b - (one ? 34 : 56); const wide = one ? min(a - 34, H * 1.1) : min(a - 40, H * 1.72);
    if (!one) H = min(H, wide / 1.26);
    H = round(H); W = round(one ? wide : wide / 2); LH = round(H * .34);
    root.classList.toggle('one', one); root.classList.toggle('tight', !one && W < 420);
    for (const [k, v] of [['--w', W + 'px'], ['--h', H + 'px'], ['--lh', LH + 'px'], ['--n', one ? 1 : 2]]) root.style.setProperty(k, v);
    w = round(W * q); h = round((one ? LH : H) * q);
    const ph = round(H * q);
    for (const s of sp) { size(s.L.cv, one ? 0 : w, one ? 0 : ph); size(s.R.cv, w, ph); drop(s); s.L.el.style.transform = ''; place(s); if (s.page >= 0) { leader(s); tint(s); } }
    size(txt[0].cv, w, ph); size(txt[1].cv, one ? 0 : w, one ? 0 : ph);
    // the leaf swings toward the eye, so its canvas reaches past the book
    leaf.x0 = one ? -30 : -round(W * 1.05 * q) / q; leaf.y0 = round(H * .16); const lw = W * 1.05 - leaf.x0, lh = H + leaf.y0 * 2;
    size(leaf, round(lw * q), round(lh * q)); leaf.style.cssText = `visibility:hidden;left:${(one ? 0 : W) + leaf.x0}px;top:${-leaf.y0}px;width:${lw}px;height:${lh}px`;
    if (cur.page >= 0) more(cur);
    dirty = true; pose(); pump(); App.wake();
  }
  function skipMove() { const w = want; want = null; mv.t = mv.dur; advance(0); want = w; }

  /* ---------- below the book ---------- */
  function foot() {
    const t = at(), d = Store.DAYS[t.day].d;
    [...dots.children].forEach((b, i) => {
      const p = i - 1, s = p >= 0 && p < END && Store.score(t.day, key(p));
      b.classList.toggle('fin', p == END ? Store.dayScore(t.day) == 1 : !!s && s.total > 0 && s.done == s.total);
      p == t.page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
    });
    if (date.value != d && document.activeElement != date) date.value = d;
    const [prev, next] = root.querySelectorAll('.arw'), [back, fwd] = root.querySelectorAll('.when button');
    prev.disabled = t.page < 0; next.disabled = t.page == END && t.day == Store.DAYS.length - 1;
    back.disabled = !t.day; fwd.disabled = t.day == Store.DAYS.length - 1; now.hidden = t.day == Store.startIndex();
  }

  function burst(s) {
    if (App.calm) return;
    const [x, y] = Scenes.S[key(s.page)].sun ?? [.27, .3], e = s.burst;
    e.style.left = x * W * (one ? 1 : 2) + 'px'; e.style.top = y * (one ? LH : H) + 'px';
    e.animate([{ opacity: 0, transform: 'scale(.45) rotate(-14deg)' }, { opacity: .95, transform: 'scale(1) rotate(4deg)', offset: .35 }, { opacity: 0, transform: 'scale(2.1) rotate(16deg)' }], { duration: 1700, easing: 'cubic-bezier(.2,.7,.2,1)' });
    s.big.animate([{ transform: 'none' }, { transform: 'scale(1.13)', offset: .3 }, { transform: 'none' }], { duration: 900, easing: 'cubic-bezier(.3,0,.2,1)' });
  }

  /* ---------- events ---------- */
  function changed({ day: d, kind }) {
    if (kind == 'day' && shown) warm();
    if (kind == 'status') { stat.textContent = Store.status.text; return; }
    if (kind != 'day') return;
    if (d == null || d == at().day) foot();
    if (cur.page < 0 || d != null && d != cur.day) return;
    if (mv) { stale = true; return; }
    if (sync(cur) && page >= 0) burst(cur);
    App.wake();
  }
  function keys(e) {
    if (e.key != 'ArrowLeft' && e.key != 'ArrowRight' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || intro) return;
    if (e.target.matches?.('input:not([type=checkbox]),textarea,select,[contenteditable]')) return;
    e.preventDefault(); step(e.key == 'ArrowRight' ? 1 : -1);
  }
  function add() { const id = Store.addRow(cur.day, key(cur.page)); sync(cur); cur.list.querySelector(`[data-id="${CSS.escape(id)}"] .ln`)?.focus(); more(cur); }

  function mount(el) {
    const names = ['Cover', ...Store.SECTIONS.map(s => s.name), 'End of the day'];
    el.innerHTML = `<section class="bk" aria-label="Day book"><button class="arw prev" aria-label="Page before">${svg('50 24', '<path d="M47.500 12.600C34 11.300 17 13.700 3 12.100M11.500 4.800C9 8 6 10.600 2.800 12.100C6.500 13.600 9.600 16.200 12.200 19.500"/>')}</button>
      <div class="stage"><div class="ground"></div><div class="vol"><div class="back"></div><div class="cover">${COVER}</div>${SPREAD}${SPREAD}<div class="cast"></div><canvas class="leaf" aria-hidden="true"></canvas></div></div>
      <button class="arw next" aria-label="Page after">${svg('50 24', '<path d="M2.500 11.700C16 13 33 10.500 47 12.200M38.400 4.900C41 8.100 44 10.700 47.200 12.200C43.500 13.700 40.400 16.300 37.900 19.600"/>')}</button>
      <nav class="dots" aria-label="Parts of the day">${names.map((n, i) => `<button data-p="${i - 1}" aria-label="${n}" title="${n}" style="--c:${i ? pal(i - 1).dot : '#1b1f45'}">${svg('26 26', `<circle cx="13" cy="13" r="4"/><circle class="ring" cx="13" cy="13" r="10"/><path d="${rays(8, 13, 7, 9.6)}"/>`)}</button>`).join('')}</nav>
      <div class="bar"><p class="stat" role="status"></p><div class="when"><button aria-label="Day before">${chev('M12.500 4L6.500 10L12.500 16')}</button><input type="date" aria-label="Go to a date" required min="${Store.DAYS[0].d}" max="${Store.DAYS.at(-1).d}"><button aria-label="Day after">${chev('M7.500 4L13.500 10L7.500 16')}</button></div><button class="now">Today</button></div><input type="file" class="file" accept="image/*" hidden></section>`;
    const $ = c => root.querySelector(c); root = el.firstElementChild;
    [stage, vol, ground, cover, front, cast, leaf, dots, date, stat, now] = ['.stage', '.vol', '.ground', '.cover', '.front', '.cast', '.leaf', '.dots', '[type=date]', '.stat', '.now'].map($);
    lg = leaf.getContext('2d');
    const half = e => { const cv = e.querySelector('canvas'); return { el: e, cv, g: cv.getContext('2d') }; };
    sp = [...root.querySelectorAll('.sp')].map(e => { const f = c => e.querySelector(c); return { el: e, L: half(f('.pl')), R: half(f('.pr')), h1: f('h1'), sub: f('.sub'), list: f('.list'), meta: f('.meta').children, small: f('.panel small'), big: f('.panel b'), next: f('.call').children, burst: f('.burst'), lead: f('.call path'), tips: e.querySelectorAll('.call circle'), led: 0, plus: f('.plus'), polas: [...e.querySelectorAll('.pola')].map(el => ({ el, img: el.querySelector('img'), snap: el.querySelector('.snap'), drop: el.querySelector('.drop'), trim: el.querySelector('.trim'), cap: el.querySelector('.cap') })), day: 0, page: -1, p: 0, to: 0, tall: .5, still: null }; });
    [cur, alt] = sp;
    for (let i = 0; i < 2; i++) { const cv = document.createElement('canvas'); txt.push({ cv, g: cv.getContext('2d') }); }

    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || !root.contains(b)) return;
      const t = at();
      if (b == front) { if (!intro && t.page < 0) go(t.day, t.day == Store.todayIndex() ? timePage() : 0); }
      else if (b.dataset.p) go(t.day, +b.dataset.p);
      else if (b.matches('.arw')) step(b.matches('.next') ? 1 : -1);
      else if (b == now) go(Store.startIndex(), timePage());
      else if (b.matches('.when *')) go(t.day + (b.nextElementSibling ? -1 : 1), t.page);
      else if (b.dataset.go) b.dataset.go == 'day' ? go(t.day + 1, 0) : go(t.day, -1);
      else if (b.matches('.add')) add();
      else if (b.matches('.plus,.snap')) { const i = b == cur.plus ? cur.polas.findIndex(p => p.el.hidden) : nth(b); aim = [cur.day, cur.page, slot(key(cur.page), i)]; file.value = ''; file.click(); }
      else if (b.matches('.drop')) unsnap(nth(b));
      else if (b.matches('.trim')) { const i = nth(b); snap(cur.polas[i].img, cur.day, cur.page, slot(key(cur.page), i)); }
      else if (b.matches('.pen')) reword(b.closest('.row'));
      else if (b.matches('.bin')) remove(b.closest('.row'));
      else if (b.matches('.skip')) { const d = cur.day, row = b.closest('.row'), id = row.dataset.id; (row.nextElementSibling?.querySelector('.skip') ?? cur.h1).focus({ preventScroll: true }); Store.skipProblem(d, id, true); App.toast('Skipped for two weeks', () => Store.skipProblem(d, id, false)); }
    });
    // A task is reworded in place: Enter or leaving the field saves, Escape puts it back.
    function reword(row) {
      const tx = row.querySelector('.tx'), f = document.createElement('input'), note = tx.querySelector('small').textContent; f.className = 'ed'; f.maxLength = 300; f.autocomplete = 'off';
      f.value = f.was = tx.querySelector('b').textContent + (note ? ', ' + note : ''); f.day = cur.day; f.setAttribute('aria-label', 'Task'); tx.hidden = true; tx.after(f); row.classList.add('busy'); f.focus(); f.setSelectionRange(f.value.length, f.value.length);
    }
    function reworded(f, keep) {
      if (f.over) return; f.over = true; const row = f.closest('.row'), t = f.value.trim(); f.remove(); row.querySelector('.tx').hidden = false; row.classList.remove('busy');
      if (keep && t && t != f.was) Store.editTask(f.day, row.dataset.id, t); else if (keep && !t) remove(row, f.day);
    }
    function remove(row, d = cur.day) {
      const { id } = row.dataset, common = key(cur.page) == 'h'; (row.nextElementSibling?.querySelector('.bin') ?? cur.h1).focus({ preventScroll: true });
      Store.deleteTask(d, id, true); App.toast(common ? 'Deleted from this day on' : 'Task deleted', () => Store.deleteTask(d, id, false));
    }
    const nth = e => cur.polas.findIndex(p => p.el.contains(e));
    let aim; const file = $('.file'); file.addEventListener('change', () => { if (file.files[0]) snap(file.files[0], ...aim); });
    root.addEventListener('change', e => {
      const x = e.target, id = x.closest('.row')?.dataset.id;
      if (x == date) { const i = Store.indexOf(x.value); if (i >= 0) go(i, at().page); }
      else if (x.type == 'checkbox') Store.setDone(cur.day, id, x.checked);
      else if (x.matches('.kg')) { if (x.value == '' && !x.validity.badInput) Store.setWeight(cur.day, null); else if (x.validity.valid) Store.setWeight(cur.day, +x.value); else { App.toast('Enter a weight from 30 to 150 kg.'); x.value = Store.state(cur.day).kg ?? ''; } }
    });
    root.addEventListener('beforeinput', e => { if (e.target.matches('.cap') && e.inputType.startsWith('insert') && e.target.textContent.length >= 400) e.preventDefault(); });
    root.addEventListener('input', e => { if (e.target.matches('.cap')) { const c = e.target; if (!c.textContent.trim()) c.textContent = ''; return Store.setCaption(cur.day, slot(key(cur.page), nth(c)), c.textContent); } if (e.target.matches('.ln')) Store.setText(cur.day, e.target.closest('.row').dataset.id, e.target.value); });
    root.addEventListener('focusout', e => { if (e.target.matches('.ed')) reworded(e.target, true); if (e.target.matches('.ln') && shown && !mv) setTimeout(() => { if (cur.page >= 0 && cur.page < END) sync(cur); }); if (e.target.matches('.cap') && shown && !mv) setTimeout(() => { if (cur.page >= 0) polaroids(cur); }); if (e.target == date) date.value = Store.DAYS[at().day].d; });
    root.addEventListener('keydown', e => {
      if (e.target.matches('.ed')) { if (e.key == 'Enter' || e.key == 'Escape') { e.preventDefault(); const row = e.target.closest('.row'); reworded(e.target, e.key == 'Enter'); row.querySelector('.pen')?.focus({ preventScroll: true }); } return; }
      if (e.key != 'Enter' || !e.target.matches('.ln,.kg')) return;
      e.preventDefault(); if (e.target.matches('.kg')) return e.target.blur();
      const all = [...cur.list.querySelectorAll('.ln')], n = all[all.indexOf(e.target) + 1];
      if (n) n.focus(); else if (e.target.value) add();
    });
    for (const s of sp) s.list.addEventListener('scroll', () => more(s), { passive: true });
    front.addEventListener('pointerenter', e => { over = e.pointerType != 'touch'; App.wake(); }); front.addEventListener('pointerleave', () => { over = false; App.wake(); });
    let sx = 0, sy = 0, id = 0;
    stage.addEventListener('pointerdown', e => { id = 0; if (e.pointerType == 'touch' && e.isPrimary && e.target != document.activeElement) { id = e.pointerId; sx = e.clientX; sy = e.clientY; } });
    stage.addEventListener('pointerup', e => { const dx = e.clientX - sx; if (e.pointerId === id && abs(dx) > 48 && abs(dx) > 1.6 * abs(e.clientY - sy)) step(dx < 0 ? 1 : -1); id = 0; });
    stage.addEventListener('pointercancel', () => { id = 0; });
  }

  function show() {
    shown = true; stat.textContent = Store.status.text;
    off = Store.subscribe(changed); document.addEventListener('keydown', keys);
    ro = new ResizeObserver(layout);
    if (!met) {
      met = true;
      const to = want ?? App.back ?? { day: Store.startIndex(), page: timePage() }; want = null; day = to.day; fill(cur, day, max(0, to.page));
      if (to.page >= 0) want = to;
      if (App.calm) { layout(); pump(); lamp(); foot(); settle(); }
      else if (App.back) { want = null; page = to.page; cov = page < 0 ? 0 : 1; layout(); lamp(); foot(); settle(); } // after a refresh: straight back to the page, no landing
      else {
        intro = true; lift = 1; mv = { kind: 'land', t: 0, dur: 1 }; cur.el.inert = true;
        addEventListener('pointerdown', skip, true); addEventListener('keydown', skip, true);
        const w = want, m = mv; want = mv = null; layout(); want = w; mv = m; lamp(); foot(); pose(); // sized first, so layout() can't end or start a move
      }
    } else { layout(); if (cur.page >= 0) sync(cur); foot(); lamp(); pump(); }
    ro.observe(stage);
  }

  function hide() {
    shown = false; for (const end of [...puffs]) end(); if (mv) skipMove(); endIntro(); off?.(); ro?.disconnect(); document.removeEventListener('keydown', keys);
    for (const c of [leaf, txt[0].cv, txt[1].cv, ...sp.flatMap(s => [s.L.cv, s.R.cv])]) size(c, 0, 0);
    sp.forEach(drop); W = 0;
  }

  return { mount, show, hide, frame, open: go, get day() { return at().day; }, get page() { return at().page; } };
})();
