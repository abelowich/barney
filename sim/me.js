// "Plays like me" computer: the Smart (Hard) computer with the habits seen in a Teach me game.
// Habits (each can be switched back to Hard with a flag): no halving play (P.half), a visible card of 6 or less
// beats the deck (P.hardPick), and Barney called on a win-chance threshold that drops near 200 (P.hardCall).
// make(E) returns { smartMove(s, id, P), lowestOdds(s, id, pts, P) }. E = the game's engine functions.
// Settings (P): tau = how strongly rivals keep low cards (lower = they hold lower cards),
//   callRate = share of rounds a rival with 8 or less would call before my next turn,
//   risk = how much a possible penalty is feared when deciding to call (1 = neutral).
module.exports = function make(E) {
  const LOWTAKE = 6;
  const ALL = []; for (const s of 'SHDC') for (let r = 1; r <= 13; r++) ALL.push(r + s);

  // Cards this player hasn't seen: not in its hand, not thrown, not known to be in a rival's hand.
  function unseen(s, id) {
    const gone = new Set([...s.hands[id], ...s.dead, ...s.prev]);
    for (const p of s.order) if (p !== id) for (const c of (s.known[p] || [])) gone.add(c);
    return ALL.filter(c => !gone.has(c));
  }
  // value histogram (index 1..10) as probabilities, optionally tilted toward low cards
  function hist(cards, tau) {
    const h = Array(11).fill(0); for (const c of cards) h[E.val(c)] += tau ? Math.exp(-E.val(c) / tau) : 1;
    const t = h.reduce((a, b) => a + b, 0) || 1; return h.map(x => x / t);
  }
  // distribution of the total of k cards drawn from histogram h
  function conv(h, k) {
    let d = [1];
    for (let i = 0; i < k; i++) { const n = Array(d.length + 10).fill(0); d.forEach((p, a) => { if (p) for (let v = 1; v <= 10; v++) n[a + v] += p * h[v]; }); d = n; }
    return d;
  }
  const atMost = (d, off, x) => { let p = 0; for (let t = 0; t < d.length; t++) if (t + off <= x) p += d[t]; return p; };

  // What a hand total would really cost on the scoreboard if the round ended now (halving aware).
  let NOHALF = false;
  const cost = (T, h) => (!NOHALF && h > 0 && [50, 100, 150, 200].includes(T + h)) ? (T + h) / 2 - T : h;
  const FULL = hist(ALL, 0);

  // Each rival: P(their hand <= x) using known cards plus unseen cards tilted low.
  function rivals(s, id, P) {
    const pool = unseen(s, id); const hTilt = hist(pool, P.tau);
    return s.order.filter(p => p !== id).map(p => {
      const kn = s.known[p] || []; const k = s.hands[p].length - kn.length;
      return { d: conv(hTilt, k), off: E.sum(kn) };
    });
  }
  function lowestOdds(s, id, pts, P) {
    const R = rivals(s, id, P);
    let win = 1, beaten = 0; for (const r of R) { const lo = atMost(r.d, r.off, pts); win *= 1 - lo; beaten += lo; }
    return { win, beaten, R };
  }

  function meMove(s, id, P) {
    // switches for testing which skill matters: noHalf, noCount, oldThrow, oldCall
    NOHALF = !P.half;
    const h = s.hands[id]; const pts = E.sum(h); const T = s.totals[id];
    const pool = unseen(s, id); const deckH = P.noCount ? FULL : hist(pool, 0);
    const { win, beaten, R } = lowestOdds(s, id, pts, P);
    // chance the round ends before my next turn: a rival calls, or the deck is about to run out
    let noCall = 1; for (const r of R) noCall *= 1 - P.callRate * atMost(r.d, r.off, 8);
    const pe = s.deck.length < s.order.length ? 1 : 1 - noCall;

    // expected cost of a hand after my best next turn (throw the best combo, draw from the deck)
    const memo = new Map();
    const nextCost = H => {
      const key = H.slice().sort().join(); if (memo.has(key)) return memo.get(key);
      let best = Infinity;
      for (const d of E.combos(H)) {
        const base = E.sum(H) - E.sum(d); let e = 0;
        for (let v = 1; v <= 10; v++) if (deckH[v]) e += deckH[v] * cost(T, base + v);
        if (e < best) best = e;
      }
      memo.set(key, best); return best;
    };
    const handScore = H => pe * cost(T, E.sum(H)) + (1 - pe) * nextCost(H);

    // deck draws grouped by rank, with a real unseen card standing in for each rank
    const byRank = new Map(); for (const c of pool) { const r = E.rk(c); if (!byRank.has(r)) byRank.set(r, { c, n: 0 }); byRank.get(r).n++; }
    let best = null;
    for (const d of E.combos(h)) {
      const rest = h.filter(c => !d.includes(c));
      const lowSeen = !P.hardPick && s.prev.some(c => E.val(c) <= LOWTAKE);
      if (pool.length && !lowSeen) {
        let e = 0; for (const { c, n } of byRank.values()) e += n * handScore([...rest, c]); e /= pool.length;
        if (!best || e < best.score) best = { score: e, discard: d, take: 'deck' };
      }
      for (const c of s.prev) { const sc = handScore([...rest, c]); if (!best || sc < best.score) best = { score: sc, discard: d, take: c }; }
    }
    // Barney: expected penalty of calling now vs the expected cost of playing on
    if (pts <= E.LIMIT) {
      if (P.hardCall) { if (40 * beaten < best.score) return { t: 'barney', odds: win }; }
      else if (win >= (T >= 120 ? 0.6 : 0.9)) return { t: 'barney', odds: win };
    }
    return { t: 'turn', discard: best.discard, take: best.take, odds: win };
  }
  return { meMove, lowestOdds, unseen };
};
