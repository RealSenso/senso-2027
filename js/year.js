/* The year as a linear calendar: a row for each month, weekdays lined up in columns. It starts empty, and every event on it is one you added. In edit mode, days open a form and events can be dragged. */
window.Year = (() => {
  const COLS = 37, KINDS = { rest: 'Rest', life: 'Life', study: 'Study', exam: 'Exams', research: 'Research', video: 'Videos', sport: 'Football' }, ORDER = Object.keys(KINDS);
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const date = (d, o) => { const [y, m, n] = d.split('-'); return new Date(y, m - 1, n).toLocaleDateString('en-GB', o); }, LONG = { weekday: 'long', day: 'numeric', month: 'long' };
  let root, grid, cells = [], bar, form, unsub, events = [], pick = 0, editing = false, open = null, drag = null, move = null, touch = false, wide = 30, size;
  const hidden = new Set();

  /* ---- events ---- */
  function gather() {
    const all = new Map(Object.entries(Store.yearEdits())), first = Store.DAYS[0].d, last = Store.DAYS.at(-1).d;
    if (move) all.set(move.ev.id, { ...all.get(move.ev.id), a: move.a, b: move.b }); // where it would land
    events = [...all].map(([id, e]) => ({ id, ...e })).filter(e => !e.gone && KINDS[e.k] && e.t && e.a <= e.b && e.a <= last && e.b >= first)
      .sort((x, y) => (x.a == x.b) - (y.a == y.b) || (x.k != 'rest' && x.k != 'life') - (y.k != 'rest' && y.k != 'life') || (x.a < y.a ? -1 : x.a > y.a ? 1 : 0));
  }
  const on = i => { const { d } = Store.DAYS[i]; return events.filter(e => !hidden.has(e.k) && e.a <= d && e.b >= d); };
  const when = (a, b) => { const s = d => date(d, { day: 'numeric', month: 'short' }); return a == b ? s(a) : `${s(a)} to ${s(b)}`; };

  // Places a month's events in lanes so that neither bars nor the names beside single days overlap.
  function lanes(items) {
    const ends = [];
    for (const e of items) { let n = ends.findIndex(t => t.every(([a, b]) => e.to < a || e.from > b)); if (n < 0) n = ends.push([]) - 1; ends[n].push([e.from, e.to]); e.lane = n; }
    return ends.length;
  }
  function place(key, first, count, wide) {
    const [y, m] = key.split('-'), off = (new Date(y, m - 1, 1).getDay() + 6) % 7 - 1, col = d => off + +d.slice(8); // Monday is column 0
    const start = Store.DAYS[first].d, last = Store.DAYS[first + count - 1].d, items = events.filter(e => !hidden.has(e.k) && e.a <= last && e.b >= start).map(e => {
      const a = col(e.a < start ? start : e.a), b = col(e.b > last ? last : e.b), one = e.a == e.b, w = Math.min(6, Math.ceil((27 + [...e.t].reduce((n, c) => n + (c > '\u2e80' ? 13 : 6.4), 0)) / wide)), flip = one && a + w > COLS; // a name takes the room it needs, up to six days
      return { ...e, one, flip, from: flip ? a - w + 1 : a, to: one && !flip ? a + w - 1 : b, l: e.a < start, r: e.b > last };
    });
    return { off, items, n: lanes(items) };
  }
  function month(key, first, count) {
    const y = key.slice(0, 4), { off, items, n } = place(key, first, count, wide), col = d => off + +d.slice(8);
    let h = `<div class="yr-m" style="--n:${n}"><b class="yr-n">${date(key + '-01', { month: 'short' }).slice(0, 3)}${y == '2027' ? '' : ` <small>${y}</small>`}</b>`;
    for (let c = 0; c < COLS; c++) if (c % 7 > 4) h += `<i class="yr-we" style="grid-column:${c + 2}"></i>`;
    for (let i = first; i < first + count; i++) { const c = col(Store.DAYS[i].d); h += `<button class="yr-d" data-i="${i}" data-c="${c}" tabindex="-1" style="grid-column:${c + 2}"><span>${+Store.DAYS[i].d.slice(8)}</span></button>`; }
    for (const e of items) h += `<span class="yr-e k-${e.k}${e.one ? ' one' : ''}${e.flip ? ' flip' : ''}${e.l ? ' l' : ''}${e.r ? ' r' : ''}${move?.ev.id == e.id ? ' held' : ''}" data-e="${esc(e.id)}" aria-hidden="true" style="--k:${e.to - e.from + 1};grid-row:${e.lane + 2};grid-column:${e.from + 2}/${e.to + 3}"><span>${e.one || e.to > e.from ? esc(e.t) : ''}</span></span>`;
    return h + '</div>';
  }
  // How wide a day is on this screen: names then take fewer days, so months need fewer lanes.
  const measure = () => (grid.clientWidth - parseFloat(getComputedStyle(root.firstElementChild).getPropertyValue('--name'))) / COLS;
  const monthly = () => { const months = new Map(); Store.DAYS.forEach(({ d }, i) => { const m = months.get(d.slice(0, 7)); m ? m[1]++ : months.set(d.slice(0, 7), [i, 1]); }); return months; };
  function draw() {
    gather(); wide = measure();
    const months = monthly(), held = grid.contains(document.activeElement);
    grid.innerHTML = `<div class="yr-m yr-h" aria-hidden="true"><b class="yr-n"></b>${Array.from({ length: COLS }, (_, c) => `<span${c % 7 > 4 ? ' class="we"' : ''}>${'MTWTFSS'[c % 7]}</span>`).join('')}</div>` + [...months].map(([key, [first, count]]) => month(key, first, count)).join('');
    cells = [...grid.querySelectorAll('.yr-d')]; refresh(); if (held) cells[pick].focus();
  }

  function mount(el) {
    root = el;
    el.innerHTML = `<div class="yr"><div class="yr-top"><h1>2027</h1><div class="yr-k" role="group" aria-label="Show on the calendar">${ORDER.map(k => `<button class="k-${k}" data-k="${k}" aria-pressed="true">${KINDS[k]}</button>`).join('')}</div><button class="pill yr-ed" aria-pressed="false">Edit</button><button class="pill ghost yr-pr">Print</button></div>
      <div class="yr-box"><div class="yr-g" role="group" aria-label="Days of the year. Arrow keys move, Enter opens a day."></div></div>
      <div class="yr-bar"><div><b></b><p></p></div><button class="pill">Open this day</button></div>
      <dialog class="yr-f" aria-labelledby="yf-h"><form method="dialog"><h2 id="yf-h"></h2>
        <label for="yf-t">Name</label><input id="yf-t" maxlength="80" required autocomplete="off">
        <fieldset><legend>Kind</legend>${ORDER.map(k => `<label class="k-${k}"><input type="radio" name="yf-k" value="${k}"><span>${KINDS[k]}</span></label>`).join('')}</fieldset>
        <div class="yr-two"><div><label for="yf-a">First day</label><input id="yf-a" type="date" required></div><div><label for="yf-b">Last day</label><input id="yf-b" type="date" required></div></div>
        <div class="yr-do"><button type="button" class="quiet" data-do="del">Delete</button><button type="button" class="pill ghost" data-do="no">Cancel</button><button class="pill">Save</button></div></form></dialog>
      <dialog class="yr-f yr-p" aria-labelledby="yp-h"><h2 id="yp-h">Print the calendar</h2><p>One landscape page at 600 dpi, on white. Print it at actual size.</p><div class="yr-do"><button class="pill ghost" data-size="">Cancel</button><button class="pill" data-size="A4">A4</button><button class="pill" data-size="A3">A3</button></div></dialog></div>`;
    size = new ResizeObserver(() => { if (Math.abs(measure() - wide) > .5 && !drag && !move) draw(); });
    grid = el.querySelector('.yr-g'); bar = el.querySelector('.yr-bar'); form = el.querySelector('dialog'); const paper = el.querySelector('.yr-p');
    const cell = e => e.target.closest('.yr-d')?.dataset.i, item = e => editing && events.find(x => x.id == e.target.closest('[data-e]')?.dataset.e);
    el.querySelector('.yr-k').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const { k } = b.dataset; hidden.delete(k) || hidden.add(k); b.setAttribute('aria-pressed', !hidden.has(k)); draw(); });
    el.querySelector('.yr-ed').addEventListener('click', e => { editing = !editing; e.target.textContent = editing ? 'Done' : 'Edit'; e.target.setAttribute('aria-pressed', editing); root.firstElementChild.classList.toggle('editing', editing); choose(pick); });

    /* ---- the grid: open a day, or in edit mode sweep across days to add and press an event to change it ---- */
    const mark = () => cells.forEach((c, i) => c.classList.toggle('sweep', !!drag && i >= Math.min(drag.a, drag.b) && i <= Math.max(drag.a, drag.b)));
    grid.addEventListener('pointerdown', e => { touch = e.pointerType != 'mouse'; if (editing && !touch && !e.button && cell(e)) { drag = { a: +cell(e), b: +cell(e) }; mark(); } });
    // Dragging an event: its middle moves it, its ends change the first or last day. A press that goes nowhere opens the form.
    const day = e => { const c = document.elementsFromPoint(e.clientX, e.clientY).find(x => x.matches('.yr-d')); return c && +c.dataset.i; };
    grid.addEventListener('pointerdown', e => {
      const ev = item(e), box = e.target.closest('[data-e]'), i = day(e); if (!ev || e.button || move) return;
      const { left, right, width } = box.getBoundingClientRect(), near = Math.min(9, width / 4), is = c => box.classList.contains(c);
      const end = is('one') ? '' : !is('l') && e.clientX - left < near ? 'a' : !is('r') && right - e.clientX < near ? 'b' : '';
      e.preventDefault(); grid.setPointerCapture(e.pointerId); move = { ev, end, from: is('one') ? Store.indexOf(ev.a) : i ?? Store.indexOf(ev.a), a: ev.a, b: ev.b, id: e.pointerId, x: e.clientX, y: e.clientY, far: false };
    });
    grid.addEventListener('pointermove', e => {
      if (move?.id != e.pointerId) return; move.far ||= Math.hypot(e.clientX - move.x, e.clientY - move.y) > 5; // a shaky press is still a press
      const i = day(e); if (!move.far || i == null) return;
      const D = Store.DAYS, { ev, end, from } = move, at = Store.indexOf, clip = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), x = at(ev.a), y = at(ev.b), by = clip(i - from, -x, D.length - 1 - y);
      const a = D[end == 'b' ? x : end ? clip(x + i - from, 0, y) : x + by].d, b = D[end == 'a' ? y : end ? clip(y + i - from, x, D.length - 1) : y + by].d;
      if (a == move.a && b == move.b) return;
      move.a = a; move.b = b; draw(); const [h, p] = bar.firstElementChild.children; h.textContent = ev.t; p.textContent = when(a, b);
    });
    const drop = keep => {
      if (!move) return; const { ev, a, b } = move, moved = a != ev.a || b != ev.b; move = null;
      if (!keep || !moved) { draw(); return keep && edit(ev); }
      Store.setEvent(ev.id, { a, b }); App.toast(`${ev.t}: ${when(a, b)}`, () => Store.setEvent(ev.id, { a: ev.a, b: ev.b }));
    };
    grid.addEventListener('pointerup', e => { if (move?.id == e.pointerId) drop(true); });
    grid.addEventListener('pointercancel', () => drop(false));
    addEventListener('keydown', e => { if (e.key == 'Escape') drop(false); });
    grid.addEventListener('pointerover', e => { if (e.pointerType != 'mouse' || !cell(e)) return; choose(+cell(e)); if (drag) { drag.b = pick; mark(); } });
    addEventListener('pointerup', () => { if (!drag) return; const { a, b } = drag; drag = null; mark(); if (a != b) edit(null, Math.min(a, b), Math.max(a, b)); }); // a press on one day arrives as a click
    grid.addEventListener('focusin', e => { if (cell(e)) choose(+cell(e)); });
    grid.addEventListener('click', e => {
      if (!cell(e) || form.open) return; choose(+cell(e));
      if (touch && e.detail) return; // a finger picks first, the button below acts
      editing ? edit(null, pick, pick) : App.open(pick, 0);
    });
    grid.addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      touch = false; const row = cells[pick].parentNode, side = { ArrowLeft: pick - 1, ArrowRight: pick + 1 }[e.key], other = { ArrowUp: row.previousElementSibling, ArrowDown: row.nextElementSibling }[e.key];
      if (side == null && other === undefined) return;
      e.preventDefault(); const c = +cells[pick].dataset.c, far = x => Math.abs(x.dataset.c - c); // up and down keep to the column, or the closest day to it
      const to = side == null ? [...other?.querySelectorAll('.yr-d') ?? []].reduce((a, b) => !a || far(b) < far(a) ? b : a, null) : cells[side];
      if (to) { choose(+to.dataset.i); to.focus(); }
    });
    bar.addEventListener('click', e => { const ev = item(e); if (ev) edit(ev); else if (e.target.closest('.pill')) editing ? edit(null, pick, pick) : App.open(pick, 0); });

    /* ---- printing: what is on show, as a PDF ---- */
    el.querySelector('.yr-pr').addEventListener('click', () => paper.showModal());
    paper.addEventListener('click', async e => {
      const { size } = e.target.dataset; if (size == '' || e.target == paper) return paper.close(); if (!size) return;
      const all = paper.querySelectorAll('button'), was = e.target.textContent; for (const b of all) b.disabled = true; e.target.textContent = 'Making it…';
      try {
        const months = [...monthly()].filter(([k]) => k >= '2027').map(([k, [first, count]]) => ({ name: date(k + '-01', { month: 'short' }).slice(0, 3), days: count, ...place(k, first, count, 46) }));
        const blob = await Print.pdf(size, months, ORDER.filter(k => events.some(e => e.k == k && !hidden.has(k))).map(k => [k, KINDS[k]])); await Print.save(blob, `Senso 2027 calendar ${size}.pdf`); paper.close();
      } catch (err) { console.error(err); if (!/denied|declined|cancel/i.test(err?.code)) App.toast('The PDF didn’t save. Try again.'); }
      finally { for (const b of all) b.disabled = false; e.target.textContent = was; }
    });

    /* ---- the form ---- */
    const [t, a, b] = ['t', 'a', 'b'].map(x => form.querySelector('#yf-' + x));
    for (const x of [a, b]) { x.min = Store.DAYS[0].d; x.max = Store.DAYS.at(-1).d; }
    a.addEventListener('change', () => { if (a.value && b.value < a.value) b.value = a.value; });
    form.querySelector('form').addEventListener('submit', e => {
      e.preventDefault(); const v = { k: form.querySelector('[name=yf-k]:checked').value, a: a.value, b: b.value, t: t.value.trim(), gone: false };
      b.setCustomValidity(v.b < v.a ? 'The last day is before the first.' : ''); t.setCustomValidity(v.t ? '' : 'Give it a name.');
      if (!e.target.reportValidity()) return;
      hidden.delete(v.k); root.querySelector(`.yr-k [data-k=${v.k}]`).setAttribute('aria-pressed', true); // never save into a hidden kind
      form.close(); Store.setEvent(open?.id, v);
    });
    form.addEventListener('input', () => { t.setCustomValidity(''); b.setCustomValidity(''); });
    form.addEventListener('click', e => {
      const what = e.target.dataset.do; if (what || e.target == form) form.close();
      if (what == 'del') { const { id } = open; Store.setEvent(id, { gone: true }); App.toast('Event deleted', () => Store.setEvent(id, { gone: false })); }
    });
    form.addEventListener('close', () => cells[pick]?.focus());
  }
  function edit(ev, a, b) {
    open = ev; const D = Store.DAYS, [t, x, y] = ['t', 'a', 'b'].map(k => form.querySelector('#yf-' + k));
    form.querySelector('h2').textContent = ev ? 'Change event' : 'New event'; form.querySelector('[data-do=del]').hidden = !ev;
    t.value = ev?.t ?? ''; x.value = ev?.a ?? D[a].d; y.value = ev?.b ?? D[b].d; form.querySelector(`[value=${ev?.k ?? 'life'}]`).checked = true;
    form.showModal(); t.focus();
  }

  function choose(i) {
    cells[pick].tabIndex = -1; cells[pick].classList.remove('pick'); pick = i; cells[i].tabIndex = 0; cells[i].classList.add('pick');
    const p = Math.round(Store.dayScore(i) * 100), [day, list] = bar.firstElementChild.children;
    day.textContent = date(Store.DAYS[i].d, LONG); bar.lastElementChild.textContent = editing ? 'Add an event' : 'Open this day';
    list.innerHTML = [p ? p + '% done' : '', ...on(i).map(e => editing ? `<button data-e="${esc(e.id)}" aria-label="Change ${esc(e.t)}">${esc(e.t)}</button>` : esc(e.t))].filter(Boolean).join(' · ') || (events.length || editing ? '' : 'Nothing on the calendar yet. Press Edit to add something.');
  }
  function refresh() {
    const t = Store.todayIndex();
    cells.forEach((c, i) => {
      const p = Store.dayScore(i); c.style.setProperty('--p', p.toFixed(2)); i == t ? c.setAttribute('aria-current', 'date') : c.removeAttribute('aria-current');
      c.setAttribute('aria-label', [date(Store.DAYS[i].d, LONG), p ? Math.round(p * 100) + '% done' : '', ...on(i).map(e => e.t)].filter(Boolean).join(', '));
    });
    choose(pick);
  }

  return {
    mount,
    show() {
      pick = Store.startIndex(); draw(); unsub = Store.subscribe(e => { if (e.kind == 'day') refresh(); else if (e.kind == 'year') draw(); });
      size.observe(grid);
      const box = root.querySelector('.yr-box'), c = cells[pick]; box.scrollLeft = c.offsetLeft - box.clientWidth / 2; // on a phone, bring today into view
    },
    hide() { size.disconnect(); unsub?.(); unsub = null; drag = move = null; if (form.open) form.close(); }
  };
})();
