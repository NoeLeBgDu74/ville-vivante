// tu te gares n'importe comment devant une voiture : contourne-t-elle ? en combien de temps ? sans rien toucher ?
import * as M from '../js/map.js'; import {Traffic} from '../js/traffic.js'; import {Peds} from '../js/peds.js';
const N=+process.argv[2]||40,seed=+process.argv[3]||1,K=+process.argv[4]||14;const R=M.rng(seed*7+1);
const specs=[[3.83,1.67,3],[4.03,1.69,2],[3.43,1.63,2],[4.5,1.77,2],[4.28,1.75,2],[5.6,1.95,1]].map(([length,width,w])=>({length,width,w,wb:length*.62}));
const t=new Traffic(specs,N,seed),pd=new Peds(80,t,5,seed+1);for(let i=0;i<600;i++){t.step(1/30);pd.step(1/30);}
const pl={kind:'player',hx:.94,hz:2.38,speed:0,vx:0,vz:0,still:0,brk:0,ux:1,uz:0,x:9e3,z:9e3};t.setPlayer(pl);const seen=new Set();let hits=0,ex=[],res={};
for(let k=0;k<K;k++){ const mode=['serre','travers','carrefour','loin'][k%4];
  const cs=t.cars.filter(c=>c.seg.kind==='lane'&&c.v>4&&!c.slot&&!c.passes.length&&c.s>22&&(mode==='carrefour'?c.seg.stop-c.s<12&&c.next.n.ctl:c.seg.stop-c.s>26)&&!c.seg.e.zones.length);if(!cs.length){for(let i=0;i<60;i++){t.step(1/30);pd.step(1/30);}k--;continue;}
  const c=cs[Math.floor(R()*cs.length)],d=c.oh+2.38+c.v*c.v/11+(mode==='loin'?9:1.6);const o={};let a=mode==='travers'?.5:R()*.16-.08;
  if(mode==='carrefour')M.connPt(c.next,c.next.len*.5,o);else M.lanePt(c.seg,c.s+d,1.75,o);const C=Math.cos(a),S=Math.sin(a);Object.assign(pl,{x:o.x,z:o.z,ux:o.ux*C-o.uz*S,uz:o.uz*C+o.ux*S,still:0});if(t.cars.some(q=>M.boxHit({...pl,hx:1.5,hz:3},q))){k--;pl.x=9e3;for(let i=0;i<20;i++)t.step(1/30);continue;}
  const b0=t.backs||0,d0=t.detours||0;let out=null,end=30*(+process.env.LIM||40);for(let i=0;i<end;i++){pl.still+=1/30;t.step(1/30);pd.step(1/30);
    for(const q of t.cars){if(Math.abs(q.x-pl.x)>60||Math.abs(q.z-pl.z)>60)continue;const h=M.boxHit(q,pl);if(h&&h.d>.03&&!seen.has(k+'p'+q.id)){seen.add(k+'p'+q.id);hits++;ex.push(`#${k} ${mode} touche JOUEUR ${h.d.toFixed(2)} "${q.why}" det${q.det?q.det.o:'-'} back${q.back.toFixed(1)}`);}
      for(const r of t.cars)if(r.id>q.id){const g=M.boxHit(q,r);if(g&&g.d>.03&&!seen.has(q.id+'-'+r.id)){seen.add(q.id+'-'+r.id);hits++;ex.push(`#${k} ${mode} PNJ ${g.d.toFixed(2)} "${q.why}" det${q.det?q.det.o:'-'} b${q.back.toFixed(1)} | "${r.why}" det${r.det?r.det.o:'-'} b${r.back.toFixed(1)}`);}}
      for(const w of M.near(q.x,q.z,4,[])){if(w.gone||w.round)continue;const g=M.boxHit(q,w);if(g&&g.d>.05&&!seen.has(q.id+'w'+w.id)){seen.add(q.id+'w'+w.id);hits++;ex.push(`#${k} ${mode} décor ${w.kind} ${g.d.toFixed(2)} "${q.why}"`);}}}
    if(out===null&&((c.x-pl.x)*pl.ux+(c.z-pl.z)*pl.uz>4||Math.hypot(c.x-pl.x,c.z-pl.z)>30)){out=i/30;end=i+120;}}
  (res[mode]||=[]).push(out===null?'✗ '+c.why:out.toFixed(0)+'s');console.log(`#${k} ${mode.padEnd(9)} ${out===null?'PAS PASSÉ ("'+c.why+'")':'passé en '+out.toFixed(0)+' s'}  demi-tours ${t.uturns||0} reculs ${(t.backs||0)-b0} détours ${(t.detours||0)-d0}  file ${t.cars.filter(q=>q.stillT>15&&Math.hypot(q.x-pl.x,q.z-pl.z)<60).length}`);}
console.log('chocs',hits);console.log(ex.slice(0,12).join('\n'));
