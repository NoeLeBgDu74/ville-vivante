import * as M from '../js/map.js'; import {Traffic} from '../js/traffic.js'; import {Peds} from '../js/peds.js'; import {Player} from '../js/player.js';
const mode=process.argv[2]||'phys',seed=+process.argv[3]||3,T=+process.argv[4]||200,vmax=+process.argv[5]||14;
const tr0={hit(){}};
if(mode==='phys'){ // ligne droite hors obstacles : sol forcé
  const p=new Player(); p.tr=tr0; const run=(n,inp,f)=>{for(let i=0;i<n;i++){for(let k=0;k<4;k++)p.sub(1/240,inp);p.speed=Math.hypot(p.vx,p.vz);if(f&&f(i))return i/60;}return null;};
  const e=M.edges.find(e=>e.L>95); const o={}; const reset=()=>{p.put(M.nodes[14].x,M.nodes[14].z,1,0);};
  reset(); let y=()=>{p.x=M.nodes[14].x;p.z=M.nodes[14].z;}; const inp={up:1,down:0,steer:0,hand:false}; let t=0; for(;t<30&&p.vf<27.8;t+=1/60){run(1,inp);y();} console.log('0-100 km/h',t.toFixed(1),'s gear',p.gear,'rpm',p.rpm|0);
  let d=0;t=0; while(p.vf>.1&&t<9){run(1,{up:0,down:1,steer:0});d+=p.vf/60;t+=1/60;y();} console.log('freinage 100-0',d.toFixed(1),'m');
  for(const v of [6,12,20]){reset();p.vf=v;p.gear=3;let r=0;for(let i=0;i<150;i++){run(1,{up:p.vf<v?.6:0,down:0,steer:1});y();r=p.yr;}console.log('virage plein à',v*3.6|0,'km/h : rayon',(p.speed/r).toFixed(1),'m, latéral',(p.speed*r/9.81).toFixed(2),'g, dérive',(Math.atan2(p.vr,p.vf)*57.3).toFixed(1),'v',p.speed.toFixed(1));}
  reset();p.vf=16;p.gear=2;for(let i=0;i<60;i++){run(1,{up:.3,down:0,steer:1,hand:i<35});y();}console.log('frein à main : dérive',(Math.atan2(p.vr,p.vf)*57.3).toFixed(0),'°');
  reset();run(120,{up:0,down:1,steer:0});console.log('marche arrière',p.vf.toFixed(1)); process.exit(); }
// pilote automatique : suit les voies ; 'sage' à droite, 'fou' à contresens + coupe les carrefours sans s'arrêter
const specs=[[3.83,1.67,3],[4.03,1.69,2],[4.5,1.77,2],[5.6,1.95,1]].map(([length,width,w])=>({name:'x',length,width,w,wb:length*.62}));
const p=new Player(),t=new Traffic(specs,80,seed),pd=new Peds(120,t,5,seed); t.setPlayer(p); p.tr=t; const R=M.rng(seed); let L=M.lanes[40],C=null; const o={}; M.lanePt(L,12,1.75,o); p.put(o.x,o.z,o.ux,o.uz); for(const c of t.cars)if(Math.hypot(c.x-p.x,c.z-p.z)<20)t.spawn(c.id,c.k,p);
let route=[],ci=0,imp=[],soft=0,stuckT=0,resets=0,km=0,who=[]; const build=()=>{const lat=mode==='fou'?(R()<.5?-1.6:0):1.75; for(let s=0;s<=L.len;s+=1.5){let la=lat; for(const h of M.hazards)if(h.lane===L&&mode==='sage'&&s>h.s-h.hz-9&&s<h.s+h.hz+7)la=-.6; if(mode==='fou')for(const h of M.hazards){if(h.lane===L&&s>h.s-h.hz-12&&s<h.s+h.hz+9)la=-1.3; if(h.lane===L.opp){const q=L.len-h.s; if(s>q-h.hz-12&&s<q+h.hz+9)la=1.6;}} const q=M.lanePt(L,s,la,{});route.push([q.x,q.z]);} const c=L.conns[Math.floor(R()*L.conns.length)]; for(let s=2;s<c.len-1;s+=1.5){const q=M.connPt(c,s,{});route.push([q.x,q.z]);} L=c.to;};
build();build();
for(let i=0;i<T*60;i++){ while(route.length>2&&Math.hypot(route[0][0]-p.x,route[0][1]-p.z)<3+p.speed*.28)route.shift(); if(route.length<30)build(); const g=route[0],dx=g[0]-p.x,dz=g[1]-p.z,f=dx*p.ux+dz*p.uz,l=-dx*p.uz+dz*p.ux,al=Math.atan2(l,f),far=route[Math.min(route.length-1,Math.round(3+p.speed*.7))],a2=Math.atan2(-(far[0]-p.x)*p.uz+(far[1]-p.z)*p.ux,(far[0]-p.x)*p.ux+(far[1]-p.z)*p.uz);
  let v=vmax/(1+Math.abs(a2)*4.5+Math.abs(al)*3),stop=false; if(mode==='sage'){for(const c of t.cars){const fx=(c.x-p.x)*p.ux+(c.z-p.z)*p.uz,lx=-(c.x-p.x)*p.uz+(c.z-p.z)*p.ux;if(fx>0&&fx<6+p.speed*1.3&&Math.abs(lx)<1.7)stop=true;} for(const q of pd.list){const fx=(q.x-p.x)*p.ux+(q.z-p.z)*p.uz,lx=-(q.x-p.x)*p.uz+(q.z-p.z)*p.ux;if(q.road&&fx>0&&fx<6+p.speed*1.2&&Math.abs(lx)<2.2)stop=true;}}
  const inp={up:!stop&&p.speed<v?.75:0,down:stop||p.speed>v+2?.8:0,steer:Math.max(-1,Math.min(1,al*2.6)),hand:false}; p.step(1/60,inp,t.cars); if(p.rev&&stop)p.vf=0; km+=p.speed/60;
  if(i%2){t.step(1/30);pd.step(1/30);}
  for(const h of p.impacts)if(h.v>1){if(h.c){imp.push(h.v);who.push(`${h.v.toFixed(1)} pnj v${(h.c.hitV||0).toFixed(1)} ${h.c.why} moi ${p.speed.toFixed(1)}`);}else soft++;}p.impacts.length=0;
  stuckT=p.speed<.6?stuckT+1/60:0; if(stuckT>14){resets++;stuckT=0;route=[];L=M.lanes[Math.floor(R()*M.lanes.length)];M.lanePt(L,10,1.75,o);p.put(o.x,o.z,o.ux,o.uz);for(const c of t.cars)if(Math.hypot(c.x-p.x,c.z-p.z)<14)t.spawn(c.id,c.k,p);build();}
}
let bad=0;for(let a=0;a<80;a++)for(let b=a+1;b<80;b++)if(M.boxHit(t.cars[a],t.cars[b]))bad++;
console.log({mode,seed,km:(km/1000).toFixed(2),chocsPNJ:imp.length,decor:soft,pietonsEsquives:pd.scared||0,pietonsTouches:pd.hits||0,resets,pnjEncastres:bad}); console.log(who.slice(0,10).join('\n'));
