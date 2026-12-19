// "Super" computer for the simulator. Plans several of its own turns ahead (P.depth, default 3) to make its
// game total as low as possible when the round ends: by shrinking its hand, landing on a halving number,
// or calling Barney at the right moment.
// make(E) returns { superMove(s, id, P) }. Settings: depth, tau (how low rivals' hidden cards run),
// callRate (chance a rival at 8 or less calls before my next turn), risk (fear of a Barney penalty, 1 = neutral).
module.exports = function make(E) {
  const ALL = []; for (const s of 'SHDC') for (let r = 1; r <= 13; r++) ALL.push(r + s);
  // ranks 1-13 are real cards; 21-30 are future draws that can only be thrown alone (value = rank - 20)
  const V = r => r > 20 ? r - 20 : r === 1 ? 1 : r > 10 ? 10 : r;
  const HALVES = [50, 100, 150, 200];

  function unseen(s, id) {
    const gone = new Set([...s.hands[id], ...s.dead, ...s.prev]);
    for (const p of s.order) if (p !== id) for (const c of (s.known[p] || [])) gone.add(c);
    return ALL.filter(c => !gone.has(c));
  }
  function conv(h, k) {
    let d = [1];
    for (let i = 0; i < k; i++) { const n = Array(d.length + 10).fill(0); d.forEach((p, a) => { if (p) for (let v = 1; v <= 10; v++) n[a + v] += p * h[v]; }); d = n; }
    return d;
  }
  const atMost = (d, off, x) => { let p = 0; for (let t = 0; t < d.length; t++) if (t + off <= x) p += d[t]; return p; };

  // Hands past this turn are kept as sorted ranks packed into one number (4 bits a rank), for speed.
  const pack = rs => { let k = rs.length; for (const r of rs) k = k * 32 + r; return k; };
  const insert = (rs, r) => { const o = []; let done = false; for (const x of rs) { if (!done && r < x) { o.push(r); done = true; } o.push(x); } if (!done) o.push(r); return o; };
  // Legal throws on a hand of ranks (suits are ignored past this turn): same-rank groups, or runs of 3+.
  // Returns each distinct leftover hand once. Cached for good: it depends only on the hand.
  const rankCombos = new Map();
  function combosR(rs, key) {
    let res = rankCombos.get(key); if (res) return res;
    const out = new Map();
    for (let m = 1; m < (1 << rs.length); m++) {
      const d = rs.filter((_, i) => m >> i & 1);
      if (d.length > 1 && d.some(r => r > 20)) continue;
      const same = d.every(r => r === d[0]);
      const run = d.length >= 3 && d.every((r, i) => i === 0 || r === d[i - 1] + 1);
      if (!same && !run) continue;
      const rest = rs.filter((_, i) => !(m >> i & 1));
      out.set(pack(rest), rest);
    }
    res = [...out.values()]; rankCombos.set(key, res); return res;
  }

  function superMove(s, id, P) {
    const depth = P.depth || 3;
    const h = s.hands[id]; const pts = E.sum(h); const T = s.totals[id]; const n = s.order.length;
    const cost = x => (x > 0 && HALVES.includes(T + x)) ? (T + x) / 2 - T : x;   // what a hand does to my total

    // what I can't see, and what rivals probably hold
    const pool = unseen(s, id);
    const tilt = Array(11).fill(0); for (const c of pool) tilt[E.val(c)] += P.tau ? Math.exp(-E.val(c) / P.tau) : 1;
    const tt = tilt.reduce((a, b) => a + b, 0) || 1; for (let v = 0; v <= 10; v++) tilt[v] /= tt;
    const R = s.order.filter(p => p !== id).map(p => { const kn = s.known[p] || []; return { d: conv(tilt, s.hands[p].length - kn.length), off: E.sum(kn) }; });
    const beatenAt = x => R.reduce((a, r) => a + atMost(r.d, r.off, x), 0);     // expected rivals tied or lower
    const callCost = x => P.risk * 40 * beatenAt(x);
    // chance a rival ends the round before each of my future turns: rivals at or under hazLine may call,
    // and the chance grows each turn as their hands shrink (grow)
    const line = P.hazLine || 8;
    let noCall = 1; for (const r of R) noCall *= 1 - P.callRate * atMost(r.d, r.off, line);
    const hazard = 1 - noCall;
    const pEnd = j => (s.deck.length - n * j <= 0) ? 1 : Math.min(1, hazard * (1 + (P.grow || 0) * (j - 1)));

    // deck draws by rank
    const rc = Array(14).fill(0); for (const c of pool) rc[E.rk(c)]++;
    const pr = rc.map(x => x / (pool.length || 1));

    // W(k, ranks): expected cost to my total, holding these ranks after my move, with k of my own turns still planned
    const costAt = [], callAt = [];
    for (let x = 0; x <= 60; x++) { costAt[x] = cost(x); callAt[x] = x <= E.LIMIT ? callCost(x) : Infinity; }
    const draws = [];
    if (P.loose) { const pv = Array(11).fill(0); for (let r = 1; r <= 13; r++) pv[r === 1 ? 1 : r > 10 ? 10 : r] += pr[r]; for (let v = 1; v <= 10; v++) if (pv[v]) draws.push([20 + v, pv[v]]); }
    else for (let r = 1; r <= 13; r++) if (pr[r]) draws.push([r, pr[r]]);
    const memo = Array.from({ length: depth + 1 }, () => new Map());
    const pK = Array.from({ length: depth + 1 }, (_, k) => pEnd(depth - k + 1));
    function W(k, rs, key) {
      const m = memo[k]; let v = m.get(key); if (v !== undefined) return v;
      let sum = 0; for (const r of rs) sum += V(r);
      if (k === 0) v = costAt[sum];
      else {
        let next = P.noFutureCall ? Infinity : callAt[sum];                   // call Barney at that turn
        let opts = combosR(rs, key);
        if (P.prune && k < depth && opts.length > P.prune) {                  // deeper turns: only the few lowest leftovers
          opts = opts.map(o => [o, o.reduce((t, r) => t + V(r), 0)]).sort((x, y) => x[1] - y[1]).slice(0, P.prune).map(o => o[0]);
        }
        for (const rest of opts) {                                            // or throw and draw
          let e = 0;
          for (const [r, q] of draws) { const nh = insert(rest, r); e += q * W(k - 1, nh, pack(nh)); }
          if (e < next) next = e;
        }
        const p = pK[k]; v = p * costAt[sum] + (1 - p) * next;
      }
      m.set(key, v); return v;
    }
    const after = cards => { const rs = cards.map(E.rk).sort((a, b) => a - b); return W(depth, rs, pack(rs)); };

    // this turn, with real cards (so 4-5 of a suit counts)
    const byRank = new Map(); for (const c of pool) { const r = E.rk(c); if (!byRank.has(r)) byRank.set(r, { c, n: 0 }); byRank.get(r).n++; }
    let best = null;
    for (const d of E.combos(h)) {
      const rest = h.filter(c => !d.includes(c));
      if (pool.length && s.deck.length) {
        let e = 0; for (const { c, n: k } of byRank.values()) e += k * after([...rest, c]); e /= pool.length;
        if (!best || e < best.score) best = { score: e, discard: d, take: 'deck' };
      }
      for (const c of s.prev) { const sc = after([...rest, c]); if (!best || sc < best.score) best = { score: sc, discard: d, take: c }; }
    }
    if (pts <= E.LIMIT && callCost(pts) < best.score) return { t: 'barney' };
    return { t: 'turn', discard: best.discard, take: best.take };
  }
  return { superMove };
};
