// Vraies voitures : prépare chaque GLB (orientation, échelle, roues découpées) puis le « cuit » en quelques maillages instanciables.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { prepareModel } from './modelPrep.js';
import { LAMPS, depthAt } from './lamps.js';

const PAL = [0xb9bcc0, 0x8a9096, 0x1b1d20, 0xe9e9e6, 0x7a1418, 0x1d3a63, 0x27543f, 0x5b7fa6, 0xc9b98f, 0x3f4247];
// paint : matériaux de carrosserie (teintés par véhicule) ; colors : null = couleur d'origine conservée
export const MODELS = [
  { id: 'peugeot-206', hp: 75, kg: 950, name: 'Peugeot 206', length: 3.83, wheelR: .30, paint: /^body__|NO_BUMPERS|Boot/, colors: PAL, w: 3 },
  { id: 'peugeot-306', clean: 1.12, hp: 280, kg: 960, name: 'Peugeot 306 Maxi', length: 4.03, yaw: .152, wheelR: .32, drop: /^Material$/, colors: [0xffffff], w: 2 },
  { id: 'renault-twingo', hp: 60, kg: 820, name: 'Renault Twingo', length: 3.43, wheelR: .28, flip: true, paint: /^object_1[57]$/, colors: [0x2a3f9e, 0x1f7a4d, 0xc9a21c, 0x8f1f2c, 0x6b3a86, 0x2f8f9a], w: 2 },
  { id: 'renault-megane', hp: 110, kg: 1240, name: 'Renault Mégane', length: 4.5, wheelR: .32, paint: /^Body$/, colors: PAL, w: 2 },
  { id: 'renault-scenic', hp: 105, kg: 1350, name: 'Renault Scénic', length: 4.26, wheelR: .32, colors: [0xffffff], w: 2 },
  { id: 'citroen-xsara', hp: 110, kg: 1280, name: 'Citroën Xsara Picasso', length: 4.28, wheelR: .31, paint: /material_0/, colors: PAL, w: 2 },
  { id: 'fiat-uno', hp: 116, kg: 845, name: 'Fiat Uno Turbo', length: 3.69, wheelR: .28, paint: /^paint$/, colors: PAL, w: 1.5 },
  { id: 'kia-soul', hp: 140, kg: 1350, name: 'Kia Soul', flip: true, length: 4.2, wheelR: .32, colors: [0xffffff], w: 1 },
  { id: 'toyota-corolla', hp: 75, kg: 900, name: 'Toyota Corolla', length: 4.0, wheelR: .29, paint: /^body$/, colors: PAL, w: 1 },
  { id: 'vw-transporter', hp: 50, kg: 1050, name: 'VW Combi T1', length: 4.28, wheelR: .33, paint: /Blue_Car_Paint/, colors: [0x2f6d8c, 0xa33a28, 0x4d7a55, 0xc98d2b], w: .7 },
  { id: 'mercedes-sprinter', tyre: true, hp: 150, kg: 2200, name: 'Mercedes Sprinter', length: 5.6, wheelR: .35, drop: /Color_A13/, paint: /^Color_A01_1$/, colors: [0xf0f0ec, 0xf0f0ec, 0xc9ccd0, 0xd9a514, 0x23415f], w: 1, mat: { 'Glass|^Material': 0x0c1114, 'Color_A11|Color_B02': 0x17181a, 'Color_A10': 0x3a3d41, 'Color_A25|Color_A01$|Color_A07': 0x8d939a, 'Color_A2': 0x8a0a08 } },
  { id: 'mclaren-720s', hp: 720, kg: 1420, name: 'McLaren 720S', flip: true, length: 4.54, wheelR: .34, colors: [0xffffff], w: .4, sport: true, eng: 'v8' },
  { id: 'lamborghini-aventador-svj', hp: 770, kg: 1525, name: 'Lamborghini Aventador SVJ', length: 4.94, wheelR: .35, paint: /CARROSSERIE|Material.004/, colors: [0x6fae1a, 0xe8b800, 0xd9d9d6, 0x14161a, 0x3b1d8f], w: .35, sport: true, eng: 'v12' },
  { id: 'porsche-911-gt3', hp: 510, kg: 1435, name: 'Porsche 911 GT3', length: 4.57, wheelR: .34, paint: /EXT_Carpaint/, colors: [0xc9c9c6, 0xd61f1f, 0x1c5fb8, 0xf2c200, 0x111316], w: .5, sport: true, eng: 'flat6' },
];
export const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);

