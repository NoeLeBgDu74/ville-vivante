// PERTES DE CONTRÔLE ET SECOURS : un conducteur fou accélère, part en glisse, s'en sort ou s'écrase ; police, SAMU et dépanneuse interviennent.
// Logique seule (aucun affichage) : la physique du dérapage est dans traffic.js (lose / slide), les visuels dans services.js.
import * as M from './map.js';
const PH = {
  sauve: ['Ouh là… j’ai bien cru que j’y passais !', 'Tout est sous contrôle… enfin, presque.', 'Personne n’a rien vu, hein ?'],
  choc: ['Aïe… il est sorti d’où, cet obstacle ?', 'Bon… je crois que je l’ai cassée.', 'Ma pauvre voiture…'],
  police: ['Police. Coupez le contact, on va regarder ça.', 'Vous rouliez beaucoup trop vite, vous le savez ?', 'Circulez, il n’y a rien à voir.', 'La ville n’est pas un circuit.'],
  joueur: ['Police. Doucement avec l’accélérateur, d’accord ?', 'Gros choc, dites donc. On lève le pied maintenant.', 'Ça va pour cette fois. Roulez prudemment.'],
  medic: ['Ne bougez pas, je regarde.', 'Rien de cassé, mais on vous emmène pour un contrôle.', 'Respirez calmement, on s’occupe de vous.'],
  tow: ['Je la charge et je vous libère la rue.', 'Encore une ! La journée est bonne.', 'Celle-là va dormir au garage.'],
  pied: ['Bon… je vais rentrer à pied.', 'Je crois que je vais prendre le bus.'],
};
const LIFE = 172, CALL = { police: 4, amb: 6, tow: 9 };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), pick = (a, r) => a[Math.floor(r() * a.length)];

export class Crash {
  constructor(traffic, peds, hooks = {}) {
    this.tr = traffic; this.pd = peds; this.h = hooks; this.R = hooks.rnd || Math.random; this.delay = 90; this.saveP = .53; this.range = 150; this.cool = 25; this.I = null; this.gone = []; this.men = new Set(); this.debt = 0; this.n = 0; this.scanT = 0;
    this.stats = { pertes: 0, sauves: 0, accidents: 0, quoi: {}, appels: { police: 0, amb: 0, tow: 0 }, arrives: { police: 0, amb: 0, tow: 0 }, remorques: 0, repartis: 0, forces: 0, duree: [] };
    const find = re => traffic.specs.findIndex(s => re.test(s.name || '')); this.K = { police: hooks.kPolice ?? find(/M[ée]gane/), amb: hooks.kVan ?? find(/Sprinter/), tow: hooks.kVan ?? find(/Sprinter/) };
    traffic.onLoss = (c, q, ok) => this.onLoss(c, q, ok); traffic.onCrash = (c, v, o) => this.h.thud?.(v, c, o);
  }
  get busy() { return !!this.I; }
  eye() { return this.h.onFoot?.() || this.tr.player; }
  say(k, from) { const T = this.eye(); if (T && dist(T, from) < 40) this.h.say?.('« ' + pick(PH[k], this.R) + ' »', from); }

  step(dt) {
    this.cool -= dt; this.leaving(dt); if (this.debt > 0 && this.tr.t - (this.dT || 0) > 2) { this.dT = this.tr.t; const k = Math.floor(this.R() * this.tr.specs.length); if (this.tr.specs[k].w && !this.tr.specs[k].moto && this.tr.spawn(this.tr.cars.length, k, this.eye())) this.debt--; }
    for (const p of this.men) this.walk(p, dt);
    const I = this.I; if (!I) { if (this.cool <= 0 && (this.scanT -= dt) <= 0) { this.scanT = .5; this.scan(); } return; }
    I.t += dt; I.life += dt; try { this[I.st](I, dt); } catch (e) { this.err = e; this.finish(I, true); }
    if (this.I === I && I.life > LIFE) { this.stats.forces++; this.finish(I, true); }
  }
  go(I, st) { I.st = st; I.t = 0; }

