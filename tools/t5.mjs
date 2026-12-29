// photographie d'un blocage : voitures arrêtées > 40 s, zones et réservations autour
import * as M from '../js/map.js'; import {Traffic} from '../js/traffic.js'; import {Peds} from '../js/peds.js';
const [N,P,T,seed,amb]=[+process.argv[2],+process.argv[3],+process.argv[4],+process.argv[5],process.argv[6]];
const specs=[[3.83,1.67,3],[4.03,1.69,2],[3.43,1.63,2],[4.5,1.77,2],[4.28,1.75,2],[5.6,1.95,1]].map(([length,width,w])=>({length,width,w,wb:length*.62}));
const t=new Traffic(specs,N,seed),pd=new Peds(P,t,5,seed+1);let n=0,last=-99;
const f=c=>`#${c.id}${c.amb?'A':''} ${c.seg.kind}${c.seg.id} s${c.s.toFixed(0)}/${(c.seg.stop??c.seg.len).toFixed(0)} v${c.v.toFixed(1)} "${c.why}" still${c.stillT.toFixed(0)} res${c.res?.id??'-'} hit${c.hit?.id??'-'}${c.hit?.kind??''}`;
for(let i=0;i<T*30&&n<4;i++){ if(amb){ if(i%1500==300)t.callAmbulance(5); if(i%1500==1450){const c=t.siren;t.endAmbulance();if(c)t.removeLast(c);} }
 t.step(1/30);pd.step(1/30); if(i/30-last<25)continue; const c=t.cars.find(c=>c.stillT>40&&/doubler|passer|croise|bouch/.test(c.why)); if(!c)continue; n++;last=i/30;
 const l=c.seg; console.log('\n== t',(i/30).toFixed(0),f(c),'starve',l.to?.starve?.id); for(const z of l.e.zones)console.log(' zone',z.enc?'enc':'libre',z.l===l?'la mienne':'en face','e',z.e0.toFixed(0),z.e1.toFixed(0),'users',[...z.users].map(f),'dir',z.dir?.id,'wait',z.wait?.toFixed(0));
 console.log(' ma voie:',l.cars.map(f).join('\n   ')); console.log(' en face:',l.opp.cars.map(f).join('\n   ')); for(const o of (l.to?.reserved||[])){const q=o.res||o.pastRes; if(q&&q!==c.next)console.log('   conflit',c.next.id,'x',q.id,c.next.conflicts?.has(q),'pastRes',o.pastRes?.id)} console.log(' carrefour:',[...l.to.reserved].map(f).join('\n   '));}
