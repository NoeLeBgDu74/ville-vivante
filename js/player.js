// Ta voiture : modèle dynamique (glisse des pneus, transferts de charge, boîte auto) + collisions
import * as M from './map.js';
const G = 9.81, GEAR = [0, 4.7, 3.0, 2.1, 1.6, 1.25, 1.0];
export const M4 = { m: 1625, wb: 2.86, hp: 510, mu: 1.08, WR: .34, FD: 3.2, hx: .94, hz: 2.38 };
export class Player {
  constructor() { Object.assign(this, { kind: 'player', x: 0, z: 0, y: 0, th: 0, ux: 1, uz: 0, vx: 0, vz: 0, vf: 0, vr: 0, r: 2.6, yr: 0, hx: .94, hz: 2.38, speed: 0, still: 0, steer: 0, gear: 1, rpm: 900, ax: 0, ay: 0, pitch: 0, roll: 0, rot: 0, slip: 0, thr: 0, brk: 0, rev: false, shiftT: 0, grip: 1, odo: 0, impacts: [] }); this.setCar(M4); }
  setCar(k) { const hp = k.hp; this.k = { FD: 3.2, ...k, a: k.wb / 2 - .01, b: k.wb / 2 + .01, Iz: k.m * 1.63 * (k.wb / 2.86) ** 2, P: 380000 * hp / 510, tq: 610 * (hp / 510) ** .95 }; this.hx = k.hx; this.hz = k.hz; this.r = Math.hypot(k.hx, k.hz) + .05; }
  put(x, z, ux, uz) { this.x = x; this.z = z; this.th = Math.atan2(uz, ux); this.vf = this.vr = this.yr = this.vx = this.vz = 0; this.sync(); this.y = M.groundY(x, z); }
  sync() { this.ux = Math.cos(this.th); this.uz = Math.sin(this.th); }
  step(dt, inp, cars) { for (let i = 0; i < 4; i++) this.sub(dt / 4, inp); this.collide(cars); this.speed = Math.hypot(this.vx, this.vz); this.still = this.speed < .35 ? this.still + dt : 0; this.odo += this.speed * dt; }
  sub(dt, inp) {
    const { m, wb, a, b, Iz, FD, WR, P, tq: TQ, mu: MU } = this.k;
    const v = Math.abs(this.vf), sMax = .6 / (1 + v * v / 260) + .035, tgt = inp.steer * sMax; this.steer += Math.max(-dt * 2.6, Math.min(dt * 2.6, tgt - this.steer));
    let thr = inp.up, brk = inp.down; if (this.vf < .6 && inp.down > .1 && !inp.up) this.rev = true; if (inp.up > .1 && this.vf > -.6) this.rev = false; if (this.rev) { thr = inp.down; brk = this.vf < -.6 ? inp.up : 0; if (inp.up > .1 && this.vf < -.6) thr = 0; }
    this.thr = thr; this.brk = brk; const soil = M.soilAt(this.x, this.z), mu = (soil === 1 ? MU : soil === 2 ? MU * .93 : MU * .57) * this.grip;
    // moteur + boîte
    const g = this.rev ? 4 : GEAR[this.gear], wr = v / WR * g * FD * 9.55; this.rpm += (Math.max(850 + thr * 900 * (v < 3 ? 1 : 0), wr) - this.rpm) * Math.min(1, dt * 14);
    this.shiftT -= dt; if (!this.rev && this.shiftT < 0) { const up = 3000 + 3900 * thr, dn = 1500 + 1700 * thr; if (this.rpm > up && this.gear < 6) { this.gear++; this.shiftT = .5; } else if (this.rpm < dn && this.gear > 1 && wr * GEAR[this.gear - 1] / g < up * .92) { this.gear--; this.shiftT = .35; } } if (this.rev) this.gear = 1;
    const tq = TQ * Math.min(1, .55 + this.rpm / 5200) * (this.rpm > 7000 ? 0 : 1), Fmax = tq * g * FD * .82 / WR * (this.shiftT > .38 ? .25 : 1); let Fx = thr * Math.min(Fmax, P / Math.max(v, 4)) * (this.rev ? -.55 : 1);
    if (this.rev && v > 9) Fx = 0; const Fzr = m * G * .5 + this.ax * m * .16, Fzf = m * G - Fzr; Fx = Math.max(-mu * Fzr * .93, Math.min(mu * Fzr * .93, Fx)); // antipatinage
    const hb = inp.hand ? 1 : 0; let Fb = brk * mu * m * G * .95 + hb * mu * Fzr * .55 + (thr < .05 ? 260 + v * 9 : 0); const drag = .42 * v * v + 160 + (soil === 0 ? 900 : 0);
    const sg = Math.sign(this.vf) || 0; Fx -= sg * drag; let ax = Fx / m; const db = Fb / m * dt; 
    // latéral
    let fyf = 0, fyr = 0; const lo = Math.min(1, Math.max(0, (v - 1.5) / 3));
    if (v > .5) { const af = Math.atan2(this.vr + a * this.yr, v) - this.steer * sg, ar = Math.atan2(this.vr - b * this.yr, v), T = (al, mm, F, B) => -mm * F * Math.sin(1.45 * Math.atan(B * al)); const usedR = Math.min(.97, Math.abs(thr * Math.min(Fmax, P / Math.max(v, 4))) / (mu * Fzr)); fyf = T(af, mu, Fzf, 9.5); fyr = T(ar, mu * (hb ? .42 : Math.sqrt(1 - usedR * usedR * .3)), Fzr, 11.5); this.slip = Math.max(Math.abs(ar) > .09 ? Math.min(1, (Math.abs(ar) - .09) * 5) : 0, brk > .9 && v > 6 ? .35 : 0, hb && v > 3 ? .7 : 0); } else this.slip = 0;
    const ayT = (fyf * Math.cos(this.steer) + fyr) / m; this.vf += (ax + this.vr * this.yr * lo) * dt; if (Math.abs(this.vf) <= db) this.vf = 0; else this.vf -= Math.sign(this.vf) * db;
    const dyn = this.vr + (ayT - this.vf * this.yr) * dt, dr = this.yr + (a * fyf * Math.cos(this.steer) - b * fyr) / Iz * dt, kr = this.vf * Math.tan(this.steer) / wb, kv = kr * b * .98; this.vr = dyn * lo + (this.vr + (kv - this.vr) * Math.min(1, dt * 18)) * (1 - lo); this.yr = dr * lo + (this.yr + (kr - this.yr) * Math.min(1, dt * 18)) * (1 - lo); if (lo > 0 && !hb) this.yr -= this.yr * .5 * dt;
    this.ax += (ax - (brk + hb * .5) * mu * G * .9 * sg * (v > .4 ? 1 : 0) - this.ax) * Math.min(1, dt * 9); this.ay += (this.vf * this.yr - this.ay) * Math.min(1, dt * 9);
    this.th += this.yr * dt; this.sync(); this.vx = this.ux * this.vf - this.uz * this.vr; this.vz = this.uz * this.vf + this.ux * this.vr; this.x += this.vx * dt; this.z += this.vz * dt; this.rot += this.vf * dt / WR;
    const L = M.LIM; if (Math.abs(this.x) > L.x) { this.x = Math.sign(this.x) * L.x; this.vf *= .9; } if (Math.abs(this.z) > L.z) { this.z = Math.sign(this.z) * L.z; this.vf *= .9; }
  }
  impulse(nx, nz, vn, e, h) { // rebond + rotation selon le point d'impact
    this.vx -= (1 + e) * vn * nx; this.vz -= (1 + e) * vn * nz; const tx = this.vx - (this.vx * nx + this.vz * nz) * nx, tz = this.vz - (this.vx * nx + this.vz * nz) * nz; this.vx -= tx * .12; this.vz -= tz * .12; this.vf = this.vx * this.ux + this.vz * this.uz; this.vr = -this.vx * this.uz + this.vz * this.ux; const s = -nx * this.uz + nz * this.ux, f = nx * this.ux + nz * this.uz; this.yr += Math.max(-1.6, Math.min(1.6, s * f * vn * -.12)); this.impacts.push({ v: -vn, ...h });
  }
  collide(cars) {
    for (const o of M.near(this.x, this.z, 3.2, this._n ||= [])) { if (o.gone) continue; const h = M.boxHit(this, o); if (!h) continue; if (o.prop && this.speed > 2.5 && this.onProp) { this.onProp(o); this.vx *= .93; this.vz *= .93; this.vf *= .93; continue; } this.x += h.nx * h.d; this.z += h.nz * h.d; const vn = this.vx * h.nx + this.vz * h.nz; if (vn < 0) this.impulse(h.nx, h.nz, vn, .12, { o }); }
    for (const c of cars) { if (Math.abs(c.x - this.x) > 7 || Math.abs(c.z - this.z) > 7) continue; const h = M.boxHit(this, c); if (!h) continue; this.x += h.nx * h.d * .7; this.z += h.nz * h.d * .7; const cvx = c.push ? c.push.vx : c.ux * c.v, cvz = c.push ? c.push.vz : c.uz * c.v, vn = (this.vx - cvx) * h.nx + (this.vz - cvz) * h.nz; if (vn < 0) { if (vn < -1.1) { const dx = this.x - c.x, dz = this.z - c.z, s = (-dx * c.uz + dz * c.ux), f = (dx * c.ux + dz * c.uz); this.tr.hit(c, cvx + h.nx * vn * .75, cvz + h.nz * vn * .75, Math.max(-1.8, Math.min(1.8, vn * (f * (-h.nx * c.uz + h.nz * c.ux) - s * (h.nx * c.ux + h.nz * c.uz)) * .11))); } this.impulse(h.nx, h.nz, vn * .6, .1, { c }); } }
  }
}
