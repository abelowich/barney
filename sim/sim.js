// Barney simulator: plays computer-vs-computer games with the real game engine, no screen.
// Usage: node sim.js <players> <games> <seed> <mode>   mode = base | bold | early | smart  (seat 0 plays that persona, the rest are cautious)
// Prints one JSON line of stats.
const fs = require('fs');
const path = require('path');

// ---- load the exact rules and computer logic from the friends version of the game ----
// the friends version: web/index.html in the working folder, index.html at the top of the repository
const src = [path.join(__dirname, '..', 'web', 'index.html'), path.join(__dirname, '..', 'index.html')].find(f => fs.existsSync(f));
const html = fs.readFileSync(src, 'utf8');
const a = html.indexOf('/* ---------- cards & rules ---------- */');
const b = html.indexOf('function scheduleBot');
if (a < 0 || b < 0) throw new Error('engine markers not found');
const code = html.slice(a, b);

function mulberry32(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const [N, GAMES, SEED, MODE] = [+process.argv[2] || 4, +process.argv[3] || 1000, +process.argv[4] || 1, process.argv[5] || 'base'];
const rng = mulberry32(SEED * 7919 + N * 104729 + ({ bold: 1, early: 2, smart: 3 }[MODE] || 0));
const M = Object.create(Math); M.random = rng;
const E = new Function('Math', code + '\nreturn {newGame,deal,playTurn,endRound,botMove,sum,val,rk,combos,LIMIT};')(M);

// The same decision logic as the game's botMove, with its settings exposed.
// Cautious (today): margin 2, call at 8 or less, 11 or less once fewer than 6 cards are left in the deck.
// Bold: margin 0, call at 11 or less any time the hand looks lowest.
const PERSONAS = { cautious: { margin: 2, dare: 8, dareLate: 11 }, bold: { margin: 0, dare: 11, dareLate: 11 }, early: { margin: 0, dare: 11, dareLate: 11, untilLap: 2 },
  // Smart: one turn of lookahead, card counting, halving-aware, odds-based Barney (see smart.js)
  smart: { smart: true, tau: N <= 2 ? 6 : N <= 4 ? 10 : 0, callRate: 0.5, risk: +(process.env.RISK || 1), ...(process.env.SKIP ? { [process.env.SKIP]: true } : {}) } };
const Smart = require('./smart.js')(E);
function move(s, id, P, lap) {
  if (P.smart) return Smart.smartMove(s, id, P);
  if (P.untilLap && lap > P.untilLap) P = PERSONAS.cautious;   // early caller: bold only in the first laps of a round
  const h = s.hands[id]; const pts = E.sum(h);
  if (pts <= E.LIMIT) {
    let sure = true, likely = true;
    for (const p of s.order) {
      if (p === id) continue;
      const seen = (s.known && s.known[p]) || []; const unseen = s.hands[p].length - seen.length;
      const floor = E.sum(seen) + unseen, guess = E.sum(seen) + unseen * 4.5;
      if (pts >= floor) sure = false;
      if (!(pts < floor || pts <= guess - P.margin)) likely = false;
    }
    const dare = s.deck.length < 6 ? P.dareLate : P.dare;
    if (sure || (likely && pts <= dare)) return { t: 'barney' };
  }
  const DECK = 6.5; let best = null;
  for (const d of E.combos(h)) {
    const rest = h.filter(c => !d.includes(c)); const base = E.sum(rest);
    const opts = [['deck', DECK], ...s.prev.map(c => [c, E.val(c) * (rest.some(x => E.rk(x) === E.rk(c)) ? .4 : 1)])];
    for (const [take, v] of opts) { const score = base + v - d.length * .3; if (!best || score < best.score) best = { score, discard: d, take }; }
  }
  return { t: 'turn', discard: best.discard, take: best.take };
}

// ---- stats ----
const MAXLAP = 15;
const st = {
  players: N, mode: MODE, stalls: 0, stallSample: [], games: 0, rounds: 0, turns: 0, barneyRounds: 0, deckOuts: 0,
  calls: 0, callWins: 0, penalties: 0, penaltyPts: 0, halvings: 0,
  winsBySeat: Array(N).fill(0), winsBold: 0, winsCautious: 0, ties: 0,
  winnerScore: 0, loserScore: 0, gameRounds: [],
  callByLap: Array.from({ length: MAXLAP + 1 }, () => [0, 0]),     // [calls, wins] by lap the call came on
  callByHand: Array.from({ length: 12 }, () => [0, 0]),           // [calls, wins] by hand total at the call
  chance: Array.from({ length: MAXLAP + 1 }, () => Array.from({ length: 12 }, () => [0, 0, 0])), // [lap][hand] = [times at <=11, would have won, called]
  missed: 0, missedEarly: 0,                                         // declined a call that would have won
  roundLaps: Array(MAXLAP + 2).fill(0),
  boldCalls: 0, boldCallWins: 0, cautCalls: 0, cautCallWins: 0, boldPenaltyPts: 0, cautPenaltyPts: 0,
  boldAvgFinal: 0, cautAvgFinal: 0,
};

for (let g = 0; g < GAMES; g++) {
  const players = Array.from({ length: N }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot: true }));
  const persona = id => (MODE !== 'base' && id === 'p0') ? PERSONAS[MODE] : PERSONAS.cautious;
  // rotate who sits first across games so no seat gets a built-in edge
  const rot = g % N; const order = players.slice(rot).concat(players.slice(0, rot));
  let s = E.newGame(order); let t = 0, guard = 0;
  while (s.status !== 'over' && guard++ < 20000) {
    if (s.status === 'roundover') { s = E.deal(s); t = 0; continue; }
    if (t >= 300) { st.stalls++; if (st.stallSample.length < 1) st.stallSample.push(s.order.map(p => s.hands[p].join(' ')).join(' | ') + ' || last throw: ' + s.prev.join(' ') + ' || deck ' + s.deck.length); s = E.endRound(s, null); st.rounds++; s.result._counted = true; st.halvings += s.result.rows.filter(r => r.halved).length; continue; }
    const id = s.order[s.turn]; const lap = Math.min(MAXLAP, Math.floor(t / N) + 1);
    const pts = E.sum(s.hands[id]);
    const mv = move(s, id, persona(id), lap);
    if (pts <= E.LIMIT) {
      const win = s.order.every(p => p === id || E.sum(s.hands[p]) > pts);
      const c = st.chance[lap][pts]; c[0]++; if (win) c[1]++; if (mv.t === 'barney') c[2]++;
      if (win && mv.t !== 'barney') { st.missed++; if (lap <= 2) st.missedEarly++; }
    }
    if (mv.t === 'barney') {
      const next = E.endRound(s, id); const ok = next.result.beaten === 0;
      st.calls++; if (ok) st.callWins++;
      st.callByLap[lap][0]++; if (ok) st.callByLap[lap][1]++;
      st.callByHand[pts][0]++; if (ok) st.callByHand[pts][1]++;
      if (!ok) { st.penalties++; st.penaltyPts += next.result.beaten * 40; }
      if (MODE !== 'base' && id === 'p0') { st.boldCalls++; if (ok) st.boldCallWins++; else st.boldPenaltyPts += next.result.beaten * 40; }
      else { st.cautCalls++; if (ok) st.cautCallWins++; else st.cautPenaltyPts += next.result.beaten * 40; }
      st.barneyRounds++; st.roundLaps[lap]++;
      s = next;
    } else {
      s = E.playTurn(s, id, mv.discard, mv.take); t++; st.turns++;
      if (s.result && s.result.caller === null && (s.status === 'roundover' || s.status === 'over')) { st.deckOuts++; st.roundLaps[MAXLAP + 1]++; }
    }
    if (s.result && (s.status === 'roundover' || s.status === 'over') && s.result._counted !== true) {
      st.rounds++; s.result._counted = true;
      st.halvings += s.result.rows.filter(r => r.halved).length;
    }
  }
  if (s.status !== "over") { console.error("stuck", g, guard, s.status, s.round, s.deck.length); process.exit(1); }
  st.games++; st.gameRounds.push(s.round);
  const w = s.result.winners; if (w.length > 1) st.ties++;
  const tot = s.order.map(p => s.totals[p]);
  st.winnerScore += Math.min(...tot); st.loserScore += Math.max(...tot);
  for (const p of w) { const seatIdx = order.findIndex(x => x.id === p); st.winsBySeat[seatIdx] += 1 / w.length; if (p === 'p0' && MODE !== 'base') st.winsBold += 1 / w.length; else st.winsCautious += 1 / w.length; }
  if (MODE !== 'base') { st.boldAvgFinal += s.totals.p0; st.cautAvgFinal += s.order.filter(p => p !== 'p0').reduce((x, p) => x + s.totals[p], 0) / (N - 1); }
}
const gr = st.gameRounds.sort((x, y) => x - y); st.medianRounds = gr[gr.length >> 1]; delete st.gameRounds;
console.log(JSON.stringify(st));
