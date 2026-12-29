import {Referee} from '../js/referee.js';
import * as M from '../js/map.js'; import {Traffic} from '../js/traffic.js'; import {Peds} from '../js/peds.js';
const WH={};let WT=0;const SPD={n:[0,0],w:[0,0],mx:0}; const N=+process.argv[2]||60,P=+process.argv[3]||110,T=+process.argv[4]||300,seed=+process.argv[5]||5,mode=process.argv[6]||'none';
const specs=[[3.83,1.67,3],[4.03,1.69,2],[3.43,1.63,2],[4.5,1.77,2],[4.28,1.75,2],[5.6,1.95,1]].map(([length,width,w])=>({length,width,w,wb:length*.62})); if(process.env.FULL)specs.push({length:4.5,width:1.93,w:1.2,wb:2.65,sport:true},{length:2.1,width:.8,w:1.6,wb:1.42,moto:true});
const t=new Traffic(specs,N,seed),pd=new Peds(P,t,5,seed+1); const ref=new Referee(t,null); let hits={},ex={},seen=new Set(),dist=0,pdist=0,t0=Date.now(),near3=0,close=0,onroad=0,cross=0,maxStill=0; const near=[];
const note=(k,id,s)=>{if(seen.has(id))return;seen.add(id);hits[k]=(hits[k]||0)+1;(ex[k]||=[]).length<4&&ex[k].push(s);};
const d=c=>`${c.seg.kind}${c.seg.id} s${c.s.toFixed(1)}/${c.seg.len.toFixed(0)} v${c.v.toFixed(1)} "${c.why}" t${c.seg.turn??''} p${c.passes.length}`;
let drops=0,parks=0,leaves=0;t.onPark=()=>parks++;t.onLeave=()=>leaves++;let pl=null,sirD=0,sirT=0; const R=M.rng(seed*7);
if(mode!=='none'&&mode!=='amb'&&(mode!=='obs'||process.argv[7]==='j')){ // joueur : 'park' = se gare au milieu des voies ; 'mad' = conducteur fou qui suit les voies n'importe comment
  pl={kind:'player',hx:.95,hz:2.35,r:2.6,x:0,z:0,ux:1,uz:0,vx:0,vz:0,speed:0,still:0}; t.setPlayer(pl); }
