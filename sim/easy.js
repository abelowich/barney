// Easy computer candidates for the simulator. make(E) returns easyMove(s, id, P).
// It calls Barney loosely, throws only its top card or its biggest pair/set, and takes a thrown card only if it's low.
module.exports = function make(E) {
  function easyMove(s, id, P = {}) {
    const h = s.hands[id], pts = E.sum(h);
    if (pts <= E.LIMIT) {
      let likely = true;
      for (const p of s.order) { if (p === id) continue;
        const seen = s.known[p] || [], un = s.hands[p].length - seen.length;
        const floor = E.sum(seen) + un, guess = E.sum(seen) + un * 4.5;
        if (!(pts < floor || pts <= guess - (P.margin ?? 0))) likely = false; }
      if (likely) return { t: 'barney' };
    }
    if (P.slip != null && Math.random() >= P.slip) { const o = E.botMove(s, id); if (o.t === 'turn') return o; }
    // throw: biggest group of one rank (by points), else the highest card
    const groups = {}; for (const c of h) (groups[E.rk(c)] = groups[E.rk(c)] || []).push(c);
    let discard = null;
    for (const g of Object.values(groups)) if (g.length > 1 && (!discard || E.sum(g) > E.sum(discard))) discard = g;
    const top = h.reduce((a, c) => E.val(c) > E.val(a) ? c : a);
    if (!discard || (P.preferTop && E.val(top) * 1 > E.sum(discard))) discard = [top];
    const low = s.prev.filter(c => E.val(c) <= (P.lowTake ?? 3)).sort((a, b) => E.val(a) - E.val(b));
    return { t: 'turn', discard, take: low.length ? low[0] : 'deck' };
  }
  return { easyMove };
};
