// joueur à pied : t13.mjs <graine> [a|b] ; a = sorties et marche, b = voitures, passages, chute, parole ; sorties/entrées au hasard, marche au hasard, voitures qui freinent
import * as M from '../js/map.js'; import {Traffic} from '../js/traffic.js'; import {Peds} from '../js/peds.js'; import {Walker} from '../js/walker.js'; import {Player} from '../js/player.js';
const seed=+process.argv[2]||1,PH=process.argv[3]||'ab',A=PH.includes('a'),Bb=PH.includes('b'),R=M.rng(seed*31),T0=Date.now();
const specs=[[3.83,1.67,3],[4.03,1.69,2],[3.43,1.63,2],[4.5,1.77,2],[4.28,1.75,2],[5.6,1.95,1]].map(([length,width,w])=>({length,width,w,wb:length*.62}));
const t=new Traffic(specs,40,seed),pd=new Peds(70,t,5,seed+1),pl=new Player();pl.tr=t;t.setPlayer(pl);
const cam={position:{set(x,y,z){this.x=x;this.y=y;this.z=z}},lookAt(){}};let falls=[];const w=new Walker({onHit:(c,v)=>falls.push(v)}),W=w.w;
const S={sorties:0,refus:{},entrees:0,refusEntree:0,mur:0,voiture:0,saut:0,camMur:0,nan:0,pas:0,tombes:0,cotes:{gauche:0,droite:0,'derrière/devant':0},parle:0};
const inside=(x,z,o,m)=>o.round?Math.hypot(o.x-x,o.z-z)<o.round+m:M.inBox(x,z,o,m);
const check=()=>{S.pas++;if(!isFinite(W.x+W.z+W.yaw+W.vx+W.phase))S.nan++;for(const o of M.near(W.x,W.z,1,[]))if(!o.gone&&inside(W.x,W.z,o,.2))S.mur++;if(M.inBox(W.x,W.z,pl,.2))S.voiture++;for(const c of t.cars)if(Math.abs(c.x-W.x)<6&&Math.abs(c.z-W.z)<6&&M.inBox(W.x,W.z,c,.15)){S.voiture++;}
  w.camera(cam,1/30,0,0);if(M.near(cam.position.x,cam.position.z,.5,[]).some(o=>o.kind==='bat'&&M.inBox(cam.position.x,cam.position.z,o,0)))S.camMur++;};
const tick=inp=>{const x=W.x,z=W.z;t.step(1/30);pd.step(1/30);w.step(1/30,inp);if(w.on()){check();if(Math.hypot(W.x-x,W.z-z)>.75)S.saut++;}};
const put=()=>{for(let g=0;g<200;g++){const e=M.edges[Math.floor(R()*M.edges.length)],wall=R()<.35,p=M.edgePt(e,8+R()*(e.L-16),wall?(R()<.5?-1:1)*(4+R()*4.5):R()*7-3.5),a=Math.atan2(e.uz,e.ux)+(R()<.6?(R()<.5?0:Math.PI)+R()*.3-.15:R()*6.28);Object.assign(pl,{x:p.x,z:p.z,th:a,ux:Math.cos(a),uz:Math.sin(a),vx:0,vz:0,speed:0,still:0});pl.sync?.();const b=M.box(pl.x,pl.z,pl.hx,pl.hz,pl.ux,pl.uz);
  if(M.near(pl.x,pl.z,4,[]).some(o=>!o.gone&&(o.round?M.inBox(o.x,o.z,b,o.round):M.boxHit(b,o)))||t.cars.some(c=>M.boxHit({...b,hx:b.hx+.1,hz:b.hz+.1},c)))continue;return;}};
for(let i=0;i<300;i++){t.step(1/30);pd.step(1/30);}
// 1. sorties / entrées + marche au hasard
for(let k=0;A&&k<500&&Date.now()-T0<40000;k++){ put();const r=w.exit(pl,t,pd);if(r!==true){S.refus[r]=(S.refus[r]||0)+1;for(let i=0;i<10;i++){t.step(1/30);pd.step(1/30);}continue;}S.sorties++;check();
  const lat=-(W.x-pl.x)*pl.uz+(W.z-pl.z)*pl.ux,f=(W.x-pl.x)*pl.ux+(W.z-pl.z)*pl.uz;S.cotes[Math.abs(f)>pl.hz?'derrière/devant':lat<0?'gauche':'droite']++;
  if(k%8===0){const n=60+Math.floor(R()*120);let inp={};for(let i=0;i<n;i++){if(i%25===0)inp={up:R()<.8?1:0,down:R()<.2?1:0,steer:R()*2-1,hand:R()<.5};tick(inp);if(i%40===0&&w.talk())S.parle++;}
    // retour à la voiture : placé à côté s'il est trop loin
    if(w.enter()!==true)S.refusEntree++;w.reset();}
  else{for(let i=0;i<2;i++)tick({});if(w.enter()===true)S.entrees++;else{S.refusEntree++;w.reset();}}
  if(pd.list.includes(W))throw 'marcheur resté dans la liste';}
