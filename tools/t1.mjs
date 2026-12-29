import * as M from '../js/map.js'; import {Traffic} from '../js/traffic.js';
const N=+process.argv[2]||60, T=+process.argv[3]||600, seed=+process.argv[4]||5;
const specs=[[3.83,1.67,3],[4.03,1.69,2],[3.43,1.63,2],[4.5,1.77,2],[4.28,1.75,2],[5.6,1.95,1]].map(([length,width,w])=>({length,width,w,wb:length*.62}));
const t=new Traffic(specs,N,seed); let hits={},stat={},dist=0,t0=Date.now(),zone=0,maxStill=0; const near=[]; const seen=new Set();
for(let i=0;i<T*30;i++){ t.step(1/30);
  for(const c of t.cars){ dist+=c.v/30; if(c.passes.length)zone++; }
  if(i%6==0) for(let a=0;a<t.cars.length;a++){const A=t.cars[a]; maxStill=Math.max(maxStill,A.stillT);
    for(let b=a+1;b<t.cars.length;b++){const h=M.boxHit(A,t.cars[b]); if(h&&h.d>.02){const k='npc'; const id=a+'-'+b; if(!seen.has(id)){seen.add(id);hits[k]=(hits[k]||0)+1; if(hits[k]<9)console.log('HIT',(i/30).toFixed(1),h.d.toFixed(2),[A,t.cars[b]].map(c=>`${c.seg.kind}${c.seg.id} s${c.s.toFixed(1)}/${c.seg.len.toFixed(0)} v${c.v.toFixed(1)} ${c.why} t${c.seg.turn??''} p${c.passes.length}`).join(' | '));}}}
    for(const o of M.near(A.x,A.z,4,near)){const h=M.boxHit(A,o);if(h&&h.d>.02){const id=a+'o'+o.id;if(!seen.has(id)){seen.add(id);hits[o.kind]=(hits[o.kind]||0)+1;if(hits[o.kind]<4)console.log('OBS',o.kind,h.d.toFixed(2),A.seg.kind,A.seg.id,A.s.toFixed(1),'lat',o.lat,A.why,'p',A.passes.length)}}}}
  if(i%300==299) for(const c of t.cars) stat[c.why]=(stat[c.why]||0)+1;
}
console.log({hits,meanSpeed:(dist/N/T*3.6).toFixed(1)+' km/h',stuck:t.stuck||0,why:t.stuckWhy,maxStill:maxStill.toFixed(0),passing:(zone/30/T).toFixed(2),ms:((Date.now()-t0)/T/30).toFixed(3)}); console.log(stat);
