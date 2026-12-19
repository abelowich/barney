// Calibrate the Smart computer's "rivals keep low cards" setting (tau) against real outcomes.
// For every moment a player is at 11 or less, compare the predicted chance of being lowest with what happened.
const fs=require('fs'),path=require('path');
const src=[path.join(__dirname,'..','web','index.html'),path.join(__dirname,'..','index.html')].find(f=>fs.existsSync(f));
const html=fs.readFileSync(src,'utf8');const code=html.slice(html.indexOf('/* ---------- cards & rules ---------- */'),html.indexOf('function scheduleBot'));
let seed=99;const M=Object.create(Math);M.random=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const E=new Function('Math',code+'\nreturn {newGame,deal,playTurn,endRound,botMove,sum,val,rk,combos,LIMIT};')(M);
const Smart=require('./smart.js')(E);
const taus=[2,3,4,5,6,8,12,0];
for(const n of [2,4,6,8]){
  const pts=[];
  for(let g=0;g<300;g++){let s=E.newGame(Array.from({length:n},(_,i)=>({id:'p'+i,name:'x',bot:true})));
    while(s.status!=='over'){if(s.status==='roundover'){s=E.deal(s);continue}
      const id=s.order[s.turn];const p=E.sum(s.hands[id]);
      if(p<=11&&Math.random()<0.3){const win=s.order.every(q=>q===id||E.sum(s.hands[q])>p);pts.push({s,id,p,win})}
      const a=E.botMove(s,id);s=a.t==='barney'?E.endRound(s,id):E.playTurn(s,id,a.discard,a.take)}}
  const row=taus.map(tau=>{let brier=0,pred=0,act=0;for(const x of pts){const o=Smart.lowestOdds(x.s,x.id,x.p,{tau}).win;brier+=(o-(x.win?1:0))**2;pred+=o;act+=x.win?1:0}
    return `tau ${tau||'none'}: error ${(brier/pts.length).toFixed(4)} predicted ${(100*pred/pts.length).toFixed(0)}% actual ${(100*act/pts.length).toFixed(0)}%`});
  console.log(n+' players ('+pts.length+' moments)\n  '+row.join('\n  '));
}
