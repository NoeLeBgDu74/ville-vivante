import {Referee} from '../js/referee.js';
// explique les bouchons : pour chaque voiture arrêtée > 38 s, qui bloque qui
import * as M from '../js/map.js'; import {Traffic} from '../js/traffic.js'; import {Peds} from '../js/peds.js';
const [N,P,T,seed,mode]=[+process.argv[2],+process.argv[3],+process.argv[4],+process.argv[5],process.argv[6]||'']; const MAX=+process.argv[7]||3;
const specs=[[3.83,1.67,3],[4.03,1.69,2],[3.43,1.63,2],[4.5,1.77,2],[4.28,1.75,2],[5.6,1.95,1]].map(([length,width,w])=>({length,width,w,wb:length*.62}));
const t=new Traffic(specs,N,seed),pd=new Peds(P,t,5,seed+1);const ref=new Referee(t,null);const seen=new Set();let n=0,mx=0;const R=M.rng(seed+9);let pass=0,viol=0;
const f=c=>`#${c.id}${c.siren?'SIR':''} ${c.seg.kind[0]}${c.seg.id} s${c.s.toFixed(0)}/${(c.seg.stop??c.seg.len).toFixed(0)} v${c.v.toFixed(1)} "${c.why}" still${c.stillT.toFixed(0)}${c.res?' res'+c.res.id:''}${c.pastRes?' past'+c.pastRes.id:''}${c.slot?' slot'+(c.slot.out?'OUT':'IN')+c.slot.s0.toFixed(0):''}${c.hit?' hit'+(c.hit.id??'')+c.hit.kind:''}${c.passes.length?' p'+c.passes.length:''}`;
for(let i=0;i<T*30&&n<MAX;i++){ if(mode.includes('amb')){ if(i%1500==300)t.callAmbulance(5); if(i%1500==1450){const c=t.siren;t.endAmbulance();if(c)t.removeLast(c);} }
 if(mode.includes('obs')&&i%75===74){ if(t.props.length>7)t.undrop(t.props[0]); else {const l=M.lanes[Math.floor(R()*M.lanes.length)],p=M.lanePt(l,10+R()*(l.len-20),1.6,{});t.drop(p.x,p.z,l.ux,l.uz,.6,.8,'canapé');} }
 ref.step(1/30);t.step(1/30);pd.step(1/30);
 if(i%30)continue; for(const c of t.cars){mx=Math.max(mx,c.stillT); if(c.stillT<38||seen.has(c)||n>=MAX)continue; seen.add(c); if(c.hit&&c.hit.kind==='npc'&&c.why==='suit')continue; n++; const l=c.seg.kind==='lane'?c.seg:c.seg.to,nd=c.next.n;
  console.log('\n== t',i/30,f(c),'→ conn',c.next.id,'vers lane',c.next.to.id,'wait',c.waitT.toFixed(0),'nœud',nd.id??nd.i+','+nd.j,nd.light?'feu':'',M.armOf(l).stop?'STOP':'', 'starve',nd.starve?.id);
  for(const z of l.e.zones)console.log('  zone',z.l===l?'m':'o',z.src.kind,'s',z.s0.toFixed(0),z.s1.toFixed(0),'e',z.e0.toFixed(0),z.e1.toFixed(0),'L',l.e.L.toFixed(0),'solid',z.solid,'dir',z.dir?.id,'prio',z.prio,'wait',z.wait.toFixed(0),(z.wo||0).toFixed(0),'users',[...z.users].map(f).join(' & '));
  console.log('  voie   ',l.cars.map(f).join('\n          ')); console.log('  en face',l.opp.cars.map(f).join('\n          ')); console.log('  nœud   ',[...nd.reserved].map(f).join('\n          ')); if(/bouch|altern/.test(c.why))console.log('  sortie ',c.next.to.cars.map(f).join('\n          '),'zones',c.next.to.e.zones.map(z=>z.dir?.id+':'+[...z.users].map(f)).join()); }}
console.log('fini',seed,'maxStill',mx.toFixed(0));
