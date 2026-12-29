// Petits plus de la ville : pigeons qui s'envolent, radars automatiques, permis à points
import * as THREE from 'three';
import * as M from './map.js';

export function pigeons(scene) {
  const spots = M.parks.flatMap(p => [[-9, 4], [8, -7]].map(([a, b]) => ({ x: p.x + a, z: p.z + b })));
  for (const b of M.buildings) if (b.shop && b.id % 7 === 0 && spots.length < 26) spots.push({ x: b.x + b.nx * (b.hx + 2.4), z: b.z + b.nz * (b.hx + 2.4) });
  const L = spots.flatMap((s, k) => Array.from({ length: 7 }, (_, i) => { const a = i * 2.4 + k, r = .5 + (i * 37 % 10) * .17; return { s, hx: s.x + Math.cos(a) * r, hz: s.z + Math.sin(a) * r, x: s.x + Math.cos(a) * r, z: s.z + Math.sin(a) * r, y: 0, yaw: a, vx: 0, vz: 0, vy: 0, fly: 0, t: i * .7, i }; }));
  const mat = new THREE.MeshStandardMaterial({ color: 0x737a86, roughness: .8, side: THREE.DoubleSide }), n = L.length;
  const inst = g => { const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
  const body = inst(new THREE.SphereGeometry(.075, 8, 6).scale(.8, .85, 1.7)), head = inst(new THREE.SphereGeometry(.043, 7, 5).scale(.9, 1.15, 1.1)), wg = new THREE.PlaneGeometry(.26, .15).rotateX(-Math.PI / 2).translate(.13, 0, 0), wL = inst(wg), wR = inst(wg.clone().rotateY(Math.PI));
  const m = new THREE.Matrix4(), b = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  return { list: L, update(dt, t, cam, pl) {
    let c = 0; for (const o of L) {
      if (Math.abs(o.x - cam.x) + Math.abs(o.z - cam.z) > 130) { if (o.fly) { Object.assign(o, { x: o.hx, z: o.hz, y: 0, fly: 0, vx: 0, vz: 0, vy: 0 }); } continue; }
      const dx = o.x - pl.x, dz = o.z - pl.z, d = Math.hypot(dx, dz);
      if (!o.fly && d < 5 + pl.speed * .7 && pl.speed > .8) { const a = Math.atan2(dz, dx) + (o.i - 3) * .25; o.fly = 1; o.t = 0; o.vx = Math.cos(a) * 5.5; o.vz = Math.sin(a) * 5.5; o.vy = 3.4 + o.i * .2; }
      if (o.fly) { o.t += dt; if (o.t > 2.2) { const a = Math.atan2(o.hz - o.z, o.hx - o.x), back = Math.hypot(o.hx - o.x, o.hz - o.z), ok = Math.hypot(o.hx - pl.x, o.hz - pl.z) > 13 || pl.speed < .5; const ta = ok ? a : a + 1.4, sp = Math.min(6, back * .8 + .6); o.vx += (Math.cos(ta) * sp - o.vx) * dt * 1.6; o.vz += (Math.sin(ta) * sp - o.vz) * dt * 1.6; o.vy += (((ok ? Math.min(6, back * .45) : 7) - o.y) - o.vy) * dt * 2; if (ok && back < .5 && o.y < .25) { o.fly = 0; o.y = 0; o.vx = o.vz = 0; } } o.x += o.vx * dt; o.z += o.vz * dt; o.y = Math.max(0, o.y + o.vy * dt); o.yaw = Math.atan2(o.vx, o.vz); }
      else { o.t += dt; const k = Math.floor(o.t * .5) * 12.9898 + o.i * 78.2, r = Math.abs(Math.sin(k) * 43758.5) % 1; if (r > .6) { o.yaw += (r - .8) * dt * 6; const x = o.x + Math.sin(o.yaw) * dt * .28, z = o.z + Math.cos(o.yaw) * dt * .28; if (Math.hypot(x - o.s.x, z - o.s.z) < 2.2 && !M.onRoad(x, z)) { o.x = x; o.z = z; } else o.yaw += 2 * dt * 3; } }
      const g = o.fly ? 0 : M.groundY(o.x, o.z), y = o.y + g + .1, peck = !o.fly && Math.sin(t * 5 + o.i * 2) > .55;
      e.set(o.fly ? -.25 : 0, o.yaw, 0); m.compose(p.set(o.x, y, o.z), q.setFromEuler(e), one); body.setMatrixAt(c, m); head.setMatrixAt(c, b.makeTranslation(0, peck ? -.03 : .062, peck ? .125 : .1).premultiply(m));
      const f = o.fly ? Math.sin(t * 26 + o.i) * .95 : 0; if (o.fly) { b.makeRotationZ(f).premultiply(m); wL.setMatrixAt(c, b); b.makeRotationZ(-f).premultiply(m); wR.setMatrixAt(c, b); } else { b.makeScale(.001, .001, .001).premultiply(m); wL.setMatrixAt(c, b); wR.setMatrixAt(c, b); } c++;
    }
    for (const i of [body, head, wL, wR]) { i.count = c; i.instanceMatrix.needsUpdate = true; i.visible = c > 0; }
  } };
}

export function radars(scene) { // cabines grises à bandes, au bord des grands axes
  const g = [new THREE.BoxGeometry(.42, 1.35, .42).translate(0, 1.0, 0), new THREE.BoxGeometry(.5, .34, .5).translate(0, .17, 0)], grey = new THREE.MeshStandardMaterial({ color: 0x7d848a, roughness: .5, metalness: .4 }), dark = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: .15 }), yel = new THREE.MeshStandardMaterial({ color: 0xf0b820, roughness: .6 });
  for (const r of M.radars) { const o = new THREE.Group(); for (const x of g) { const m = new THREE.Mesh(x, grey); m.castShadow = true; o.add(m); } const w = new THREE.Mesh(new THREE.BoxGeometry(.3, .5, .02).translate(0, 1.35, .215), dark), s = new THREE.Mesh(new THREE.BoxGeometry(.43, .1, .43).translate(0, .75, 0), yel); o.add(w, s, w.clone()); o.children[4].rotation.y = Math.PI; o.position.set(r.x, M.KERB, r.z); o.rotation.y = Math.atan2(r.e.ux, r.e.uz); scene.add(o); }
}

// permis : 12 points, on en perd par infraction, on en regagne un par kilomètre propre
export class Licence {
  constructor(opt, say) { this.p = opt.pts ?? 12; this.opt = opt; this.say = say; this.km = 0; this.cool = {}; this.side = 0; }
  save() { this.opt.pts = this.p; localStorage.setItem('villeVivante', JSON.stringify(this.opt)); }
  lose(n, why, key, wait = 5) { const now = performance.now() / 1000; if (now < (this.cool[key] || 0)) return false; this.cool[key] = now + wait; this.km = 0; this.p -= n; if (this.p <= 0) { this.p = 12; this.say(why + '  Permis retiré ! Après un stage, tu repars avec 12 points', 5); } else this.say(why + `  −${n} point${n > 1 ? 's' : ''}`, 3); this.save(); return true; }
  drive(d) { this.km += d; if (this.km > 1000) { this.km = 0; if (this.p < 12) { this.p++; this.save(); this.say('1 km sans faute : +1 point sur ton permis'); } } }
}
