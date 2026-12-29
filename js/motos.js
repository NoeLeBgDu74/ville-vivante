// MOTOS : modèles (Honda CRF 450, Suzuki GSX-R 750, Suzuki GSX 750), pilotes casqués, figures des PNJ, moto du joueur.
import * as THREE from 'three';
import { loader, buildCar } from './cars.js';
export { npcTricks, clearAhead } from './motoTricks.js';

export const MOTOS = [
  { id: 'suzuki-gsxr-750', moto: true, name: 'Suzuki GSX-R 750', hp: 145, kg: 205, colors: [0xffffff], w: .8, seat: [.80, -.42], bar: [.85, .34, .29], peg: [.36, -.34], tuck: .55, head: [.80, .85], tail: [.835, -1.02], bf: [.31, 1.025, .645], br: [.095, .817, -.915] },
  { id: 'suzuki-gsx-750', moto: true, name: 'Suzuki GSX 750', hp: 105, kg: 225, colors: [0xa8161c, 0x1c3f8a, 0x15171a, 0xd9a21a, 0xe6e6e2], w: .8, seat: [.82, -.36], bar: [.91, .35, .33], peg: [.38, -.20], tuck: .42, head: [.82, .90], tail: [1.02, -.93], bf: [.335, 1.10, .70], br: [.12, 1.01, -.89] },
  { id: 'honda-crf-450', moto: true, name: 'Honda CRF 450', hp: 60, kg: 125, colors: [0xffffff], w: .5, seat: [.93, -.30], bar: [1.29, .20, .36], peg: [.42, -.12], tuck: .05, head: [.98, .565], tail: [.98, -.715], bf: [.19, .98, .47], br: [.15, .965, -.665], kit: true },
];
// head / tail : [hauteur, z] de l'optique ; bf / br : clignotants avant / arrière [écart, hauteur, z], relevés sur les modèles.
// kit : la CRF est une moto de compétition sans éclairage ; on lui ajoute un vrai kit route (phare, feu, clignotants).
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- pilote ----------
// articulations (repère moto : +z devant, +x à gauche) ; back = recul du buste, stand = debout sur les repose-pieds
export function pose(s, back = 0, stand = 0) {
  const T = Math.max(0, s.tuck - back * .5), sy = s.seat[0] + stand * .30, sz = s.seat[1] + stand * .16 - back * .10, P = {}, a = .16 + T * .95 - back * .18 + stand * .22, up = .50;
  P.hip = V3(0, sy + .09, sz); P.chest = V3(0, P.hip.y + Math.cos(a) * up, sz + Math.sin(a) * up); P.head = V3(0, P.chest.y + .24 * Math.cos(a * .45), P.chest.z + .06 + .24 * Math.sin(a * .7)); P.a = a;
  for (const [k, q] of [['l', 1], ['r', -1]]) {
    P[k + 'S'] = V3(.185 * q, P.chest.y - .03, P.chest.z + .01); P[k + 'H'] = V3(s.bar[2] * q, s.bar[0], s.bar[1]);
    P[k + 'E'] = elbow(P[k + 'S'], P[k + 'H'], .31, .30, V3(.55 * q, -.75, -.2));
    P[k + 'T'] = V3(.10 * q, P.hip.y - .02, sz + .02); P[k + 'F'] = V3(.185 * q, s.peg[0] + .09, s.peg[1]); P[k + 'K'] = elbow(P[k + 'T'], P[k + 'F'], .44, .43, V3(.18 * q, .25, 1));
  } return P;
}
function elbow(a, b, l1, l2, dir) { // articulation à deux os
  const d = b.clone().sub(a), L = Math.min(d.length(), l1 + l2 - .005), u = d.clone().normalize(), x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), n = dir.clone().addScaledVector(u, -dir.dot(u)).normalize(); return a.clone().addScaledVector(u, x).addScaledVector(n, h);
}
const SUIT = [1, 1, 1], BLACK = [.03, .03, .035], HELM = [.86, .86, .84], VISOR = [.015, .018, .03];
const Y = V3(0, 1, 0), limb = (a, b, r, c, seg = 7) => { const d = b.clone().sub(a), L = d.length(), g = new THREE.CapsuleGeometry(r, L, 3, seg), m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), V3(1, 1, 1)); return [g.applyMatrix4(m), c]; };
const shape = (g, pos, q, c, s = V3(1, 1, 1)) => [g.applyMatrix4(new THREE.Matrix4().compose(pos, q, s)), c];
function bodyGeo(P, part) { // part : 'body' ou 'head'
  const L = [], qa = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), P.a), qh = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), P.a * .18);
  if (part === 'head') { L.push(shape(new THREE.SphereGeometry(.142, 16, 12), P.head, qh, HELM, V3(.95, 1.04, 1.12)), shape(new THREE.SphereGeometry(.146, 14, 8, Math.PI * .5 - 1.0, 2.0, 1.12, .62), P.head, qh, VISOR, V3(.95, 1.04, 1.12)), shape(new THREE.BoxGeometry(.13, .06, .07), P.head.clone().add(V3(0, -.095, .125).applyQuaternion(qh)), qh, HELM), limb(P.chest, P.head.clone().add(V3(0, -.08, -.02)), .058, BLACK)); }
  else {
    const mid = P.hip.clone().lerp(P.chest, .52); L.push(shape(new THREE.CapsuleGeometry(.155, .30, 4, 10), mid, qa, SUIT, V3(1.16, 1, .74)), shape(new THREE.SphereGeometry(.17, 10, 8), P.hip, qa, SUIT, V3(1.0, .72, .95)), shape(new THREE.BoxGeometry(.27, .33, .10), P.hip.clone().lerp(P.chest, .72).add(V3(0, .02, -.135).applyQuaternion(qa)), qa, BLACK));
    for (const k of ['l', 'r']) { L.push(limb(P[k + 'S'], P[k + 'E'], .055, SUIT), limb(P[k + 'E'], P[k + 'H'], .044, SUIT), limb(P[k + 'T'], P[k + 'K'], .083, BLACK), limb(P[k + 'K'], P[k + 'F'], .058, BLACK), shape(new THREE.SphereGeometry(.052, 8, 6), P[k + 'H'], qh, BLACK), shape(new THREE.BoxGeometry(.09, .09, .27), P[k + 'F'].clone().add(V3(0, -.055, .06)), new THREE.Quaternion(), BLACK)); }
  }
  const p = [], n = [], c = []; for (const [g0, col] of L) { const g = g0.index ? g0.toNonIndexed() : g0; p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) c.push(...col); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
}
export const riderParts = (s, back, stand) => { const P = pose(s, back, stand), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62 }); mat.name = 'rider'; return [{ geo: bodyGeo(P, 'body'), mat, key: 'rider' }, { geo: bodyGeo(P, 'head'), mat: Object.assign(mat.clone(), { roughness: .22 }), key: 'riderHead' }]; };

