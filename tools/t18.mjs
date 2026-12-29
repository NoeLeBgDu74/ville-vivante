// poursuite : 4 fois 45 s, un conducteur en colère part 25 à 60 m derrière toi (pilote automatique) ; te rattrape-t-il, sans toucher personne ?
import * as M from '../js/map.js'; import {Traffic} from '../js/traffic.js'; import {Peds} from '../js/peds.js';
const N=+process.argv[2]||70,seed=+process.argv[3]||1,K=+process.argv[4]||4,OLD=process.env.OLD;
const specs=[[3.83,1.67,3],[4.03,1.69,2],[3.43,1.63,2],[4.5,1.77,2],[4.28,1.75,2]].map(([length,width,w])=>({length,width,w,wb:length*.62}));
const t=new Traffic(specs,N,seed),pd=new Peds(120,t,5,seed+1),h=1/30;for(let i=0;i<600;i++){t.step(h);pd.step(h);}let hits={},out=[],seen=new Set();
for(let k=0;k<K;k++){const f=t.cars.filter(c=>c.seg.kind==='lane'&&!c.det&&!c.slot&&!c.um&&c.v>3);let me=null,c=null;for(const a of f){const b=f.find(b=>b!==a&&b.seg===a.seg&&a.s-b.s>12&&a.s-b.s<60);if(b){me=a;c=b;break;}}if(!me){for(let i=0;i<90;i++){t.step(h);pd.step(h);}k--;continue;}
 me.self=true;t.startChase(c);const d=()=>Math.hypot(c.x-me.x,c.z-me.z),d0=d();let mn=99,mx=0,near=0,vm=0,why={};
 for(let i=0;i<45/h;i++){t.step(h);pd.step(h);const q=d();mn=Math.min(mn,q);mx=Math.max(mx,q);if(q<14)near+=h;vm=Math.max(vm,c.v);why[c.why]=(why[c.why]||0)+h;
  for(const o of t.cars)if(o!==c){const b=M.boxHit(c,o);if(b&&b.d>.03&&!seen.has(o.id+'/'+k)){seen.add(o.id+'/'+k);const n=o===me?'toi':'pnj';hits[n]=(hits[n]||0)+1;}}for(const p of pd.list)if(M.inBox(p.x,p.z,c,.05)&&c.v>1&&!seen.has('p'+p.id)){seen.add('p'+p.id);hits.pieton=(hits.pieton||0)+1;}}
 out.push(`départ ${d0.toFixed(0)} m, mini ${mn.toFixed(0)}, maxi ${mx.toFixed(0)}, fin ${d().toFixed(0)}, collé ${near.toFixed(0)} s, pointe ${(vm*3.6).toFixed(0)} km/h, `+Object.entries(why).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([a,b])=>a+' '+b.toFixed(0)).join(' '));me.self=false;t.endChase(c);}
console.log(out.join('\n'));console.log('chocs',JSON.stringify(hits),'bloquées',t.stuck||0,t.stuckWhy||'');
