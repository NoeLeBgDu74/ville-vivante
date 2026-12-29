// TOI À PIED : sortir de la voiture, marcher, courir, parler, remonter. Aucune dépendance à l'affichage (testable dans Node).
import * as M from './map.js';
const R = .27, WALK = 1.6, RUN = 5, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const near = [], hold = new Map();
// recouvrement d'un disque (x,z,r) avec une boîte : {nx,nz,d} qui l'en sort, ou null
function boxPush(x, z, o, r) {
  const ax = x - o.x, az = z - o.z, f = ax * o.ux + az * o.uz, s = -ax * o.uz + az * o.ux, pf = o.hz + r - Math.abs(f), ps = o.hx + r - Math.abs(s); if (pf <= 0 || ps <= 0) return null;
  if (pf < ps) { const g = f < 0 ? -1 : 1; return { nx: o.ux * g, nz: o.uz * g, d: pf }; } const g = s < 0 ? -1 : 1; return { nx: -o.uz * g, nz: o.ux * g, d: ps };
}
const push = (x, z, o, r) => { if (!o.round) return boxPush(x, z, o, r); const ax = x - o.x, az = z - o.z, d = Math.hypot(ax, az), m = o.round + r; return d >= m ? null : { nx: d ? ax / d : 1, nz: d ? az / d : 0, d: m - d }; };

