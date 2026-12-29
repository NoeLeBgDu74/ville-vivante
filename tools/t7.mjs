// journal d'une zone d'alternat : node tools/t7.mjs N P T graine amb idRue t0 t1
import * as M from '../js/map.js'; import {Traffic} from '../js/traffic.js'; import {Peds} from '../js/peds.js';
const [N,P,T,seed,amb,edge,t0,t1]=[+process.argv[2],+process.argv[3],+process.argv[4],+process.argv[5],process.argv[6],+process.argv[7],+process.argv[8],+process.argv[9]];
const specs=[[3.83,1.67,3],[4.03,1.69,2],[3.43,1.63,2],[4.5,1.77,2],[4.28,1.75,2],[5.6,1.95,1]].map(([length,width,w])=>({length,width,w,wb:length*.62}));
const t=new Traffic(specs,N,seed),pd=new Peds(P,t,5,seed+1);let last='';
for(let i=0;i<T*30;i++){ if(amb==='amb'){ if(i%1500==300)t.callAmbulance(5); if(i%1500==1450){const c=t.siren;t.endAmbulance();if(c)t.removeLast(c);} }
 t.step(1/30);pd.step(1/30); const tt=i/30; if(tt<t0||tt>t1)continue; const e=M.lanes[edge*1].e;
 const s=[e.lf,e.lb].map(l=>l.id+': '+l.cars.map(c=>`${c.id}${c.siren?'!':''}@${c.s.toFixed(0)}${c.slot?'P':''}${e.zones.some(z=>z.users.has(c))?'*':''}(${c.why.slice(0,9)})`).join(' ')).join('  ||  ')+'  '+e.zones.map(z=>`dir${z.dir?.id} prio${z.prio} w${z.wait.toFixed(0)}/${(z.wo||0).toFixed(0)}`);
 if(i%30==0)console.log(tt.toFixed(0),s);}
