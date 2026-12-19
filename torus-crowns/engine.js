// Wraparound crowns: puzzle engine.
// One crown per row, column and region; no two crowns touch, and the board
// wraps at every edge (a torus), so row 1 touches row N and column 1 touches column N.
(function (G) {
  const rng = seed => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const shuffle = (a, R) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = (R() * (i + 1)) | 0;
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const cdist = (a, b, n) => {
    const d = Math.abs(a - b);
    return Math.min(d, n - d);
  };
  const popcount = x => {
    let c = 0;
    while (x) { x &= x - 1; c++; }
    return c;
  };

  // Torus neighbours
  const orth = (i, n) => {
    const r = (i / n) | 0, c = i % n;
    return [((r + n - 1) % n) * n + c, ((r + 1) % n) * n + c, r * n + ((c + n - 1) % n), r * n + ((c + 1) % n)];
  };
  const ring = (i, n) => {
    const r = (i / n) | 0, c = i % n, out = [];
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++)
        if (dr || dc) out.push(((r + dr + n) % n) * n + ((c + dc + n) % n));
    return out;
  };

  // A random crown placement that respects rows, columns and wrapped touching.
  function makeSolution(n, R) {
    const cols = [], used = new Array(n).fill(false);
    const bt = r => {
      if (r === n) return cdist(cols[n - 1], cols[0], n) >= 2;
      for (const c of shuffle([...Array(n).keys()], R)) {
        if (used[c] || (r > 0 && cdist(c, cols[r - 1], n) < 2)) continue;
        used[c] = true; cols[r] = c;
        if (bt(r + 1)) return true;
        used[c] = false;
      }
      return false;
    };
    return bt(0) ? cols : null;
  }

  // Grow one region from each crown; regions may wrap across edges.
  function growRegions(n, sol, R) {
    const reg = new Array(n * n).fill(-1), w = [];
    for (let r = 0; r < n; r++) { reg[r * n + sol[r]] = r; w.push(0.25 + R() * R() * 3); }
    let left = n * n - n;
    while (left) {
      const cand = [];
      let tot = 0;
      for (let i = 0; i < n * n; i++) {
        if (reg[i] >= 0) continue;
        for (const j of orth(i, n)) if (reg[j] >= 0) { cand.push([i, reg[j]]); tot += w[reg[j]]; }
      }
      let x = R() * tot, k = 0;
      while (k < cand.length - 1 && (x -= w[cand[k][1]]) > 0) k++;
      reg[cand[k][0]] = cand[k][1];
      left--;
    }
    return reg;
  }

  // Count solutions up to cap; keep the first few in out.
  function countSolutions(n, reg, cap, out) {
    let count = 0;
    const cols = [];
    const bt = (r, cm, rm) => {
      if (r === n) {
        if (cdist(cols[n - 1], cols[0], n) >= 2) {
          if (out && out.length < 3) out.push(cols.slice());
          count++;
        }
        return count >= cap;
      }
      for (let c = 0; c < n; c++) {
        if ((cm >> c) & 1) continue;
        const g = reg[r * n + c];
        if ((rm >> g) & 1) continue;
        if (r > 0 && cdist(c, cols[r - 1], n) < 2) continue;
        cols[r] = c;
        if (bt(r + 1, cm | (1 << c), rm | (1 << g))) return true;
      }
      return false;
    };
    bt(0, 0, 0);
    return count;
  }

  function connected(n, reg, g) {
    const cells = [];
    for (let i = 0; i < n * n; i++) if (reg[i] === g) cells.push(i);
    if (!cells.length) return false;
    const seen = new Set([cells[0]]), q = [cells[0]];
    while (q.length) for (const j of orth(q.pop(), n)) if (reg[j] === g && !seen.has(j)) { seen.add(j); q.push(j); }
    return seen.size === cells.length;
  }

  // Reshape region borders until only the intended placement fits.
  function makeUnique(n, reg, sol, R, iters) {
    const seed = new Set(sol.map((c, r) => r * n + c));
    let alts = [], cnt = countSolutions(n, reg, 40, alts);
    for (let it = 0; it < iters && cnt > 1; it++) {
      let cell;
      const alt = alts.find(a => a.some((c, r) => c !== sol[r]));
      if (alt && R() < 0.75) {
        const rs = [...Array(n).keys()].filter(r => alt[r] !== sol[r]);
        const r = rs[(R() * rs.length) | 0];
        cell = R() < 0.5 ? r * n + alt[r] : orth(r * n + alt[r], n)[(R() * 4) | 0];
      } else cell = (R() * n * n) | 0;
      if (seed.has(cell)) continue;
      const nb = orth(cell, n).map(x => reg[x]).filter(g => g !== reg[cell]);
      if (!nb.length) continue;
      const g = nb[(R() * nb.length) | 0], old = reg[cell];
      reg[cell] = g;
      if (!connected(n, reg, old)) { reg[cell] = old; continue; }
      const a2 = [], c2 = countSolutions(n, reg, 40, a2);
      if (c2 <= cnt) { cnt = c2; alts = a2; } else reg[cell] = old;
    }
    return cnt === 1;
  }

  // ---------- Logic solver (for ratings and hints) ----------
  // State: 0 open, 1 crossed out, 2 crown.
  function prep(n, reg) {
    const groups = [];
    for (let r = 0; r < n; r++) groups.push({ t: 'row', i: r, cells: [...Array(n).keys()].map(c => r * n + c) });
    for (let c = 0; c < n; c++) groups.push({ t: 'col', i: c, cells: [...Array(n).keys()].map(r => r * n + c) });
    for (let g = 0; g < n; g++) groups.push({ t: 'reg', i: g, cells: [] });
    for (let i = 0; i < n * n; i++) groups[2 * n + reg[i]].cells.push(i);
    const att = [];
    for (let i = 0; i < n * n; i++) {
      const s = new Set(ring(i, n));
      const r = (i / n) | 0, c = i % n;
      for (let k = 0; k < n; k++) { s.add(r * n + k); s.add(k * n + c); }
      for (const j of groups[2 * n + reg[i]].cells) s.add(j);
      s.delete(i);
      att.push(s);
    }
    const gOf = i => [(i / n) | 0, n + (i % n), 2 * n + reg[i]];
    return { n, reg, groups, att, gOf };
  }

  const hasQ = (P, s, g) => P.groups[g].cells.some(i => s[i] === 2);
  const open = (P, s, g) => P.groups[g].cells.filter(i => s[i] === 0);

  function combos(arr, k, f) {
    const pick = [];
    const go = start => {
      if (pick.length === k) return f(pick);
      for (let i = start; i < arr.length; i++) {
        pick.push(arr[i]);
        if (go(i + 1)) return true;
        pick.pop();
      }
      return false;
    };
    return go(0);
  }

  // Find the next deduction. Levels: 1 basic, 2 confinement, 3 what-if.
  // Returns {level, kind, x:[], q:[], why:[], groups:[], ...} or {contra, g} or null.
  function nextStep(P, s, maxLevel, opts) {
    const { n, groups, att } = P;
    // Rule: two crowns that see each other, or an empty group
    for (let i = 0; i < n * n; i++)
      if (s[i] === 2) for (const j of att[i]) if (s[j] === 2) return { contra: true, pair: [i, j] };
    // Rule: cells blocked by a crown
    if (!(opts && opts.skipBlocks))
      for (let i = 0; i < n * n; i++)
        if (s[i] === 2) {
          const x = [...att[i]].filter(j => s[j] === 0);
          if (x.length) return { level: 1, kind: 'block', x, q: [], why: [i] };
        }
    const live = [];
    for (let g = 0; g < 3 * n; g++) {
      if (hasQ(P, s, g)) continue;
      const o = open(P, s, g);
      if (!o.length) return { contra: true, g };
      live.push([g, o]);
    }
    // Rule: only one open cell left in a group
    for (const [g, o] of live) if (o.length === 1) return { level: 1, kind: 'single', x: [], q: o, why: o, groups: [g] };
    // Rule: a cell that every candidate of a group would block
    live.sort((a, b) => a[1].length - b[1].length);
    for (const [g, o] of live) {
      let inter = null;
      for (const c of o) inter = inter ? inter.filter(j => att[c].has(j)) : [...att[c]];
      const x = inter.filter(j => s[j] === 0 && !o.includes(j));
      if (x.length) return { level: 1, kind: 'sees', x, q: [], why: o, groups: [g] };
    }
    if (maxLevel < 2) return null;
    // Rule: k groups squeezed into k lines (or k lines into k regions)
    const pairs = [['reg', 'row'], ['reg', 'col'], ['row', 'reg'], ['col', 'reg'], ['row', 'col'], ['col', 'row']];
    const base = { row: 0, col: n, reg: 2 * n };
    const idxIn = (t, i) => (t === 'row' ? (i / n) | 0 : t === 'col' ? i % n : P.reg[i]);
    for (let k = 2; k <= Math.min(4, n - 2); k++)
      for (const [t1, t2] of pairs) {
        const L = live.filter(([g]) => groups[g].t === t1).map(([g, o]) => {
          let m = 0;
          for (const c of o) m |= 1 << idxIn(t2, c);
          return [g, o, m];
        });
        let found = null;
        combos(L, k, pick => {
          let m = 0;
          for (const p of pick) m |= p[2];
          if (popcount(m) !== k) return false;
          const inPick = new Set(pick.flatMap(p => p[1]));
          const x = [];
          for (let t = 0; t < n; t++)
            if ((m >> t) & 1) for (const c of groups[base[t2] + t].cells) if (s[c] === 0 && !inPick.has(c)) x.push(c);
          if (!x.length) return false;
          const into = [];
          for (let t = 0; t < n; t++) if ((m >> t) & 1) into.push(base[t2] + t);
          found = { level: 2, kind: 'squeeze', x, q: [], why: [...inPick], groups: pick.map(p => p[0]), into };
          return true;
        });
        if (found) return found;
      }
    if (maxLevel < 3) return null;
    // Rule: placing a crown here leads, by basic steps, to a dead end
    const opens = [];
    for (let i = 0; i < n * n; i++) if (s[i] === 0) opens.push(i);
    for (const i of opens) {
      const t = s.slice();
      t[i] = 2;
      const r = propagate(P, t, 1);
      if (r.contra) {
        const why = r.g != null ? groups[r.g].cells : r.pair || [];
        return { level: 3, kind: 'whatif', x: [i], q: [], why, groups: r.g != null ? [r.g] : [], steps: r.steps };
      }
    }
    return null;
  }

  function apply(s, d) {
    for (const i of d.x) s[i] = 1;
    for (const i of d.q) s[i] = 2;
  }

  function propagate(P, s, maxLevel) {
    let steps = 0;
    for (;;) {
      const d = nextStep(P, s, maxLevel);
      if (!d) return { contra: false, steps };
      if (d.contra) return { ...d, steps };
      apply(s, d);
      steps++;
    }
  }

  // Lowest level of reasoning that fully solves the puzzle (4 = needs guessing).
  function rate(P) {
    const s = new Uint8Array(P.n * P.n);
    let level = 1, steps = 0;
    for (;;) {
      const d = nextStep(P, s, 3);
      if (!d || d.contra) break;
      level = Math.max(level, d.level);
      apply(s, d);
      steps++;
    }
    let crowns = 0;
    for (const v of s) if (v === 2) crowns++;
    return { level: crowns === P.n ? level : 4, steps };
  }

  // Generate a puzzle of a given size and difficulty (1 easy, 2 medium, 3 hard).
  // The same seed always gives the same puzzle.
  function generate(n, diff, seed, budget) {
    const R = rng(seed);
    let best = null;
    const tries = budget || 80;
    for (let a = 0; a < tries; a++) {
      const sol = makeSolution(n, R);
      if (!sol) continue;
      const reg = growRegions(n, sol, R);
      if (!makeUnique(n, reg, sol, R, 260)) continue;
      const P = prep(n, reg);
      const { level, steps } = rate(P);
      if (level > 3) continue;
      const score = Math.abs(level - diff) * 100 - steps;
      const pz = { n, reg, sol, level, diff, seed, tries: a + 1 };
      if (!best || score < best.score) best = { score, pz };
      if (level === diff) return pz;
    }
    return best && best.pz;
  }

  const api = { rng, generate, prep, nextStep, apply, propagate, rate, ring, orth, countSolutions, cdist };
  if (typeof module !== 'undefined') module.exports = api;
  else G.Crowns = api;
})(typeof self !== 'undefined' ? self : this);