  // ---------- un conducteur fou, pas trop loin, décide de faire l'andouille ----------
  able(c) { return c.wild && !c.sp.moto && !c.self && !c.amb && !c.svc && !c.siren && !c.slot && !c.push && !c.skid && !c.wreck && !c.empty && !c.chase && !c.det && !c.back && !c.goal && !c.hid && !(c.dazed > 0) && c.sx === undefined; }
  scan() {
    const p = this.eye(); let L = this.tr.cars.filter(c => this.able(c) && (!p || dist(c, p) > 22 && dist(c, p) < this.range)); if (!L.length) return; const wet = this.tr.grip || 1; if (this.R() > (wet < .9 ? .5 : .25) * (this.eager || 1)) return;
    const c = pick(L, this.R); c.rage = 9; this.I = { st: 'rage', c, t: 0, life: 0, save: this.want ??= this.R() < this.saveP * (wet < .9 ? .85 : 1), n: 0, units: [], id: ++this.n };
  }
  rage(I) {
    const c = I.c, T = this.tr; if (!T.cars.includes(c) || !this.able(c) || c.rage <= 0) { c.rage = 0; this.I = null; this.cool = 6; return; }
    const p = this.eye(); if (p && dist(c, p) < 14) return; if ((I.n -= .033) > 0) return; const conn = c.seg.kind === 'conn';
    if (conn ? c.seg.turn && c.v > 5 && c.s > 1 && c.s < c.seg.len * .75 : c.v > 10 || c.s < 14 && c.v > 5.5 && c.a > 1.5) { I.n = .12; const q = T.lose(c, I.save); if (q) { this.stats.pertes++; this.want = undefined; this.go(I, 'glisse'); } }
  }
  glisse(I) { if (!this.tr.cars.includes(I.c)) this.finish(I); }
  onLoss(c, q, ok) {
    const I = this.I; if (!I || I.c !== c || I.st !== 'glisse') { if (c.wreck && (!I || I.c !== c)) { if (I) this.debt++, this.tr.removeLast(c); else this.accident(c); } return; }
    if (ok) { this.stats.sauves++; I.turned = q.turned; this.say('sauve', c); this.I = null; this.cool = this.delay; return; }
    this.accident(c, I);
  }
  accident(c, I = {}) {
    const w = c.wreck; Object.assign(I, { c, life: 0, units: [], x: c.x, z: c.z, kind: 'pnj', hurt: w.dmg > 9 || this.R() < .3, tow: w.dmg >= 4 || !this.tr.fitLane(c), drv: null, sick: false, done: {}, id: I.id || ++this.n }); this.I = I; this.stats.accidents++; this.stats.quoi[w.what] = (this.stats.quoi[w.what] || 0) + 1; c.empty = false; this.go(I, 'scene');
  }
  // gros choc causé par le joueur : la police passe voir, la dépanneuse si la voiture est trop abîmée
  report({ x, z, c, v, byPlayer } = {}) {
    if (!(v >= 8) || this.I || byPlayer && this.cool > this.delay - 20 || !c || c.self || c.amb || c.svc || c.wreck || c.skid || c.sp.moto || !this.tr.cars.includes(c)) return false;
    const dead = v > 11; if (dead) { this.tr.leave(c); c.det = null; c.back = 0; const T = this.tr.player, r = T ? { x: T.x - c.x, z: T.z - c.z } : { x: 1, z: 0 }; c.wreck = { dmg: Math.min(12, v * .6), hf: r.x * c.ux + r.z * c.uz, hs: -r.x * c.uz + r.z * c.ux, what: 'joueur', t: this.tr.t }; }
    this.I = { st: 'scene', c, x: x ?? c.x, z: z ?? c.z, t: 0, life: 0, units: [], kind: 'joueur', hurt: false, tow: dead, drv: null, done: {}, dead, id: ++this.n }; this.stats.accidents++; return true;
  }

