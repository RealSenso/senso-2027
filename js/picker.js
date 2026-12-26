/* Which LeetCode problem to do next. problems.json: one record per pattern, [name, patterns it builds on, core size, problems],
   in the order they build on each other; a problem is [number, title, level 1 to 3], the core first, easy to hard. */
globalThis.Picker = bank => {
  class Problem { // worked out when read, so a thousand of them stay small
    constructor(rec, n) { this.rec = rec; this.n = n; }
    get id() { return this.rec[0]; }
    get title() { return this.rec[1]; }
    get level() { return this.rec[2]; }
    get of() { return ['', 'Easy', 'Medium', 'Hard'][this.level]; }
    get pattern() { return bank[this.n][0]; }
    get url() { return 'https://leetcode.com/problems/' + this.title.toLowerCase().replace(/['()`,.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '/'; }
  }
  const info = new Map(), patterns = bank.map(([, needs, core, list], n) => {
    for (const rec of list) info.set(rec[0], new Problem(rec, n));
    return { needs, core, list };
  });

  // The next `count` problems for someone who has solved `solved`, already has `held` on the list, and put `later` off.
  // Asking for more only adds to the end.
  function pick(solved, held, later, count) {
    const done = patterns.map(() => 0), easy = patterns.map(() => 0), load = patterns.map(() => 0), taken = new Set([...held, ...later]), out = [];
    for (const id of solved) { const p = info.get(id); if (p) { done[p.n]++; easy[p.n] += p.level == 1; } }
    for (const id of held) load[info.get(id).n]++;
    const open = patterns.map(p => p.needs.every(n => done[n] >= 3)), cap = Math.max(3, Math.ceil(10 / open.filter(Boolean).length));
    const free = id => !solved.has(id) && !taken.has(id);
    const ready = (n, level) => level == 1 || (level == 2 ? solved.size >= 20 && (easy[n] >= 2 || !patterns[n].list.slice(0, patterns[n].core).some(p => p[2] == 1 && free(p[0]))) : solved.size >= 60 && done[n] >= 8);
    // The least practised open pattern goes first. When nothing fits, the limits give way one by one: a full day beats a tidy one.
    for (let loose = 0; out.length < count && loose < 4;) {
      let best = null, low = Infinity;
      patterns.forEach((p, n) => {
        const share = (done[n] + load[n]) / p.core;
        if (share >= low || loose < 3 && !open[n] || loose < 1 && load[n] >= cap) return;
        const next = p.list.find(([id, , level]) => free(id) && (loose > 1 || ready(n, level)));
        if (next) { best = next[0]; low = share; }
      });
      if (best == null) { loose++; continue; }
      out.push(best); taken.add(best); load[info.get(best).n]++;
    }
    return out;
  }
  return { info, pick, size: info.size };
};
