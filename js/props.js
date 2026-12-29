// Objets que le joueur pose sur la chaussée (touche X) : formes simples, et vol plané quand on les percute. Affichage des chantiers : WorksView.
import * as THREE from 'three';
import { groundY as G0 } from './map.js';
const M = (c, r = .8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), B = (g, m, x, y, z, a, b, c, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
// x = travers de la voie, z = le long de la voie
export const KINDS = [
  { n: 'un canapé', hx: .98, hz: .48, make(g) { const f = M(0x8c3b32, .95), d = M(0x9d473c, .95), w = M(0x3a2517); B(g, f, 0, .26, 0, 1.9, .26, .9); B(g, f, 0, .62, .36, 1.9, .6, .2); for (const s of [-1, 1]) { B(g, f, s * .86, .42, 0, .2, .5, .92); B(g, d, s * .38, .45, -.08, .73, .15, .7); for (const q of [-.36, .36]) B(g, w, s * .85, .06, q, .07, .12, .07); } } },
  { n: 'des cartons de déménagement', hx: .75, hz: .6, make(g) { const c = M(0xb98a56, .95), e = M(0xa67a48, .95), t = M(0xd9c39a, .6); for (const [x, y, z, s, r] of [[-.36, .3, -.12, .6, .1], [.34, .27, .1, .54, -.2], [-.06, .82, 0, .46, .4]]) { B(g, s > .55 ? c : e, x, y, z, s, s, s, r); B(g, t, x, y + s / 2 + .002, z, .07, .005, s, r); } } },
  { n: 'une machine à laver', hx: .4, hz: .4, make(g) { const w = M(0xeef0f0, .35), k = M(0x20262b, .2, .3); B(g, w, 0, .43, 0, .6, .86, .6); B(g, M(0xc9cfd2, .4), 0, .8, -.302, .56, .1, .01); const o = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .03, 28), k); o.rotation.x = Math.PI / 2; o.position.set(0, .42, -.305); g.add(o); const c = new THREE.Mesh(new THREE.TorusGeometry(.2, .025, 8, 28), M(0xaab2b6, .25, .8)); c.position.set(0, .42, -.315); g.add(c); } },
];
export class Props {
  constructor(scene) { this.scene = scene; this.live = new Map(); this.fly = []; }
  add(o, k) { const g = new THREE.Group(); KINDS[k].make(g); g.position.set(o.x, 0, o.z); g.rotation.y = Math.atan2(-o.ux, -o.uz); g.userData.p = 0; g.position.y = .32; g.rotation.x = -.16; this.scene.add(g); this.live.set(o, g); }
  del(o) { const g = this.live.get(o); if (g) this.free(g); this.live.delete(o); }
  free(g) { this.scene.remove(g); g.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); }); }
  hit(o, vx, vz) { const g = this.live.get(o); if (!g) return; this.live.delete(o); const v = Math.hypot(vx, vz), r = () => (Math.random() - .5); this.fly.push({ g, vx: vx * 1.15 + r() * 2, vy: 1.6 + v * .2, vz: vz * 1.15 + r() * 2, wx: r() * v * .7, wy: r() * v * .6, wz: r() * v * .7, t: 0 }); }
  step(dt) {
    for (const g of this.live.values()) if (g.userData.p < 1) { const p = g.userData.p = Math.min(1, g.userData.p + dt / .55), e = p * p * (3 - 2 * p); g.position.y = .32 * (1 - e); g.rotation.x = -.16 * (1 - e); } // posé au sol, un bord après l'autre
    for (const f of this.fly) { f.t += dt; const p = f.g.position; f.vy -= 9.8 * dt; p.x += f.vx * dt; p.y += f.vy * dt; p.z += f.vz * dt; if (p.y < 0) { p.y = 0; f.vy = f.vy < -1 ? -f.vy * .3 : 0; const k = .55; f.vx *= k; f.vz *= k; f.wx *= k; f.wy *= k; f.wz *= k; } f.g.rotation.x += f.wx * dt; f.g.rotation.y += f.wy * dt; f.g.rotation.z += f.wz * dt; if (f.t > 3) f.g.scale.setScalar(Math.max(.01, 1 - (f.t - 3) * 1.6)); }
    this.fly = this.fly.filter(f => f.t < 3.6 || (this.free(f.g), false));
  }
}