  // ---------- la scène ----------
  scene(I, dt) {
    const c = I.c, w = c.wreck, T = this.tr, alive = T.cars.includes(c); if (!alive && !I.loaded) { if (I.kind === 'pnj') return this.finish(I); I.tow = false; }
    if (w && !c.push && alive) { I.x = c.x; I.z = c.z; }
    // conducteur : sonné quelques secondes, puis descend s'il n'est pas blessé (sinon il attend le médecin)
    if (I.kind === 'pnj') {
      if (!I.drv && !I.hurt && !I.drvT && I.t > 5) { I.drv = this.out(c, 1) || this.out(c, -1); I.drvT = 1; if (I.drv) { c.empty = true; I.wait = this.verge(c, 3.5); I.drv.but = I.wait && { ...I.wait, r: .5 }; this.say('choc', c); } }
      if (I.drv && I.drv.la && !I.drv.face) I.drv.face = { x: c.x, z: c.z };
    }
    for (const k of ['police', 'amb', 'tow']) if (!I.done[k] && I.t > CALL[k] && (k === 'police' || k === 'amb' && I.hurt || k === 'tow' && I.tow)) { const a = I.units.filter(u => u.st === 'route').length; if (a > 2) continue; I.done[k] = 1; this.call(I, k); }
    for (const u of I.units) this.unit(I, u, dt);
    // tout est fini ?
    if (I.units.every(u => u.st === 'fin') && I.t > 12 && I.done.police && (!I.hurt || I.done.amb) && (!I.tow || I.done.tow)) {
      if (!alive || I.loaded) return this.finish(I); if (!c.wreck) return this.finish(I);
      if (!I.tow) { // voiture encore roulante : il remonte et s'en va doucement
        if (I.drv) { const q = this.door(c, 1); I.drv.face = null; I.drv.but = { ...q, r: .6 }; I.bk = (I.bk || 0) + dt; if (dist(I.drv, q) > .9 && I.bk < 14) return; this.rel(I.drv); I.drv = null; }
        c.empty = false; if (T.relane(c)) { c.dazed = .5; this.stats.repartis++; return this.finish(I); } I.tow = true; return;
      }
      if (!I.again) { I.again = 1; I.done.tow = 0; } else this.fade(I);
    }
  }
  fade(I) { const p = this.eye(); if (!p || dist(p, I.c) > 70 || I.life > LIFE - 4) this.finish(I, true); } // aucune dépanneuse : la voiture disparaît quand personne ne regarde
  finish(I, force) {
    const T = this.tr, c = I.c; if (I.drv) { this.rel(I.drv, force || I.gone); I.drv = null; }
    for (const u of I.units) { if (u.ag) { this.rel(u.ag, true); u.ag = null; } if (T.cars.includes(u.c)) this.away(u); }
    if (I.c && T.cars.includes(c)) { c.empty = I.kind === 'joueur' ? c.empty : false; if (c.wreck || c.skid) { T.removeLast(c); c.wreck = c.skid = null; this.debt++; } }
    if (I.st === 'scene') this.stats.duree.push(+I.life.toFixed(0)); this.I = null; this.cool = this.delay;
  }

