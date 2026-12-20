// Barney tournament: several computer personas at one table.
// Usage: node tourney.js <players> <games> <seed> <lineup>
//   lineup: comma list for the first seats, e.g. "super,smart"; every other seat is today's computer ("today").
//   Personas: today | smart | super | super2 | super4 (super with 2 or 4 turns planned; plain super plans 3)
// Seats rotate between games so no persona gets a first-turn edge. Prints one JSON line.
const fs = require('fs'), path = require('path');
const src = [path.join(__dirname, '..', 'web', 'index.html'), path.join(__dirname, '..', 'index.html')].find(f => fs.existsSync(f));
const html = fs.readFileSync(src, 'utf8');
const code = html.slice(html.indexOf('/* ---------- cards & rules ---------- */'), html.indexOf('function scheduleBot'));
const [N, GAMES, SEED, LINEUP] = [+process.argv[2], +process.argv[3], +process.argv[4], process.argv[5] || 'super'];
let seed = SEED * 7919 + N * 104729 + LINEUP.length * 31;
const M = Object.create(Math); M.random = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const E = new Function('Math', code + '\nreturn {newGame,deal,playTurn,endRound,botMove,expertMove,sum,val,rk,combos,LIMIT};')(M);
const Smart = require('./smart.js')(E), Super = require('./super.js')(E), Easy = require('./easy.js')(E), Me = require('./me.js')(E);
const PRUNE = +(process.env.PRUNE || 0);   // 0 = plan every throw (trimming cost strength)
const tau = N <= 2 ? 6 : N <= 4 ? 10 : 0;   // from calibrate.js
const MOVES = {
  today: (s, id) => E.botMove(s, id),
  smart: (s, id) => Smart.smartMove(s, id, { tau, callRate: 0.5, risk: 1 }),
  super: (s, id) => Super.superMove(s, id, { depth: 3, tau, callRate: 0.5, risk: 1, prune: PRUNE }),
  super2: (s, id) => Super.superMove(s, id, { depth: 2, tau, callRate: 0.5, risk: 1 }),
  super4: (s, id) => Super.superMove(s, id, { depth: 4, tau, callRate: 0.5, risk: 1, prune: PRUNE }),
  super1: (s, id) => Super.superMove(s, id, { depth: 1, tau, callRate: 0.5, risk: 1 }),
  super1nc: (s, id) => Super.superMove(s, id, { depth: 1, tau, callRate: 0.5, risk: 1, noFutureCall: true }),
  super2nc: (s, id) => Super.superMove(s, id, { depth: 2, tau, callRate: 0.5, risk: 1, noFutureCall: true }),
  // variants for tuning how Super judges a rival calling first (depth 2 for speed)
  vA: (s, id) => Super.superMove(s, id, { depth: 2, tau, callRate: 0.5, risk: 1 }),
  vB: (s, id) => Super.superMove(s, id, { depth: 2, tau, callRate: 0.8, hazLine: 11, risk: 1 }),
  vC: (s, id) => Super.superMove(s, id, { depth: 2, tau, callRate: 0.8, hazLine: 11, grow: 0.5, risk: 1 }),
  vD: (s, id) => Super.superMove(s, id, { depth: 2, tau, callRate: 0.5, risk: 1, noFutureCall: true }),
  vE: (s, id) => Super.superMove(s, id, { depth: 2, tau, callRate: 0.8, hazLine: 11, risk: 1, noFutureCall: true }),
  vF: (s, id) => Super.superMove(s, id, { depth: 2, tau, callRate: 0.5, risk: 0.8, noFutureCall: true }),
  vG: (s, id) => Super.superMove(s, id, { depth: 2, tau, callRate: 0.8, hazLine: 11, risk: 0.8, noFutureCall: true }),
  vH: (s, id) => Super.superMove(s, id, { depth: 3, tau, callRate: 0.5, risk: 1, noFutureCall: true }),
  vI: (s, id) => Super.superMove(s, id, { depth: 2, tau, callRate: 0.5, risk: 1, noFutureCall: true, loose: true }),
  vJ: (s, id) => Super.superMove(s, id, { depth: 3, tau, callRate: 0.5, risk: 1, noFutureCall: true, loose: true }),
  vK: (s, id) => Super.superMove(s, id, { depth: 2, tau, callRate: 0.5, risk: 1, loose: true }),
  vL: (s, id) => Super.superMove(s, id, { depth: 4, tau, callRate: 0.5, risk: 1, noFutureCall: true, loose: true }),
  easyA: (s, id) => Easy.easyMove(s, id, {}),
  easyB: (s, id) => Easy.easyMove(s, id, { margin: 2 }),
  easyC: (s, id) => Easy.easyMove(s, id, { slip: 0.3 }),
  easyD: (s, id) => Easy.easyMove(s, id, { slip: 0.5 }),
  easyE: (s, id) => Easy.easyMove(s, id, { slip: 0.15 }),
  me: (s, id) => Me.meMove(s, id, { callRate: 0.5, risk: 1, tau }),
  meHalf: (s, id) => Me.meMove(s, id, { callRate: 0.5, risk: 1, tau, half: true }),
  meCall: (s, id) => Me.meMove(s, id, { callRate: 0.5, risk: 1, tau, hardCall: true }),
  mePick: (s, id) => Me.meMove(s, id, { callRate: 0.5, risk: 1, tau, hardPick: true }),
  meHC: (s, id) => Me.meMove(s, id, { callRate: 0.5, risk: 1, tau, half: true, hardCall: true }),
  meHP: (s, id) => Me.meMove(s, id, { callRate: 0.5, risk: 1, tau, half: true, hardPick: true }),
  meAll: (s, id) => Me.meMove(s, id, { callRate: 0.5, risk: 1, tau, half: true, hardCall: true, hardPick: true }),
  hard: (s, id) => Smart.smartMove(s, id, { tau, callRate: 0.5, risk: 1 }),
  expert: (s, id) => E.expertMove(s, id, {}),
  xDeny5: (s, id) => E.expertMove(s, id, { deny: 0.5 }),
  xDeny1: (s, id) => E.expertMove(s, id, { deny: 1 }),
  xSelf: (s, id) => E.expertMove(s, id, { selfHalf: true }),
  xBoth: (s, id) => E.expertMove(s, id, { deny: 1, selfHalf: true }),
  // candidates for a new Hard level, between Medium and Expert
  hSlip3: (s, id) => M.random() < 0.3 ? E.botMove(s, id) : E.expertMove(s, id, {}),
  hSlip35: (s, id) => M.random() < 0.35 ? E.botMove(s, id) : E.expertMove(s, id, {}),
  hSlip40: (s, id) => M.random() < 0.40 ? E.botMove(s, id) : E.expertMove(s, id, {}),
  hSlip5: (s, id) => M.random() < 0.5 ? E.botMove(s, id) : E.expertMove(s, id, {}),
  hNoHalf: (s, id) => Smart.smartMove(s, id, { tau, callRate: 0.5, risk: 1, noHalf: true }),
  hOldCall: (s, id) => Smart.smartMove(s, id, { tau, callRate: 0.5, risk: 1, oldCall: true }),
  h_m2: (s, id) => E.expertMove(s, id, { deny: 0.5, ...{ memory: 0.2 } }),
  h_m5: (s, id) => E.expertMove(s, id, { deny: 0.5, ...{ memory: 0.5 } }),
  h_s15: (s, id) => E.expertMove(s, id, { deny: 0.5, ...{ sight: 15 } }),
  h_s10: (s, id) => E.expertMove(s, id, { deny: 0.5, ...{ sight: 10 } }),
  h_s5: (s, id) => E.expertMove(s, id, { deny: 0.5, ...{ sight: 5 } }),
  h_m2s10: (s, id) => E.expertMove(s, id, { deny: 0.5, ...{ memory: 0.2, sight: 10 } }),
  h_m2s5: (s, id) => E.expertMove(s, id, { deny: 0.5, ...{ memory: 0.2, sight: 5 } }),
  h_m5s10: (s, id) => E.expertMove(s, id, { deny: 0.5, ...{ memory: 0.5, sight: 10 } }),
  h_m2s15: (s, id) => E.expertMove(s, id, { deny: 0.5, memory: 0.2, sight: 15 }),
  h_m2s20: (s, id) => E.expertMove(s, id, { deny: 0.5, memory: 0.2, sight: 20 }),
  h_m2s25: (s, id) => E.expertMove(s, id, { deny: 0.5, memory: 0.2, sight: 25 }),
  expertD: (s, id) => E.expertMove(s, id),
  superfull: (s, id) => Super.superMove(s, id, { depth: 3, tau, callRate: 0.5, risk: 1 }),
};
const lineup = LINEUP.split(',');
const seats = Array.from({ length: N }, (_, i) => lineup[i] || 'today');
const st = { players: N, lineup: seats, games: 0, rounds: 0, stuck: 0, by: {} };
for (const p of new Set(seats)) st.by[p] = { seats: seats.filter(x => x === p).length, wins: 0, final: 0, calls: 0, callWins: 0, penaltyPts: 0, halvings: 0, roundPts: 0 };
const t0 = Date.now();
for (let g = 0; g < GAMES; g++) {
  const players = seats.map((p, i) => ({ id: 'p' + i, name: p, bot: true }));
  const rot = g % N; let s = E.newGame(players.slice(rot).concat(players.slice(0, rot)));
  const who = id => seats[+id.slice(1)];
  let guard = 0;
  while (s.status !== 'over' && guard++ < 50000) {
    if (s.status === 'roundover') { s = E.deal(s); continue; }
    const id = s.order[s.turn]; const mv = MOVES[who(id)](s, id);
    if (mv.t === 'barney') {
      const b = st.by[who(id)]; s = E.endRound(s, id); b.calls++;
      if (s.result.beaten === 0) b.callWins++; else b.penaltyPts += s.result.beaten * 40;
    } else s = E.playTurn(s, id, mv.discard, mv.take);
    if (s.status !== 'playing') {
      st.rounds++; if (s.result.stuck) st.stuck++;
      for (const r of s.result.rows) { const b = st.by[who(r.id)]; if (r.halved) b.halvings++; b.roundPts += r.after - r.before; }
    }
  }
  st.games++;
  for (const p of s.order) st.by[who(p)].final += s.totals[p];
  for (const w of s.result.winners) st.by[who(w)].wins += 1 / s.result.winners.length;
}
for (const p in st.by) { const b = st.by[p]; b.winShare = b.wins / st.games / b.seats; b.fair = 1 / N; b.avgFinal = b.final / st.games / b.seats; }
st.seconds = (Date.now() - t0) / 1000;
console.log(JSON.stringify(st));
