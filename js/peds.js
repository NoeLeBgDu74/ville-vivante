// PIÉTONS : réseau de trottoirs + passages, contournement du mobilier et des autres, traversée prudente, esquive de ta voiture.
import * as M from './map.js';
import * as Day from './routine.js';
const tmp = [], ANG = [0, .3, -.3, .6, -.6, .95, -.95, 1.35, -1.35, 1.9, -1.9];
export class Peds {
  constructor(count, traffic, models = 5, seed = 11) {
    this.R = M.rng(seed); this.tr = traffic; this.list = []; traffic.peds = this.list; this.hash = new Map(); this.hour = 15; this.out = count; this.done = 0; // hour : heure de la journée, réglée par le jeu
    const W = M.wlinks.filter(l => l.kind === 'walk' && l.e);
    for (let i = 0; i < count; i++) {
      const p = { id: i, kind: 'ped', m: i % models, vx: 0, vz: 0, r: .27, mood: this.R(), top: this.R(), bot: this.R(), base: 1.05 + this.R() * .55, h: .93 + this.R() * .13, state: 'walk', t: 0, phase: this.R() * 9, road: false, wait: 0, stuck: 0, anim: 0, yaw: 0, side: this.R() * 2 - 1, flips: 0, chatC: 0, chatT: 0, standT: 0, via: null, tgt: null, face: null, agent: false };
      let k = 0; do { const l = W[Math.floor(this.R() * W.length)], f = this.R(); p.link = l; p.to = this.R() < .5 ? l.b : l.a; p.x = l.a.x + (l.b.x - l.a.x) * f; p.z = l.a.z + (l.b.z - l.a.z) * f; } while (k++ < 40 && this.blocked(p.x, p.z, p, .4));
      p.yaw = Math.atan2(p.to.x - p.x, p.to.z - p.z); Day.init(p, this.R); Day.aim(p); this.list.push(p);
    }
  }
  blocked(x, z, me, m) { for (const o of M.near(x, z, 1.2, tmp)) if (o.round ? (o.x - x) ** 2 + (o.z - z) ** 2 < (o.round + m) ** 2 : M.inBox(x, z, o, m)) return o; for (const p of this.list) if (p !== me && (p.x - x) ** 2 + (p.z - z) ** 2 < .35) return p; return null; }
  bucket(x, z) { return Math.floor(x / 4) * 5003 + Math.floor(z / 4); }
  around(x, z, out) { out.length = 0; const i = Math.floor(x / 4), j = Math.floor(z / 4); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = this.hash.get((i + a) * 5003 + j + b); if (c) for (const p of c) out.push(p); } return out; }
  step(dt) { { const q = this.tr.player; if (q && dt > 0) { const w = ((this.pux ?? q.ux) * q.uz - (this.puz ?? q.uz) * q.ux) / dt; this.pux = q.ux; this.puz = q.uz; this.kap = (this.kap || 0) * .7 + .3 * (q.speed > 1.5 ? w / q.speed : 0); } else this.kap = 0; } // courbure de ta trajectoire
   
    this.hash.clear(); for (const p of this.list) { const k = this.bucket(p.x, p.z); let c = this.hash.get(k); if (!c) this.hash.set(k, c = []); c.push(p); }
    let n = 0, o = 0; for (const p of this.list) if (!p.isPlayer) { n++; if (p.state !== 'in') o++; } this.room = Day.outside(this.hour) * n - o; // place dehors
    if (this.h0 !== this.hour) { // l'heure change : loin des yeux, une partie de la ville rentre ou ressort
      this.h0 = this.hour; const pl = this.tr.player; for (const p of this.list) if (p.isPlayer || p.agent || p.focus) continue; else if (p.state === 'in') p.inT = Math.min(p.inT, 1 + this.R() * 40); else if (this.room < 0 && p.state === 'walk' && !p.road && (!pl || Math.hypot(p.x - pl.x, p.z - pl.z) > 70)) { this.quit(p); p.said = null; p.dest = p.home; p.act = 'home'; p.look = null; p.doing = 'est à la maison'; this.enter(p, 15 + this.R() * 90); this.done--; this.room++; } }
    for (const p of this.list) this.one(p, dt);
  }
  // peut-on traverser maintenant ? regarde chaque voiture qui approche
  safe(c, p) {
    const n = c.n, L = 11, need = L / (p.base * 1.15) + .6, T = this.tr;
    if (n.light) { const s = M.lightState(n, c.arm.axis, T.t); if (s.c !== 'r' || s.left < need - 1.5) return false; }
    const chk = (x, z, vx, vz, r) => { const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz); if (d < 3.4 + r) return true; const v = Math.hypot(vx, vz); if (v < .35) return false; const ap = (vx * dx + vz * dz) / d; if (ap < .6 * v) return false; const t = (d - r - 2) / Math.max(ap, .1); return t < need && !(v < 2.2 && d > 7) && d < 60; };
    for (const q of T.cars) {
      if (Math.abs(q.x - c.x) > 60 || Math.abs(q.z - c.z) > 60) continue;
      if (q.res && (q.res.n === n) && (q.res.from.e === c.e && q.seg.kind === 'lane' || q.res.to.e === c.e)) return false;  // il a déjà engagé sa manœuvre sur ce passage
      if (q.pastRes && q.pastRes.n === n && q.pastRes.to.e === c.e) return false;
      if (q.yield === c || (q.seg.kind === 'lane' && q.seg.e === c.e && q.seg.to === n && !q.res)) { const ds = q.seg.stop - q.s - q.oh; if (q.v * q.v / 5 < ds + .4) continue; }
      if (chk(q.x, q.z, q.ux * q.v, q.uz * q.v, q.hz)) return false;
    }
    const pl = T.player; if (pl && chk(pl.x, pl.z, pl.vx, pl.vz, pl.hz + .5)) return false; return true;
  }
  nextLink(p) {
    if (p.dest && !p.lost) return Day.nextLink(p) || p.to.links[0]; p.lost = false;
    const o = p.to.links.filter(l => l !== p.link); let b = o[0], m = -1; for (const l of o) { const w = this.R() * (l.kind === 'cross' ? .8 : 1); if (w > m) { m = w; b = l; } } return b;
  }
  // ---------- emprunt d'un habitant lointain (conducteur qui descend, etc.) ----------
  quit(p) { for (const c of M.crossings) { c.users.delete(p); c.waiting.delete(p); } p.road = false; p.via = p.face = null; p.chatT = 0; p.standT = 0; p.wait = 0; p.stuck = 0; p.nl = null; p.flee = 0; }
  borrow(x, z) {
    const pl = this.tr.player; let b = null, m = -1; for (const p of this.list) { if (p.agent || p.isPlayer || p.road || p.focus || !/walk|wait|in/.test(p.state)) continue; const d = pl ? Math.hypot(p.x - pl.x, p.z - pl.z) : 200; if (d <= 120) continue; const v = p.state === 'in' ? .5 : 1 + this.R(); if (v > m) { m = v; b = p; } }
    if (!b) return null; this.quit(b); Object.assign(b, { x, z, ox: undefined, oz: undefined, vx: 0, vz: 0, gy: undefined, fear: 0, anim: 0, state: 'walk', agent: true, tgt: null, atTgt: false }); return b;
  }
  release(p, far) {
    p.agent = false; p.tgt = null; p.atTgt = false; this.quit(p); if (p.state !== 'down') p.state = 'walk';
    if (far) { const pl = this.tr.player, W = Day.PLACES.walk; for (let i = 0; i < 60; i++) { const l = W[Math.floor(this.R() * W.length)].l, t = l.len * (.15 + .7 * this.R()), x = l.a.x + l.ux * t, z = l.a.z + l.uz * t; if (pl && Math.hypot(x - pl.x, z - pl.z) < 120 || this.blocked(x, z, p, .4)) continue; Object.assign(p, { x, z, ox: undefined, oz: undefined, vx: 0, vz: 0, gy: undefined, state: 'walk', link: l }); break; } }
    this.reattach(p);
  }
  // entre dans un bâtiment / en ressort
  enter(p, t) { p.state = 'in'; p.inT = t; p.back = p.dest; p.x = 9000 + p.id * 9; p.z = 9000; p.vx = p.vz = 0; p.anim = 0; p.via = null; p.road = false; this.done++; }
  inside(p, dt) {
    if ((p.inT -= dt) > 0) return; const d = p.back, pl = this.tr.player; if (this.room <= 0 || this.blocked(d.x, d.z, p, .1) || pl && M.inBox(d.x, d.z, pl, .8)) { p.inT = 2 + this.R() * 6; return; } this.room--;
    const l = d.l; Object.assign(p, { x: d.x, z: d.z, ox: undefined, oz: undefined, gy: undefined, state: 'walk', link: l, nl: null, fear: 0, stuck: 0 }); p.yaw = Math.atan2(l.a.x + l.ux * d.t - d.x, l.a.z + l.uz * d.t - d.z); this.leave(p, d);
  }
  leave(p, d) { p.here = d; Day.plan(p, this.R, this.hour); p.link = d.l; Day.aim(p); p.standT = 0; p.face = null; p.via = { x: d.l.a.x + d.l.ux * d.t, z: d.l.a.z + d.l.uz * d.t, k: 'out', t: 6 }; }
  // arrivé à hauteur de sa destination, ou à un point précis (porte, vitrine, banc)
  arrive(p) { const d = p.dest; if (d.kind === 'walk') { this.done++; p.here = d; Day.plan(p, this.R, this.hour); Day.aim(p); return; } p.via = p.look ? { x: p.look[0], z: p.look[1], k: 'stand', t: 8 } : { x: d.x, z: d.z, k: d.kind === 'park' ? 'stand' : 'door', t: 9 }; }
  atVia(p, ok) {
    const k = p.via.k, d = p.dest; p.via = null; p.stuck = 0; if (k === 'out') { Day.aim(p); return; }
    if (!ok && Math.hypot(p.x - d.x, p.z - d.z) > 3) { p.link = d.l; this.leave(p, d); return; }
    const [t, txt, inn] = Day.stay(p, this.R, this.hour); p.doing = txt; if (inn) this.enter(p, t); else { this.done++; p.standT = t; p.face = p.look ? { x: p.x - d.b.nx, z: p.z - d.b.nz } : null; }
  }
  still(p, dt) { p.vx = p.vz = 0; p.speed = 0; p.anim = 0; if (p.face) this.turn(p, Math.atan2(p.face.x - p.x, p.face.z - p.z), dt); }
  // deux habitants qui se croisent s'arrêtent parfois bavarder
  chat(p, nb) {
    if (p.chatC > 0 || p.link.kind === 'cross' || !p.link.e) return; for (const q of nb) {
      if (q === p || q.isPlayer || q.agent || q.chatC > 0 || q.chatT > 0 || q.state !== 'walk' || q.via || q.standT > 0 || q.link !== p.link || q.to === p.to || q.road) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d > 1.7 || d < .7) continue; p.chatC = q.chatC = 25; if (this.R() > .16) return;
      const s = Math.min(Math.hypot(p.x - p.to.x, p.z - p.to.z), Math.hypot(q.x - q.to.x, q.z - q.to.z)); if (s < 5) return; const T = 6 + this.R() * 9; for (const [a, b] of [[p, q], [q, p]]) { a.chatT = T; a.chatC = T + 70; a.face = b; a.said = a.doing; a.doing = 'bavarde avec ' + b.name; } this.chats = (this.chats || 0) + 1; return; }
  }
  endChat(p) { p.chatT = 0; p.face = null; if (p.said) p.doing = p.said; p.said = null; }
  // contourne une voiture : passe par le coin le plus court si elle coupe la ligne droite
  corner(p, T, B) {
    let gx = T.x, gz = T.z, hit = null, hd = 1e9; const cut = (o, x0, z0, x1, z1, m) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / .35); for (let i = 1; i < n; i++) if (M.inBox(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, o, m)) return i / n; return 0; };
    for (const o of B) { if (M.inBox(T.x, T.z, o, .3)) continue; const c = cut(o, p.x, p.z, T.x, T.z, .3); if (c && c < hd) { hd = c; hit = o; } } if (!hit) return [gx, gz];
    let m = 1e9; for (const a of [1, -1]) for (const b of [1, -1]) { const f = a * (hit.hz + .62), s = b * (hit.hx + .62), x = hit.x + hit.ux * f - hit.uz * s, z = hit.z + hit.uz * f + hit.ux * s, near = Math.hypot(x - p.x, z - p.z); if (near < .3) continue; const v = near + Math.hypot(T.x - x, T.z - z) + (cut(hit, p.x, p.z, x, z, .2) ? 9 : 0) + (cut(hit, x, z, T.x, T.z, .2) ? 3.5 : 0); if (v < m) { m = v; gx = x; gz = z; } } return [gx, gz];
  }
  one(p, dt) {
    if (p.isPlayer) return; if (p.state === 'in') return this.inside(p, dt); if (p.chatC > 0) p.chatC -= dt;
    p.t += dt; const pl = this.tr.player; if (p.state === 'taxi') { p.anim = 0; return; }
    if (p.state === 'down') { p.vx *= Math.exp(-3 * dt); p.vz *= Math.exp(-3 * dt); this.moveBy(p, p.vx * dt, p.vz * dt, true); p.anim = 3; if (p.t > 4.5) { p.state = 'walk'; p.fear = 4; p.t = 0; } return; }
    // --- danger : ta voiture arrive-t-elle sur moi ? ---
    p.fear = Math.max(0, (p.fear || 0) - dt); let ex = 0, ez = 0;
    if (pl && pl.speed > 1.6) {
      const dx = p.x - pl.x, dz = p.z - pl.z, d2 = dx * dx + dz * dz;
      if (d2 < 32 * 32) { const v = pl.speed, vx = pl.vx / v, vz = pl.vz / v, f = dx * vx + dz * vz, la = -dx * vz + dz * vx, T = (f - pl.hz) / v, bend = Math.max(-5, Math.min(5, .5 * this.kap * f * Math.abs(f))), off = la - (f > 0 ? bend : 0), lim = pl.hx + (p.road ? .55 : .32), brakes = pl.brk > .4 && v * v / 13 < f - pl.hz - .8; if (f > -1 && T < (p.road ? 1.7 : 1.35) && !brakes && Math.abs(off) < lim) { const s = off >= 0 ? 1 : -1; let sd = s; if (Math.abs(off) < .5 && this.blocked(p.x - vz * 1.2 * s, p.z + vx * 1.2 * s, p, .3)) sd = -s; ex = -vz * sd; ez = vx * sd; if (!p.fear) this.scared = (this.scared || 0) + 1; p.fear = Math.max(p.fear, .5); p.flee = 1; } }
    }
    const nb = this.around(p.x, p.z, this._a ||= []); let boxes = null;
    if (p.chatT > 0) { if (ex || ez || p.face.state !== 'walk' || p.agent || (p.chatT -= dt) <= 0) this.endChat(p); else return this.still(p, dt); }
    if (p.standT > 0 && !p.agent) { if (ex || ez) p.standT = Math.max(p.standT, .1); else if ((p.standT -= dt) <= 0) this.leave(p, p.dest); else return this.still(p, dt); }
    let gx, gz, sp = p.base * (p.road ? 1.25 : 1) * (this.rain ? 1.15 : 1);
    if (ex || ez) { gx = ex; gz = ez; sp = 4.6 + p.mood; }
    else if (p.agent) { // envoyé quelque part : marche ou court vers p.tgt
      const T = p.tgt; if (!T) return this.still(p, dt); const d = Math.hypot(T.x - p.x, T.z - p.z); p.road = M.onRoad(p.x, p.z); if (d < (T.r || .5)) { p.atTgt = true; return this.still(p, dt); } p.atTgt = false;
      boxes = this._bx ||= []; boxes.length = 0; for (const c of this.tr.cars) if (!c.self && Math.abs(c.x - p.x) < 14 && Math.abs(c.z - p.z) < 14) boxes.push(c); if (pl) boxes.push(pl);
      const [tx, tz] = this.corner(p, T, boxes), g = Math.hypot(tx - p.x, tz - p.z) || 1; gx = (tx - p.x) / g; gz = (tz - p.z) / g; sp = T.run ? 3.4 + p.mood * .6 : p.base * 1.2; sp = Math.min(sp, .7 + d * 2);
    }
    else if (p.via) { const v = p.via, dx = v.x - p.x, dz = v.z - p.z, d = Math.hypot(dx, dz); if (d < .4 || (v.t -= dt) < 0) return this.atVia(p, d < .4); gx = dx / d; gz = dz / d; }
    else {
      if (p.dest && Day.reached(p)) return this.arrive(p); this.chat(p, nb);
      const l = p.link, dir = p.to === l.b ? 1 : -1, ux = l.ux * dir, uz = l.uz * dir, rx = p.to.x - p.x, rz = p.to.z - p.z, rem = rx * ux + rz * uz, lat = -(p.x - p.to.x) * uz + (p.z - p.to.z) * ux;
      if (rem < .45 || Math.hypot(rx, rz) < .6) { // arrivé au bout du tronçon
        if (l.kind === 'cross' && l.c.users.delete(p)) p.road = false;
        if (!p.nl) p.nl = this.nextLink(p);
        if (p.nl.kind === 'cross') { const c = p.nl.c; c.waiting.add(p); p.wait += dt; p.state = 'wait'; if (p.wait > .5 + p.mood * .5 && this.safe(c, p)) { c.waiting.delete(p); c.users.add(p); p.road = true; p.state = 'walk'; p.wait = 0; this.go(p); } else { p.vx = p.vz = 0; p.anim = 0; const q = p.to === p.nl.a ? p.nl.b : p.nl.a; this.turn(p, Math.atan2(q.x - p.x, q.z - p.z), dt); if (p.wait > 25) { c.waiting.delete(p); p.wait = 0; p.lost = true; const o = p.to.links.filter(k => k.kind !== 'cross'); p.nl = o[Math.floor(this.R() * o.length)]; } return; } }
        else this.go(p); p.state = 'walk'; return;
      }
      const half = l.half || 1.2, wantLat = l.kind === 'cross' ? (dir > 0 ? .7 : -.7) + p.side * .5 : Math.max(-half, Math.min(half, .35 + p.side * half * .8)), fade = Math.min(1, rem / 3), k = 2.6;
      gx = ux * k - uz * (wantLat * fade - lat); gz = uz * k + ux * (wantLat * fade - lat); const g = Math.hypot(gx, gz); gx /= g; gz /= g;
      if (p.road && pl && p.fear) sp = 3;
    }
    // --- évitement : essaie plusieurs directions et garde la meilleure ---
    const ob = M.near(p.x, p.z, 3, this._b ||= []); if (boxes && Math.hypot(p.tgt.x - p.x, p.tgt.z - p.z) > 1) for (const c of boxes) ob.push(c); let bc = Infinity, bx = 0, bz = 0; const look = ex ? 1.5 : 2.1;
    for (const a of ANG) {
      const cs = Math.cos(a), sn = Math.sin(a), x = gx * cs - gz * sn, z = gx * sn + gz * cs; let c = Math.abs(a) * 1.1 + (a > 0 ? 0 : .06);
      for (let d = .35; d <= look; d += .35) {
        const px = p.x + x * d, pz = p.z + z * d;
        for (const o of ob) if (o.round ? (o.x - px) ** 2 + (o.z - pz) ** 2 < (o.round + .34) ** 2 : M.inBox(px, pz, o, .34)) { c += 7 * (1.15 - d / look); break; }
        for (const q of nb) if (q !== p) { const t = d / Math.max(sp, .5), qx = q.x + q.vx * t - px, qz = q.z + q.vz * t - pz, r = qx * qx + qz * qz; if (r < .4) c += 3.2 * (1.2 - d / look) * (1 - r / .4 * .5); }
        if (!ex && !p.road && d < 1.1 && M.onRoad(px, pz)) c += 5;
      }
      if (c < bc) { bc = c; bx = x; bz = z; } if (c < Math.abs(a) * 1.1 + .1) break; // voie libre : inutile de chercher plus
    }
    if (bc > 6.5 && !ex) sp *= .35; const k = 1 - Math.exp(-(ex ? 14 : 6) * dt); p.vx += (bx * sp - p.vx) * k; p.vz += (bz * sp - p.vz) * k;
    const mvx = p.x, mvz = p.z; this.moveBy(p, p.vx * dt, p.vz * dt, false, boxes); const mv = Math.hypot(p.x - mvx, p.z - mvz) / dt;
    if (mv < .12) { p.stuck += dt; if (p.stuck > 3.5 && !p.road && !p.agent) { p.lost = true; if (p.dest && ++p.flips > 2) { p.flips = 0; Day.plan(p, this.R, this.hour); } p.to = p.to === p.link.a ? p.link.b : p.link.a; p.nl = null; p.side = this.R() * 2 - 1; p.stuck = 0; } } else p.stuck = Math.max(0, p.stuck - dt);
    if (!p.agent && !p.road && !ex && p.flee && M.onRoad(p.x, p.z)) this.reattach(p);
    p.speed = mv; if (mv > .15) this.turn(p, Math.atan2(p.vx, p.vz), dt); p.phase += mv * dt; p.anim = mv > 2.6 ? 2 : mv > .15 ? 1 : 0;
    // choc réel : il tombe, puis se relève
    if (pl && pl.speed > 2.2 && M.inBox(p.x, p.z, pl, .22)) { p.state = 'down'; p.t = 0; p.vx = pl.vx * .75; p.vz = pl.vz * .75; this.hits = (this.hits || 0) + 1; for (const c of M.crossings) { c.users.delete(p); c.waiting.delete(p); } p.road = false; p.flee = 1; p.via = null; p.standT = 0; if (p.chatT > 0) this.endChat(p); p.fear = 5; this.onHit?.(p); }
  }
  reattach(p) { const e = M.nearestEdge(p.x, p.z); let b = null, bd = Infinity; for (const l of M.wlinks) if (l.kind === 'walk' && (!l.e || l.e === e.e)) { const t = Math.max(0, Math.min(l.len, (p.x - l.a.x) * l.ux + (p.z - l.a.z) * l.uz)), d = Math.hypot(p.x - l.a.x - l.ux * t, p.z - l.a.z - l.uz * t); if (d < bd) { bd = d; b = l; } } p.link = b; p.to = this.R() < .5 ? b.a : b.b; p.nl = null; p.flee = 0; p.via = null; Day.aim(p); }
  go(p) { p.link = p.nl; p.to = p.to === p.link.a ? p.link.b : p.link.a; p.nl = null; }
  turn(p, a, dt) { let d = a - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); p.yaw += d * Math.min(1, dt * 9); }
  moveBy(p, dx, dz, free, more) { // déplacement puis correction : jamais dans un mur, un poteau ou quelqu'un
    p.x += dx; p.z += dz;
    const near = M.near(p.x, p.z, 1.2, tmp); if (more) for (const c of more) if (Math.abs(c.x - p.x) < 5 && Math.abs(c.z - p.z) < 5) near.push(c);
    for (const o of near) {
      if (o.gone) continue; const ax = p.x - o.x, az = p.z - o.z;
      if (o.round) { const d = Math.hypot(ax, az) || 1, m = o.round + .24; if (d < m) { p.x = o.x + ax / d * m; p.z = o.z + az / d * m; } }
      else { const f = ax * o.ux + az * o.uz, s = -ax * o.uz + az * o.ux, pf = o.hz + .24 - Math.abs(f), ps = o.hx + .24 - Math.abs(s); if (pf > 0 && ps > 0) { if (pf < ps) { const g = f < 0 ? -pf : pf; p.x += o.ux * g; p.z += o.uz * g; } else { const g = s < 0 ? -ps : ps; p.x -= o.uz * g; p.z += o.ux * g; } } }
    }
    if (free) return;
    for (const q of this._a || []) if (q !== p && q.state !== 'down') { const ax = p.x - q.x, az = p.z - q.z, d = Math.hypot(ax, az); if (d < .46 && d > .001) { const k = (.46 - d) * .5; p.x += ax / d * k; p.z += az / d * k; if (!q.isPlayer) { q.x -= ax / d * k; q.z -= az / d * k; } } }
  }
}
