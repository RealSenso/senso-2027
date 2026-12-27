/* The year as a linear calendar: a row for each month, weekdays lined up in columns, the plan laid across it. */
window.Year = (() => {
  const COLS = 37, KINDS = { study: 'Study', exam: 'Exams', research: 'Research', video: 'Videos', sport: 'Football' };
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const date = (d, o) => { const [y, m, n] = d.split('-'); return new Date(y, m - 1, n).toLocaleDateString('en-GB', o); };
  let root, cells, bar, unsub, events, pick = 0;

  // Places a month's events in lanes so that neither bars nor the names beside single days overlap.
  function lanes(items) {
    const ends = [];
    for (const e of items) { let n = ends.findIndex(t => t.every(([a, b]) => e.to < a || e.from > b)); if (n < 0) n = ends.push([]) - 1; ends[n].push([e.from, e.to]); e.lane = n; }
    return ends.length;
  }

  function month(key, first, count) {
    const [y, m] = key.split('-'), off = (new Date(y, m - 1, 1).getDay() + 6) % 7 - 1, col = d => off + +d.slice(8); // Monday is column 0
    const last = Store.DAYS[first + count - 1].d, items = events.filter(e => e.a <= last && e.b >= key).map(e => {
      const a = col(e.a < key ? Store.DAYS[first].d : e.a), b = col(e.b > last ? last : e.b), one = e.a == e.b, w = Math.min(6, Math.ceil((22 + e.t.length * 6.4) / 30)), flip = one && a + w > COLS; // a name takes the room it needs, up to six days
      return { ...e, one, flip, from: flip ? a - w + 1 : a, to: one && !flip ? a + w - 1 : b, l: e.a < key, r: e.b > last };
    });
    const n = lanes(items);
    let h = `<div class="yr-m" style="--n:${n}"><b class="yr-n">${date(key + '-01', { month: 'short' }).slice(0, 3)}${y == '2027' ? '' : ` <small>${y}</small>`}</b>`;
    for (let c = 0; c < COLS; c++) if (c % 7 > 4) h += `<i class="yr-we" style="grid-column:${c + 2}"></i>`;
    for (let i = first; i < first + count; i++) h += `<button class="yr-d" data-i="${i}" data-c="${col(Store.DAYS[i].d)}" tabindex="-1" style="grid-column:${col(Store.DAYS[i].d) + 2}"><span>${+Store.DAYS[i].d.slice(8)}</span></button>`;
    for (const e of items) h += `<span class="yr-e k-${e.k}${e.one ? ' one' : ''}${e.flip ? ' flip' : ''}${e.l ? ' l' : ''}${e.r ? ' r' : ''}" aria-hidden="true" style="--k:${e.to - e.from + 1};grid-row:${e.lane + 2};grid-column:${e.from + 2}/${e.to + 3}"><span>${e.one || e.to > e.from ? esc(e.t) : ''}</span></span>`;
    return h + '</div>';
  }

  function mount(el) {
    root = el;
    const D = Store.DAYS, months = new Map();
    events = YEAR.map(([k, a, b, t]) => ({ k, a, b, t }));
    D.forEach(({ d, c, s }, i) => {
      const key = d.slice(0, 7), m = months.get(key); m ? m[1]++ : months.set(key, [i, 1]);
      for (const x of c) { const v = x.match(/^VIDEO (\d+): (.+)/); if (v) events.push({ k: 'video', a: d, b: d, t: `${v[1]}: ${v[2]}` }); }
      for (const x of s) { const v = x.match(/^TALK (\d+)/); if (v) events.push({ k: 'research', a: d, b: d, t: 'Talk ' + v[1] }); }
    });
    el.innerHTML = `<div class="yr"><div class="yr-top"><h1>2027</h1><ul>${Object.entries(KINDS).map(([k, n]) => `<li class="k-${k}">${n}</li>`).join('')}</ul></div>
      <div class="yr-box"><div class="yr-g" role="group" aria-label="Days of the year. Arrow keys move, Enter opens a day.">
      <div class="yr-m yr-h" aria-hidden="true"><b class="yr-n"></b>${Array.from({ length: COLS }, (_, c) => `<span${c % 7 > 4 ? ' class="we"' : ''}>${'MTWTFSS'[c % 7]}</span>`).join('')}</div>
      ${[...months].map(([key, [first, count]]) => month(key, first, count)).join('')}</div></div>
      <div class="yr-bar"><p><b></b><span></span></p><button class="pill">Open this day</button></div></div>`;
    cells = [...el.querySelectorAll('.yr-d')]; bar = el.querySelector('.yr-bar p');
    const g = el.querySelector('.yr-g'), at = e => e.target.closest('.yr-d')?.dataset.i;
    let touch = false;
    g.addEventListener('pointerdown', e => { touch = e.pointerType != 'mouse'; });
    g.addEventListener('pointerover', e => { if (e.pointerType == 'mouse' && at(e)) choose(+at(e)); });
    g.addEventListener('focusin', e => { if (at(e)) choose(+at(e)); });
    g.addEventListener('click', e => { if (!at(e)) return; choose(+at(e)); if (!touch || !e.detail) App.open(pick, 0); }); // a finger picks first, the button opens
    g.addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      touch = false; const row = cells[pick].parentNode, side = { ArrowLeft: pick - 1, ArrowRight: pick + 1 }[e.key], other = { ArrowUp: row.previousElementSibling, ArrowDown: row.nextElementSibling }[e.key];
      if (side == null && other === undefined) return;
      e.preventDefault(); const c = +cells[pick].dataset.c, far = x => Math.abs(x.dataset.c - c); // up and down keep to the column, or the closest day to it
      const to = side == null ? [...other?.querySelectorAll('.yr-d') ?? []].reduce((a, b) => !a || far(b) < far(a) ? b : a, null) : cells[side];
      if (to) { choose(+to.dataset.i); to.focus(); }
    });
    el.querySelector('.pill').addEventListener('click', () => App.open(pick, 0));
  }

  const on = i => { const { d } = Store.DAYS[i]; return events.filter(e => e.a <= d && e.b >= d).map(e => e.k == 'video' ? 'Video ' + e.t : e.t); };
  function choose(i) {
    cells[pick].tabIndex = -1; cells[pick].classList.remove('pick'); pick = i; cells[i].tabIndex = 0; cells[i].classList.add('pick');
    const p = Math.round(Store.dayScore(i) * 100);
    bar.children[0].textContent = date(Store.DAYS[i].d, { weekday: 'long', day: 'numeric', month: 'long' });
    bar.children[1].textContent = [p ? p + '% done' : '', ...on(i)].filter(Boolean).join(' · ');
  }
  function refresh() {
    const t = Store.todayIndex();
    cells.forEach((c, i) => {
      const p = Store.dayScore(i); c.style.setProperty('--p', p.toFixed(2)); i == t ? c.setAttribute('aria-current', 'date') : c.removeAttribute('aria-current');
      c.setAttribute('aria-label', [date(Store.DAYS[i].d, { weekday: 'long', day: 'numeric', month: 'long' }), p ? Math.round(p * 100) + '% done' : '', ...on(i)].filter(Boolean).join(', '));
    });
    choose(pick);
  }

  return {
    mount,
    show() {
      choose(Store.startIndex()); refresh(); unsub = Store.subscribe(e => { if (e.kind == 'day') refresh(); });
      const box = root.querySelector('.yr-box'), c = cells[pick]; box.scrollLeft = c.offsetLeft - box.clientWidth / 2; // on a phone, bring today into view
    },
    hide() { unsub?.(); unsub = null; }
  };
})();
