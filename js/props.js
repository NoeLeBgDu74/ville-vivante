// Objets que le joueur pose sur la chaussée (touche B) : formes simples, et vol plané quand on les percute.
import * as THREE from 'three';
const M = (c, r = .8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), B = (g, m, x, y, z, a, b, c, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
// x = travers de la voie, z = le long de la voie
export const KINDS = [
  { n: 'une barrière de chantier', hx: 1.0, hz: .35, make(g) { const w = M(0xf2efe6), r = M(0xc8281e), k = M(0x33373a); for (const y of [.55, .92]) for (let i = 0; i < 8; i++) B(g, i % 2 ? w : r, -.875 + i * .25, y, 0, .25, .2, .05); for (const s of [-.8, .8]) { B(g, k, s, .52, 0, .06, 1.04, .06); B(g, k, s, .04, 0, .1, .08, .7); } const l = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 8), new THREE.MeshStandardMaterial({ color: 0xffa21a, emissive: 0xff8a00, emissiveIntensity: 1.6 })); l.position.set(0, 1.12, 0); g.add(l); } },
  { n: 'un canapé', hx: .98, hz: .48, make(g) { const f = M(0x8c3b32, .95), d = M(0x9d473c, .95), w = M(0x3a2517); B(g, f, 0, .26, 0, 1.9, .26, .9); B(g, f, 0, .62, .36, 1.9, .6, .2); for (const s of [-1, 1]) { B(g, f, s * .86, .42, 0, .2, .5, .92); B(g, d, s * .38, .45, -.08, .73, .15, .7); for (const q of [-.36, .36]) B(g, w, s * .85, .06, q, .07, .12, .07); } } },
  { n: 'des cartons de déménagement', hx: .75, hz: .6, make(g) { const c = M(0xb98a56, .95), e = M(0xa67a48, .95), t = M(0xd9c39a, .6); for (const [x, y, z, s, r] of [[-.36, .3, -.12, .6, .1], [.34, .27, .1, .54, -.2], [-.06, .82, 0, .46, .4]]) { B(g, s > .55 ? c : e, x, y, z, s, s, s, r); B(g, t, x, y + s / 2 + .002, z, .07, .005, s, r); } } },
  { n: 'une machine à laver', hx: .4, hz: .4, make(g) { const w = M(0xeef0f0, .35), k = M(0x20262b, .2, .3); B(g, w, 0, .43, 0, .6, .86, .6); B(g, M(0xc9cfd2, .4), 0, .8, -.302, .56, .1, .01); const o = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .03, 28), k); o.rotation.x = Math.PI / 2; o.position.set(0, .42, -.305); g.add(o); const c = new THREE.Mesh(new THREE.TorusGeometry(.2, .025, 8, 28), M(0xaab2b6, .25, .8)); c.position.set(0, .42, -.315); g.add(c); } },
];
export class Props {
  constructor(scene) { this.scene = scene; this.live = new Map(); this.fly = []; }
  add(o, k) { const g = new THREE.Group(); KINDS[k].make(g); g.position.set(o.x, 0, o.z); g.rotation.y = Math.atan2(-o.ux, -o.uz); g.userData.y = 2.2; this.scene.add(g); this.live.set(o, g); }
  del(o) { const g = this.live.get(o); if (g) this.free(g); this.live.delete(o); }
  free(g) { this.scene.remove(g); g.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); }); }
  hit(o, vx, vz) { const g = this.live.get(o); if (!g) return; this.live.delete(o); const v = Math.hypot(vx, vz), r = () => (Math.random() - .5); this.fly.push({ g, vx: vx * 1.15 + r() * 2, vy: 1.6 + v * .2, vz: vz * 1.15 + r() * 2, wx: r() * v * .7, wy: r() * v * .6, wz: r() * v * .7, t: 0 }); }
  step(dt) {
    for (const g of this.live.values()) if (g.userData.y > 0) { g.userData.v = (g.userData.v || 0) + 14 * dt; g.userData.y = Math.max(0, g.userData.y - g.userData.v * dt); g.position.y = g.userData.y; }
    for (const f of this.fly) { f.t += dt; const p = f.g.position; f.vy -= 9.8 * dt; p.x += f.vx * dt; p.y += f.vy * dt; p.z += f.vz * dt; if (p.y < 0) { p.y = 0; f.vy = f.vy < -1 ? -f.vy * .3 : 0; const k = .55; f.vx *= k; f.vz *= k; f.wx *= k; f.wy *= k; f.wz *= k; } f.g.rotation.x += f.wx * dt; f.g.rotation.y += f.wy * dt; f.g.rotation.z += f.wz * dt; if (f.t > 3) f.g.scale.setScalar(Math.max(.01, 1 - (f.t - 3) * 1.6)); }
    this.fly = this.fly.filter(f => f.t < 3.6 || (this.free(f.g), false));
  }
}
