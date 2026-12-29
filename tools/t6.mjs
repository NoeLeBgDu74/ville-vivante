// film d'un choc voiture-voiture : état des deux voitures dans les secondes qui précèdent
import * as M from '../js/map.js'; import {Traffic} from '../js/traffic.js'; import {Peds} from '../js/peds.js';
const [N,P,T,seed,amb]=[+process.argv[2],+process.argv[3],+process.argv[4],+process.argv[5],process.argv[6]];
const specs=[[3.83,1.67,3],[4.03,1.69,2],[3.43,1.63,2],[4.5,1.77,2],[4.28,1.75,2],[5.6,1.95,1]].map(([length,width,w])=>({length,width,w,wb:length*.62}));
const t=new Traffic(specs,N,seed),pd=new Peds(P,t,5,seed+1);const H=[];let n=0;const seen=new Set();
const f=c=>`#${c.id}${c.siren?'SIR':c.amb?'A':''} ${c.seg.kind}${c.seg.id} s${c.s.toFixed(1)}/${c.seg.len.toFixed(0)} v${c.v.toFixed(1)} a${c.a.toFixed(1)} off${c.off.toFixed(2)} sb${c.sb.toFixed(2)} y${c.yieldS} x${c.x.toFixed(2)} z${c.z.toFixed(2)} "${c.why}" p${c.passes.length} gap${(c.gap??99).toFixed(1)} hit${c.hit?.id??'-'}`;
for(let i=0;i<T*30&&n<2;i++){ if(amb){ if(i%1500==300)t.callAmbulance(5); if(i%1500==1450){const c=t.siren;t.endAmbulance();if(c)t.removeLast(c);} }
 t.step(1/30);pd.step(1/30); if(i%6==0){H.push([i/30,t.cars.map(f)]);if(H.length>25)H.shift();} 
 for(let a=0;a<t.cars.length;a++)for(let b=a+1;b<t.cars.length;b++){const A=t.cars[a],B=t.cars[b];if(Math.abs(A.x-B.x)>7||Math.abs(A.z-B.z)>7)continue;const h=M.boxHit(A,B);if(h&&h.d>.02&&!seen.has(a+'-'+b)){seen.add(a+'-'+b);n++;console.log('CHOC',(i/30).toFixed(1),h.d.toFixed(2));for(const [tt,L] of H)if(L[a]&&L[b])console.log(tt.toFixed(1),L[a],'\n     ',L[b]);}}}
