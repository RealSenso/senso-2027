/* Syncing without an account. Every device that holds the same secret keeps a full copy; changes travel between them encrypted, through free public relays
   (the Nostr network, where any key may store small documents). Each value carries the time it was set and the newest wins, so devices always settle on the same thing. */
globalThis.Sync = (() => {
  const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://nostr.mom', 'wss://offchain.pub'], KIND = 30078, PAGE = 400;
  const SECRET = 'senso27-key', DOC = 'senso27~', SENT = 'senso27^', SEP = '\u0001', PIECE = 36000;
  const enc = new TextEncoder(), dec = new TextDecoder(), isObj = v => v && typeof v == 'object' && !Array.isArray(v), wait = ms => new Promise(r => setTimeout(r, ms));
  const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => localStorage.setItem(k, v), del: k => { try { localStorage.removeItem(k); } catch { } } };
  let keys, docs, names, dirty, tell = () => { }, mood = () => { }, timer, lines = [];

  /* ---- documents: { v: { path: [value, time] }, c: when it was last sent } ---- */
  function* leaves(o, path = '') { for (const k in o) { const p = path ? path + SEP + k : k; if (isObj(o[k])) yield* leaves(o[k], p); else yield [p, o[k]]; } }
  function tree(d) { const o = {}; for (const [p, [v]] of Object.entries(d.v)) { const ks = p.split(SEP), last = ks.pop(); let at = o; for (const k of ks) at = isObj(at[k]) ? at[k] : at[k] = {}; at[last] = v; } return o; }
  const newer = (a, b) => !b || a[1] > b[1] || a[1] == b[1] && JSON.stringify(a[0]) > JSON.stringify(b[0]);
  // Takes what is newer from `from`; says whether anything changed, and whether we hold something `from` lacks.
  function blend(id, from) {
    const d = docs.get(id) ?? { v: {}, c: 0 }; let got = false, ahead = false;
    for (const p in from) if (Array.isArray(from[p]) && Number.isFinite(from[p][1]) && newer(from[p], d.v[p])) { d.v[p] = from[p]; got = true; }
    for (const p in d.v) if (newer(d.v[p], from[p])) { ahead = true; break; }
    if (got) { docs.set(id, d); save(id); }
    return { got, ahead };
  }
  const save = id => store.set(DOC + id, JSON.stringify(docs.get(id)));
  const doc = id => ({ id, data: () => tree(docs.get(id)) });
  const changed = ids => tell({ metadata: { fromCache: false }, docs: [...docs.keys()].map(doc), docChanges: () => ids.map(id => ({ type: 'modified', doc: doc(id) })) });
  function mark(id) { dirty.add(id); store.set(SENT + 'dirty', JSON.stringify([...dirty])); mood(); clearTimeout(timer); timer = setTimeout(flush, 700); }

  /* ---- one line to each relay, reopened when it drops ---- */
  function line(url) {
    const asks = new Map(), sent = new Map(); let ws, tries = 0, n = 0, queue = Promise.resolve();
    const self = { up: false, url };
    const put = x => ws?.readyState == 1 && ws.send(JSON.stringify(x));
    self.ask = (filter, each, live) => new Promise(done => { if (!self.up) return done(null); const id = 's' + ++n, end = v => { clearTimeout(t); if (!live || v === null) { asks.delete(id); put(['CLOSE', id]); } done(v); }, t = setTimeout(end, 15000, null); let c = 0; asks.set(id, { each: e => { c++; each(e); }, end: () => end(c), fail: () => end(null) }); put(['REQ', id, filter]); });
    // paced, as relays turn away bursts
    self.send = e => queue = queue.then(async () => { if (!self.up) return false; const ok = await new Promise(done => { const t = setTimeout(done, 9000, false); sent.set(e.id, v => { clearTimeout(t); done(v); }); put(['EVENT', e]); }); sent.delete(e.id); await wait(e.content.length > 9000 ? 400 : 120); return ok; });
    function open() {
      try { ws = new WebSocket(url); } catch { return; }
      ws.onopen = () => { self.up = true; tries = 0; mood(); greet(self); };
      ws.onmessage = m => { let a; try { a = JSON.parse(m.data); } catch { return; } if (a[0] == 'EVENT') asks.get(a[1])?.each(a[2]); else if (a[0] == 'EOSE') asks.get(a[1])?.end(); else if (a[0] == 'CLOSED') asks.get(a[1])?.fail(); else if (a[0] == 'OK') sent.get(a[1])?.(a[2] || /^duplicate|have newer/.test(a[3])); };
      ws.onclose = () => { self.up = false; for (const q of [...asks.values()]) q.fail(); for (const f of [...sent.values()]) f(false); mood(); setTimeout(open, Math.min(6e4, 2000 * 2 ** tries++) * (.7 + Math.random() * .6)); };
    }
    open(); return self;
  }
  const mine = { kinds: [KIND], get authors() { return [keys.pub]; }, '#t': ['d'] };
  async function hear(e, seen) {
    if (e?.kind != KIND || e.pubkey != keys.pub) return;
    let o; try { o = JSON.parse(dec.decode(await keys.unlock(e.content))); } catch { return; } // only a device with the secret can write something that opens
    if (typeof o.id != 'string' || !isObj(o.v)) return;
    const { got, ahead } = blend(o.id, o.v), d = docs.get(o.id); if (d && e.created_at > d.c) { d.c = e.created_at; save(o.id); }
    seen?.set(o.id, !ahead); if (got) changed([o.id]);
  }
  // On every (re)connection: read all there is, listen for more, then give the relay whatever it lacks.
  async function greet(l) {
    const seen = new Map(), jobs = [], take = e => jobs.push(hear(e, seen)); let until, all = true;
    l.ask({ ...mine, authors: mine.authors, since: Math.floor(Date.now() / 1000) - 120 }, e => hear(e), true);
    for (;;) { let low = Infinity, fresh = 0; const n = await l.ask({ ...mine, authors: mine.authors, limit: PAGE, ...until && { until } }, e => { low = Math.min(low, e.created_at); fresh++; take(e); }); if (n === null) { all = false; break; } await Promise.all(jobs); if (fresh < PAGE * .5 || low - 1 === until) break; until = low - 1; }
    if (all) for (const id of docs.keys()) if (!seen.get(id) && l.up) await l.send(await pack(id));
    flush(); photos();
  }
  async function pack(id) {
    const d = docs.get(id); d.c = Math.max(Math.floor(Date.now() / 1000), d.c + 1); save(id);
    return keys.event(KIND, [['d', names.get(id) ?? names.set(id, await keys.name(id)).get(id)], ['t', 'd']], await keys.lock(enc.encode(JSON.stringify({ id, v: d.v }))), d.c);
  }
  const first = ps => Promise.any(ps.map(async p => { if (!await p) throw 0; return true; })).catch(() => false); // one relay holding it is enough, the rest follow in their own time
  let flushing = false;
  async function flush() {
    if (flushing) return; flushing = true;
    try { for (const id of [...dirty]) { const up = lines.filter(l => l.up); if (!up.length) break; dirty.delete(id); const e = await pack(id), ok = await first(up.map(l => l.send(e))); if (!ok) { dirty.add(id); break; } } }
    finally { flushing = false; store.set(SENT + 'dirty', JSON.stringify([...dirty])); mood(); clearTimeout(timer); if (dirty.size) timer = setTimeout(flush, 8000); }
  }

  /* ---- photos: cut into pieces a relay accepts, sent once, fetched when a page shows them ---- */
  let sending = false, all = async () => [], read = async () => null;
  const piece = (id, n) => keys.name('photo' + SEP + id + SEP + n);
  async function post(name, body) { const e = await keys.event(KIND, [['d', name], ['t', 'p']], body, Math.floor(Date.now() / 1000)), up = lines.filter(l => l.up); return first(up.map(l => l.send(e))); }
  async function photos() {
    if (sending) return; sending = true;
    try {
      for (const id of await all()) {
        if (store.get(SENT + id)) continue; const blob = await read(id); if (!blob) continue;
        const b = new Uint8Array(await blob.arrayBuffer()), n = Math.ceil(b.length / PIECE); let ok = true;
        for (let i = 0; i < n && ok; i++) { const body = b.subarray(i * PIECE, (i + 1) * PIECE), o = new Uint8Array(body.length + 1); o[0] = n; o.set(body, 1); ok = await post(await piece(id, i), await keys.lock(o)); }
        if (!ok) break; store.set(SENT + id, '1');
      }
    } catch (e) { console.error(e); } finally { sending = false; mood(); }
  }
  async function part(id, n) {
    const name = await piece(id, n), up = lines.filter(l => l.up); if (!up.length) return null;
    return new Promise(done => { let left = up.length, got = false; for (const l of up) l.ask({ kinds: [KIND], authors: [keys.pub], '#d': [name] }, async e => { if (got || !e.content) return; try { const b = await keys.unlock(e.content); got = true; done(b); } catch { } }).then(async () => { await wait(300); if (!--left && !got) done(null); }); });
  }
  async function photo(id) {
    for (let t = 0; t < 20 && !lines.some(l => l.up); t++) await wait(500);
    const first = await part(id, 0); if (!first) return null; const rest = await Promise.all(Array.from({ length: first[0] - 1 }, (_, i) => part(id, i + 1))); if (rest.some(x => !x)) return null;
    store.set(SENT + id, '1'); return new Blob([first, ...rest].map(b => b.subarray(1)), { type: 'image/jpeg' });
  }
  async function forget(id) { store.del(SENT + id); const first = await part(id, 0); for (let i = 0; i < (first?.[0] ?? 0); i++) await post(await piece(id, i), ''); }

  /* ---- the secret ---- */
  const secret = () => { const s = store.get(SECRET); return s && /^[\w-]{43}$/.test(s) ? s : null; };
  const link = () => location.origin + location.pathname + '#k=' + secret();
  function clear() { for (const k of Object.keys(localStorage)) if (k.startsWith(DOC) || k.startsWith(SENT)) store.del(k); }
  // What was only in this browser comes along, dated so far back that anything set on another device wins over it.
  function start(s, prefix) {
    clear(); store.set(SECRET, s); const ids = [];
    for (const k of Object.keys(localStorage)) if (k.startsWith(prefix)) try { const id = k.slice(prefix.length); store.set(DOC + id, JSON.stringify({ v: Object.fromEntries([...leaves(JSON.parse(store.get(k)))].map(([p, x]) => [p, [x, 1]])), c: 0 })); ids.push(id); store.del(k); } catch { }
    store.set(SENT + 'dirty', JSON.stringify(ids));
  }
  return {
    get on() { return !!secret(); }, link, same: s => s == secret(), valid: s => /^[\w-]{43}$/.test(s),
    begin: prefix => start(Keys.toText(crypto.getRandomValues(new Uint8Array(32))), prefix), join: start,
    // Leaves this browser's copy behind as ordinary local data, so nothing disappears from the page.
    stop(prefix) { for (const k of Object.keys(localStorage)) if (k.startsWith(DOC)) try { store.set(prefix + k.slice(DOC.length), JSON.stringify(tree(JSON.parse(store.get(k))))); } catch { } clear(); store.del(SECRET); },
    // Opens as something shaped like the private site's database, so the store needs no second way of saving.
    async open(photoIds, photoRead) {
      if (!secret()) return null; keys = await Keys.open(Keys.fromText(secret())); docs = new Map(); names = new Map(); all = photoIds; read = photoRead;
      for (const k of Object.keys(localStorage)) if (k.startsWith(DOC)) try { const d = JSON.parse(store.get(k)); if (isObj(d.v)) docs.set(k.slice(DOC.length), d); } catch { }
      try { dirty = new Set(JSON.parse(store.get(SENT + 'dirty')) ?? []); } catch { dirty = new Set(); }
      for (const id of dirty) if (!docs.has(id)) dirty.delete(id);
      const put = async (id, p) => { const v = {}, now = Date.now(); for (const [path, x] of leaves(p)) v[path] = [x, Math.max(now, (docs.get(id)?.v[path]?.[1] ?? 0) + 1)]; const d = docs.get(id) ?? { v: {}, c: 0 }; docs.set(id, { ...d, v: { ...d.v, ...v } }); save(id); mark(id); changed([id]); };
      addEventListener('storage', e => { if (!e.key?.startsWith(DOC) || !e.newValue) return; const id = e.key.slice(DOC.length); try { const { v, c } = JSON.parse(e.newValue), d = docs.get(id), fresh = !d || Object.keys(v).some(p => newer(v[p], d.v[p])); if (!fresh) return; docs.set(id, { v: { ...d?.v, ...Object.fromEntries(Object.entries(v).filter(([p, x]) => newer(x, d?.v[p]))) }, c: Math.max(c, d?.c ?? 0) }); changed([id]); } catch { } });
      lines = RELAYS.map(line);
      return {
        col: { doc: id => ({ update: p => put(id, p), set: p => put(id, p) }), onSnapshot(fn) { tell = fn; changed([]); } },
        photo, forget, photos, onMood(fn) { mood = fn; }, get up() { return lines.some(l => l.up); }, get waiting() { return dirty.size > 0 || sending; }
      };
    }
  };
})();
