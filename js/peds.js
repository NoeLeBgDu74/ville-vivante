// PIÉTONS : réseau de trottoirs + passages, contournement du mobilier et des autres, traversée prudente, esquive de ta voiture.
import * as M from './map.js';
const tmp = [], ANG = [0, .3, -.3, .6, -.6, .95, -.95, 1.35, -1.35, 1.9, -1.9];
export class Peds {
  constructor(count, traffic, models = 5, seed = 11) {
    this.R = M.rng(seed); this.tr = traffic; this.list = []; traffic.peds = this.list; this.hash = new Map();
    const W = M.wlinks.filter(l => l.kind === 'walk' && l.e);
    for (let i = 0; i < count; i++) {
      const p = { id: i, kind: 'ped', m: i % models, vx: 0, vz: 0, r: .27, mood: this.R(), top: this.R(), bot: this.R(), base: 1.05 + this.R() * .55, h: .93 + this.R() * .13, state: 'walk', t: 0, phase: this.R() * 9, road: false, wait: 0, stuck: 0, anim: 0, yaw: 0, side: this.R() * 2 - 1 };
      let k = 0; do { const l = W[Math.floor(this.R() * W.length)], f = this.R(); p.link = l; p.to = this.R() < .5 ? l.b : l.a; p.x = l.a.x + (l.b.x - l.a.x) * f; p.z = l.a.z + (l.b.z - l.a.z) * f; } while (k++ < 40 && this.blocked(p.x, p.z, p, .4));
      p.yaw = Math.atan2(p.to.x - p.x, p.to.z - p.z); this.list.push(p);
    }
  }
  blocked(x, z, me, m) { for (const o of M.near(x, z, 1.2, tmp)) if (o.round ? (o.x - x) ** 2 + (o.z - z) ** 2 < (o.round + m) ** 2 : M.inBox(x, z, o, m)) return o; for (const p of this.list) if (p !== me && (p.x - x) ** 2 + (p.z - z) ** 2 < .35) return p; return null; }
  bucket(x, z) { return Math.floor(x / 4) * 5003 + Math.floor(z / 4); }
  around(x, z, out) { out.length = 0; const i = Math.floor(x / 4), j = Math.floor(z / 4); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = this.hash.get((i + a) * 5003 + j + b); if (c) for (const p of c) out.push(p); } return out; }
  step(dt) { { const q = this.tr.player; if (q && dt > 0) { const w = ((this.pux ?? q.ux) * q.uz - (this.puz ?? q.uz) * q.ux) / dt; this.pux = q.ux; this.puz = q.uz; this.kap = (this.kap || 0) * .7 + .3 * (q.speed > 1.5 ? w / q.speed : 0); } else this.kap = 0; } // courbure de ta trajectoire
   
    this.hash.clear(); for (const p of this.list) { const k = this.bucket(p.x, p.z); let c = this.hash.get(k); if (!c) this.hash.set(k, c = []); c.push(p); }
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
    const o = p.to.links.filter(l => l !== p.link); let b = o[0], m = -1; for (const l of o) { const w = this.R() * (l.kind === 'cross' ? .8 : 1); if (w > m) { m = w; b = l; } } return b;
  }
  one(p, dt) {
    p.t += dt; const pl = this.tr.player; if (p.state === 'taxi') { p.anim = 0; return; }
    if (p.state === 'down') { p.vx *= Math.exp(-3 * dt); p.vz *= Math.exp(-3 * dt); this.moveBy(p, p.vx * dt, p.vz * dt, true); p.anim = 3; if (p.t > 4.5) { p.state = 'walk'; p.fear = 4; p.t = 0; } return; }
    // --- danger : ta voiture arrive-t-elle sur moi ? ---
    p.fear = Math.max(0, (p.fear || 0) - dt); let ex = 0, ez = 0;
    if (pl && pl.speed > 1.6) {
      const dx = p.x - pl.x, dz = p.z - pl.z, d2 = dx * dx + dz * dz;
      if (d2 < 32 * 32) { const v = pl.speed, vx = pl.vx / v, vz = pl.vz / v, f = dx * vx + dz * vz, la = -dx * vz + dz * vx, T = (f - pl.hz) / v, bend = Math.max(-5, Math.min(5, .5 * this.kap * f * Math.abs(f))), off = la - (f > 0 ? bend : 0), lim = pl.hx + (p.road ? .55 : .32), brakes = pl.brk > .4 && v * v / 13 < f - pl.hz - .8; if (f > -1 && T < (p.road ? 1.7 : 1.35) && !brakes && Math.abs(off) < lim) { const s = off >= 0 ? 1 : -1; let sd = s; if (Math.abs(off) < .5 && this.blocked(p.x - vz * 1.2 * s, p.z + vx * 1.2 * s, p, .3)) sd = -s; ex = -vz * sd; ez = vx * sd; if (!p.fear) this.scared = (this.scared || 0) + 1; p.fear = Math.max(p.fear, .5); p.flee = 1; } }
    }
    let gx, gz, sp = p.base * (p.road ? 1.25 : 1) * (this.rain ? 1.15 : 1);
    if (ex || ez) { gx = ex; gz = ez; sp = 4.6 + p.mood; }
    else {
      const l = p.link, dir = p.to === l.b ? 1 : -1, ux = l.ux * dir, uz = l.uz * dir, rx = p.to.x - p.x, rz = p.to.z - p.z, rem = rx * ux + rz * uz, lat = -(p.x - p.to.x) * uz + (p.z - p.to.z) * ux;
      if (rem < .45 || Math.hypot(rx, rz) < .6) { // arrivé au bout du tronçon
        if (l.kind === 'cross' && l.c.users.delete(p)) p.road = false;
        if (!p.nl) p.nl = this.nextLink(p);
        if (p.nl.kind === 'cross') { const c = p.nl.c; c.waiting.add(p); p.wait += dt; p.state = 'wait'; if (p.wait > .5 + p.mood * .5 && this.safe(c, p)) { c.waiting.delete(p); c.users.add(p); p.road = true; p.state = 'walk'; p.wait = 0; this.go(p); } else { p.vx = p.vz = 0; p.anim = 0; const q = p.to === p.nl.a ? p.nl.b : p.nl.a; this.turn(p, Math.atan2(q.x - p.x, q.z - p.z), dt); if (p.wait > 25) { c.waiting.delete(p); p.wait = 0; const o = p.to.links.filter(k => k.kind !== 'cross'); p.nl = o[Math.floor(this.R() * o.length)]; } return; } }
        else this.go(p); p.state = 'walk'; return;
      }
      const half = l.half || 1.2, wantLat = l.kind === 'cross' ? (dir > 0 ? .7 : -.7) + p.side * .5 : Math.max(-half, Math.min(half, .35 + p.side * half * .8)), fade = Math.min(1, rem / 3), k = 2.6;
      gx = ux * k - uz * (wantLat * fade - lat); gz = uz * k + ux * (wantLat * fade - lat); const g = Math.hypot(gx, gz); gx /= g; gz /= g;
      if (p.road && pl && p.fear) sp = 3;
    }
    // --- évitement : essaie plusieurs directions et garde la meilleure ---
    const nb = this.around(p.x, p.z, this._a ||= []), ob = M.near(p.x, p.z, 3, this._b ||= []); let bc = Infinity, bx = 0, bz = 0; const look = ex ? 1.5 : 2.1;
    for (const a of ANG) {
      const cs = Math.cos(a), sn = Math.sin(a), x = gx * cs - gz * sn, z = gx * sn + gz * cs; let c = Math.abs(a) * 1.1 + (a > 0 ? 0 : .06);
      for (let d = .35; d <= look; d += .35) {
        const px = p.x + x * d, pz = p.z + z * d;
        for (const o of ob) if (o.round ? (o.x - px) ** 2 + (o.z - pz) ** 2 < (o.round + .34) ** 2 : M.inBox(px, pz, o, .34)) { c += 7 * (1.15 - d / look); break; }
        for (const q of nb) if (q !== p) { const t = d / Math.max(sp, .5), qx = q.x + q.vx * t - px, qz = q.z + q.vz * t - pz, r = qx * qx + qz * qz; if (r < .4) c += 3.2 * (1.2 - d / look) * (1 - r / .4 * .5); }
        if (!ex && !p.road && d < 1.1 && M.onRoad(px, pz)) c += 5;
      }
      if (c < bc) { bc = c; bx = x; bz = z; }
    }
    if (bc > 6.5 && !ex) sp *= .35; const k = 1 - Math.exp(-(ex ? 14 : 6) * dt); p.vx += (bx * sp - p.vx) * k; p.vz += (bz * sp - p.vz) * k;
    const mvx = p.x, mvz = p.z; this.moveBy(p, p.vx * dt, p.vz * dt); const mv = Math.hypot(p.x - mvx, p.z - mvz) / dt;
    if (mv < .12) { p.stuck += dt; if (p.stuck > 3.5 && !p.road) { p.to = p.to === p.link.a ? p.link.b : p.link.a; p.nl = null; p.side = this.R() * 2 - 1; p.stuck = 0; } } else p.stuck = Math.max(0, p.stuck - dt);
    if (!p.road && !ex && p.flee && M.onRoad(p.x, p.z)) this.reattach(p);
    p.speed = mv; if (mv > .15) this.turn(p, Math.atan2(p.vx, p.vz), dt); p.phase += mv * dt; p.anim = mv > 2.6 ? 2 : mv > .15 ? 1 : 0;
    // choc réel : il tombe, puis se relève
    if (pl && pl.speed > 2.2 && M.inBox(p.x, p.z, pl, .22)) { p.state = 'down'; p.t = 0; p.vx = pl.vx * .75; p.vz = pl.vz * .75; this.hits = (this.hits || 0) + 1; for (const c of M.crossings) { c.users.delete(p); c.waiting.delete(p); } p.road = false; p.flee = 1; p.fear = 5; this.onHit?.(p); }
  }
  reattach(p) { const e = M.nearestEdge(p.x, p.z); let b = null, bd = Infinity; for (const l of M.wlinks) if (l.kind === 'walk' && (!l.e || l.e === e.e)) { const t = Math.max(0, Math.min(l.len, (p.x - l.a.x) * l.ux + (p.z - l.a.z) * l.uz)), d = Math.hypot(p.x - l.a.x - l.ux * t, p.z - l.a.z - l.uz * t); if (d < bd) { bd = d; b = l; } } p.link = b; p.to = this.R() < .5 ? b.a : b.b; p.nl = null; p.flee = 0; }
  go(p) { p.link = p.nl; p.to = p.to === p.link.a ? p.link.b : p.link.a; p.nl = null; }
  turn(p, a, dt) { let d = a - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); p.yaw += d * Math.min(1, dt * 9); }
  moveBy(p, dx, dz, free) { // déplacement puis correction : jamais dans un mur, un poteau ou quelqu'un
    p.x += dx; p.z += dz;
    for (const o of M.near(p.x, p.z, 1.2, tmp)) {
      if (o.gone) continue; const ax = p.x - o.x, az = p.z - o.z;
      if (o.round) { const d = Math.hypot(ax, az) || 1, m = o.round + .24; if (d < m) { p.x = o.x + ax / d * m; p.z = o.z + az / d * m; } }
      else { const f = ax * o.ux + az * o.uz, s = -ax * o.uz + az * o.ux, pf = o.hz + .24 - Math.abs(f), ps = o.hx + .24 - Math.abs(s); if (pf > 0 && ps > 0) { if (pf < ps) { const g = f < 0 ? -pf : pf; p.x += o.ux * g; p.z += o.uz * g; } else { const g = s < 0 ? -ps : ps; p.x -= o.uz * g; p.z += o.ux * g; } } }
    }
    if (free) return;
    for (const q of this._a || []) if (q !== p && q.state !== 'down') { const ax = p.x - q.x, az = p.z - q.z, d = Math.hypot(ax, az); if (d < .46 && d > .001) { const k = (.46 - d) * .5; p.x += ax / d * k; p.z += az / d * k; q.x -= ax / d * k; q.z -= az / d * k; } }
  }
}