  // ---------- personnes ----------
  door(c, s = 1) { const a = c.hx + .6, f = c.svc === 'tow' ? c.hz - 1.9 : .3; return { x: c.x + c.uz * a * s + c.ux * f, z: c.z - c.ux * a * s + c.uz * f }; }
  free(x, z, m = .3) { for (const o of M.near(x, z, 1.6)) if (!o.gone && (o.round ? Math.hypot(o.x - x, o.z - z) < o.round + m : M.inBox(x, z, o, m))) return false; for (const o of this.tr.cars) if (Math.abs(o.x - x) < 5 && Math.abs(o.z - z) < 5 && M.inBox(x, z, o, m)) return false; const p = this.tr.player; return !(p && M.inBox(x, z, p, m)); }
  out(c, s) { const d = this.door(c, s); if (!this.free(d.x, d.z)) return null; const p = this.pd.borrow(d.x, d.z); if (p) { p.but = p.face = p._c = null; p.la = false; this.men.add(p); } return p; }
  rel(p, far) { this.men.delete(p); p.but = p._c = null; if (p.agent) this.pd.release(p, far); }
  verge(c, r) { for (const k of [0, .6, -.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, 3.1]) for (const R of [r, r + 1.5, r + 3]) { const a = Math.atan2(c.uz, c.ux) + Math.PI / 2 + k, x = c.x + Math.cos(a) * R, z = c.z + Math.sin(a) * R; if (!M.onRoad(x, z) && this.free(x, z, .4)) return { x, z }; } return null; }
  // marche des agents : vrai chemin calculé (grille de 50 cm) autour des voitures et des obstacles, attend qu'une voiture passe
  walk(p, dt) {
    if (!p.agent || p.state === 'down') return; p.tgt = { x: p.x, z: p.z, r: 9 }; const B = p.but; if (!B) { if (p.face) this.look(p, p.face.x - p.x, p.face.z - p.z, dt); return; }
    const D = Math.hypot(B.x - p.x, B.z - p.z); p.la = D < (B.r || .5); if (p.la) { p._c = null; if (p.face) this.look(p, p.face.x - p.x, p.face.z - p.z, dt); return; }
    let c = p._c; if (!c || c.t < this.tr.t || Math.hypot(c.bx - B.x, c.bz - B.z) > 1) c = p._c = { t: this.tr.t + 1.6, bx: B.x, bz: B.z, P: this.path(p, B) || [B], i: 0 };
    let g = c.P[c.i]; while (g && c.i < c.P.length - 1 && Math.hypot(g.x - p.x, g.z - p.z) < .3) g = c.P[++c.i]; const dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz) || 1, v = Math.min(B.run ? 3 : 1.6, .5 + D), n = Math.min(v * dt, d), x = p.x + dx / d * n, z = p.z + dz / d * n;
    for (const o of this.tr.cars) if (Math.abs(o.x - x) < 22 && Math.abs(o.z - z) < 22) { const w = o.skid ? o.speed : o.v + (o.back > 0 ? 1 : 0); if (w > .15 && M.inBox(x, z, { x: o.x + o.ux * w * .8, z: o.z + o.uz * w * .8, ux: o.ux, uz: o.uz, hx: o.hx, hz: o.hz + w * .8 }, .5) && !M.inBox(p.x, p.z, o, .45) || M.inBox(x, z, o, .05) && !M.inBox(p.x, p.z, o, .05)) return; } const q = this.tr.player; if (q && !p.isPlayer && M.inBox(x, z, q, .2) && !M.inBox(p.x, p.z, q, .2)) return;
    p.x = x; p.z = z; p.vx = dx / d * v; p.vz = dz / d * v; p.speed = v; p.road = M.onRoad(x, z); p.anim = v > 2.2 ? 2 : 1; p.phase = (p.phase || 0) + n; this.look(p, dx, dz, dt);
  }
  look(p, x, z, dt) { let a = Math.atan2(x, z) - p.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); p.yaw += Math.max(-7 * dt, Math.min(7 * dt, a)); }
  path(a, b) {
    const S = .5, N = 64, ox = (a.x + b.x) / 2 - N * S / 2, oz = (a.z + b.z) / 2 - N * S / 2, C = v => Math.max(0, Math.min(N - 1, Math.round(v / S))), s0 = C(a.x - ox) + C(a.z - oz) * N, g0 = C(b.x - ox) + C(b.z - oz) * N, G = new Float32Array(N * N).fill(1e9), P = new Int16Array(N * N).fill(-1), F = new Int8Array(N * N), O = [[0, s0]]; G[s0] = 0; const R = Math.max(.7, b.r || .5), gx = g0 % N, gz = g0 / N | 0, ok = i => F[i] || (F[i] = this.free(ox + i % N * S, oz + (i / N | 0) * S, .32) ? 1 : -1); let e = -1, bh = 1e9, bi = s0;
    for (let k = 0; O.length && k < 2600; k++) {
      let m = 0; for (let i = 1; i < O.length; i++) if (O[i][0] < O[m][0]) m = i; const i = O[m][1]; O[m] = O[O.length - 1]; O.pop(); const x = i % N, z = i / N | 0, h = Math.hypot(x - gx, z - gz); if (h < bh) { bh = h; bi = i; } if (h * S <= R * .8) { e = i; break; }
      for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) { const X = x + u, Z = z + v, j = X + Z * N; if (!u && !v || X < 0 || Z < 0 || X >= N || Z >= N || ok(j) !== 1) continue; const g = G[i] + (u && v ? 1.42 : 1); if (g < G[j]) { G[j] = g; P[j] = i; O.push([g + Math.hypot(X - gx, Z - gz), j]); } }
    }
    if (e < 0) e = bi; const L = []; for (let i = e; i >= 0 && i !== s0; i = P[i]) L.push({ x: ox + i % N * S, z: oz + (i / N | 0) * S }); return L.length ? L.reverse() : null;
  }
  dress(p, kind) { p._w = [p.m, p.top, p.bot]; if (kind === 'police') { p.m = 0; p.top = .12; p.bot = .2; } else if (kind === 'amb') { p.m = 0; p.top = .78; p.bot = .55; } else { p.m = 3; p.top = .45; p.bot = .4; } p.svc = kind; }
  undress(p) { if (p._w) { [p.m, p.top, p.bot] = p._w; p._w = null; } p.svc = null; }

  // ---------- véhicules de secours ----------
  call(I, kind) {
    const T = this.tr, p = this.eye(), k = Math.max(0, this.K[kind]); let c = null; const site = { x: I.x, z: I.z }, E = M.nearestEdge(I.x, I.z).e, D = M.distTo(E); let far = I.again ? 110 : 190; // longueur du trajet, pas à vol d'oiseau
    for (let g = 0; g < 500 && !c; g++) { if (g % 50 === 49) far += 40; if (!T.spawn(T.cars.length, k, p)) continue; const q = T.cars[T.cars.length - 1], d = dist(q, site), way = this.way(q, E, D); if (d < 70 || way > far || q.seg.e === E) { T.removeLast(q); continue; } c = q; }
    if (!c) return; this.stats.appels[kind]++;
    if (kind === 'tow') { c.sp = { ...c.sp, length: 6.9, width: Math.max(1.9, c.sp.width), wb: 4.1 }; c.hz = 3.45; c.wb = 4.1; c.oh = 1.4; c.hx = c.sp.width / 2; c.r = Math.hypot(c.hx, c.hz); T.place(c, true); }
    c.svc = kind; c.wild = false; c.siren = kind !== 'tow'; c.mood = .5; c.calm = 1; c.col = kind === 'police' ? .0319 : 0; T.setGoal(c, site); I.units.push({ kind, c, st: 'route', t: 0, ag: null, still: 0 });
  }
  way(q, E, D) { // vrai trajet : le même choix qu'au volant, carrefour après carrefour (pas de demi-tour)
    let l = q.seg, w = l.len - q.s; for (let i = 0; i < 9; i++) { let b = null, m = 1e9; for (const k of l.conns) { const d = k.to.e === E ? 0 : k.to.e.L + (D.get(k.to.to) ?? 1e6); if (d < m) { m = d; b = k; } } if (!b) return 1e6; if (b.to.e === E) return w; l = b.to; w += l.len + 14; } return 1e6;
  }
  aim(I, u) { // la dépanneuse dépasse l'épave pour présenter son plateau
    const c = u.c, l = c.seg; if (u.kind !== 'tow' || l.kind !== 'lane' || l.e !== c.goal?.e || u.aimed === l) return; u.aimed = l; const w = I.c, s = M.edgeToLane(l, M.edgeLocal(l.e, I.x, I.z).s), ext = w.hz + c.hz + 5.2, a = s + ext; u.past = a + c.hz < l.stop - 1; c.goal.s = M.laneToEdge(l, u.past ? a : Math.max(6, s - ext)); 
  }
  unit(I, u, dt) {
    const c = u.c, T = this.tr; u.t += dt; if (u.st === 'fin') return; if (!T.cars.includes(c)) { if (u.ag) { this.undress(u.ag); this.rel(u.ag, true); u.ag = null; } u.st = 'fin'; return; }
    const site = { x: I.x, z: I.z }, d = dist(c, site);
    if (u.st === 'route') {
      if (u.t > (u.kind === 'tow' ? 105 : 85) || u.kind === 'tow' && u.t > 60 && d > 150) { if (d < 45) return this.arrive(I, u); return this.away(u); } this.aim(I, u); u.still = c.v < .4 ? u.still + dt : 0;
      const stop = u.kind === 'tow' && u.past ? null : 9 + c.hz - 2; c.vcap = stop && d < 45 ? Math.max(1.6, Math.sqrt(2 * 2 * Math.max(0, d - stop - 1))) : undefined; if (u.kind === 'tow' && d < 40 && c.vcap === undefined) c.vcap = 6;
      const conn = c.seg.kind === 'conn'; if (stop) { if (d < stop && (!conn || u.still > .5) || d < 32 && u.still > (conn || c.seg.stop - c.s < 9 ? 4 : 1.2)) this.arrive(I, u); }
      else { const g = c.goal && c.seg.e === c.goal.e ? M.edgeToLane(c.seg, c.goal.s) - c.s + c.wb / 2 : 99; if (c.v < .4 && Math.abs(g) < 2 || g < -2 || d < 30 && u.still > 14) this.arrive(I, u); }
      return;
    }
    if (u.st === 'sort') { // l'agent descend
      if (u.t < 1.2 || c.v > .1) return; u.ag = this.out(c, 1) || this.out(c, -1); if (!u.ag) { if (u.t > 6) this.go(u, 'travail'); return; } this.dress(u.ag, u.kind); this.go(u, 'travail'); u.n = 0; u.near = 0; return;
    }
    if (u.st === 'travail') {
      const w = I.c, a = u.ag, pl = this.eye(), who = u.kind === 'police' && I.kind === 'joueur' && pl && dist(pl, site) < 35 ? pl : I.drv && u.kind !== 'tow' ? I.drv : w;
      if (a) { if (a.state === 'down') u.near += dt; if ((u.n -= dt) <= 0) { u.n = .5; a.but = this.reach(a, who, c, u.kind); a.face = { x: who.x, z: who.z }; } if (a.la || dist(a, who) < 2.4) { u.near += dt; if (!u.said && u.near > .4) { u.said = 1; this.say(u.kind === 'police' && I.kind === 'joueur' ? 'joueur' : u.kind === 'amb' ? 'medic' : u.kind, a); } } } else u.near += dt;
      if (u.kind === 'tow') return this.load(I, u, dt);
      if (u.near > (u.kind === 'amb' ? 9 : 10) || u.t > 32) {
        if (u.kind === 'amb') { if (!I.drv && I.kind === 'pnj' && !I.took) { I.drv = this.out(w, 1) || this.out(w, -1); if (I.drv) w.empty = true; I.took = 1; } u.pat = I.drv; }
        this.go(u, 'rentre'); u.n = 0;
      } return;
    }
    if (u.st === 'rentre') { // retour au véhicule (le blessé monte dans l'ambulance)
      const q = this.door(c, u.sd ??= u.ag ? this.side(c, u.ag) : 1); if (u.ag) { u.ag.face = null; if ((u.n -= dt) <= 0) { u.n = .5; u.ag.but = { ...q, r: .7 }; if (u.pat) { u.pat.face = null; u.pat.but = { ...this.back(c), r: .7 }; } } }
      const ok = p => !p || dist(p, p.but || p) < 1 || p.state === 'down' && u.t > 8; if (!(ok(u.ag) && ok(u.pat)) && u.t < 26) return;
      if (u.pat) { this.rel(u.pat, true); if (I.drv === u.pat) I.drv = null; u.pat = null; I.c.empty = true; } this.stow(u);
      // la police reste protéger la scène tant que l'épave est là
      this.go(u, 'garde');
    }
    if (u.st === 'garde') { if (u.kind === 'police' && I.tow && !I.loaded && I.units.some(o => o.kind === 'tow' && o.st === 'route' && dist(o.c, site) > 60) && u.t < 40) return; this.away(u); }
  }
  side(c, p) { return -(p.x - c.x) * c.uz + (p.z - c.z) * c.ux < 0 ? 1 : -1; }
  back(c) { return { x: c.x - c.ux * (c.hz + .7), z: c.z - c.uz * (c.hz + .7) }; }
  reach(a, w, c, kind) { // où se placer près de la personne ou de la voiture
    if (w.sp === undefined && w.hz === undefined) return { x: w.x, z: w.z, r: 1.4 }; const A = w.hx + .6; let b = null, m = 1e9; for (const [f, s] of [[.4, 1], [.4, -1], [w.hz + .7, 0], [-w.hz - .7, 0]]) { const x = w.x + w.ux * f - w.uz * A * s, z = w.z + w.uz * f + w.ux * A * s; if (!this.free(x, z, .25)) continue; const d = Math.hypot(x - a.x, z - a.z); if (d < m) { m = d; b = { x, z, r: .5 }; } } return b || { x: w.x, z: w.z, r: 3 };
  }
  arrive(I, u) { const c = u.c; for (const l of [c.seg, c.seg.to]) if (l?.kind === 'lane') for (const z of l.e.zones) if (z.users.delete(c) && !z.users.size) z.dir = null; c.hold = true; c.vcap = undefined; c.goal = null; this.stats.arrives[u.kind]++; I.first ??= I.life; this.go(u, 'sort'); }
  stow(u) { if (u.ag) { this.undress(u.ag); this.rel(u.ag, true); u.ag = null; } }
  away(u) { this.stow(u); u.st = 'fin'; const c = u.c; c.hold = false; c.siren = false; c.vcap = undefined; c.goal = null; c.dazed = 0; c.hazard = false; c.stillT = 0; c.leaveT = 0; if (c.seg.kind === 'lane' && !c.res) { c.next = null; this.tr.choose(c); } this.gone.push(c); }
  leaving(dt) { // repartis : disparaissent hors de vue
    if (!this.gone.length) return; const p = this.eye(); this.gone = this.gone.filter(c => { if (!this.tr.cars.includes(c)) return false; c.leaveT += dt; if (c.leaveT > 6 && (!p || dist(p, c) > 125) || c.leaveT > 150 && dist(p, c) > 60) { this.tr.removeLast(c); return false; } return true; });
  }

  // ---------- chargement de l'épave sur le plateau ----------
  load(I, u, dt) {
    const T = this.tr, c = u.c, w = I.c; if (I.loaded) { if ((u.z = (u.z || 0) + dt) > 2.5) { this.go(u, 'rentre'); u.n = 0; } return; }
    if (!T.cars.includes(w) || !w.wreck) { this.go(u, 'rentre'); u.n = 0; return; }
    if (I.kind === 'joueur' && !I.clear) { if (!w.empty || u.t > 25) I.clear = 1; else return; } if (I.units.some(o => o.kind === 'amb' && /sort|travail/.test(o.st)) && u.t < 40) return;
    if (u.near < 3 && u.t < 14) return; // l'agent accroche le câble
    if (!u.way) { const B = f => ({ x: c.x - c.ux * f, z: c.z - c.uz * f }), rear = B(c.hz + w.hz + .5), P = []; const cross = (a, b) => { for (let i = 1; i < 20; i++) { const x = a.x + (b.x - a.x) * i / 20, z = a.z + (b.z - a.z) * i / 20; if (M.inBox(x, z, c, w.hx + .15)) return true; } return false; }; if (cross(w, rear)) { const s = this.side(c, w), o = c.hx + w.hx + .5, f = c.hz + w.hz; P.push({ x: c.x + c.uz * o * s - c.ux * f, z: c.z - c.ux * o * s - c.uz * f }); } P.push(rear, B(1.12)); u.way = P; u.i = 0; u.rev = w.ux * c.ux + w.uz * c.uz < 0; w.push = null; u.bl = 0; }
    const g = u.way[u.i], last = u.i === u.way.length - 1, dx = g.x - w.x, dz = g.z - w.z, d = Math.hypot(dx, dz), v = 1.15 * dt, n = Math.min(1, v / Math.max(d, .001)), x = w.x + dx * n, z = w.z + dz * n;
    // ne passe sur personne : attend que la voie soit libre
    const bx = { ...w, x, z, hx: w.hx + .1, hz: w.hz + .2 }; let no = false; for (const o of T.cars) if (o !== w && o !== c && Math.abs(o.x - x) < 7 && Math.abs(o.z - z) < 7 && M.boxHit(bx, o) && dist(o, { x, z }) < dist(o, w)) { no = true; o.askB = { t: T.t, d: 3 }; } for (const p of T.peds || []) if (Math.abs(p.x - x) < 5 && Math.abs(p.z - z) < 5 && M.inBox(p.x, p.z, bx, .35) && !M.inBox(p.x, p.z, w, .1)) { no = true; if (p.agent && p.but && u.bl > 1) { const e = this.verge(w, 4); if (e) p.but = { ...e, r: .5 }; } } const pl = T.player; if (pl && M.boxHit(bx, pl)) no = true;
    if (no) { u.bl += dt; return; } u.bl = 0; w.x = x; w.z = z;
    const s = u.rev ? -1 : 1, cr = (w.ux * c.uz - w.uz * c.ux) * s, dt2 = w.ux * c.ux * s + w.uz * c.uz * s, a = Math.atan2(cr, dt2), k = last || d < 3 ? 1.4 : .5, t = Math.max(-k * dt, Math.min(k * dt, a)), C = Math.cos(t), S = Math.sin(t), ux = w.ux, uz = w.uz; w.ux = w.dx = ux * C - uz * S; w.uz = w.dz = uz * C + ux * S;
    const f = -((w.x - c.x) * c.ux + (w.z - c.z) * c.uz), up = Math.max(0, Math.min(1, (c.hz + w.hz * .8 - f) / (w.hz + .6))); w.lift = last ? up : 0; w.tilt = last ? Math.sin(up * Math.PI) * .2 * s : 0;
    if (d < .06 || u.i < u.way.length - 1 && d < .3) { if (last) { c.load = { k: w.k, col: w.col, id: w.id, wreck: w.wreck, rev: u.rev, off: 1.12, src: w }; I.loaded = true; this.stats.remorques++; w.lift = 0; T.removeLast(w); this.debt++; if (I.drv) { this.say('pied', I.drv); this.rel(I.drv); I.drv = null; } } else u.i++; }
  }
}
