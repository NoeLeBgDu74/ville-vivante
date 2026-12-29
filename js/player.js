// Ta voiture : modèle dynamique (glisse des pneus, transferts de charge, boîte auto) + collisions
import * as M from './map.js';
const G = 9.81, GEAR = [0, 4.7, 3.0, 2.1, 1.6, 1.25, 1.0];
export const M4 = { m: 1625, wb: 2.86, hp: 510, mu: 1.08, WR: .34, FD: 3.2, hx: .94, hz: 2.38 };
export class Player {
  constructor() { Object.assign(this, { kind: 'player', x: 0, z: 0, y: 0, th: 0, ux: 1, uz: 0, vx: 0, vz: 0, vf: 0, vr: 0, r: 2.6, yr: 0, hx: .94, hz: 2.38, speed: 0, still: 0, steer: 0, gear: 1, rpm: 900, ax: 0, ay: 0, pitch: 0, roll: 0, rot: 0, slip: 0, thr: 0, brk: 0, rev: false, shiftT: 0, grip: 1, odo: 0, impacts: [] }); this.setCar(M4); }
  resetMoto() { Object.assign(this, { lean: 0, wheelie: 0, wV: 0, beta: 0, stand: 0, trick: null, fallen: null, rotF: 0, rotR: 0, vF: 0, moT: 0, trickDone: null, tricks: 0, bestTrick: 0 }); }
  setCar(k) { const hp = k.hp; this.k = { FD: 3.2, ...k, a: k.wb / 2 - .01, b: k.wb / 2 + .01, Iz: k.m * 1.63 * (k.wb / 2.86) ** 2, P: 380000 * hp / 510, tq: 610 * (hp / 510) ** .95 }; this.hx = k.hx; this.hz = k.hz; this.r = Math.hypot(k.hx, k.hz) + .05; this.resetMoto(); }
  put(x, z, ux, uz) { this.x = x; this.z = z; this.th = Math.atan2(uz, ux); this.vf = this.vr = this.yr = this.vx = this.vz = 0; this.resetMoto(); this.sync(); this.y = M.groundY(x, z); }
  sync() { this.ux = Math.cos(this.th); this.uz = Math.sin(this.th); }
  step(dt, inp, cars) { for (let i = 0; i < 4; i++) this.sub(dt / 4, inp); this.collide(cars); this.speed = Math.hypot(this.vx, this.vz); this.still = this.speed < .35 ? this.still + dt : 0; this.odo += this.speed * dt; }
  sub(dt, inp) {
    if (this.k.moto) return this.subMoto(dt, inp);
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
    if (this.k.moto && !this.fallen && -vn > (Math.abs(this.wheelie) > .15 ? 1.8 : 4.2)) this.fall(s || 1);
  }
  fall(side = 1) { if (this.fallen) return; this.endTrick(false); this.fallen = { t: 0, k: 0, side: Math.sign(side) || 1, up: 0 }; this.falls = (this.falls || 0) + 1; }
  endTrick(ok) { const T = this.trick; if (!T) return; this.trick = null; if (!ok) T.score = 0; if (T.duree > .7 && ok) { this.trickDone = { ...T, n: this.tricks = (this.tricks || 0) + 1 }; this.bestTrick = Math.max(this.bestTrick || 0, T.score); } }
  // moto : direction par inclinaison, tangage réel (couple à la roue, transfert de charge, freins), glisse de l'arrière bornée
  // inp.pull (0..1) : gaz + pull = tire sur le guidon (wheeling) ; frein + pull = poids vers l'avant (stoppie)
  subMoto(dt, inp) {
    const { m, wb, WR, FD, P, mu: MU, cgh } = this.k, soil = M.soilAt(this.x, this.z), mu = (soil === 1 ? MU : soil === 2 ? MU * .93 : MU * .55) * this.grip; this.moT += dt;
    const F = this.fallen; if (F) { F.t += dt; inp = { up: 0, down: 0, steer: 0, hand: false, pull: 0 }; }
    const v = Math.abs(this.vf), pull = inp.pull || 0; let thr = inp.up, brk = inp.down; const burn = thr > .7 && brk > .5 && v < 2.5 && !F;
    if (this.vf < .4 && brk > .1 && !thr && !pull && !this.wheelie) this.rev = true; if (thr > .1) this.rev = false; if (this.rev) { thr = brk; brk = 0; } this.thr = thr; this.brk = burn ? 0 : brk;
    // direction : on commande une inclinaison ; à très basse vitesse, le guidon
    const air = this.wheelie !== 0, lMax = Math.min(.84, Math.atan(mu * .95)) * (air ? .28 : 1), g0 = Math.min(1, Math.max(0, (v - 1) / 4)); const yMax = v < .3 ? 0 : 1.9 * Math.min(1, v / 3), wantL = inp.steer * Math.min(lMax, Math.atan(v * yMax / G)); if (!F) this.lean += Math.max(-dt * 2.8, Math.min(dt * 2.8, wantL - this.lean));
    let yr = v > .3 ? G * Math.tan(this.lean) / Math.max(v, 1.2) : 0; const st = v > .5 ? Math.atan(yr * wb / Math.max(v, 1)) : inp.steer * .45; this.steer += ((v < 3 ? inp.steer * .45 * (1 - g0) : 0) + st * g0 - this.steer) * Math.min(1, dt * 10); if (F) yr = 0; if (this.vf < 0) yr = Math.tan(inp.steer * .45) * this.vf / wb;
    // moteur
    const g = this.rev ? 4 : GEAR[this.gear], spin = burn ? 13 : v, wr = spin / WR * g * FD * 9.55; this.rpm += (Math.max(1100 + thr * 900 * (v < 3 ? 1 : 0), Math.min(7100, wr)) - this.rpm) * Math.min(1, dt * 14); this.shiftT -= dt; if (!this.rev && this.shiftT < 0 && !burn) { const up = 3600 + 3300 * thr, dn = 1500 + 1900 * thr; if (this.rpm > up && this.gear < 6 && wr > up) { this.gear++; this.shiftT = .3; } else if (this.rpm < dn && this.gear > 1 && wr * GEAR[this.gear - 1] / g < up * .92) { this.gear--; this.shiftT = .25; } } if (this.rev) this.gear = 1;
    const lr = wb * .47, lf = wb - lr, h = cgh, hb = inp.hand ? 1 : 0; const wl = Math.max(0, this.wheelie), so = Math.max(0, -this.wheelie);
    const Nr = so > 0 ? 0 : wl > 0 ? m * G : Math.max(0, m * G * lf / wb + m * this.ax * h / wb), Nf = wl > 0 ? 0 : m * G - Nr; let Fx = burn ? 0 : thr * Math.min(P / Math.max(v, 3), m * 10.4 * Math.min(1, (g / 3.6) ** .5)) * (this.shiftT > .22 ? .55 : 1); if (this.rev) Fx = v < 1.1 ? -m * 1.2 : 0; const cap = mu * Nr; const over = Fx > cap; Fx = Math.min(Fx, cap);
    // assistance : sans tirer sur le guidon, la roue avant ne décolle pas toute seule ; en wheeling, les gaz dosent l'angle
    if (wl > 0) Fx *= .85; if (!pull && wl === 0 && !this.rev) Fx = Math.min(Fx, m * G * lr / h * .97);
    const front = brk > .05 && pull > .3; let Bf = brk * (wl > 0 ? 0 : Math.min(mu * Nf, m * G * (front ? 1.25 : .62))), Br = Math.min(mu * Nr * .95, brk * (wl > 0 ? m * G * .55 : front ? 0 : m * G * .32) + hb * m * G * .5); if (!front) { const lim = m * G * lf / h * .93; if (Bf + Br > lim) Bf = Math.max(0, lim - Br); } else Bf = Math.min(mu * m * G, brk * m * G * 1.2);
    if (thr < .05 && !this.rev) Br += Math.min(m * .9, 60 + v * 14); const drag = .34 * v * v + 45 + (soil === 0 ? 420 : 0) + (F ? m * 5.2 : 0), sg = Math.sign(this.vf); const db = (Bf + Br + drag) / m * dt; let ax = Fx / m;
    // tangage autour de la roue qui reste au sol : θ = angle, équilibre quand le centre de gravité passe à l'aplomb
    const aReal = ax - (v > .3 ? (Bf + Br + drag) / m : 0); if (!F) {
      const R2 = lr * lr + h * h, Rf = lf * lf + h * h; if (wl > 0 || this.wheelie === 0 && thr > .3 && pull > .2 && v > 1.5) { const a0 = Math.atan2(h, lr), th = a0 + wl, R = Math.sqrt(R2); let al = (aReal * R * Math.sin(th) - G * R * Math.cos(th)) / (R2 * 2.1); al += pull * (wl < .3 ? 5.5 * (1 - wl / .3) : 0) * Math.min(1, thr * 1.4); const bal = Math.PI / 2 - a0; // l'équilibriste : petite correction du buste près de l'équilibre
        al += (thr < .05 ? -2.4 : 0) - this.wV * 3.4 - (wl > bal ? .4 : 0) + (inp.steer ? 0 : (wl > .35 && wl < bal && pull ? (bal * .86 - wl) * 7 * pull : 0)); this.wV += al * dt; this.wheelie = Math.max(0, wl + this.wV * dt); if (this.wheelie === 0) { if (this.wV < -.2) this.land = -this.wV; this.wV = 0; } if (this.wheelie > bal + .42) this.fall(1); }
      else if (so > 0 || this.wheelie === 0 && front && v > 2.5) { const a0 = Math.atan2(h, lf) + (pull ? .07 : 0), th = a0 + so, R = Math.sqrt(Rf), dec = v > .3 ? (Bf + drag) / m : 0; let al = (dec * R * Math.sin(th) - G * R * Math.cos(th)) / (Rf * 2.1) - this.wV * 2.4; this.wV += al * dt; const n = Math.max(0, so + this.wV * dt); this.wheelie = -n; if (n === 0) { if (this.wV < -.3) this.land = -this.wV; this.wV = 0; } if (n > Math.PI / 2 - a0 + .35) this.fall(1); }
      else this.wV = 0;
    }
    // glisse de l'arrière : frein arrière bloqué, trop de gaz sur l'angle, burn ; toujours bornée et auto-redressée
    let bT = 0; if (!F && wl === 0 && so === 0) { if (hb && v > 3) bT = (Math.sign(this.lean) || 0) * Math.min(.5, .16 + Math.abs(this.lean) * .55); else if (thr > .9 && over && Math.abs(this.lean) > .25) bT = Math.sign(this.lean) * .16; } this.beta += (bT - this.beta) * Math.min(1, dt * (bT ? 5 : 3.2)); if (burn) yr = inp.steer * 1.5;
    this.vf += ax * dt; if (!burn) { if (Math.abs(this.vf) <= db) this.vf = 0; else this.vf -= sg * db; } else this.vf *= Math.exp(-6 * dt); const dB = this.beta - (this.b0 || 0); this.b0 = this.beta; this.yr = yr + dB / dt; this.vr = -this.vf * Math.tan(this.beta);
    this.ax += ((v > .3 || Fx ? aReal : 0) - this.ax) * Math.min(1, dt * 10); this.ay = v * yr; this.slip = burn ? 1 : F && v > 1 ? .5 : Math.max(Math.min(1, Math.abs(this.beta) * 2.6), over && thr > .6 && v < 14 ? .32 : 0, hb && v > 3 ? .6 : 0, brk > .95 && v > 8 ? .2 : 0);
    this.th += this.yr * dt; this.sync(); this.vx = this.ux * this.vf - this.uz * this.vr; this.vz = this.uz * this.vf + this.ux * this.vr; this.x += this.vx * dt; this.z += this.vz * dt; this.vF = wl > 0 ? this.vF * Math.exp(-.5 * dt) : this.vf; this.rotF += this.vF * dt / WR; this.rotR += (burn ? 13 : so > 0 ? this.vf * .7 : this.vf) * dt / WR; this.rot = this.rotR;
    const L = M.LIM; if (Math.abs(this.x) > L.x) { this.x = Math.sign(this.x) * L.x; this.vf *= .9; } if (Math.abs(this.z) > L.z) { this.z = Math.sign(this.z) * L.z; this.vf *= .9; }
    // figure en cours
    const nm = F ? null : wl > .12 ? 'Wheeling' : so > .08 ? 'Stoppie' : burn ? 'Burn' : Math.abs(this.beta) > .2 && v > 5 ? 'Dérapage' : null; if (nm) { if (!this.trick || this.trick.nom !== nm) { this.endTrick(true); this.trick = { nom: nm, duree: 0, score: 0 }; } const T = this.trick; T.duree += dt; T.off = 0; T.score += dt * ({ Wheeling: 60 + v * 9, Stoppie: 160, Burn: 35, Dérapage: 90 })[nm] * (this.stand > .6 ? 1.6 : 1); } else if (this.trick && (this.trick.off += dt) > .25) this.endTrick(true);
    const clean = wl > .4 && this.trick?.duree > 2.2 && Math.abs(this.wV) < .35; this.stand = Math.max(0, Math.min(1, this.stand + (clean ? dt * 1.6 : -dt * 3)));
    if (F) { F.k = F.up ? Math.max(0, F.k - dt * 1.3) : Math.min(1, F.k + dt * 3.2); this.wheelie *= Math.exp(-5 * dt); this.wV = 0; this.lean *= Math.exp(-4 * dt); if (F.t > 2.4 && v < .4) F.up = 1; if (F.up && F.k <= 0) { this.fallen = null; this.wheelie = 0; this.lean = 0; } }
  }
  collide(cars) {
    for (const o of M.near(this.x, this.z, 3.2, this._n ||= [])) { if (o.gone) continue; const h = M.boxHit(this, o); if (!h) continue; if (o.prop && this.speed > 2.5 && this.onProp) { this.onProp(o); this.vx *= .93; this.vz *= .93; this.vf *= .93; continue; } this.x += h.nx * h.d; this.z += h.nz * h.d; const vn = this.vx * h.nx + this.vz * h.nz; if (vn < 0) this.impulse(h.nx, h.nz, vn, .12, { o }); }
    for (const c of cars) { if (Math.abs(c.x - this.x) > 7 || Math.abs(c.z - this.z) > 7) continue; const h = M.boxHit(this, c); if (!h) continue; this.x += h.nx * h.d * .7; this.z += h.nz * h.d * .7; const cvx = c.push ? c.push.vx : c.ux * c.v, cvz = c.push ? c.push.vz : c.uz * c.v, vn = (this.vx - cvx) * h.nx + (this.vz - cvz) * h.nz; if (vn < 0) { if (vn < -1.1) { const dx = this.x - c.x, dz = this.z - c.z, s = (-dx * c.uz + dz * c.ux), f = (dx * c.ux + dz * c.uz); this.tr.hit(c, cvx + h.nx * vn * .75, cvz + h.nz * vn * .75, Math.max(-1.8, Math.min(1.8, vn * (f * (-h.nx * c.uz + h.nz * c.ux) - s * (h.nx * c.ux + h.nz * c.uz)) * .11))); } this.impulse(h.nx, h.nz, vn * .6, .1, { c }); } }
  }
}
