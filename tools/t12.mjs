// journée des habitants : t12.mjs <piétons> <secondes> <graine> <heure> [voitures]
import * as M from '../js/map.js'; import {Traffic} from '../js/traffic.js'; import {Peds} from '../js/peds.js'; import {PLACES} from '../js/routine.js';
const [P,T,seed,H,N]=[+process.argv[2]||120,+process.argv[3]||300,+process.argv[4]||1,+process.argv[5]||15,+process.argv[6]||0];
const t=new Traffic([[3.83,1.67,3],[4.5,1.77,2]].map(([length,width,w])=>({length,width,w,wb:length*.62})),N,seed),pd=new Peds(P,t,5,seed+1);pd.hour=H;
let ms=0,off=0,offS={},stuckMax=0,stk=new Set(),out=0,n=0,waits=0,mx=0;const last=new Map(),acts={},who=[];
for(let i=0;i<T*30;i++){ if(N)t.step(1/30);const a=performance.now();pd.step(1/30);const q=performance.now()-a;ms+=q;if(i>60)mx=Math.max(mx,q); if(i%15)continue;n++;
 for(const p of pd.list){ if(p.state==='in'){last.delete(p);continue;}out++;if(p.state==='wait')waits++; acts[p.act]=(acts[p.act]||0)+1; if(!isFinite(p.x))throw Error('NaN '+p.id);
  if(!p.road&&!p.agent&&M.onRoad(p.x,p.z)){off++;offS[p.via?.k||p.state]=(offS[p.via?.k||p.state]||0)+1;}
  const L=last.get(p);if(!L||Math.hypot(L.x-p.x,L.z-p.z)>1.2||p.state!=='walk'||p.chatT>0||p.standT>0)last.set(p,{x:p.x,z:p.z,t:i/30});else if(i/30-L.t>12&&!stk.has(p.id)){stk.add(p.id);who.push(`#${p.id} ${p.doing} via ${p.via?.k} lien ${p.link.kind}${p.link.len.toFixed(0)} x${p.x.toFixed(0)} z${p.z.toFixed(0)}`);} } }
// contrat « agent » : 4 personnes envoyées de l'autre côté d'une voiture arrêtée, une renversée en route
const l=M.lanes.find(l=>l.len>70&&!l.e.zones.length),o=M.lanePt(l,30,1.75,{}),pl={kind:'player',...o,hx:.94,hz:2.38,speed:0,vx:0,vz:0,brk:0};t.setPlayer(pl);let ok=0,tt=0,in0=0;const A=[];
for(let k=0;k<4;k++){const p=pd.borrow(o.x+o.uz*1.5+o.ux*(k*1.5-2.2),o.z-o.ux*1.5+o.uz*(k*1.5-2.2));if(!p)continue;p.tgt={x:o.x-o.uz*1.6+o.ux*(2.2-k*1.5),z:o.z+o.ux*1.6+o.uz*(2.2-k*1.5),run:k%2,r:.6};A.push(p);} if(A[0]){A[0].state='down';A[0].t=0;}
for(let i=0;i<600&&ok<A.length;i++){pd.step(1/30);ok=A.filter(p=>p.atTgt).length;tt=i/30;in0+=A.filter(p=>p.state!=='down'&&M.inBox(p.x,p.z,pl,-.05)).length;} A.forEach((p,i)=>pd.release(p,i%2)); for(let i=0;i<300;i++)pd.step(1/30);
console.log({P,T,seed,H,N,lieux:Object.fromEntries(Object.entries(PLACES).map(([k,v])=>[k,v.length])),trajets:pd.done,bavardages:pd.chats||0,dehorsPct:+(out/n/P*100).toFixed(0),attentePct:+(waits/out*100).toFixed(1),coinces:stk.size,horsPassage:+(off/n).toFixed(2),offS,msPas:+(ms/T/30).toFixed(3),msMax:+mx.toFixed(1),acts:Object.fromEntries(Object.entries(acts).map(([k,v])=>[k,+(v/out*100).toFixed(0)])),agents:`${ok}/${A.length} en ${tt.toFixed(1)}s, dans la voiture ${in0}`});console.log(who.slice(0,8).join('\n'));
