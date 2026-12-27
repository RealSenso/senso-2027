/* The plan, everything saved about it, and the numbers drawn from both. API: CONTRACT.md. */
globalThis.Store = (() => {
  const SECTIONS = [['h', 'Common tasks'], ['r', 'Research'], ['l', 'LeetCode'], ['s', 'Study'], ['c', 'Content'], ['v', 'Spaced review'], ['m', 'Fitness'], ['y', 'Yours']].map(([k, name]) => ({ k, name }));
  const HABITS = ['Up by 06:00', 'Breakfast', 'Lunch', 'Snack', 'Dinner', '3 litres of water', 'Milk at night', 'In bed by 22:45'];
  const BLANKS = { r: 3 }, PROBLEMS = 10, REST = 14, // LeetCode problems a day, and the days a skipped one stays away
    WAIT = 500, KEY = 'senso27:', NONE = Object.freeze({}), BLANK = Object.freeze({ done: NONE, text: NONE, kg: null, pics: NONE, caps: NONE, skip: NONE, edit: NONE, gone: NONE });

  /* ---------- the plan ---------- */
  // days.json: `text` holds each string once, `lists` each task list once (as text indexes),
  // `days` one record per day: [date, m, s, v, c], indexes into `lists`.
  let texts = [], lists = [];
  const DAYS = [], LISTS = { m: 1, s: 2, v: 3, c: 4 };
  class Day { constructor(rec) { this.d = rec[0]; this.rec = rec; } }
  for (const k in LISTS) Object.defineProperty(Day.prototype, k, { get() { return lists[this.rec[LISTS[k]]].map(n => texts[n]); } });

  const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const serial = s => { const [y, m, d] = s.split('-'); return Date.UTC(y, m - 1, d) / 864e5; }; // UTC, so clock changes can't shift a day
  const indexOf = s => { const i = DAYS.length ? serial(s) - serial(DAYS[0].d) : -1; return DAYS[i]?.d === s ? i : -1; };
  const todayIndex = () => indexOf(iso());
  const startIndex = () => { const s = iso(); return !DAYS.length || s < DAYS[0].d ? 0 : s > DAYS.at(-1).d ? DAYS.length - 1 : indexOf(s); };

  /* ---------- documents: what the server has (srv) under what it hasn't confirmed (pend) ---------- */
  const srv = new Map(), pend = new Map(), subs = new Set();
  const isObj = v => v && typeof v == 'object' && !Array.isArray(v);
  const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isObj(b[k]) ? merge(isObj(o[k]) ? o[k] : NONE, b[k]) : b[k]; return o; };
  // The parts of a that b doesn't already say, or undefined when there are none.
  const minus = (a, b) => {
    let o;
    for (const k in a) { const v = isObj(a[k]) ? minus(a[k], isObj(b?.[k]) ? b[k] : NONE) : a[k] === b?.[k] ? undefined : a[k]; if (v !== undefined) (o ??= {})[k] = v; }
    return o;
  };
  const doc = id => pend.has(id) ? merge(srv.get(id), pend.get(id)) : srv.get(id) ?? NONE;
  const put = (map, id, v) => v ? map.set(id, v) : map.delete(id);

  // Unsaved changes, one localStorage key per document, shared by every tab of this browser.
  let kept = true;
  const read = id => { try { const v = JSON.parse(localStorage.getItem(KEY + id)); return isObj(v) ? v : undefined; } catch { } };
  const keep = (id, v) => { try { v ? localStorage.setItem(KEY + id, JSON.stringify(v)) : localStorage.removeItem(KEY + id); kept = true; } catch { kept = false; } };

  function emit(kind, day, remote) {
    for (const fn of subs) try { fn({ day, kind, remote }); } catch (e) { console.error(e); } // a broken view must not stop saving
  }
  function announce(ids, remote) {
    const days = ids.map(indexOf).filter(i => i >= 0), all = ids.includes('common');
    if (all || days.length) emit('day', all || days.length > 1 ? null : days[0], remote);
    if (ids.includes('goals')) emit('goals', null, remote);
    if (ids.includes('year')) emit('year', null, remote);
    if (ids.some(id => id.startsWith('list-'))) emit('lists', null, remote);
  }
  // Runs fn, which touches one document, and says whether what the user sees changed.
  function change(id, fn) {
    const was = doc(id); fn();
    const now = doc(id), i = indexOf(id);
    states.delete(i); forget(i); statsCache.clear(); if (id == 'common') tallies.clear();
    return !!(minus(was, now) || minus(now, was));
  }
  function patch(id, p) {
    if (!minus(p, doc(id))) return;
    change(id, () => { pend.set(id, merge(pend.get(id), p)); keep(id, merge(read(id), p)); });
    later(WAIT); say(); announce([id], false);
  }

  /* ---------- saving ---------- */
  let cloud = null; // the device-to-device sync of the public copy, js/sync.js
  let col = null, local = false, ready = false, slow = false, busy = false, fault = '', tries = 0, timer;
  const later = ms => { clearTimeout(timer); timer = setTimeout(flush, ms); };
  const backoff = () => Math.min(6e4, 1000 * 2 ** tries++) * (.75 + Math.random() / 2);
  const GONE = ['revoked', 'not_granted', 'capability_disabled', 'capability_removed'];

  let status = { text: 'Connecting…', state: 'connecting' };
  function say() {
    const safe = kept ? 'Changes are kept in this browser.' : 'Keep this page open so nothing is lost.';
    const [state, text] =
      local ? kept ? ['local', 'Saved in this browser only.'] : ['error', 'This browser can’t save. Changes last until you close the page.']
      : fault == 'quota_exceeded' ? ['error', 'Storage is full. ' + safe]
      : GONE.includes(fault) ? ['error', 'Lost access to your saved data. ' + safe + ' Reload the page to try again.']
      : fault ? ['error', 'Couldn’t save just now. Trying again soon. ' + safe]
      : !ready ? slow ? ['error', 'Can’t reach your saved data yet. Still trying. ' + safe] : ['connecting', 'Connecting…']
      : pend.size ? ['saving', 'Saving…']
      : cloud ? !cloud.up ? ['saved', 'Saved here. Will sync when online.'] : cloud.waiting ? ['saving', 'Syncing…'] : ['saved', 'Synced across your devices.'] : ['saved', 'All changes saved.'];
    if (text != status.text) { status = { text, state }; emit('status', null, false); }
  }

  async function write(id, p, known) {
    try { await col.doc(id).update(p); }
    catch (e) {
      if (e?.code != 'invalid_argument' || known) throw e;
      // Update refuses a missing document. Trying it first means a day another device made is never replaced.
      // shortcut: two devices creating the same day within one round trip keep only the later one, use acquire() if that ever matters
      await col.doc(id).set(p);
    }
  }
  // One write at a time, for all documents.
  async function flush() {
    if (busy || !ready) return;
    busy = true;
    let failed = '';
    for (const id of [...pend.keys()]) {
      const p = pend.get(id), before = srv.get(id);
      if (!p) continue; // another tab saved it meanwhile
      try {
        await write(id, p, srv.has(id));
        const changed = change(id, () => {
          if (srv.get(id) === before) srv.set(id, merge(before, p)); // else a newer snapshot already has it
          put(pend, id, minus(pend.get(id), p)); keep(id, minus(read(id), p)); // edits made during the write stay
        });
        if (changed) announce([id], true);
      } catch (e) { failed = e?.code || 'unavailable'; if (GONE.includes(failed)) break; }
    }
    busy = false;
    if (failed || ready) fault = failed;
    if (!failed) tries = 0;
    if (pend.size && ready) later(failed ? backoff() : WAIT);
    say();
  }

  function listen() {
    col.onSnapshot(q => {
      let ids;
      if (!ready && !q.metadata.fromCache) { // first confirmed view: take it whole
        ids = [...new Set([...srv.keys(), ...q.docs.map(d => d.id)])];
        const now = new Map(q.docs.map(d => [d.id, d.data()]));
        ids = ids.filter(id => change(id, () => put(srv, id, now.get(id))));
        later(0);
        ready = true; slow = false; fault = '';
      } else ids = q.docChanges().filter(c => change(c.doc.id, () => put(srv, c.doc.id, c.type != 'removed' && c.doc.data()))).map(c => c.doc.id);
      say(); announce(ids, true);
    }, e => {
      ready = false; fault = e?.code || 'unavailable';
      if (fault == 'invalid_argument') fault = 'revoked'; // asking again can't succeed
      if (!GONE.includes(fault)) setTimeout(listen, backoff());
      say();
    });
  }
  async function connect() {
    setTimeout(() => { if (!ready && !local) { slow = true; say(); } }, 1e4);
    try {
      if (!globalThis.claude) {
        cloud = await Sync.open(() => box('readonly', s => s.getAllKeys()), id => box('readonly', s => s.get(id))); if (!cloud) throw 0;
        col = cloud.col; cloud.onMood(say); return listen();
      }
      const db = await globalThis.claude.use('db'), uid = await (await globalThis.claude.use('user'))?.id();
      if (!uid) throw 0;
      col = db.collection('data/users/' + uid);
    } catch { local = true; return say(); } // changes stay pending, so a later visit that does connect saves them
    listen();
  }

  let loading;
  const load = () => loading ??= (async () => {
    const get = async file => { const r = await fetch(file); if (!r.ok) throw new Error(file + ': ' + r.status); return r.json(); };
    const [plan, bank] = await Promise.all([get('days.json'), get('problems.json')]);
    picker = Picker(bank);
    texts = plan.text; lists = plan.lists;
    for (const rec of plan.days) DAYS.push(new Day(rec));
    try { for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) put(pend, k.slice(KEY.length), read(k.slice(KEY.length))); } catch { kept = false; }

    globalThis.addEventListener?.('storage', e => { // another tab of this browser edited or saved
      if (!e.key?.startsWith(KEY)) return;
      const id = e.key.slice(KEY.length);
      const changed = change(id, () => {
        const left = read(id), saved = minus(pend.get(id), left);
        if (saved && ready) srv.set(id, merge(srv.get(id), saved)); // show it until our own snapshot arrives
        put(pend, id, left);
      });
      if (changed) announce([id], true);
      if (pend.size) later(WAIT * 5); // that tab saves it, this is for when it was closed first
      say();
    });
    globalThis.document?.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    let day = iso();
    setInterval(() => { if (iso() != day) { day = iso(); forget(0); statsCache.clear(); emit('day', null, false); } }, 3e4);
    connect();
  })().catch(e => { loading = null; throw e; });

  /* ---------- a day's rows ---------- */
  const extra = new Map(); // highest row opened with addRow this visit, so it shows while still empty
  const states = new Map(), tallies = new Map(), statsCache = new Map();
  const has = i => !!DAYS[i] && (srv.has(DAYS[i].d) || pend.has(DAYS[i].d));
  function state(i) {
    if (!has(i)) return BLANK;
    if (!states.has(i)) { states.set(i, { ...BLANK, ...doc(DAYS[i].d) }); }
    return states.get(i);
  }
  const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt()) >>> 0; return h.toString(36); };
  const sub = (i, k) => k == 'l' ? mixture(i) : ({ v: 'closed book', h: 'the same every day' })[k] ?? '';
  const count = (i, k) => k == 'h' ? commons(i).length : LISTS[k] ? lists[DAYS[i].rec[LISTS[k]]].length : 0;

  /* ---------- LeetCode: ten problems a day, chosen from what is solved so far ---------- */
  // Nothing is stored but the ticks and skips: every day's list follows from the days before it. What wasn't solved carries over
  // and new problems fill the gaps. Days still to come are shown as if everything up to them gets solved.
  let picker, plans = [], past = null, ahead = -1;
  const more = new Map(); // problems asked for beyond the day's ten, this visit
  function forget(i) {
    if (i < 0) return;
    for (const d of tallies.keys()) if (d >= i) tallies.delete(d);
    plans.length = Math.min(plans.length, i); if (past?.at > i) past = null;
  }
  const solvedOn = i => Object.keys(state(i).done).filter(id => state(i).done[id] && id.startsWith('lc')).map(id => +id.slice(2));
  const skippedOn = i => Object.keys(state(i).skip).filter(id => state(i).skip[id]).map(Number);
  function plan(i) {
    if (ahead != startIndex()) { ahead = startIndex(); plans = []; past = null; }
    for (let d = plans.length; d <= i; d++) {
      past ??= { at: 0, solved: new Set(), later: new Map() };
      for (; past.at < d; past.at++) {
        for (const id of solvedOn(past.at)) { past.solved.delete(id); past.solved.add(id); } // oldest first
        const skipped = skippedOn(past.at); for (const id of skipped) past.later.set(id, past.at + REST);
        if (past.at >= ahead) for (const id of plans[past.at].ids) if (!skipped.includes(id)) past.solved.add(id);
      }
      const last = plans[d - 1], off = skippedOn(d), gone = d ? skippedOn(d - 1) : [];
      const held = last ? last.ids.slice(0, last.keep).filter(id => !past.solved.has(id) && !gone.includes(id)) : [];
      const later = [...past.later].filter(([, until]) => until > d).map(([id]) => id), keep = PROBLEMS + off.length;
      const fresh = picker.pick(past.solved, held, later, keep - held.length + (more.get(d) || 0)), ten = fresh.splice(0, PROBLEMS - held.length);
      ten.sort((a, b) => picker.info.get(a).level - picker.info.get(b).level); // warm up first
      const ids = [...held, ...ten, ...fresh], short = keep + (more.get(d) || 0) - ids.length;
      // every problem done: the oldest ones that weren't easy come round again
      if (short > 0) ids.push(...[...past.solved].filter(id => picker.info.get(id)?.level > 1 && !ids.includes(id)).slice(0, short));
      plans.push({ ids, keep, held: held.length, again: short > 0 ? ids.length - short : Infinity });
    }
    return plans[i];
  }
  function problems(i) {
    const { ids, held, again } = plan(i), off = skippedOn(i), extra = solvedOn(i).filter(id => !ids.includes(id) && picker.info.has(id));
    const on = id => state(i).done['lc' + id], list = ids.map((id, n) => ({ id, note: n < held ? ', carried over' : n >= again ? ', once more' : '' })).filter(({ id }) => !off.includes(id) || on(id));
    // Ticks this list no longer explains (an earlier day was filled in later) take the place of its last open problems.
    for (let n = list.length, drop = extra.length; n-- && drop;) if (!on(list[n].id)) { list.splice(n, 1); drop--; }
    return [...list, ...extra.map(id => ({ id, note: '' }))].map(({ id, note }) => ({ p: picker.info.get(id), note }));
  }
  function mixture(i) {
    const n = [0, 0, 0, 0]; for (const { p } of problems(i)) n[p.level]++;
    return ['', 'easy', 'medium', 'hard'].flatMap((w, l) => n[l] ? n[l] + ' ' + w : []).join(', ') + (i > startIndex() ? ', if you keep pace' : '');
  }
  const skipProblem = (i, id, on) => patch(DAYS[i].d, { skip: { [id.slice(2)]: !!on } });

  /* ---------- common tasks: one list for every day. A change holds for all days, a new or deleted task from its day on ---------- */
  let fresh = null; // a common task just opened, not saved until it has words
  function commons(i) {
    const { d } = DAYS[i], saved = doc('common').items ?? NONE, out = HABITS.map(t => ({ id: 'h' + hash(t), t }));
    for (const id of Object.keys(saved).filter(id => id.startsWith('h-')).sort((a, b) => saved[a].at - saved[b].at)) out.push({ id });
    return out.map(x => ({ ...x, ...saved[x.id] })).filter(x => x.t && !(x.from > d) && !(x.gone && x.gone <= d));
  }

  function rows(i, k) {
    const { done, text, edit, gone } = state(i), seen = {}, out = [];
    if (k == 'h') for (const { id, t } of commons(i)) out.push({ id, kind: 'task', text: t, note: '', placeholder: '' });
    if (k == 'h' && fresh?.i == i && !out.some(r => r.id == fresh.id)) out.push({ id: fresh.id, kind: 'text', text: '', note: '', placeholder: 'A task for every day' });
    for (const line of k != 'h' && count(i, k) ? DAYS[i][k] : []) {
      const [name, note = ''] = line.split('|'), h = k + hash(name), n = seen[h] = (seen[h] || 0) + 1;
      const id = n > 1 ? h + '-' + n : h; if (gone[id]) continue;
      out.push({ id, kind: name.includes('____ kg') ? 'weight' : 'task', text: edit[id] || name.replace(/:? *____ kg/, ''), note: edit[id] ? '' : note, placeholder: '' });
    }
    if (k == 'l') for (const { p, note } of problems(i)) out.push({ id: 'lc' + p.id, kind: 'task', text: p.title, note: p.of + ', ' + p.pattern.toLowerCase() + note, placeholder: '', url: p.url });
    let last = -1;
    for (const o of [done, text, gone]) for (const id in o) if (o[id] && id.startsWith(k + '_')) last = Math.max(last, +id.slice(2));
    last = Math.max(k == 'y' ? last + 1 : last, (BLANKS[k] || 0) - 1, extra.get(i + k) ?? -1);
    for (let n = 0; n <= last; n++) if (!gone[k + '_' + n]) out.push({ id: k + '_' + n, kind: 'text', text: text[k + '_' + n] || '', note: '', placeholder: k == 'r' ? 'Research task' : 'Add your own' });
    return out;
  }
  function addRow(i, k) {
    if (k == 'l') { more.set(i, (more.get(i) || 0) + 1); forget(i); emit('day', i, false); return rows(i, k).findLast(r => r.url).id; }
    if (k == 'h') { fresh = { i, id: 'h-' + newId(stamp()) }; emit('day', i, false); return fresh.id; }
    const end = rows(i, k).at(-1), { done, text, gone } = state(i);
    if (end?.kind == 'text' && +end.id.slice(2) >= (BLANKS[k] || 0) && !end.text && !done[end.id]) return end.id; // one is already waiting
    const n = Math.max((BLANKS[k] || 0) - 1, extra.get(i + k) ?? -1, ...[done, text, gone].flatMap(Object.keys).filter(id => id.startsWith(k + '_')).map(id => +id.slice(2)));
    extra.set(i + k, n + 1); emit('day', i, false);
    return k + '_' + (n + 1);
  }
  const setDone = (i, id, on) => { if (!!state(i).done[id] != !!on) patch(DAYS[i].d, { done: { [id]: !!on } }); };
  function setText(i, id, s) {
    if (id.startsWith('h-')) return patch('common', { items: { [id]: s.trim() || doc('common').items?.[id] ? { t: s, from: DAYS[i].d, at: doc('common').items?.[id]?.at ?? stamp() } : {} } });
    if (id[0] != 'y') extra.set(i + id[0], Math.max(extra.get(i + id[0]) ?? -1, +id.slice(2))); // clearing a row must not remove it under the cursor
    if ((state(i).text[id] || '') !== s) patch(DAYS[i].d, { text: { [id]: s } });
  }
  const isCommon = id => id[0] == 'h' && id[1] != '_';
  const editTask = (i, id, t) => isCommon(id) ? patch('common', { items: { [id]: { t } } }) : patch(DAYS[i].d, { edit: { [id]: t } });
  const deleteTask = (i, id, on) => isCommon(id) ? patch('common', { items: { [id]: { gone: on ? DAYS[i].d : '' } } }) : patch(DAYS[i].d, { gone: { [id]: !!on } });
  function setWeight(i, kg) {
    kg = kg > 0 && Number.isFinite(+kg) ? +kg : null;
    if (kg == null && state(i).kg == null) return;
    const row = rows(i, 'm').find(r => r.kind == 'weight');
    patch(DAYS[i].d, { kg, ...row && { done: { [row.id]: kg != null } } });
  }

  /* ---------- polaroids: one photo and a few lines per page; a day's document holds only the photo's id ---------- */
  const LOCAL = 'local-', urls = new Map();
  // Photos taken while there is no account to save to live in IndexedDB, so they can't fill the space the ticks need.
  // shortcut: they stay in this browser even if the page later connects, upload them from here if that ever matters
  async function box(mode, fn) {
    const db = await new Promise((ok, no) => { const r = indexedDB.open('senso27', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    try { return await new Promise((ok, no) => { const t = db.transaction('photos', mode), q = fn(t.objectStore('photos')); t.oncomplete = () => ok(q.result); t.onabort = t.onerror = () => no(t.error); }); }
    finally { db.close(); }
  }
  async function addPhoto(i, k, blob) {
    const assets = local || cloud ? null : await globalThis.claude.use('assets');
    let id;
    if (assets) ({ id } = await assets.upload(blob));
    else if (local || cloud) { id = LOCAL + newId(stamp()); await box('readwrite', s => s.put(blob, id)); cloud?.photos(); }
    else throw new Error('no photo storage');
    setPhoto(i, k, id);
  }
  const setPhoto = (i, k, id) => patch(DAYS[i].d, { pics: { [k]: id } });
  const setCaption = (i, k, s) => { s = s.slice(0, 1000); if ((state(i).caps[k] || '') !== s) patch(DAYS[i].d, { caps: { [k]: s } }); };
  // The address of a photo, or '' while a local one is being fetched; a day event follows when it is ready.
  function photo(id) {
    if (!id) return '';
    if (!id.startsWith(LOCAL)) return '/_blob/' + encodeURIComponent(id);
    if (!urls.has(id)) { urls.set(id, ''); box('readonly', s => s.get(id)).then(async b => { if (!b && cloud) { b = await cloud.photo(id); if (b) await box('readwrite', s => s.put(b, id)); else urls.delete(id); } if (b) { urls.set(id, URL.createObjectURL(b)); emit('day', null, true); } }).catch(() => urls.delete(id)); }
    return urls.get(id);
  }
  async function dropPhoto(id) { // for good
    if (!id.startsWith(LOCAL)) return void await (await globalThis.claude.use('assets'))?.delete(id);
    await box('readwrite', s => s.delete(id)); if (urls.get(id)) URL.revokeObjectURL(urls.get(id)); urls.delete(id); await cloud?.forget(id);
  }

  /* ---------- scores ---------- */
  function score(i, k) {
    if (!has(i)) return { done: 0, total: count(i, k) + (k == 'l' ? PROBLEMS : 0) };
    let t = tallies.get(i);
    if (!t) tallies.set(i, t = {});
    if (!t[k]) {
      const { done } = state(i); let d = 0, n = 0;
      for (const r of rows(i, k)) {
        const on = !!done[r.id];
        if (r.kind != 'text' || on || r.text) { n++; d += on; }
      }
      t[k] = Object.freeze({ done: d, total: n });
    }
    return t[k];
  }
  function dayScore(i) {
    if (!has(i)) return 0;
    let d = 0, n = 0;
    for (const { k } of SECTIONS) { const s = score(i, k); d += s.done; n += s.total; }
    return n ? d / n : 0;
  }
  function stats(range) {
    const key = range + iso();
    if (statsCache.has(key)) return statsCache.get(key);
    const end = DAYS.length && iso() >= DAYS[0].d ? startIndex() : -1, from = range == 'all' ? 0 : Math.max(0, end + 1 - range);
    const o = { days: end + 1 - from, sections: {}, overall: 0, streak: 0, perfect: 0, leetcode: 0, goals: Object.values(goals()).filter(Boolean).length, daily: [], leetWeekly: [], weights: [] };
    for (const { k } of SECTIONS) o.sections[k] = { done: 0, total: 0, series: [] };
    let done = 0, total = 0, monday;
    for (let i = from; i <= end; i++) {
      const { d } = DAYS[i], p = dayScore(i), { kg } = state(i), n = serial(d), week = n - (n + 3) % 7; // day 0 of the epoch was a Thursday
      o.daily.push({ i, d, p }); if (p >= 1) o.perfect++;
      if (kg != null) o.weights.push({ d, kg });
      for (const { k } of SECTIONS) {
        const s = score(i, k), t = o.sections[k];
        t.done += s.done; t.total += s.total; done += s.done; total += s.total;
        if (s.total) t.series.push(s.done / s.total);
      }
      if (week != monday) { monday = week; o.leetWeekly.push({ label: new Date(week * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }), n: 0 }); }
      o.leetWeekly.at(-1).n += score(i, 'l').done;
    }
    o.overall = total ? done / total : 0;
    o.leetcode = o.sections.l.done;
    for (let i = dayScore(end) < .5 ? end - 1 : end; i >= 0 && dayScore(i) >= .5; i--) o.streak++;
    statsCache.set(key, o);
    return o;
  }

  /* ---------- goals and lists ---------- */
  const goals = () => doc('goals').done ?? NONE;
  const setGoal = (n, on) => patch('goals', { done: { [n]: !!on } });
  // The year calendar: only what was added or changed on the page, by event id.
  const yearEdits = () => doc('year').ev ?? NONE;
  const setEvent = (id, p) => { id ??= 'n' + newId(stamp()); patch('year', { ev: { [id]: p } }); return id; };
  let clock = 0;
  const stamp = () => clock = Math.max(Date.now(), clock + 1); // always rises, so two quick adds keep their order
  const newId = at => at.toString(36) + Math.random().toString(36).slice(2, 6);
  const alive = o => Object.entries(o).filter(([, v]) => v && !v.gone).sort((a, b) => a[1].at - b[1].at);
  function allLists() {
    const all = {};
    for (const id of new Set([...srv.keys(), ...pend.keys()])) if (id.startsWith('list-')) all[id] = doc(id);
    return alive(all).map(([id, l]) => ({ id, name: l.name, items: alive(l.items ?? NONE).map(([id, x]) => ({ id, text: x.t, on: !!x.on })) }));
  }
  function addList(name) { const at = stamp(), id = 'list-' + newId(at); patch(id, { name, at }); return id; }
  function addItem(list, t) { const at = stamp(), id = newId(at); patch(list, { items: { [id]: { t, at } } }); return id; }
  const editItem = (list, id, p) => patch(list, { items: { [id]: p } });

  return {
    DAYS, SECTIONS, KEY, load, indexOf, todayIndex, startIndex, sub, rows, state, has, setDone, setText, editTask, deleteTask, setWeight, addRow, skipProblem, addPhoto, setPhoto, setCaption, photo, dropPhoto, score, dayScore, stats, goals, setGoal,
    lists: allLists, addList, addItem, yearEdits, setEvent,
    removeList: id => patch(id, { gone: true }), restoreList: id => patch(id, { gone: false }),
    setItem: (list, id, on) => editItem(list, id, { on: !!on }), removeItem: (list, id) => editItem(list, id, { gone: true }), restoreItem: (list, id) => editItem(list, id, { gone: false }),
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
    get status() { return status; },
  };
})();
