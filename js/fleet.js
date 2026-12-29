// Affichage du parc : trafic + voitures garées, en instances (détaillées de près, allégées de loin)
import * as THREE from 'three';
import * as M from './map.js';
import { MODELS, loadModel } from './cars.js';
const HI = 14, LO = 110, m4 = new THREE.Matrix4(), w4 = new THREE.Matrix4(), l4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color(), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere();
export async function loadFleet(scene, onStep) {
  const F = []; for (const s of MODELS) { const [hi, lo] = await Promise.all([loadModel(s), loadModel(s, true)]); F.push({ s, hi, lo }); onStep?.(s.name); }
  const inst = (g, mat, n, sh) => { const im = new THREE.InstancedMesh(g, mat, n); im.count = 0; im.frustumCulled = false; im.castShadow = sh; im.receiveShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.setColorAt(0, col.set(0xffffff)); if (mat.transparent) im.renderOrder = 2; scene.add(im); return im; };
  for (const f of F) { f.H = f.hi.parts.map(a => ({ im: inst(a.geo, a.mat, HI, a.key !== 'glass'), tint: a.key === 'paint' || a.key.startsWith('tex') })); f.L = f.lo.parts.map(a => ({ im: inst(a.geo, a.mat, LO, a.key !== 'glass'), tint: a.key === 'paint' || a.key.startsWith('tex') })); f.W = f.hi.wheels.map(w => w.parts.map(a => inst(a.geo, a.mat, HI, false))); }
  // conducteurs : buste + tête, visibles à travers les vitres
  const dg = (() => { const a = new THREE.SphereGeometry(.115, 10, 8).scale(.9, 1.12, 1).toNonIndexed(), h = new THREE.SphereGeometry(.125, 10, 8, 0, 6.3, 0, 1.5).translate(0, .015, -.012).toNonIndexed(), b = new THREE.CapsuleGeometry(.17, .3, 3, 10).scale(1.15, 1, .7).translate(0, -.4, -.03).toNonIndexed(), arm = s => new THREE.CapsuleGeometry(.045, .36, 2, 6).rotateX(1.25).translate(.17 * s, -.3, .22).toNonIndexed(), P = [], N = [], C = []; for (const [g, c] of [[a, [.72, .5, .38]], [h, [.09, .06, .04]], [b, [1, 1, 1]], [arm(1), [1, 1, 1]], [arm(-1), [1, 1, 1]]]) { P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) C.push(...c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g; })();
  const drv = inst(dg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), 60, false), DC = [0x5a6f8c, 0x8a3b34, 0xd8d2c4, 0x35503f, 0x3a3a40, 0xb48a4a, 0xa9b7c4];
  const SEAT = { 'vw-transporter': [.4, 1.38, 1.1], 'mercedes-sprinter': [.45, 1.75, 1.1], 'renault-scenic': [.38, 1.24, .2], 'citroen-xsara': [.38, 1.24, .2], 'renault-twingo': [.34, 1.13, .12] };
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, .14, .24), new THREE.MeshStandardMaterial({ color: 0x1b4fd8, emissive: 0x0a2a9a, roughness: .2 })); bar.visible = false; scene.add(bar);
  // halos : feux stop, clignotants, phares
  const gt = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: gt, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }), 700); glow.frustumCulled = false; glow.renderOrder = 5; glow.setColorAt(0, col); scene.add(glow); let gn = 0;
  const addGlow = (x, y, z, yaw, s, c) => { if (gn >= 700) return; e.set(0, yaw, 0); glow.setMatrixAt(gn, l4.compose(p.set(x, y, z), q.setFromEuler(e), new THREE.Vector3(s, s, s))); glow.setColorAt(gn++, col.setHex(c)); };
  // voitures garées : modèle et couleur choisis une fois pour toutes ; les fourgons en livraison / en panne aussi
  const van = MODELS.findIndex(m => /sprinter/.test(m.id)); let tw = 0; const cum = MODELS.map(m => tw += /sprinter|combi/i.test(m.name) ? m.w * .3 : m.w);
  const stat = M.parked.map(o => { const r = o.m * tw; let k = cum.findIndex(c => c >= r); return { x: o.x, z: o.z, ux: o.ux, uz: o.uz, k, col: o.col, o, parked: true, y: 0, X: o.x, Z: o.z, UX: o.ux, UZ: o.uz }; });
  for (const h of M.hazards) if (h.kind === 'livraison' || h.kind === 'panne') stat.push({ x: h.x, z: h.z, ux: h.ux, uz: h.uz, k: h.kind === 'panne' ? 1 : van, col: .1, o: h, hazard: true, y: 0, X: h.x, Z: h.z, UX: h.ux, UZ: h.uz });
  // chaque voiture garée prend le vrai gabarit de son modèle
  for (const s of stat) { const f = F[s.k]; s.o.hx = Math.min(.95, f.hi.width / 2); s.o.hz = f.hi.length / 2; }
  const specs = F.map(f => ({ name: f.s.name, length: f.hi.length, width: Math.min(1.95, f.hi.width - (/206|megane|scenic|306|xsara|uno|twingo/.test(f.s.id) ? .18 : 0)), wb: f.hi.wb, w: f.s.w }));
  const put = (f, c, d2, near) => {
    const hi = d2 < near * near && f.H[0].im.count < HI; e.set(c.pitch || 0, Math.atan2(c.UX, c.UZ), c.roll || 0); q.setFromEuler(e); p.set(c.X - c.UX * f.hi.zc, c.y || 0, c.Z - c.UZ * f.hi.zc); m4.compose(p, q, one); col.set(f.s.colors[Math.floor((c.col * 97.3 % 1) * f.s.colors.length)]);
    for (const a of hi ? f.H : f.L) { const i = a.im.count; if (i >= (hi ? HI : LO)) return; a.im.setMatrixAt(i, m4); if (a.tint) a.im.setColorAt(i, col); a.im.count++; }
    if (hi && !c.parked && drv.count < 60) { const t = SEAT[f.s.id] || [.36, f.hi.height * .775, -.05]; w4.makeTranslation(t[0], t[1], t[2]).premultiply(m4); drv.setMatrixAt(drv.count, w4); drv.setColorAt(drv.count++, col.set(DC[Math.floor(c.col * 53 % 1 * DC.length)])); }
    if (hi) f.W.forEach((ps, wi) => { const w = f.hi.wheels[wi]; e.set(c.rot || 0, wi < 2 ? -(c.steer || 0) : 0, 0); w4.compose(p.set(w.x, w.r, w.z), q.setFromEuler(e), one).premultiply(m4); for (const im of ps) { im.setMatrixAt(im.count++, w4); } });
  };
  return { specs, F, stat, SEAT, addGlow, update(cars, cam, t, dt, { near = 42, far = 260, night = 0 } = {}) {
    for (const f of F) { for (const a of f.H) a.im.count = 0; for (const a of f.L) a.im.count = 0; for (const w of f.W) for (const im of w) im.count = 0; } gn = 0; drv.count = 0; bar.visible = false;
    fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const cx = cam.position.x, cz = cam.position.z, blink = t % .8 < .42, vis = [];
    const test = (c, k) => { const dx = c.x - cx, dz = c.z - cz, d2 = dx * dx + dz * dz; if (d2 > far * far) return; if (d2 > 30 * 30) { sph.center.set(c.x, 1, c.z); sph.radius = 5; if (!fr.intersectsSphere(sph)) return; } vis.push([d2, c, k]); };
    for (const c of cars) { if (c.self) continue; c.rot = (c.rot || 0) + c.v * dt / F[c.k].hi.wheels[0]?.r || 0; const tp = Math.max(-.03, Math.min(.03, -(c.a || 0) * .006)), tr = Math.max(-.045, Math.min(.045, (c.yawRate || 0) / Math.max(dt, .001) * c.v * .0022)); c.pitch = (c.pitch || 0) + (tp - (c.pitch || 0)) * .1; c.roll = (c.roll || 0) + (tr - (c.roll || 0)) * .08; test(c, c.k); }
    for (const s of stat) test(s, s.k); vis.sort((a, b) => a[0] - b[0]);
    for (const [d2, c, k] of vis) { const f = F[k]; put(f, c, d2, near); if (c.parked) continue; const yaw = Math.atan2(c.UX, c.UZ), L = f.hi.length / 2, W = f.hi.width / 2 - .3, H = f.hi.height > 1.8 ? .85 : .72;
      const at = (l, s, y, z, c2, back) => addGlow(c.X + c.UX * l - c.UZ * s, y, c.Z + c.UZ * l + c.UX * s, yaw + (back ? Math.PI : 0), z, c2);
      const stop = c.a < -.6 || c.v < .1 && !c.parked; for (const s of [-W, W]) { if (stop && !c.hazard) at(-L - .03, s, H, .5, 0xff1408, true); else if (night) at(-L - .03, s, H, .32, 0x8a0a04, true); if (night) at(L + .04, s * .95, .66, .85, 0xfff0d0); }
      if (c.amb) { bar.visible = true; bar.position.set(c.X + c.UX * 1.5, f.hi.height + .06, c.Z + c.UZ * 1.5); bar.rotation.y = yaw; if (c.siren) { const b = t * 5 % 1; for (const s of [-.62, .62]) if ((s < 0) === (b < .5)) for (const k of [0, Math.PI]) addGlow(c.X + c.UX * 1.5 - c.UZ * s + Math.sin(yaw + k) * .16, f.hi.height + .1, c.Z + c.UZ * 1.5 + c.UX * s + Math.cos(yaw + k) * .16, yaw + k, 2.4, 0x2a62ff); } }
      const bl = c.hazard ? 2 : c.blinker; if (bl && blink) for (const s of bl === 2 ? [-1, 1] : [bl]) { at(L + .03, s * W, .62, .45, 0xff8a10); at(-L - .04, s * (W - .05), H - .1, .45, 0xff8a10, true); } }
    for (const f of F) for (const a of [...f.H, ...f.L]) { a.im.instanceMatrix.needsUpdate = true; if (a.tint) a.im.instanceColor.needsUpdate = true; a.im.visible = a.im.count > 0; } for (const f of F) for (const w of f.W) for (const im of w) { im.instanceMatrix.needsUpdate = true; im.visible = im.count > 0; }
    drv.instanceMatrix.needsUpdate = drv.instanceColor.needsUpdate = true; this.visible = vis.length;
  }, endGlow() { glow.count = gn; glow.instanceMatrix.needsUpdate = true; glow.instanceColor.needsUpdate = true; } };
}