// ---------- chantiers (logique dans works.js) : matériel porté puis posé, gilets, casques, outils ----------
const col = h => new THREE.Color(h);
function fuse(parts) { // une seule géométrie colorée par objet : un appel de dessin
  const P = [], N = [], C = []; for (const [g0, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0] of parts) { const g = g0.index ? g0.toNonIndexed() : g0; g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); const k = col(c); P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) C.push(k.r, k.g, k.b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
const box = (a, b, c) => new THREE.BoxGeometry(a, b, c), cyl = (a, b, h, n = 20, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
const OR = 0xe8500a, WH = 0xf4f4ee, RE = 0xc8201a, DK = 0x2b2f33, YE = 0xd8f01e, GR = 0xc9ced0;
const SHAPE = {
  cone: () => { const L = [[box(.36, .035, .36), 0x24272a, 0, .018, 0]], r = y => .135 - y * .155; for (const [a, b, c] of [[.035, .2, OR], [.2, .32, WH], [.32, .44, OR], [.44, .53, WH], [.53, .7, OR]]) L.push([cyl(r(b), r(a), b - a), c, 0, (a + b) / 2, 0]); return fuse(L); },
  barriere: () => { const L = []; for (const y of [.5, .88]) for (let i = 0; i < 8; i++) L.push([box(.212, .2, .035), i % 2 ? WH : RE, -.744 + i * .2126, y, 0]); for (const s of [-.7, .7]) L.push([box(.045, 1.02, .045), DK, s, .51, .03], [box(.07, .06, .4), DK, s, .03, 0]); return fuse(L); },
  panneau: () => { // triangle de danger « travaux », sur un trépied bas
    const tri = (r, d) => { const g = new THREE.CylinderGeometry(r, r, d, 3); g.rotateX(Math.PI / 2); g.rotateZ(Math.PI); return g; }, y = .72, L = [[tri(.46, .02), RE, 0, y, 0], [tri(.355, .024), 0xf7c21a, 0, y, 0]], f = .016;
    for (const s of [1, -1]) L.push([box(.05, .15, .006), 0x111111, -.03 * s, y - .02, f * s, 0, 0, .35 * s], [cyl(.032, .032, .006, 14), 0x111111, -.075 * s, y + .08, f * s, Math.PI / 2, 0, 0], [box(.035, .14, .006), 0x111111, .005 * s, y - .13, f * s, 0, 0, -.35 * s], [box(.03, .14, .006), 0x111111, -.05 * s, y - .13, f * s], [box(.018, .2, .006), 0x111111, .06 * s, y - .07, f * s, 0, 0, .8 * s], [box(.13, .035, .006), 0x111111, .11 * s, y - .18, f * s]);
    for (const s of [-1, 1]) L.push([box(.03, .5, .03), DK, .2 * s, .25, .09, .35, 0, 0], [box(.03, .5, .03), DK, .2 * s, .25, -.09, -.35, 0, 0]); L.push([box(.46, .03, .03), DK, 0, .47, 0]); return fuse(L); },
  pelle: () => fuse([[cyl(.016, .016, 1.15, 8), 0x9a6b3a, 0, .7, 0], [box(.2, .26, .015), 0x7d858a, 0, .02, 0], [box(.13, .03, .03), DK, 0, 1.28, 0]]),
  balai: () => fuse([[cyl(.014, .014, 1.3, 8), 0xb58a4c, 0, .72, 0], [box(.42, .07, .06), 0x6b2a20, 0, .08, 0], [box(.4, .07, .045), 0x2c2620, 0, .03, 0]]),
  gilet: () => { const g = (a, b, h, c, y) => { const q = cyl(a, b, h, 22, true); q.scale(1, 1, .7); return [q, c, 0, y, 0]; }; const L = [g(.205, .2, .46, YE, 1.17), g(.212, .211, .045, GR, 1.02), g(.214, .213, .045, GR, 1.2), g(.13, .205, .06, YE, 1.43)]; for (const s of [-.11, .11]) for (const z of [-1, 1]) L.push([box(.04, .4, .01), GR, s, 1.2, .128 * z]); return fuse(L); },
  casque: () => fuse([[new THREE.SphereGeometry(.128, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), WH, 0, 0, 0], [cyl(.155, .155, .014, 22), WH, 0, 0, .015]]),
};
export class WorksView {
  constructor(scene) { this.scene = scene; this.geo = {}; this.pool = {}; this.use = {}; this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, side: THREE.DoubleSide }); this.lampM = new THREE.MeshBasicMaterial({ color: 0xffa21a, toneMapped: false }); this.lampG = new THREE.SphereGeometry(.07, 12, 8); this.t = 0; this.root = new THREE.Group(); scene.add(this.root); }
  get(kind) { const L = this.pool[kind] ||= [], i = this.use[kind] = (this.use[kind] || 0) + 1; let m = L[i - 1]; if (!m) { m = new THREE.Mesh(kind === 'lampe' ? this.lampG : this.geo[kind] ||= SHAPE[kind](), kind === 'lampe' ? this.lampM : this.mat); m.castShadow = m.receiveShadow = kind !== 'lampe'; m.rotation.order = 'YXZ'; L.push(m); this.root.add(m); } m.visible = true; return m; }
  update(works, dt, eye, y = G0) {
    this.t += dt; for (const k in this.pool) { this.use[k] = 0; for (const m of this.pool[k]) m.visible = false; }
    for (const w of works.list) { if (eye && Math.hypot(w.x - eye.x, w.z - eye.z) > 190) continue; const c = w.c;
      for (const m of w.men) { const p = m.p; if (p.state === 'down') continue; const x = p.X ?? p.x, z = p.Z ?? p.z, g = p.gy ?? y(p.x, p.z), h = p.h || 1, bob = p.anim ? Math.abs(Math.sin((p.phase || 0) / 1.45 * Math.PI * 2)) * .025 : 0, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
        const v = this.get('gilet'); v.position.set(x, g + bob, z); v.rotation.set(0, p.yaw, 0); v.scale.setScalar(h); const k = this.get('casque'); k.position.set(x + fx * .02, g + 1.655 * h + bob, z + fz * .02); k.rotation.set(0, p.yaw, 0); k.scale.setScalar(h);
        if (m.tool) { const o = this.get(m.tool), a = m.busy ? Math.sin(this.t * (m.n ? 3.4 : 2.1) + m.n) : 0; o.position.set(x + fx * (.42 + a * .1) + fz * (m.n ? a * .16 : 0), g + (m.busy ? .02 + (m.n ? 0 : Math.max(0, a) * .22) : .16), z + fz * (.42 + a * .1) - fx * (m.n ? a * .16 : 0)); o.rotation.set(m.busy ? -.28 - (m.n ? 0 : a * .14) : -.1, p.yaw, 0); } }
      for (const o of w.items) { if (o.st === 'van') continue; const m = o.who, W = m && m.bag.includes(o) || o.st === 'main', gy = y(o.x, o.z), yaw = Math.atan2(-o.ux, -o.uz); let x = o.x, z = o.z, h = gy + (o.up || 0), a = yaw, tl = o.tilt * 1.5;
        if (m && o.k < 1) { const p = m.p, i = Math.max(0, m.bag.indexOf(o)), n = m.bag.length, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), f = o.kind === 'cone' ? .36 : .34; let hx = (p.X ?? p.x) + fx * f, hz = (p.Z ?? p.z) + fz * f, hy = (p.gy ?? gy) + (o.kind === 'cone' ? .82 + (n - 1 - i) * .12 : .5), ha = p.yaw + (o.kind === 'cone' ? 0 : Math.PI);
          if (o.v < 1) { const e = o.v * o.v * (3 - 2 * o.v); hx = c.x - c.ux * (c.hz - .7) + (hx - c.x + c.ux * (c.hz - .7)) * e; hz = c.z - c.uz * (c.hz - .7) + (hz - c.z + c.uz * (c.hz - .7)) * e; hy += .1 * (1 - e); }
          const e = o.k * o.k * (3 - 2 * o.k); x = hx + (o.x - hx) * e; z = hz + (o.z - hz) * e; h = hy + (gy - hy) * e; let d = yaw - ha; d = Math.atan2(Math.sin(d), Math.cos(d)); a = ha + d * e; tl *= e; }
        else if (W && !m) continue;
        const q = this.get(o.kind); q.position.set(x, h + (tl ? .13 * Math.sin(tl) : 0), z); q.rotation.set(tl, a, 0); if (o.kind === 'barriere' && this.t % 1 < .45) { const l = this.get('lampe'), s = .7; l.position.set(x + Math.cos(a) * s, h + (tl ? .15 : 1.08), z - Math.sin(a) * s); } } }
  }
  dispose() { this.scene.remove(this.root); for (const k in this.geo) this.geo[k].dispose(); this.lampG.dispose(); this.mat.dispose(); this.lampM.dispose(); }
}