const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
// ajoute les triangles d'un mesh (repère `inv`) dans un seau
function pushMesh(bucket, o, inv, white) {
  const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, idx = g.index;
  const mw = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); _nm.getNormalMatrix(mw);
  const c = white ? { r: 1, g: 1, b: 1 } : o.material.color, map = new Map(), n = idx ? idx.count : pos.count, flip = mw.determinant() < 0, tri = [];
  for (let k = 0; k < n; k++) {
    const i = idx ? idx.getX(k) : k; let j = map.get(i);
    if (j === undefined) {
      j = bucket.p.length / 3; map.set(i, j);
      _p.fromBufferAttribute(pos, i).applyMatrix4(mw); bucket.p.push(_p.x, _p.y, _p.z);
      if (nor) { _n.fromBufferAttribute(nor, i).applyMatrix3(_nm).normalize(); bucket.n.push(_n.x, _n.y, _n.z); } else bucket.n.push(0, 1, 0);
      bucket.c.push(c.r, c.g, c.b); bucket.u.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    }
    tri.push(j);
    if (tri.length === 3) { flip ? bucket.i.push(tri[0], tri[2], tri[1]) : bucket.i.push(...tri); tri.length = 0; }
  }
}
function toGeo(b) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setIndex(b.i); return g;
}
export async function loadModel(spec, lod) {
  const g = await loader.loadAsync('models/cars/' + spec.id + (lod ? '.lod' : '') + '.glb');
  const M = prepareModel(g.scene, { ...spec, paintMats: [] });
  M.root.updateMatrixWorld(true);
  if (lod) { const no = new Map(); M.wheels.forEach(w => w.pivot.traverse(o => o.isMesh && (o.material = o.material.clone(), o.material.color.setScalar(.03), o.material.map = null, o.material.name = 'roue'))); }
  const inWheel = new Map(); if (!lod) M.wheels.forEach((w, i) => w.pivot.traverse(o => inWheel.set(o, i)));
  const bake = pred => {
    const B = new Map();
    M.root.traverse(o => {
      if (!o.isMesh || !o.visible || !pred(o)) return; const mt = o.material, nm = mt.name || ''; if (spec.drop && spec.drop.test(nm)) return;
      const forced = spec.mat && Object.entries(spec.mat).find(([r]) => new RegExp(r).test(nm)); if (forced) mt.color.set(forced[1]);
      const glass = mt.transparent || (mt.transmission || 0) > 0 || mt.opacity < .95, paint = !pred.inv && spec.paint && spec.paint.test(nm);
      if (mt.opacity < .02) return;
      const key = mt.map ? 'tex' + mt.map.source.uuid : glass ? 'glass' : paint ? 'paint' : 'misc';
      if (!B.has(key)) B.set(key, { key, src: mt, p: [], n: [], c: [], u: [], i: [] });
      pushMesh(B.get(key), o, pred.inv || new THREE.Matrix4(), key === 'paint' || mt.map);
    });
    if (pred.r) for (const b of B.values()) if (!b.src.map) for (let i = 0; i < b.p.length; i += 3) { // roue unie → pneu noir, jante alu
      const q = Math.hypot(b.p[i + 1], b.p[i + 2]) / pred.r, lum = b.c[i] + b.c[i + 1] + b.c[i + 2]; const c = q > .68 ? .018 : lum > 1.2 ? .42 : null; if (c !== null) b.c[i] = b.c[i + 1] = b.c[i + 2] = c;
    }
    return [...B.values()].map(b => {
      let mat;
      if (b.key === 'paint') mat = new THREE.MeshStandardMaterial({ metalness: .45, roughness: .28 });
      else if (b.key === 'glass') mat = new THREE.MeshStandardMaterial({ color: 0x223038, metalness: .3, roughness: .06, transparent: true, opacity: .72, depthWrite: false });
      else if (b.src.map) mat = new THREE.MeshStandardMaterial({ map: b.src.map, metalness: .15, roughness: .42, alphaTest: b.src.transparent ? .3 : 0 });
      else mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .2, roughness: .5 });
      mat.side = THREE.DoubleSide; mat.name = b.key; mat.envMapIntensity = 1.0;
      return { geo: toGeo(b), mat, key: b.key };
    });
  };
  const parts = bake(o => !inWheel.has(o));
  if (!lod) for (const q of parts) { // débris de roue restés soudés à la caisse : tout triangle fixe dans le volume d'une roue disparaît
    const P = q.geo.attributes.position.array, I = q.geo.index.array, out = []; for (let i = 0; i < I.length; i += 3) { const inn = M.wheels.find(w => { for (let k = 0; k < 3; k++) { const o = I[i + k] * 3, x = Math.abs(P[o]) - Math.abs(w.x), y = P[o + 1] - w.r, z = P[o + 2] - w.z; if (P[o] * w.x < 0 || x < -.3 || x > .22 || Math.hypot(y, z) > w.r * (y > 0 ? spec.clean || 1 : y > -.3 * w.r ? spec.clean || 1.07 : 1.3)) return false; } return true; }); if (!inn) out.push(I[i], I[i + 1], I[i + 2]); else if (spec.tyre) for (let k = 0; k < 3; k++) { const o = I[i + k] * 3, N = q.geo.attributes.normal.array, L = inn.lost ||= { p: [], n: [], c: [], u: [], i: [] }; L.i.push(L.p.length / 3); L.p.push(P[o] - inn.x, P[o + 1] - inn.r, P[o + 2] - inn.z); L.n.push(N[o], N[o + 1], N[o + 2]); L.c.push(.018, .018, .018); L.u.push(0, 0); } }
    if (out.length < I.length) q.geo.setIndex(out); }
  const LL = LAMPS[spec.id]; if (LL?.lens) { // modèle livré sans feux arrière visibles : cabochons rouges et orange posés sur la carrosserie
    const b = { p: [], n: [], c: [], u: [], i: [] }, [w, h] = LL.lens; for (const [k, c] of [['t', [.42, .012, .01]], ['b', [.6, .17, .01]]]) for (const s of [-1, 1]) { const [x, y] = LL[k], n = b.p.length / 3; let z = 0; for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) z = Math.min(z, depthAt(parts, s * x + u * w, y + v * h * .5, -1) ?? 0); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { b.p.push(s * x + u * w, y + v * h * .5, z - .006); b.n.push(0, 0, -1); b.c.push(...c); b.u.push(0, 0); } b.i.push(n, n + 2, n + 1, n, n + 3, n + 2); }
    parts.push({ geo: toGeo(b), mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .25, side: THREE.DoubleSide, name: 'lens' }), key: 'lens' }); }
  const wheels = lod ? [] : M.wheels.map((w, i) => { const f = o => inWheel.get(o) === i; f.inv = w.pivot.matrixWorld.clone().invert(); f.r = w.r; const ps = bake(f); if (w.lost) ps.push({ geo: toGeo(w.lost), mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide, name: 'misc' }), key: 'misc' }); return { x: w.x, z: w.z, r: w.r, parts: ps }; });
  return { spec, parts, wheels, width: Math.min(M.width, 2.05), height: M.height, length: M.length, wb: M.wheels.length ? M.wheels[0].z - M.wheels[2].z : M.length * .6, zc: M.wheels.length ? (M.wheels[0].z + M.wheels[2].z) / 2 : 0, mats: [...new Set(g.parser.json.materials.map(m => m.name))] };
}
// un véhicule isolé (contrôle visuel)
export function buildCar(model, color = 0xffffff) {
  const g = new THREE.Group();
  const add = (parent, p) => { const mat = p.mat.clone(); if (p.key === 'paint' || p.key.startsWith('tex')) mat.color.set(color); const m = new THREE.Mesh(p.geo, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); };
  model.parts.forEach(p => add(g, p));
  g.userData.wheels = model.wheels.map(w => { const h = new THREE.Group(); h.position.set(w.x, w.r, w.z); w.parts.forEach(p => add(h, p)); g.add(h); return h; });
  return g;
}
