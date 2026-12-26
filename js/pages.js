/* The three plain paper pages: goals, playbook and lists. */
window.Pages = (() => {
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const TICK = `<svg class="ck" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="9.5"/><circle class="sun" cx="11" cy="11" r="4.6"/><g>${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M11 4.4V3" transform="rotate(${a} 11 11)"/>`).join('')}</g></svg>`;
  const AREA = { A: 'Academic', Y: 'YouTube', I: 'Instagram', S: 'Sport' };
  /* a page that redraws only while it is on screen */
  function page(build, draw, kind) {
    let el, off;
    return {
      mount(e) { el = e; build(el); },
      show() { draw(el); if (kind) off = Store.subscribe(c => c.kind == kind && draw(el, c)); },
      hide() { off?.(); off = null; }
    };
  }

  /* ---- goals ---- */
  let area = '';
  const weekOf = n => new Date(2027, 0, 4 + 7 * n);
  const goals = page(el => {
    el.innerHTML = `<div class="sheet"><h1>52 goals, <i>one a week</i></h1><div class="chips" role="group" aria-label="Show">${[['', 'All'], ...Object.entries(AREA)].map(([k, n]) => `<button class="chip" data-k="${k}" aria-pressed="${!k}">${n}</button>`).join('')}</div><div id="gl"></div></div>`;
    el.querySelector('.chips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; area = b.dataset.k; for (const x of b.parentNode.children) x.setAttribute('aria-pressed', x == b); goals_draw(el); });
    el.querySelector('#gl').addEventListener('change', e => Store.setGoal(+e.target.dataset.g, e.target.checked));
  }, goals_draw, 'goals');
  function goals_draw(el, change) {
    const done = Store.goals(), box = el.querySelector('#gl');
    if (change) { for (const c of box.querySelectorAll('input')) c.checked = !!done[c.dataset.g]; return; }
    const now = new Date();
    box.innerHTML = GOALS.map(([a, g], n) => area && a != area ? '' : `<label class="row${now >= weekOf(n) && now < weekOf(n + 1) ? ' cur' : ''}"><input type="checkbox" data-g="${n}"${done[n] ? ' checked' : ''}>${TICK}<span class="tx"><b>${esc(g)}</b><small>${AREA[a]}</small></span><span class="wk">${weekOf(n).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span></label>`).join('');
  }

  /* ---- playbook ---- */
  const playbook = page(el => {
    el.innerHTML = `<div class="sheet"><h1>The <i>playbook</i></h1><p style="max-width:58ch;margin:16px 0 0">Content slips first, then NxT, then the paper moves to ICLR. Never food, sleep or grades.</p><div id="pb">${PLAYBOOK.map(([h, L]) => `<section><h2>${esc(h)}</h2>${L.map(x => `<p>${esc(x)}</p>`).join('')}</section>`).join('')}</div></div>`;
  }, () => {});

  /* ---- lists ---- */
  const lists = page(el => {
    el.innerHTML = `<div class="sheet"><h1>Loose <i>pages</i></h1><form id="newl"><input id="ln" maxlength="60" placeholder="Books, gear, video ideas" aria-label="Name of the new list" autocomplete="off"><button class="pill">Add a list</button></form><p id="le">For anything that isn’t tied to a day. Name a list above to start your first one.</p><div id="ls"></div></div>`;
    el.querySelector('#newl').addEventListener('submit', e => { e.preventDefault(); const i = el.querySelector('#ln'), v = i.value.trim(); if (!v) return i.focus(); i.value = ''; const id = Store.addList(v); lists_draw(el); document.getElementById('add-' + id)?.focus(); });
    const ls = el.querySelector('#ls'), at = e => e.target.closest('section').dataset.l, item = e => e.target.closest('.row').dataset.i;
    ls.addEventListener('submit', e => { e.preventDefault(); const i = e.target.querySelector('input'), v = i.value.trim(), id = at(e); if (!v) return i.focus(); i.value = ''; Store.addItem(id, v); lists_draw(el); document.getElementById('add-' + id)?.focus(); });
    ls.addEventListener('change', e => { if (e.target.type == 'checkbox') Store.setItem(at(e), item(e), e.target.checked); });
    ls.addEventListener('click', e => {
      const b = e.target.closest('button[data-do]'); if (!b) return; const id = at(e);
      if (b.dataset.do == 'list') { Store.removeList(id); App.toast('List deleted', () => { Store.restoreList(id); lists_draw(el); }); }
      else { const it = item(e); Store.removeItem(id, it); App.toast('Line removed', () => { Store.restoreItem(id, it); lists_draw(el); }); }
      lists_draw(el);
    });
  }, lists_draw, 'lists');
  function lists_draw(el, change) {
    const L = Store.lists(), ls = el.querySelector('#ls'), f = document.activeElement, typing = ls.contains(f) && f.type == 'text' ? { id: f.id, v: f.value, s: f.selectionStart } : null;
    if (change && !change.remote) return; // local edits redraw themselves
    el.querySelector('#le').hidden = !!L.length;
    ls.innerHTML = L.map(l => `<section data-l="${esc(l.id)}"><div class="hd"><h2>${esc(l.name)}</h2><button class="quiet" data-do="list" aria-label="Delete ${esc(l.name)}">Delete</button></div>${l.items.map(x => `<div class="row" data-i="${esc(x.id)}"><label style="flex:1"><input type="checkbox"${x.on ? ' checked' : ''}>${TICK}<span class="tx"><b>${esc(x.text)}</b></span></label><button class="quiet" data-do="item" aria-label="Remove ${esc(x.text)}">Remove</button></div>`).join('')}<form class="additem"><input type="text" id="add-${esc(l.id)}" maxlength="200" placeholder="Add a line" aria-label="Add a line to ${esc(l.name)}" autocomplete="off"><button class="quiet">Add</button></form></section>`).join('');
    if (typing) { const i = document.getElementById(typing.id); if (i) { i.value = typing.v; i.focus(); i.setSelectionRange(typing.s, typing.s); } }
  }
  return { goals, playbook, lists };
})();