let L=null,s=0,timer=0,hard=0;
for(let i=0;i<T*30;i++){ const tt=i/30;
  if(mode==='park'&&(timer-=1/30)<0){ timer=25; let ok=false; for(let k=0;k<200&&!ok;k++){L=M.lanes[Math.floor(R()*M.lanes.length)]; s=L.len*(.4+R()*.15); if(L.e.zones.length)continue; const o=M.lanePt(L,s,1.2+R()*.8,{}); if(t.cars.some(c=>Math.hypot(c.x-o.x,c.z-o.z)<30))continue; Object.assign(pl,{x:o.x,z:o.z,ux:o.ux,uz:o.uz,still:0});ok=true;} }
  if(pl)pl.still+=1/30;
  if(process.argv[7]==='amb'||mode==='amb'){ if(i%1500==300)t.callAmbulance(5); if(i%1500==1450){const c=t.siren;t.endAmbulance();if(c)t.removeLast(c);} if(t.siren){sirD+=t.siren.v/30;sirT+=1/30;} }
  if(mode==='obs'&&i%90===45){ if(t.props.length>=6)t.undrop(t.props[0]); for(let k=0;k<30;k++){const l=M.lanes[Math.floor(R()*M.lanes.length)],q=M.lanePt(l,l.len*(.3+R()*.4),1.75,{}),D=[[1,.35,'barrière'],[.98,.48,'canapé'],[.75,.6,'cartons']][k%3],o=t.drop(q.x,q.z,l.ux,l.uz,...D); if(typeof o==='object'){drops++; if(pl){const b=M.lanePt(l,M.edgeToLane(l,M.edgeLocal(l.e,o.x,o.z).s)-8,1.75,{});Object.assign(pl,{x:b.x,z:b.z,ux:b.ux,uz:b.uz,still:0});} break;}} }
  ref.step(1/30);t.step(1/30); pd.step(1/30);
  for(const c of t.cars){const q=c.wild?SPD.w:SPD.n;q[0]+=c.v;q[1]++;if(process.env.WHY){const k=(c.v<.5?"0 ":c.v<4?"1 ":"2 ")+c.why;WH[k]=(WH[k]||0)+1;WT++;} if(c.wild)SPD.mx=Math.max(SPD.mx,c.v);dist+=c.v/30; maxStill=Math.max(maxStill,c.stillT);}
  for(const p of pd.list){pdist+=(p.speed||0)/30; if(p.road)cross++; else if(M.onRoad(p.x,p.z)&&!p.fear)onroad++;}
  if(i%5) continue;
  for(let a=0;a<t.cars.length;a++){const A=t.cars[a];
    for(let b=a+1;b<t.cars.length;b++){const B=t.cars[b];const h=M.boxHit(A,B);if(h&&h.d>.02)note('voiture-voiture',a+'-'+b,tt.toFixed(1)+' '+h.d.toFixed(2)+' '+d(A)+' | '+d(B)); if(Math.abs(A.x-B.x)<7&&M.boxHit({...A,hx:A.hx+.4,hz:A.hz+1.6},B))close++;}
    for(const o of M.near(A.x,A.z,4,near)){if(o.gone)continue;const h=M.boxHit(A,o);if(h&&h.d>.02)note('voiture-'+o.kind,a+'o'+o.id,h.d.toFixed(2)+' '+d(A)+' lat'+o.lat);}
    for(const p of pd.list){if(M.inBox(p.x,p.z,A,.2))note('voiture-piéton',a+'p'+p.id,tt.toFixed(1)+' '+d(A)+` ped road${p.road} ${p.state} link ${p.link.kind} chaussee ${M.onRoad(p.x,p.z)} v${Math.hypot(p.vx,p.vz).toFixed(1)} avant ${((p.x-A.x)*A.ux+(p.z-A.z)*A.uz).toFixed(1)} cote ${(-(p.x-A.x)*A.uz+(p.z-A.z)*A.ux).toFixed(1)} hx${A.hx} roue arr chaussee ${M.onRoad(A.x-A.ux*A.hz-A.uz*A.hx,A.z-A.uz*A.hz+A.ux*A.hx)} gap ${A.gap}`); if(A.v>4&&M.inBox(p.x,p.z,A,.6))near3++;}
    if(pl){const h=M.boxHit(A,pl);if(h&&h.d>.02)note('voiture-JOUEUR',a+'J'+Math.floor(tt/25),h.d.toFixed(2)+' '+d(A));}
  }
  for(const p of pd.list)for(const o of M.near(p.x,p.z,1,near)) if(o.gone)continue;else if(o.round?Math.hypot(o.x-p.x,o.z-p.z)<o.round+.1:M.inBox(p.x,p.z,o,.1))note('piéton-'+o.kind,p.id+'q'+o.id,'');
}
if(sirT)console.log('ambulance km/h',(sirD/sirT*3.6).toFixed(1)); console.log("dépassements",t.doubles||0,"fous",SPD.w[1]/T/30|0,"km/h",(SPD.w[0]/SPD.w[1]*3.6).toFixed(1),"max",(SPD.mx*3.6).toFixed(0),"autres",(SPD.n[0]/SPD.n[1]*3.6).toFixed(1)); console.log({N,P,T,seed,mode,hits,closePairs:close,kmh:+(dist/N/T*3.6).toFixed(1),pedms:+(pdist/P/T).toFixed(2),crossing:+(cross/T/30).toFixed(1),parks,leaves,drops,pedOnRoad:+(onroad/T/30).toFixed(2),stuck:t.stuck||0,why:t.stuckWhy,maxStill:+maxStill.toFixed(0),arbitres:ref.n,ms:+((Date.now()-t0)/T/30).toFixed(3)}); if(Object.keys(ex).length)console.log(ex);
if(process.env.WHY)console.log(Object.entries(WH).sort((a,b)=>b[1]-a[1]).slice(0,24).map(([k,v])=>k+" "+(v/WT*100).toFixed(1)).join(" | "));
