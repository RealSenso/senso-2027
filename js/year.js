/* The year as a linear calendar: a row for each month, weekdays lined up in columns, the plan laid across it. In edit mode, days and events open a form. */
window.Year = (() => {
  const COLS = 37, KINDS = { rest: 'Rest', life: 'Life', study: 'Study', exam: 'Exams', research: 'Research', video: 'Videos', sport: 'Football' }, ORDER = Object.keys(KINDS);
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const date = (d, o) => { const [y, m, n] = d.split('-'); return new Date(y, m - 1, n).toLocaleDateString('en-GB', o); }, LONG = { weekday: 'long', day: 'numeric', month: 'long' };
  let root, grid, cells = [], bar, form, unsub, events = [], pick = 0, editing = false, open = null, drag = null, touch = false;
  const hidden = new Set();

  /* ---- events: the plan, with what was changed on this page on top ---- */
  const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt()) >>> 0; return 'p' + h.toString(36); };
  function gather() {
    const all = new Map(YEAR.map(([k, a, b, t]) => [hash(k + a + t), { k, a, b, t }])), first = Store.DAYS[0].d, last = Store.DAYS.at(-1).d;
    for (const { d, c } of Store.DAYS) for (const x of c) { const v = x.match(/^VIDEO (\d+): (.+)/); if (v) all.set('v' + v[1], { k: 'video', a: d, b: d, t: `${v[1]}: ${v[2]}` }); }
    for (const [id, e] of Object.entries(Store.yearEdits())) all.set(id, { ...all.get(id), ...e });
    events = [...all].map(([id, e]) => ({ id, ...e })).filter(e => !e.gone && KINDS[e.k] && e.t && e.a <= e.b && e.a <= last && e.b >= first)
      .sort((x, y) => (x.a == x.b) - (y.a == y.b) || (x.k != 'rest' && x.k != 'life') - (y.k != 'rest' && y.k != 'life') || (x.a < y.a ? -1 : x.a > y.a ? 1 : 0));
  }
  const on = i => { const { d } = Store.DAYS[i]; return events.filter(e => !hidden.has(e.k) && e.a <= d && e.b >= d); };
  const name = e => (e.k == 'video' && /^\d/.test(e.t) ? 'Video ' : '') + e.t;

  // Places a month's events in lanes so that neither bars nor the names beside single days overlap.
  function lanes(items) {
    const ends = [];
    for (const e of items) { let n = ends.findIndex(t => t.every(([a, b]) => e.to < a || e.from > b)); if (n < 0) n = ends.push([]) - 1; ends[n].push([e.from, e.to]); e.lane = n; }
    return ends.length;
  }
  function month(key, first, count) {
    const [y, m] = key.split('-'), off = (new Date(y, m - 1, 1).getDay() + 6) % 7 - 1, col = d => off + +d.slice(8); // Monday is column 0
    const start = Store.DAYS[first].d, last = Store.DAYS[first + count - 1].d, items = events.filter(e => !hidden.has(e.k) && e.a <= last && e.b >= start).map(e => {
      const a = col(e.a < start ? start : e.a), b = col(e.b > last ? last : e.b), one = e.a == e.b, w = Math.min(6, Math.ceil((22 + e.t.length * 6.4) / 30)), flip = one && a + w > COLS; // a name takes the room it needs, up to six days
      return { ...e, one, flip, from: flip ? a - w + 1 : a, to: one && !flip ? a + w - 1 : b, l: e.a < start, r: e.b > last };
    });
    const n = lanes(items);
    let h = `<div class="yr-m" style="--n:${n}"><b class="yr-n">${date(key + '-01', { month: 'short' }).slice(0, 3)}${y == '2027' ? '' : ` <small>${y}</small>`}</b>`;
    for (let c = 0; c < COLS; c++) if (c % 7 > 4) h += `<i class="yr-we" style="grid-column:${c + 2}"></i>`;
    for (let i = first; i < first + count; i++) { const c = col(Store.DAYS[i].d); h += `<button class="yr-d" data-i="${i}" data-c="${c}" tabindex="-1" style="grid-column:${c + 2}"><span>${+Store.DAYS[i].d.slice(8)}</span></button>`; }
    for (const e of items) h += `<span class="yr-e k-${e.k}${e.one ? ' one' : ''}${e.flip ? ' flip' : ''}${e.l ? ' l' : ''}${e.r ? ' r' : ''}" data-e="${esc(e.id)}" aria-hidden="true" style="--k:${e.to - e.from + 1};grid-row:${e.lane + 2};grid-column:${e.from + 2}/${e.to + 3}"><span>${e.one || e.to > e.from ? esc(e.t) : ''}</span></span>`;
    return h + '</div>';
  }
  function draw() {
    gather();
    const months = new Map(), held = grid.contains(document.activeElement);
    Store.DAYS.forEach(({ d }, i) => { const m = months.get(d.slice(0, 7)); m ? m[1]++ : months.set(d.slice(0, 7), [i, 1]); });
    grid.innerHTML = `<div class="yr-m yr-h" aria-hidden="true"><b class="yr-n"></b>${Array.from({ length: COLS }, (_, c) => `<span${c % 7 > 4 ? ' class="we"' : ''}>${'MTWTFSS'[c % 7]}</span>`).join('')}</div>` + [...months].map(([key, [first, count]]) => month(key, first, count)).join('');
    cells = [...grid.querySelectorAll('.yr-d')]; refresh(); if (held) cells[pick].focus();
  }

  function mount(el) {
    root = el;
    el.innerHTML = `<div class="yr"><div class="yr-top"><h1>2027</h1><div class="yr-k" role="group" aria-label="Show on the calendar">${ORDER.map(k => `<button class="k-${k}" data-k="${k}" aria-pressed="true">${KINDS[k]}</button>`).join('')}</div><button class="pill yr-ed" aria-pressed="false">Edit</button></div>
      <div class="yr-box"><div class="yr-g" role="group" aria-label="Days of the year. Arrow keys move, Enter opens a day."></div></div>
      <div class="yr-bar"><div><b></b><p></p></div><button class="pill">Open this day</button></div>
      <dialog class="yr-f" aria-labelledby="yf-h"><form method="dialog"><h2 id="yf-h"></h2>
        <label for="yf-t">Name</label><input id="yf-t" maxlength="80" required autocomplete="off">
        <fieldset><legend>Kind</legend>${ORDER.map(k => `<label class="k-${k}"><input type="radio" name="yf-k" value="${k}"><span>${KINDS[k]}</span></label>`).join('')}</fieldset>
        <div class="yr-two"><div><label for="yf-a">First day</label><input id="yf-a" type="date" required></div><div><label for="yf-b">Last day</label><input id="yf-b" type="date" required></div></div>
        <div class="yr-do"><button type="button" class="quiet" data-do="del">Delete</button><button type="button" class="pill ghost" data-do="no">Cancel</button><button class="pill">Save</button></div></form></dialog></div>`;
    grid = el.querySelector('.yr-g'); bar = el.querySelector('.yr-bar'); form = el.querySelector('dialog');
    const cell = e => e.target.closest('.yr-d')?.dataset.i, item = e => editing && events.find(x => x.id == e.target.closest('[data-e]')?.dataset.e);
    el.querySelector('.yr-k').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const { k } = b.dataset; hidden.delete(k) || hidden.add(k); b.setAttribute('aria-pressed', !hidden.has(k)); draw(); });
    el.querySelector('.yr-ed').addEventListener('click', e => { editing = !editing; e.target.textContent = editing ? 'Done' : 'Edit'; e.target.setAttribute('aria-pressed', editing); root.firstElementChild.classList.toggle('editing', editing); choose(pick); });

    /* ---- the grid: open a day, or in edit mode sweep across days to add and press an event to change it ---- */
    const mark = () => cells.forEach((c, i) => c.classList.toggle('sweep', !!drag && i >= Math.min(drag.a, drag.b) && i <= Math.max(drag.a, drag.b)));
    grid.addEventListener('pointerdown', e => { touch = e.pointerType != 'mouse'; if (editing && !touch && !e.button && cell(e)) { drag = { a: +cell(e), b: +cell(e) }; mark(); } });
    grid.addEventListener('pointerover', e => { if (e.pointerType != 'mouse' || !cell(e)) return; choose(+cell(e)); if (drag) { drag.b = pick; mark(); } });
    addEventListener('pointerup', () => { if (!drag) return; const { a, b } = drag; drag = null; mark(); if (a != b) edit(null, Math.min(a, b), Math.max(a, b)); }); // a press on one day arrives as a click
    grid.addEventListener('focusin', e => { if (cell(e)) choose(+cell(e)); });
    grid.addEventListener('click', e => {
      const ev = item(e); if (ev) return edit(ev);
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
    list.innerHTML = [p ? p + '% done' : '', ...on(i).map(e => editing ? `<button data-e="${esc(e.id)}" aria-label="Change ${esc(name(e))}">${esc(name(e))}</button>` : esc(name(e)))].filter(Boolean).join(' · ');
  }
  function refresh() {
    const t = Store.todayIndex();
    cells.forEach((c, i) => {
      const p = Store.dayScore(i); c.style.setProperty('--p', p.toFixed(2)); i == t ? c.setAttribute('aria-current', 'date') : c.removeAttribute('aria-current');
      c.setAttribute('aria-label', [date(Store.DAYS[i].d, LONG), p ? Math.round(p * 100) + '% done' : '', ...on(i).map(name)].filter(Boolean).join(', '));
    });
    choose(pick);
  }

  return {
    mount,
    show() {
      pick = Store.startIndex(); draw(); unsub = Store.subscribe(e => { if (e.kind == 'day') refresh(); else if (e.kind == 'year') draw(); });
      const box = root.querySelector('.yr-box'), c = cells[pick]; box.scrollLeft = c.offsetLeft - box.clientWidth / 2; // on a phone, bring today into view
    },
    hide() { unsub?.(); unsub = null; drag = null; if (form.open) form.close(); }
  };
})();