export class Walker {
  // hooks : onHit(voiture, vitesse) renversé ; onTalk(piéton) ; look : { m, h, top, bot } apparence
  constructor(hooks = {}) { this.h = hooks; this.active = false; this.cy = 0; this.camR = 0; this.w = this.make(hooks.look); this.cross = null; }
  make(look = {}) {
    const w = { id: 9001, kind: 'ped', isPlayer: true, state: 'taxi', m: 0, h: 1, top: .3, bot: .4, mood: .5, base: WALK, side: 0, x: 0, z: 0, vx: 0, vz: 0, r: R, yaw: 0, phase: 0, speed: 0, road: false, wait: 0, stuck: 0, fear: 0, link: null, to: null, nl: null, ...look };
    let anim = 0, t = 0; // js/peds.js remet anim à 0 pour les piétons « en attente » : ici, seul le marcheur décide
    Object.defineProperty(w, 'anim', { enumerable: true, get: () => anim, set() {} }); Object.defineProperty(w, 't', { enumerable: true, get: () => t, set() {} });
    this.setAnim = v => { anim = v; }; this.setT = v => { t = v; }; return w;
  }
  on() { return this.active; }
  // ---------- monter / descendre ----------
  free(x, z, r = R + .03) { // rien de fixe, aucune voiture, personne
    for (const o of M.near(x, z, 1.2, near)) if (!o.gone && push(x, z, o, r)) return false;
    if (push(x, z, this.pl, r)) return false; for (const c of this.traffic.cars) if (!c.self && Math.abs(c.x - x) < 6 && Math.abs(c.z - z) < 6 && push(x, z, c, r)) return false;
    for (const p of this.peds.list) if (p !== this.w && (p.x - x) ** 2 + (p.z - z) ** 2 < .3) return false; return true;
  }
  clear(x0, z0, x1, z1) { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / .15) || 1; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; for (const o of M.near(x, z, .8, near)) if (!o.gone && push(x, z, o, .04)) return false; } return true; } // pas de mur entre les deux
  coming(x, z) { for (const c of this.traffic.cars) { if (c.self || c.v < 1) continue; const dx = x - c.x, dz = z - c.z, f = dx * c.ux + dz * c.uz, s = -dx * c.uz + dz * c.ux; if (f > 0 && f < c.hz + 1 + c.v * 1.6 && Math.abs(s) < c.hx + .5) return true; } return false; }
  exit(pl, traffic, peds) { // → true, ou la raison du refus
    if (this.active) return 'Tu es déjà à pied'; if (Math.hypot(pl.vx, pl.vz) > 1.5 || pl.speed > 1.5) return 'Arrête-toi pour descendre';
    this.pl = pl; this.traffic = traffic; this.peds = peds; const at = (f, s) => [pl.x + pl.ux * f - pl.uz * s, pl.z + pl.uz * f + pl.ux * s], d = pl.hx + R + .12, L = pl.hz + R + .12;
    const C = [[.15, -d], [-.5, -d], [.15, d], [-.5, d], [-L, 0], [-L, -.5], [-L, .5], [1, -d], [1, d], [-1.5, -d], [-1.5, d], [L, 0]]; let spot = null, safe = false;
    for (const [f, s] of C) { const [x, z] = at(f, s); if (!this.free(x, z)) continue; const [a, b] = at(clamp(f, -pl.hz, pl.hz), clamp(s, -pl.hx, pl.hx)); if (!this.clear(a, b, x, z)) continue; const ok = !this.coming(x, z); if (!spot || ok && !safe) { spot = [x, z, s, f]; safe = ok; } if (ok) break; }
    if (!spot) return 'Pas la place d’ouvrir la portière'; if (!safe) return 'Attends, une voiture arrive';
    const w = this.w; Object.assign(w, { x: spot[0], z: spot[1], ox: undefined, oz: undefined, X: spot[0], Z: spot[1], vx: 0, vz: 0, gy: undefined, down: 0, fear: 0, road: M.onRoad(spot[0], spot[1]) }); this.setAnim(0); this.setT(0);
    w.yaw = Math.atan2(w.x - pl.x, w.z - pl.z); this.cy = Math.atan2(pl.uz, pl.ux); this.camR = 0; pl.vx = pl.vz = pl.vf = pl.vr = pl.yr = pl.speed = 0; pl.thr = pl.brk = pl.slip = 0; pl.rpm = 850;
    if (!peds.list.includes(w)) peds.list.push(w); this.active = true; return true;
  }
  dist(pl = this.pl) { const w = this.w, ax = w.x - pl.x, az = w.z - pl.z; return Math.hypot(Math.max(0, Math.abs(ax * pl.ux + az * pl.uz) - pl.hz), Math.max(0, Math.abs(-ax * pl.uz + az * pl.ux) - pl.hx)); } // jusqu'à la carrosserie
  enter(pl = this.pl) { if (!this.active) return 'Tu es déjà au volant'; if (this.w.down > 0) return 'Relève-toi d’abord'; if (this.dist(pl) > 2) return 'Ta voiture est trop loin'; this.reset(); pl.still = 0; return true; }
  reset() { this.leaveCross(); hold.clear(); const L = this.peds?.list, i = L ? L.indexOf(this.w) : -1; if (i >= 0) L.splice(i, 1); this.active = false; } // à appeler aussi avant de reconstruire la simulation
  // ---------- marche ----------
  step(dt, inp, camYaw = this.cy) { // inp : { up, down, steer, hand, run }, camYaw : angle de la caméra (cos, sin) ; à appeler APRÈS traffic.step et peds.step
    if (!this.active) return; const w = this.w, pl = this.pl; pl.speed = pl.vx = pl.vz = pl.vf = 0; pl.still += dt; this.setT(w.t + dt);
    for (const [p, h] of hold) { h.t -= dt; if (h.t <= 0 || p.fear > 0 || p.state === 'down' || Math.hypot(p.x - w.x, p.z - w.z) > 4) { hold.delete(p); continue; } p.x = h.x; p.z = h.z; p.vx = p.vz = 0; p.anim = 0; p.stuck = 0; p.yaw += wrap(Math.atan2(w.x - p.x, w.z - p.z) - p.yaw) * Math.min(1, dt * 7); }
    if (w.down > 0) { w.down -= dt; const k = Math.exp(-3 * dt); w.vx *= k; w.vz *= k; this.move(w.vx * dt, w.vz * dt); this.setAnim(3); if (w.down <= 0) { w.vx = w.vz = 0; w.safe = 1.5; this.setAnim(0); this.setT(0); } this.track(); return; }
    w.safe = Math.max(0, (w.safe || 0) - dt);
    let f = clamp((inp.up || 0) - (inp.down || 0), -1, 1), s = clamp(inp.steer || 0, -1, 1), m = Math.hypot(f, s); if (m > 1) { f /= m; s /= m; m = 1; } const run = inp.hand || inp.run, C = Math.cos(camYaw), S = Math.sin(camYaw), sp = m < .08 ? 0 : (run ? RUN : WALK) * m;
    const gx = m ? (C * f - S * s) / m : 0, gz = m ? (S * f + C * s) / m : 0, k = 1 - Math.exp(-(run ? 6 : 9) * dt); w.vx += (gx * sp - w.vx) * k; w.vz += (gz * sp - w.vz) * k; if (!sp && Math.hypot(w.vx, w.vz) < .05) w.vx = w.vz = 0;
    const x = w.x, z = w.z; this.move(w.vx * dt, w.vz * dt); const mv = Math.hypot(w.x - x, w.z - z) / dt; w.speed = mv; if (mv < Math.hypot(w.vx, w.vz) * .9) { const q = Math.min(1, dt * 12); w.vx += ((w.x - x) / dt - w.vx) * q; w.vz += ((w.z - z) / dt - w.vz) * q; }
    if (sp > .1) { w.yaw += wrap(Math.atan2(gx, gz) - w.yaw) * Math.min(1, dt * 9); const a = Math.atan2(gz, gx), d = wrap(a - this.cy); if (Math.abs(d) < 2.2) this.cy += d * Math.min(1, dt * (run ? 1.6 : 1.1)); } else if (this.face) w.yaw += wrap(Math.atan2(this.face.x - w.x, this.face.z - w.z) - w.yaw) * Math.min(1, dt * 8);
    if (sp > .1 || this.face && !hold.has(this.face)) this.face = null; const v = Math.min(mv, RUN * 1.1); w.phase += v * dt; this.setAnim(v > 2.6 ? 2 : v > .15 ? 1 : 0);
    // renversé par une voiture
    for (const c of this.traffic.cars) { const cv = c.push ? Math.hypot(c.push.vx, c.push.vz) : c.v; if (c.self || cv < 1.6 || w.safe > 0 || Math.abs(c.x - w.x) > 6 || Math.abs(c.z - w.z) > 6) continue; const h = push(w.x, w.z, c, R + .1); if (!h) continue; const vx = c.push ? c.push.vx : c.ux * c.v, vz = c.push ? c.push.vz : c.uz * c.v; if (vx * h.nx + vz * h.nz < .8) continue; w.down = 4.5; this.setT(0); this.setAnim(3); w.vx = vx * .7; w.vz = vz * .7; hold.clear(); this.hits = (this.hits || 0) + 1; this.h.onHit?.(c, cv); break; }
    this.track();
  }
  move(dx, dz) { const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .1)); for (let i = 0; i < n; i++) { const w = this.w, x = w.x, z = w.z; w.x += dx / n; w.z += dz / n; if (!this.solve()) { w.x = x; w.z = z; if (!this.solve()) { this.unstick(); break; } } } }
  blockers() { const w = this.w, B = M.near(w.x, w.z, 1.6, []).filter(o => !o.gone); B.push(this.pl); for (const c of this.traffic.cars) if (!c.self && Math.abs(c.x - w.x) < 6 && Math.abs(c.z - w.z) < 6) B.push(c); return B; }
  solve() { // repousse hors de tout ; false si coincé entre deux choses
    const w = this.w, B = this.blockers();
    for (const q of this.peds.list) if (q !== w && q.state !== 'down') { const ax = w.x - q.x, az = w.z - q.z, d = Math.hypot(ax, az); if (d < .46 && d > .001) { w.x += ax / d * (.46 - d) * .6; w.z += az / d * (.46 - d) * .6; } }
    for (let i = 0; i < 6; i++) { let m = null; for (const o of B) { const h = push(w.x, w.z, o, R); if (h && h.d > .002 && (!m || h.d > m.d)) m = h; } if (!m) return true; w.x += m.nx * (m.d + .001); w.z += m.nz * (m.d + .001); } return false;
  }
  unstick() { const w = this.w, x = w.x, z = w.z; for (let r = .2; r < 6; r += .2) for (let a = 0; a < 16; a++) { const X = x + Math.cos(a * .3927) * r, Z = z + Math.sin(a * .3927) * r; if (this.free(X, Z) && this.clear(x, z, X, Z)) { w.x = X; w.z = Z; return true; } } for (let r = .4; r < 9; r += .4) for (let a = 0; a < 16; a++) { const X = x + Math.cos(a * .3927) * r, Z = z + Math.sin(a * .3927) * r; if (this.free(X, Z)) { w.x = X; w.z = Z; return true; } } return false; }
  // chaussée et passages piétons : les conducteurs te voient attendre, puis traverser
  track() {
    const w = this.w; w.road = M.onRoad(w.x, w.z); let c = null, use = false;
    for (const q of M.crossings) { const dx = w.x - q.x, dz = w.z - q.z; if (Math.abs(dx) > 8 || Math.abs(dz) > 8) continue; const a = q.arm, al = dx * a.ux + dz * a.uz, lat = -dx * a.uz + dz * a.ux; if (Math.abs(al) > 2 || Math.abs(lat) > M.HALF + 1.4) continue; c = q; use = w.road; break; }
    if (this.cross && this.cross !== c) this.leaveCross(); if (!c) return; if (this.cross !== c) { this.cross = c; this.crossT = 0; this.lastUse = null; } if (this.lastUse !== use) { this.lastUse = use; this.crossT = 0; } this.crossT += 1 / 30;
    if (use && this.crossT < 14) { c.users.add(w); c.waiting.delete(w); } else { c.users.delete(w); if (!use && this.crossT < 5 && !w.down) c.waiting.add(w); else c.waiting.delete(w); } // si tu restes planté là, ils n'attendent pas toute la journée
  }
  leaveCross() { if (this.cross) { this.cross.users.delete(this.w); this.cross.waiting.delete(this.w); this.cross = null; } }
  // ---------- parler ----------
  neighbour(r = 2.6) { let b = null, m = r; const w = this.w; if (this.active && !(w.down > 0)) for (const p of this.peds.list) if (p !== w && !p.road && p.state !== 'down' && p.state !== 'in') { const d = Math.hypot(p.x - w.x, p.z - w.z); if (d < m) { m = d; b = p; } } return b; }
  talk(sec = 5) { const p = this.neighbour(); if (!p) return null; hold.set(p, { t: sec, x: p.x, z: p.z }); this.face = p; this.h.onTalk?.(p); return p; } // il s'arrête et te regarde ; rappeler talk() prolonge
  prompt(pl = this.pl, k = { car: 'J', talk: 'L' }) { if (!this.active) return pl && pl.speed < 1.5 ? k.car + ' : sortir' : ''; if (this.w.down > 0) return ''; const a = []; if (this.dist(pl) <= 2) a.push(k.car + ' : monter'); if (this.neighbour()) a.push(k.talk + ' : parler'); return a.join('   ·   '); }
  // ---------- caméra à la 3e personne ----------
  view(look = 0, my = 0) { const w = this.w, x = w.X ?? w.x, z = w.Z ?? w.z, a = this.cy + look, C = Math.cos(a), S = Math.sin(a); let D = 3.5; for (let r = .3; r <= D; r += .15) { const X = x - C * r, Z = z - S * r; if (M.near(X, Z, .8, near).some(o => o.kind === 'bat' && M.inBox(X, Z, o, .22))) { D = Math.max(.25, r - .2); break; } } return { x, z, C, S, D, h: 1.85 + my * 3 }; }
  camera(cam, dt, look = 0, my = 0) { const v = this.view(look, my); if (!this.camR || v.D < this.camR) this.camR = v.D; else this.camR += (v.D - this.camR) * Math.min(1, dt * 3); const r = this.camR, y = M.groundY(v.x, v.z); cam.position.set(v.x - v.C * r, Math.max(.3, y + v.h + (3.5 - r) * .12), v.z - v.S * r); cam.lookAt(v.x + v.C * 2, y + 1.3 - my * 1.5, v.z + v.S * 2); }
}