S.tombes=falls.length;falls=[];
// 2. il se plante sur la voie, à différentes distances devant une voiture qui arrive : freine-t-elle ?
const B={essais:0,arretees:0,renverse:0};
for(let k=0;Bb&&k<24&&Date.now()-T0<18000;k++){ const cs=t.cars.filter(c=>c.seg.kind==='lane'&&c.v>5&&!c.slot&&!c.passes.length&&!c.res&&c.seg.stop-c.s>38&&!c.seg.e.zones.length&&!c.hit);if(!cs.length){for(let i=0;i<30;i++){t.step(1/30);pd.step(1/30);}continue;}
  const c=cs[Math.floor(R()*cs.length)],o=M.lanePt(c.seg,c.s+c.oh+c.v*c.v/7+7,1.75,{});Object.assign(pl,{x:o.x+300,z:o.z+300});w.pl=pl;w.traffic=t;w.peds=pd;Object.assign(W,{x:o.x,z:o.z,vx:0,vz:0,down:0});pd.list.push(W);w.active=true;w.track();falls=[];B.essais++;let mn=99;for(let i=0;i<230;i++){tick({});mn=Math.min(mn,c.v);}if(falls.length)B.renverse++;else if(mn<.5)B.arretees++;else(B.autres||=[]).push(mn.toFixed(1)+' '+c.why+' '+c.seg.kind+(W.road?'':' trottoir')+' d'+Math.hypot(c.x-W.x,c.z-W.z).toFixed(0));w.reset();}
// 3. passage piéton sans feu : une voiture arrive, il attend au bord ; s'arrête-t-elle avant le passage ?
const start=(x,z)=>{Object.assign(pl,{x:x+300,z:z+300});w.pl=pl;w.traffic=t;w.peds=pd;Object.assign(W,{x,z,vx:0,vz:0,down:0});if(!pd.list.includes(W))pd.list.push(W);w.active=true;falls=[];};
const P={essais:0,cede:0,renverse:0};
for(let g=0;Bb&&g<4000&&P.essais<14&&Date.now()-T0<34000;g++){const c=t.cars.find(c=>c.seg.kind==='lane'&&!c.seg.to.light&&c.seg.to.ctl&&!c.res&&c.v>5&&c.seg.stop-c.s>16&&c.seg.stop-c.s<30&&!c.slot&&!c.seg.cars.some(o=>o!==c&&o.s>c.s));if(!c){t.step(1/30);pd.step(1/30);continue;}
  const q=M.armOf(c.seg).cross,a=q.arm,sd=R()<.5?1:-1,L=M.HALF+.5;const x=q.x-a.uz*L*sd,z=q.z+a.ux*L*sd;start(x,z);if(!w.free(x,z)){w.reset();t.step(1/30);continue;}P.essais++;let y=0;for(let i=0;i<120;i++){tick({});if(c.yield===q||c.why==='piéton')y=1;}
  const an=Math.atan2(-a.ux*sd,a.uz*sd);for(let i=0;i<150;i++){t.step(1/30);pd.step(1/30);w.step(1/30,{up:1},an);check();}if(y)P.cede++;if(falls.length)P.renverse++;w.reset();}
// 4. renversé pour de vrai (il surgit devant), se relève
const F={essais:0,chutes:0,releve:0};if(Bb)for(let k=0;k<12;k++){ // les PNJ pilent net avant le contact : on simule une voiture projetée par un choc
  const e=M.edges[(k*5)%M.edges.length],o=M.edgePt(e,e.L/2,0);start(o.x,o.z);const real=t.cars,c={k:0,x:o.x-e.ux*7,z:o.z-e.uz*7,ux:e.ux,uz:e.uz,hx:.85,hz:2,v:9,push:{vx:e.ux*9,vz:e.uz*9}};t.cars=[c];F.essais++;for(let i=0;i<220;i++){const v=i<40?9:0;c.push.vx=e.ux*v;c.push.vz=e.uz*v;c.v=v;c.x+=e.ux*v/30;c.z+=e.uz*v/30;w.step(1/30,{});check();if(falls.length&&!c.hitOnce){c.hitOnce=1;F.chutes++;}}if(!(W.down>0)&&W.anim===0&&c.hitOnce)F.releve++;t.cars=real;w.reset();}
// 5. parler
const D={essais:0,parle:0,arret:0,reparti:0};for(const p of pd.list.slice(0,Bb?24:0)){if(p.road||p.state!=='walk')continue;const x=p.x+1.1,z=p.z;start(x,z);if(!w.free(x,z)||M.onRoad(x,z)){w.reset();continue;}D.essais++;const q=w.talk(3);if(q)D.parle++;const X=q?.x,Z=q?.z;for(let i=0;i<60;i++)tick({});if(q&&Math.hypot(q.x-X,q.z-Z)<.05)D.arret++;w.reset();for(let i=0;i<90;i++)pd.step(1/30);if(q&&Math.hypot(q.x-X,q.z-Z)>.5)D.reparti++;}
// 6. refus
const V={};put();pl.speed=3;V.roule=w.exit(pl,t,pd);pl.speed=0;const O=[];for(const [f,s] of [[0,-1.6],[0,1.6],[-3.2,0],[3.2,0]]){O.push(M.addObs(M.box(pl.x+pl.ux*f-pl.uz*s,pl.z+pl.uz*f+pl.ux*s,.35,3.2,s?pl.ux:-pl.uz,s?pl.uz:pl.ux,{kind:'mur'})));}V.enferme=w.exit(pl,t,pd);O.forEach(M.delObs);V.loin=(w.exit(pl,t,pd),W.x+=9,w.enter());w.reset();
Object.assign(S,{passage:P,chute:F,parler:D,verif:V});delete S.parle;
console.log(JSON.stringify({seed,...S,freinage:B,sec:((Date.now()-T0)/1000).toFixed(0)}));