function kit(s) { const L = [], q0 = new THREE.Quaternion(), box = (w, h, d, x, y, z, c) => L.push(shape(new THREE.BoxGeometry(w, h, d), V3(x, y, z), q0, c)), D = [.03, .03, .035], AMB = [.9, .32, .03]; box(.2, .19, .1, 0, s.head[0], s.head[1] - .07, [.35, .02, .02]); box(.14, .11, .02, 0, s.head[0], s.head[1] - .016, [.75, .8, .85]); box(.11, .035, .05, 0, s.tail[0], s.tail[1] + .032, [.45, .01, .01]); box(.05, .06, .1, 0, s.tail[0] + .02, s.tail[1] + .08, D); for (const e of [-1, 1]) for (const b of [s.bf, s.br]) { box(b[0] - .02, .014, .014, e * b[0] / 2, b[1], b[2] - Math.sign(b[2]) * .02, D); box(.055, .035, .032, e * b[0], b[1], b[2] - Math.sign(b[2]) * .02, AMB); } const p = [], n = [], c = []; for (const [g0, k] of L) { const g = g0.toNonIndexed(); p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) c.push(...k); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return { geo, mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3 }), key: 'misc' }; }

// ---------- chargement : même format que loadModel (cars.js) ----------
export async function loadMoto(spec, lod) {
  const g = await loader.loadAsync('models/motos/' + spec.id + (lod ? '.lod' : '') + '.glb'), S = g.scene; S.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(S), sz = box.getSize(V3(0, 0, 0));
  const parts = [], wheels = []; const bake = (o, inv) => { const geo = o.geometry.clone(), m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), full = k => { const a = geo.attributes[k]; if (!a) return; const s = a.itemSize, b = new Float32Array(a.count * s); for (let i = 0; i < a.count; i++) for (let j = 0; j < s; j++) b[i * s + j] = a.getComponent(i, j); geo.setAttribute(k, new THREE.BufferAttribute(b, s)); }; ['position', 'normal', 'uv', 'color'].forEach(full); geo.applyMatrix4(m); geo.normalizeNormals();
    const k0 = o.material.name.split(':')[0], key = k0 === 'tex' ? 'tex' + o.material.name : k0, map = o.material.map; const mat = key === 'glass' ? new THREE.MeshStandardMaterial({ color: 0x1a2228, metalness: .3, roughness: .06, transparent: true, opacity: .55, depthWrite: false }) : key === 'paint' ? new THREE.MeshStandardMaterial({ metalness: .4, roughness: .26 }) : new THREE.MeshStandardMaterial({ map: map || null, vertexColors: !map, metalness: map ? .15 : .35, roughness: map ? .38 : .45 }); mat.side = THREE.DoubleSide; mat.name = key; return { geo, mat, key }; };
  const I = new THREE.Matrix4(); for (const w of S.children) { const wheel = w.name === 'wf' || w.name === 'wr', out = []; w.traverse(o => { if (o.isMesh) out.push(bake(o, wheel ? w.matrixWorld.clone().invert() : I)); }); if (wheel) wheels[w.name === 'wf' ? 0 : 1] = { x: 0, z: w.position.z, r: w.position.y, parts: out }; else parts.push(...out); }
  if (spec.kit) parts.push(kit(spec)); if (!lod) spec._ax = wheels.map(w => [w.r, w.z]); parts.push(...riderParts(spec));
  return { spec, parts, wheels: lod ? [] : wheels, width: sz.x, height: box.max.y, length: sz.z, wb: lod ? 1.45 : wheels[0].z - wheels[1].z, zc: 0, mid: (box.max.z + box.min.z) / 2, mats: [] };
}

