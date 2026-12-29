// Piétons : vrais personnages riggés dont les animations sont « cuites » dans une texture → des centaines pour 5 appels de dessin.
import * as THREE from 'three';
import { loader } from './cars.js';
const FILES = ['casual-man', 'woman-casual', 'beach-character', 'worker', 'punk'];
const CLIPS = [['Idle', 8], ['Walk', 16], ['Run', 12], ['Death', 12]]; const TOTAL = 48, OFF = [0, 8, 24, 36], NF = [8, 16, 12, 12];
async function bake(file, cap) {
  const g = await loader.loadAsync('models/people/' + file + '.glb'), root = g.scene, mix = new THREE.AnimationMixer(root), meshes = []; root.updateMatrixWorld(true);
  root.traverse(o => { if (o.isMesh && !/pistol|gun|sword/i.test(o.name)) meshes.push(o); });
  const find = n => g.animations.find(a => new RegExp('(^|[|_])' + n + '$', 'i').test(a.name)) || g.animations.find(a => a.name.includes(n));
  let V = 0; for (const m of meshes) V += m.geometry.attributes.position.count;
  const W = 2048, H = Math.ceil(V * TOTAL / W), P = new Float32Array(W * H * 4), v = new THREE.Vector3(), idx = [], col = [], part = []; let base = 0;
  const names = []; for (const m of meshes) { const n = m.geometry.attributes.position.count, ix = m.geometry.index, c = m.material.color; for (let i = 0; i < (ix ? ix.count : n); i++) idx.push(base + (ix ? ix.getX(i) : i)); for (let i = 0; i < n; i++) { col.push(c.r, c.g, c.b); names.push(m.material.name); } base += n; }
  let y0 = 0, sc = 1, act = null;
  CLIPS.forEach(([nm, nf], ci) => {
    const clip = find(nm); if (act) act.stop(); mix.stopAllAction(); act = mix.clipAction(clip); act.reset().play();
    for (let f = 0; f < nf; f++) {
      const t = ci === 3 ? Math.min(clip.duration * .98, clip.duration * f / (nf - 1)) : clip.duration * f / nf; mix.setTime(t); root.updateMatrixWorld(true); let b = 0;
      for (const m of meshes) { m.skeleton?.update(); const n = m.geometry.attributes.position.count; for (let i = 0; i < n; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); const k = ((OFF[ci] + f) * V + b + i) * 4; P[k] = v.x; P[k + 1] = v.y; P[k + 2] = v.z; P[k + 3] = 1; } b += n; }
      if (ci === 0 && f === 0) { let a = 1e9, z = -1e9; for (let i = 0; i < V; i++) { a = Math.min(a, P[i * 4 + 1]); z = Math.max(z, P[i * 4 + 1]); } y0 = a; sc = 1.74 / (z - a); }
    }
  });
  for (let i = 0; i < V * TOTAL; i++) { P[i * 4] *= sc; P[i * 4 + 1] = (P[i * 4 + 1] - y0) * sc; P[i * 4 + 2] *= sc; }
  // recentre chaque image (animations avec déplacement)
  for (let f = 0; f < 36; f++) { let sx = 0, sz = 0; for (let i = 0; i < V; i++) { sx += P[(f * V + i) * 4]; sz += P[(f * V + i) * 4 + 2]; } sx /= V; sz /= V; for (let i = 0; i < V; i++) { P[(f * V + i) * 4] -= sx; P[(f * V + i) * 4 + 2] -= sz; } }
  // haut / bas teintables selon la hauteur moyenne du matériau
  const avg = {}; for (let i = 0; i < V; i++) { const a = avg[names[i]] ||= [0, 0]; a[0] += P[i * 4 + 1]; a[1]++; } for (let i = 0; i < V; i++) { const n = names[i], h = avg[n][0] / avg[n][1]; part.push(/skin|hair|eye|sock|shoe|earring/i.test(n) ? 0 : h > .95 ? 1 : h > .22 ? 2 : 0); }
  // normales par image
  const N = new Uint8Array(W * H * 4), acc = new Float32Array(V * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let f = 0; f < TOTAL; f++) { acc.fill(0); const o = f * V; for (let t = 0; t < idx.length; t += 3) { const [i, j, k] = [idx[t], idx[t + 1], idx[t + 2]]; a.fromArray(P, (o + i) * 4); b.fromArray(P, (o + j) * 4).sub(a); c.fromArray(P, (o + k) * 4).sub(a); b.cross(c); for (const q of [i, j, k]) { acc[q * 3] += b.x; acc[q * 3 + 1] += b.y; acc[q * 3 + 2] += b.z; } } for (let i = 0; i < V; i++) { a.fromArray(acc, i * 3).normalize(); const k = (o + i) * 4; N[k] = a.x * 127 + 128; N[k + 1] = a.y * 127 + 128; N[k + 2] = a.z * 127 + 128; N[k + 3] = 255; } }
  const tp = new THREE.DataTexture(P, W, H, THREE.RGBAFormat, THREE.FloatType), tn = new THREE.DataTexture(N, W, H, THREE.RGBAFormat); tp.needsUpdate = tn.needsUpdate = true;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P.slice(0, 0).length ? [] : Array.from({ length: V * 3 }, (_, i) => P[Math.floor(i / 3) * 4 + i % 3]), 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(V * 3).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); geo.setAttribute('vid', new THREE.Float32BufferAttribute(Array.from({ length: V }, (_, i) => i), 1)); geo.setIndex(idx);
  const fr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3), ct = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3), cb = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); fr.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('fr', fr); geo.setAttribute('ct', ct); geo.setAttribute('cb', cb);
  const patch = s => { s.uniforms.tp = { value: tp }; s.uniforms.tn = { value: tn };
    s.vertexShader = 'uniform sampler2D tp,tn; attribute float vid,part; attribute vec3 fr,ct,cb;\nivec2 tx(float f){int k=int(f)*' + V + '+int(vid);return ivec2(k%' + W + ',k/' + W + ');}\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=mix(texelFetch(tp,tx(fr.x),0).xyz,texelFetch(tp,tx(fr.y),0).xyz,fr.z);')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(texelFetch(tn,tx(fr.x),0).xyz*2.-1.);').replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR\nvColor=part>1.5?cb:part>.5?ct:vColor;\n#endif'); };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }); mat.onBeforeCompile = patch; mat.customProgramCacheKey = () => 'vat' + file;
  const im = new THREE.InstancedMesh(geo, mat, cap); im.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); im.customDepthMaterial.onBeforeCompile = patch; im.customDepthMaterial.customProgramCacheKey = () => 'vatd' + file; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.count = 0; return { im, fr, ct, cb };
}
const TOP = [0xd8d4c8, 0x27364f, 0x7a2430, 0x4a5a3c, 0x1d1f23, 0xb8793a, 0x5f7f9f, 0xc9b28a, 0x8a5f7a, 0xe8e8ea, 0x37635c, 0xa33b2a], BOT = [0x23304a, 0x1b1c20, 0x5b5044, 0x3d4650, 0x7d7261, 0x2d3a2f];
export async function loadPeople(scene, cap = 60) {
  const M = await Promise.all(FILES.map(f => bake(f, cap))); M.forEach(m => scene.add(m.im));
  const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  return { n: M.length, update(list, cam, y, far = 170) {
    for (const m of M) m.im.count = 0;
    for (const o of list) { const dx = o.x - cam.x, dz = o.z - cam.z; if (dx * dx + dz * dz > far * far) continue; const m = M[o.m], i = m.im.count; if (i >= cap) continue; m.im.count++;
      e.set(0, o.yaw, 0); q.setFromEuler(e); const g = y(o.x, o.z); o.gy = o.gy === undefined ? g : o.gy + (g - o.gy) * .25; m.im.setMatrixAt(i, mt.compose(p.set(o.X ?? o.x, o.gy, o.Z ?? o.z), q, s.setScalar(o.h)));
      const a = o.anim; let f = a === 0 ? (o.t * 5 + o.id) % 8 : a === 1 ? (o.phase / 1.45 * 16) % 16 : a === 2 ? (o.phase / 2.7 * 12) % 12 : Math.min(11, (o.t < 3.6 ? o.t * 14 : (4.5 - o.t) * 12)), n = NF[a], f0 = Math.max(0, Math.floor(f)); const f1 = a === 3 ? Math.min(11, f0 + 1) : (f0 + 1) % n; m.fr.setXYZ(i, OFF[a] + f0, OFF[a] + f1, f - f0);
      c.set(TOP[Math.floor(o.top * 11.99)]); m.ct.setXYZ(i, c.r, c.g, c.b); c.set(BOT[Math.floor(o.bot * 5.99)]); m.cb.setXYZ(i, c.r, c.g, c.b); }
    for (const m of M) { m.im.instanceMatrix.needsUpdate = m.fr.needsUpdate = m.ct.needsUpdate = m.cb.needsUpdate = true; }
  } };
}