// ---------- pose : inclinaison (lean > 0 = à droite) et cabrage (wh > 0 = roue avant levée, < 0 = roue arrière) ----------
const _r = new THREE.Matrix4(), _t = new THREE.Matrix4();
export function motoMatrix(out, x, y, z, yaw, lean, wh, ax, pitch = 0) { // ax : [[rayon, z] avant, [rayon, z] arrière]
  out.makeRotationY(yaw).setPosition(x, y, z); if (pitch) out.multiply(_r.makeRotationX(pitch)); if (lean) out.multiply(_r.makeRotationZ(lean));
  if (wh) { const [r, zz] = wh > 0 ? ax[1] : ax[0]; out.multiply(_t.makeTranslation(0, r, zz)).multiply(_r.makeRotationX(-wh)).multiply(_t.makeTranslation(0, -r, -zz)); } // autour de l'essieu qui reste au sol
  return out;
}

// ---------- moto du joueur ----------
export class PlayerMoto {
  constructor(f, color) { // f = entrée de fleet.F ; root à ajouter dans carG
    const s = this.s = f.s; this.f = f; this.ax = s._ax; this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; this.bike = buildCar(f.hi, color ?? 0xffffff); this.root.add(this.bike); this.wheels = this.bike.userData.wheels; this.tint = [];
    f.hi.parts.forEach((p, i) => { const o = this.bike.children[i]; if (p.key.startsWith('rider')) o.visible = false; if (p.key === 'paint') this.tint.push(o); });
    this.rig = {}; for (const [n, b, st] of [['sit', 0, 0], ['back', 1, 0], ['stand', .2, 1]]) { const g = new THREE.Group(); for (const p of riderParts(s, b, st)) { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = true; m.name = p.key; if (p.key === 'rider') m.material.color.set(0xb3222a); g.add(m); } this.root.add(g); this.rig[n] = g; }
    // passe d'une pose à l'autre par interpolation des sommets (mêmes topologies)
    this.live = this.rig.sit; this.src = Object.fromEntries(Object.entries(this.rig).map(([k, g]) => [k, g.children.map(m => [m.geometry.attributes.position.array.slice(), m.geometry.attributes.normal.array.slice()])])); this.rig.back.visible = this.rig.stand.visible = false; this.kb = this.ks = 0; this.last = [-1, -1]; this.lean = 0; const P = pose(s); this.eye = V3(0, P.head.y + .02, P.head.z - .02); this.wr = 0; this.wf = 0;
  }
  // à appeler à chaque image après avoir placé carG (position + lacet + pente du sol seulement)
  update(pl, dt, helmet) {
    let L = pl.lean || 0; if (pl.moSeen === pl.moT) { let d = pl.th - (this.th0 ?? pl.th); d = Math.atan2(Math.sin(d), Math.cos(d)); L = Math.atan(pl.speed * d / Math.max(dt, .001) / 9.81); this.lean += (Math.max(-.7, Math.min(.7, L)) - this.lean) * Math.min(1, dt * 5); } else this.lean = L; this.th0 = pl.th; pl.moSeen = pl.moT;
    const fall = pl.fallen ? pl.fallen.k : 0; motoMatrix(this.root.matrix, 0, fall * .12, 0, 0, this.lean + (pl.fallen ? pl.fallen.side * 1.38 * fall : 0), (pl.wheelie || 0) * (1 - fall), this.ax); this.root.matrixWorldNeedsUpdate = true;
    const [f, r] = this.wheels; r.rotation.set(pl.rotR ?? pl.rot, 0, 0); f.rotation.set(pl.rotF ?? pl.rot, -pl.steer, 0, 'YXZ');
    const e = Math.min(1, dt * 6), kb = Math.min(1, Math.max(0, (pl.wheelie || 0) * 1.6)); this.kb += (kb - this.kb) * e; this.ks += ((pl.fallen ? fall : pl.stand || 0) - this.ks) * e; if (Math.abs(this.kb - this.last[0]) + Math.abs(this.ks - this.last[1]) > .004) { this.last = [this.kb, this.ks]; this.morph(); }
    const g = this.live; g.children[1].visible = !helmet; g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); if (fall) { g.position.set(pl.fallen.side * .04 * fall, .55 * fall, -.35 * fall); g.rotation.set(.25 * fall, 0, 0); }
  }
  morph() { const S = this.src, k = this.ks, b = this.kb * (1 - k), a = 1 - b - k; this.live.children.forEach((m, i) => { for (const [j, at] of [[0, m.geometry.attributes.position], [1, m.geometry.attributes.normal]]) { const A = at.array, x = S.sit[i][j], y = S.back[i][j], z = S.stand[i][j]; for (let q = 0; q < A.length; q++) A[q] = x[q] * a + y[q] * b + z[q] * k; at.needsUpdate = true; } }); }
}
export const motoK = f => ({ moto: true, m: f.s.kg + 80, kg: f.s.kg, hp: f.s.hp, wb: f.hi.wb, mu: 1.12, WR: f.hi.wheels[1].r, FD: 4.6, hx: Math.max(.4, f.hi.width / 2 - .04), hz: f.hi.length / 2, cgh: f.s.id.includes('crf') ? .74 : .66 });
