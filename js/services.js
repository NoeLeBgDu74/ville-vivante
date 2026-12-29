// VISUELS DES SECOURS : police blanche et bleue, dépanneuse à plateau, gyrophares, voiture accidentée, fumée, traces de pneus, cônes.
// Aucune lumière réelle ajoutée (cela recompilerait tous les matériaux) : tout est émissif ou en halos (fleet.lamp).
import * as THREE from 'three';
import * as M from './map.js';
const DECK = .98, CAB = 2.02, UNDER = -60, v3 = new THREE.Vector3(), mt = new THREE.Matrix4(), I4 = new THREE.Matrix4();

// ---------- outils de géométrie ----------
const soup = g => { const n = g.index ? g.toNonIndexed() : g, o = { p: [...n.attributes.position.array], n: [...n.attributes.normal.array], c: n.attributes.color ? [...n.attributes.color.array] : null, u: n.attributes.uv ? [...n.attributes.uv.array] : null }; return o; };
const blank = s => ({ p: [], n: [], c: s.c && [], u: s.u && [] });
const CH = [['p', 3], ['n', 3], ['c', 3], ['u', 2]];
// coupe net par le plan axe = v : [côté inférieur, côté supérieur]
function cut(s, ax, v) {
  const A = blank(s), B = blank(s), N = s.p.length / 9; const get = i => CH.map(([k, d]) => s[k] && s[k].slice(i * d, i * d + d)), mix = (a, b, t) => a.map((x, i) => x && x.map((y, j) => y + (b[i][j] - y) * t)), put = (o, q) => q.forEach((x, i) => x && o[CH[i][0]].push(...x));
  for (let t = 0; t < N; t++) {
    const d = [0, 1, 2].map(k => s.p[(t * 3 + k) * 3 + ax] - v); if (d[0] >= 0 && d[1] >= 0 && d[2] >= 0 || d[0] <= 0 && d[1] <= 0 && d[2] <= 0) { const o = d[0] + d[1] + d[2] > 0 ? B : A; for (let k = 0; k < 3; k++) put(o, get(t * 3 + k)); continue; }
    const q = [0, 1, 2].map(k => get(t * 3 + k)), P = [[], []]; for (let k = 0; k < 3; k++) { const j = (k + 1) % 3; P[d[k] >= 0 ? 1 : 0].push(q[k]); if (d[k] === 0) P[0].push(q[k]); if (d[k] * d[j] < 0) { const m = mix(q[k], q[j], d[k] / (d[k] - d[j])); P[0].push(m); P[1].push(m); } }
    [A, B].forEach((o, i) => { for (let k = 1; k + 1 < P[i].length; k++) { put(o, P[i][0]); put(o, P[i][k]); put(o, P[i][k + 1]); } });
  }
  return [A, B];
}
const pick = (s, f) => { const A = blank(s), B = blank(s); for (let t = 0; t < s.p.length / 9; t++) { const nx = (s.n[t * 9] + s.n[t * 9 + 3] + s.n[t * 9 + 6]) / 3, o = f(nx) ? A : B; for (const [k, d] of CH) if (s[k]) for (let i = t * 3 * d; i < (t + 1) * 3 * d; i++) o[k].push(s[k][i]); } return [A, B]; };
const geo = s => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3)); if (s.c) g.setAttribute('color', new THREE.Float32BufferAttribute(s.c, 3)); if (s.u) g.setAttribute('uv', new THREE.Float32BufferAttribute(s.u, 2)); return g; };
// autocollant moulé sur la carrosserie : mêmes triangles, décalés de 5 mm, texture projetée. dir : 'x+','x-','z+','z-'
function decal(parts, dir, a0, a1, y0, y1) {
  const ax = dir[0] === 'x' ? 0 : 2, sg = dir[1] === '+' ? 1 : -1, ot = 2 - ax, o = { p: [], n: [], u: [] };
  for (const s of parts) for (let t = 0; t < s.p.length; t += 9) {
    const nn = [0, 1, 2].map(k => (s.n[t + k] + s.n[t + 3 + k] + s.n[t + 6 + k]) / 3); let P = [0, 1, 2].map(k => [s.p[t + k * 3], s.p[t + k * 3 + 1], s.p[t + k * 3 + 2]]); const e = P[1].map((x, i) => x - P[0][i]), f = P[2].map((x, i) => x - P[0][i]); let N = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const L = Math.hypot(...N) || 1; N = N.map(x => x / L); if (N[0] * nn[0] + N[1] * nn[1] + N[2] * nn[2] < 0) N = N.map(x => -x);
    if (N[ax] * sg < .55 || P.every(p => p[ot] < a0) || P.every(p => p[ot] > a1) || P.every(p => p[1] < y0) || P.every(p => p[1] > y1) || P[0][ax] * sg < (ax ? 1 : .55)) continue;
    for (let k = 0; k < 3; k++) { const p = P[k]; o.p.push(p[0] + N[0] * .006, p[1] + N[1] * .006, p[2] + N[2] * .006); o.n.push(...(nn.some(x => x) ? [s.n[t + k * 3], s.n[t + k * 3 + 1], s.n[t + k * 3 + 2]] : N)); const w = (p[ot] - a0) / (a1 - a0), flip = ax === 0 ? sg > 0 : sg < 0; o.u.push(flip ? 1 - w : w, (p[1] - y0) / (y1 - y0)); }
  }
  return geo(o);
}
const textTex = (txt, fg, w = 512, h = 128, bg, font = 'bold 96px Arial, sans-serif') => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); } x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = fg; x.fillText(txt, w / 2, h / 2 + 4, w - 20); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

export function services(scene, fleet) {
  const F = fleet.F, kP = F.findIndex(f => /megane/.test(f.s.id)), kV = F.findIndex(f => /sprinter/.test(f.s.id));
  const std = o => new THREE.MeshStandardMaterial(o);
  // même type de maillage (instancié) et mêmes matériaux que le trafic : aucun nouveau programme à compiler pendant le jeu
  const one = (g, mat, color, par, sh = true) => { const m = new THREE.InstancedMesh(g, mat, 1); m.setMatrixAt(0, I4); m.setColorAt(0, new THREE.Color(color ?? 0xffffff)); m.castShadow = sh && !mat.transparent; m.receiveShadow = true; m.frustumCulled = false; if (mat.transparent) m.renderOrder = 2; par.add(m); return m; };
  const box = (w, h, l, x, y, z, mat, par, color) => { const m = one(new THREE.BoxGeometry(w, h, l), mat, color, par); m.position.set(x, y, z); return m; };
  const mats = f => f.H.map(a => a.im.material), dark = std({ color: 0x15171a, roughness: .6, metalness: .3 }), steel = std({ color: 0x4d5257, roughness: .45, metalness: .7 }), plain = std({ roughness: .5, metalness: .2 });
  const wheels = (f, par, dz = 0) => f.hi.wheels.map((w, i) => { const h = new THREE.Group(); h.rotation.order = 'YXZ'; h.position.set(w.x, w.r, w.z + dz); w.parts.forEach((p, j) => one(p.geo, f.W[i][j].material, null, h, false)); par.add(h); return h; });
  const sh = new THREE.SphereGeometry(.115, 10, 8), sb = new THREE.CapsuleGeometry(.18, .3, 3, 10).scale(1.15, 1, .7);
  const driver = (par, x, y, z, coat) => { const g = new THREE.Group(); one(sh, plain, 0xb88a68, g, false); const b = one(sb, plain, coat, g, false); b.position.set(0, -.4, -.03); const c = one(new THREE.CylinderGeometry(.122, .122, .07, 12), plain, coat, g, false); c.position.y = .085; g.position.set(x, y, z); par.add(g); return g; };
  // rampe lumineuse posée à plat sur le toit, dans le repère du véhicule
  const ramp = (par, [x, y, z], w, hex) => { const g = new THREE.Group(); box(w, .045, .24, 0, .035, 0, dark, g); box(.16, .085, .2, 0, .095, 0, steel, g); for (const s of [-1, 1]) { box(.05, .05, .16, s * w * .36, .01, 0, dark, g); } const L = [-1, 1].map(s => { const m = std({ color: hex, emissive: hex, emissiveIntensity: .25, roughness: .2 }), b = box(w / 2 - .1, .095, .21, s * (w / 4 + .035), .1, 0, m, g); return b; }); g.position.set(x, y, z); par.add(g); return { g, L, w, hex, at: [x, y + .11, z] }; };
  const flash = (R, mat, t, on, id = 0) => { const b = (t * 2.1 + id * .37) % 1, s = b < .5 ? 0 : 1, f = on && b * 2 % 1 * 3 % 1 < .62; R.L.forEach((m, i) => { m.material.emissiveIntensity = on ? (f && i === s ? 4.5 : .2) : .12; }); if (f) { v3.set(R.at[0] + (s ? 1 : -1) * R.w * .27, R.at[1], R.at[2]).applyMatrix4(mat); fleet.lamp(v3, null, .3, 1.35, R.hex); } };

  // hauteur vraie du toit sous la rampe, à la profondeur z (l'antenne, à l'arrière, ne compte pas)
  const roofAt = (hi, z) => { let y = 0; for (const { geo: G } of hi.parts) { const p = G.attributes.position.array, I = G.index.array; for (const [X, Z] of [[0, z], [-.3, z], [.3, z], [0, z - .1], [0, z + .1]]) for (let i = 0; i < I.length; i += 3) { // rayon vertical sur les triangles : un toit peu détaillé n'a pas de sommet au milieu
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ax = p[a] - X, bx = p[b] - X, cx = p[c] - X, az = p[a + 2] - Z, bz = p[b + 2] - Z, cz = p[c + 2] - Z, u = bx * cz - cx * bz, v = cx * az - ax * cz, w = ax * bz - bx * az, t = u + v + w; if (Math.abs(t) < 1e-9 || u / t < 0 || v / t < 0 || w / t < 0) continue; y = Math.max(y, (u * p[a + 1] + v * p[b + 1] + w * p[c + 1]) / t); } } return [0, (y || hi.height) - .012, z]; };
  // ---------- police ----------
  const police = () => {
    const f = F[kP], g = new THREE.Group(), m = mats(f), sides = [];
    f.hi.parts.forEach((p, i) => { if (p.key !== 'paint') return one(p.geo, m[i], null, g); const s = soup(p.geo); sides.push(s); const [lo, up] = cut(s, 1, .52), [mid, hi] = cut(up, 1, .8), [bk, m1] = cut(mid, 2, f.hi.zc - 1.62), [m2, fr] = cut(m1, 2, f.hi.zc + 1.62), [side, rest] = pick(m2, n => Math.abs(n) > .35); one(geo(side), m[i], 0x0b3f9e, g); for (const q of [lo, hi, bk, fr, rest]) one(geo(q), m[i], 0xf2f4f5, g); });
    const T = std({ map: textTex('POLICE', '#fff'), transparent: true, depthWrite: false, roughness: .5 });
    for (const d of ['x+', 'x-']) one(decal(sides, d, -.62, .72, .52, .8), T, null, g, false);
    const wh = wheels(f, g), R = ramp(g, roofAt(f.hi, .02), 1.12, 0x1f5cff), dr = driver(g, .36, f.hi.height * .775, -.05, 0x1b2740);
    scene.add(g); return { g, f, wh, R, dr, lamp: f.lamp, zc: f.hi.zc };
  };
  // ---------- dépanneuse : cabine du fourgon, châssis et plateau ----------
  const tow = () => {
    const f = F[kV], g = new THREE.Group(), m = mats(f), H = 3.45; let front = -9; for (const p of f.hi.parts) { p.geo.computeBoundingBox(); front = Math.max(front, p.geo.boundingBox.max.z); } const dz = H - front, zc = H - CAB, cab = new THREE.Group(); cab.position.z = dz; g.add(cab); const paint = [];
    f.hi.parts.forEach((p, i) => { const [, k] = cut(soup(p.geo), 2, front - CAB); if (k.p.length) { if (p.key === 'paint') paint.push(k); one(geo(k), m[i], p.key === 'paint' ? 0xe8930c : null, cab); } });
    const T = std({ map: textTex('DÉPANNAGE', '#1a1c20', 512, 110, null, 'bold 78px Arial, sans-serif'), transparent: true, depthWrite: false, roughness: .5 }); for (const d of ['x+', 'x-']) one(decal(paint, d, front - CAB + .12, front - CAB + 1.02, .95, 1.17), T, null, cab, false);
    const W = Math.min(1.98, f.hi.width); const wt = roofAt(f.hi, front - CAB + .1)[1] - .05; box(W - .16, wt - .55, .05, 0, (wt + .55) / 2, zc - .01, dark, g); // fond de cabine
    for (const s of [-1, 1]) box(.11, .2, H + zc - .1, s * .42, .62, (zc - H) / 2, dark, g); box(.94, .1, .12, 0, .6, -H + .1, dark, g);
    const L = H + zc - .18, z0 = (zc - .18 - H) / 2; box(W, .06, L, 0, DECK - .04, z0, steel, g); for (const s of [-1, 1]) { box(.07, .13, L, s * (W / 2 - .035), DECK - .02, z0, plain, g, 0xe8930c); for (let i = 0; i < 7; i++) box(.012, .06, .3, s * (W / 2 + .003), DECK - .02, z0 - L / 2 + .35 + i * (L - .7) / 6, plain, g, 0xd8dadd); }
    box(W, .95, .07, 0, DECK + .45, zc - .2, plain, g, 0xe8930c); box(.5, .22, .3, 0, DECK + .12, zc - .4, dark, g); const dm = one(new THREE.CylinderGeometry(.09, .09, .42, 14).rotateZ(Math.PI / 2), steel, null, g); dm.position.set(0, DECK + .28, zc - .4); // treuil
    for (const s of [-1, 1]) { box(.32, .3, .9, s * .74, .62, zc - .75, dark, g); box(.02, .28, .3, s * (W / 2 - .2), .42, -H + .72, dark, g); }
    const fl = [-1, 1].map(s => { const h = new THREE.Group(); h.position.set(s * .62, DECK - .02, -H + .02); box(.42, .05, 1.35, 0, 0, -.675, steel, h); g.add(h); return h; }); // rampes rabattables
    box(W - .1, .16, .06, 0, .74, -H + .02, dark, g); for (const s of [-1, 1]) { box(.24, .1, .03, s * .72, .74, -H - .02, plain, g, 0x8f0d0a); box(.1, .1, .03, s * .54, .74, -H - .02, plain, g, 0xc86a10); }
    const wh = []; f.hi.wheels.forEach((w, i) => { const h = new THREE.Group(); h.rotation.order = 'YXZ'; h.position.set(w.x, w.r, i < 2 ? w.z + dz : -2.05); w.parts.forEach((p, j) => one(p.geo, f.W[i][j].material, null, h, false)); g.add(h); wh.push(h); if (i > 1) box(.3, .05, .95, Math.sign(w.x) * (W / 2 - .16), .78, -2.05, dark, g); });
    const rz = front - CAB + .2, roof = roofAt(f.hi, rz); roof[2] = rz + dz; const R = ramp(g, roof, 1.25, 0xff9a10), dr = driver(g, .45, 1.75, 1.1 + dz, 0xd06a14), LP = { h: [f.lamp.h[0], f.lamp.h[1], f.lamp.h[2] + dz], f: [f.lamp.f[0], f.lamp.f[1], f.lamp.f[2] + dz], t: [.72, .74, -H - .05], b: [.54, .74, -H - .05] }; const cable = one(new THREE.CylinderGeometry(.012, .012, 1, 5).rotateX(Math.PI / 2).translate(0, 0, .5), dark, null, scene, false); cable.visible = false;
    scene.add(g); return { g, f, wh, R, dr, lamp: LP, zc: 0, fl, cable, hook: [0, DECK + .22, zc - .5] };
  };
  const pool = { police: [police(), police()], tow: [tow(), tow()], amb: [0, 1].map(() => { const g = new THREE.Group(), R = ramp(g, roofAt(F[kV].hi, F[kV].roof[2] - .2), 1.3, 0x1f5cff); scene.add(g); return { g, f: F[kV], R, zc: F[kV].hi.zc }; }) };

  // ---------- voiture accidentée : tôle enfoncée du côté du choc, capot plié ----------
  const wrecks = new Map(); const rnd = (a, b, c) => { const s = Math.sin(a * 91.7 + b * 47.3 + c * 71.9) * 43758.5; return s - Math.floor(s); };
  function wreck(w, k, colv) {
    if (wrecks.has(w)) return wrecks.get(w); const f = F[k], g = new THREE.Group(), m = mats(f), hx = f.hi.width / 2, hz = f.hi.length / 2, D = Math.min(.72, .16 + (w.dmg || 0) * .05), post = /lampadaire|arbre|feu|panneau|borne|poteau/.test(w.what || '') ? .42 : .85; let lx = -w.hs, lz = w.hf; const front = Math.abs(lz) / hz >= Math.abs(lx) / hx * .9, sg = Math.sign(front ? lz : lx) || 1; lx = Math.max(-hx, Math.min(hx, lx)); const col = new THREE.Color(f.s.colors[Math.floor((colv * 97.3 % 1) * f.s.colors.length)]);
    const bend = (x, y, z) => { // repère du modèle recentré (z = 0 au milieu)
      const q = z - f.hi.zc; let dx = 0, dy = 0, dz = 0; const n = rnd(Math.round(x * 7), Math.round(y * 7), Math.round(q * 7)) - .5;
      if (front) { const t = hz - q * sg, a = Math.max(0, 1 - t / 1.25), lat = Math.exp(-(((x - lx) / post) ** 2)), h = y > .95 ? Math.max(0, 1 - (y - .95) * 3) : 1, d = D * a * (.22 + .78 * lat) * h; dz = -sg * d * (1 + n * .45); dx = n * .1 * a * lat; if (y > .62 && t < 1.25 && t > .04) { dy = D * .42 * (1 + n * .5) * Math.sin(Math.min(1, t / 1.15) * Math.PI) * (.5 + .5 * lat) * Math.min(1, (y - .62) * 5) * h; } else dy = -.03 * a * lat; }
      else { const t = hx - x * sg, a = Math.max(0, 1 - t / .55), lat = Math.exp(-(((q - lz) / .8) ** 2)), h = y > 1 ? Math.max(.25, 1 - (y - 1) * 1.4) : 1, d = D * .62 * a * lat * h; dx = -sg * d * (1 + n * .5); }
      return [dx, dy, dz]; };
    f.hi.parts.forEach((p, i) => { const G = p.geo.clone(), P = G.attributes.position, N = G.attributes.normal, mv = new Uint8Array(P.count); for (let j = 0; j < P.count; j++) { const x = P.getX(j), y = P.getY(j), z = P.getZ(j), [dx, dy, dz] = bend(x, y, z); if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < .004) continue; mv[j] = 1; P.setXYZ(j, x + dx, y + dy, z + dz); }
      // normales refaites seulement là où la tôle a bougé
      const A = new Float32Array(P.count * 3), X = G.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (let t = 0; t < X.length; t += 3) { if (!mv[X[t]] && !mv[X[t + 1]] && !mv[X[t + 2]]) continue; a.fromBufferAttribute(P, X[t]); b.fromBufferAttribute(P, X[t + 1]).sub(a); c.fromBufferAttribute(P, X[t + 2]).sub(a); b.cross(c); for (let u = 0; u < 3; u++) { A[X[t + u] * 3] += b.x; A[X[t + u] * 3 + 1] += b.y; A[X[t + u] * 3 + 2] += b.z; } }
      for (let j = 0; j < P.count; j++) if (mv[j]) { a.fromArray(A, j * 3); if (a.lengthSq() < 1e-14) continue; a.normalize(); b.fromBufferAttribute(N, j); if (a.dot(b) < 0) a.negate(); a.lerp(b, .35).normalize(); N.setXYZ(j, a.x, a.y, a.z); }
      one(G, m[i], p.key === 'paint' || p.key.startsWith('tex') ? col : null, g); });
    const wh = wheels(f, g); f.hi.wheels.forEach((q, i) => { const [dx, , dz] = bend(q.x * .95, .5, q.z), k = Math.abs(dx) + Math.abs(dz), s = Math.sign(q.x); wh[i].position.x += dx * .8 - s * Math.min(.06, k * .2); wh[i].position.z += dz * .85; if (k > .08) { wh[i].rotation.y = -s * Math.min(.22, k * .7) * (i < 2 ? 1 : .4); wh[i].rotation.z = s * Math.min(.12, k * .35); } }); // les roues suivent la tôle qui recule
    scene.add(g); const o = { g, f, wh, front, sg, lx, dent: D, seen: 0, sag: front ? .018 * sg : 0, list: front ? .012 * Math.sign(lx || 1) : .022 * sg }; wrecks.set(w, o); return o;
  }
  const drop = (k, o) => { o.g.traverse(m => { if (m.isInstancedMesh) { if (!o.f.hi.wheels.some(w => w.parts.some(p => p.geo === m.geometry))) m.geometry.dispose(); m.dispose(); } }); scene.remove(o.g); wrecks.delete(k); };

  // ---------- fumée, traces, cônes ----------
  const st = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.8)'); g.addColorStop(.5, 'rgba(255,255,255,.3)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const puffs = Array.from({ length: 44 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, transparent: true, depthWrite: false, opacity: 0 })); s.position.y = UNDER; s.renderOrder = 4; scene.add(s); return { s, t: 9, T: 1, vx: 0, vy: 0, vz: 0, a: 0, r: 1 }; }); let pi = 0;
  const puff = (x, y, z, o) => { const p = puffs[pi++ % puffs.length]; Object.assign(p, { t: 0, vx: (Math.random() - .5) * .4, vz: (Math.random() - .5) * .4, ...o }); p.s.position.set(x, y, z); p.s.material.rotation = Math.random() * 6; };
  const NQ = 900, tp = new Float32Array(NQ * 12), tg = new THREE.BufferGeometry(), ti = []; for (let i = 0; i < NQ; i++) ti.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); tg.setAttribute('position', new THREE.BufferAttribute(tp, 3).setUsage(THREE.DynamicDrawUsage)); tg.setIndex(ti); const trace = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0x0a0a0b, transparent: true, opacity: .42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide })); trace.frustumCulled = false; trace.renderOrder = 1; scene.add(trace); let qi = 0; const last = new WeakMap();
  const mark = (c, i, x, z) => { let L = last.get(c); if (!L) last.set(c, L = []); const o = L[i]; if (!o) { L[i] = [x, z]; return; } const dx = x - o[0], dz = z - o[1], d = Math.hypot(dx, dz); if (d < .18) return; L[i] = [x, z]; if (d > 2) return; const w = .085, nx = -dz / d * w, nz = dx / d * w, y0 = M.groundY(o[0], o[1]) + .012, y1 = M.groundY(x, z) + .012; if (Math.abs(y0 - y1) > .02 || y0 < 0) return; tp.set([o[0] + nx, y0, o[1] + nz, o[0] - nx, y0, o[1] - nz, x + nx, y1, z + nz, x - nx, y1, z - nz], (qi++ % NQ) * 12); tg.attributes.position.needsUpdate = true; };
  const cones = Array.from({ length: 4 }, () => { const g = new THREE.Group(); const a = one(new THREE.ConeGeometry(.14, .52, 14), plain, 0xf0501a, g); a.position.y = .29; const b = one(new THREE.CylinderGeometry(.078, .103, .11, 14), plain, 0xf4f4f0, g); b.position.y = .3; box(.36, .035, .36, 0, .018, 0, plain, g, 0x222222); scene.add(g); return g; });

  // ---------- pose au sol : hauteur et assiette prises sous les quatre roues ----------
  const pose = (g, x, z, ux, uz, zc, hz, hx, pitch = 0, roll = 0, y = null) => { let py = 0, pp = 0, pr = 0; if (y === null) { const h = (f, s) => Math.max(0, M.groundY(x + ux * f + uz * s, z + uz * f - ux * s)), a = h(hz, hx), b = h(hz, -hx), c = h(-hz, hx), d = h(-hz, -hx); py = (a + b + c + d) / 4; pp = -Math.atan((a + b - c - d) / 2 / (hz * 2)); pr = Math.atan((a + c - b - d) / 2 / (hx * 2)); } else py = y;
    const S = g.userData; if (S.x === undefined || Math.hypot(S.x - x, S.z - z) > 4) Object.assign(S, { py, pp, pr }); S.x = x; S.z = z; S.py += (py - S.py) * .2; S.pp += (pp - S.pp) * .2; S.pr += (pr - S.pr) * .2; g.rotation.set(S.pp + pitch, Math.atan2(ux, uz), S.pr + roll, 'YXZ'); g.position.set(x - ux * zc, S.py, z - uz * zc); g.updateMatrixWorld(true); };
  const lights = (o, c, t, night) => { const P = o.lamp, mat = o.g.matrixWorld, back = [-c.UX, -c.UZ], front = [c.UX, c.UZ], blink = t % .8 < .42, bl = c.hazard ? 2 : c.blinker, on = s => bl && blink && (bl === 2 || bl === s), stop = c.a < -.6 || c.v < .1, at = (l, s, a, b, h, d) => { v3.set(-s * l[0], l[1], l[2]).applyMatrix4(mat); fleet.lamp(v3, d, a, b, h); }; if (!P) return; for (const s of [-1, 1]) { if (stop && !c.hazard) at(P.t, s, .2, .5, 0xff1408, back); else if (night) at(P.t, s, .17, .32, 0xb01208, back); if (night) at(P.h, s, .24, .8, 0xfff0d0, front); if (on(s)) { at(P.f, s, .15, .36, 0xff8a10, front); at(P.b, s, .15, .36, 0xff8a10, back); } } };

  // le trafic ordinaire ne dessine pas les véhicules que je dessine moi-même
  const mine = c => c.svc === 'police' || c.svc === 'tow' || !!c.wreck, up = fleet.update; fleet.update = function (cars, ...a) { for (const c of cars) if (c.skid || c.push || c.y) { const y = Math.max(0, M.groundY(c.x, c.z)); c.y = (c.y || 0) + (y - (c.y || 0)) * .25; if (c.y < .002) c.y = 0; } return up.call(this, cars.some(mine) ? cars.filter(c => !mine(c)) : cars, ...a); };
  let warm = 4; const S = { night: false,
    update(crash, cars, cam, t, dt, { night = false, far = 260 } = {}) {
      const all = [...pool.police, ...pool.tow, ...pool.amb]; for (const o of all) o.used = null; for (const o of wrecks.values()) o.used = false;
      if (warm > 0) { warm--; for (const o of [...all, ...cones.map(g => ({ g }))]) { o.g.visible = true; o.g.position.set(cam.position.x, UNDER, cam.position.z); } return; }
      const near = c => (c.x - cam.position.x) ** 2 + (c.z - cam.position.z) ** 2 < far * far;
      for (const c of cars) if (pool[c.svc] && near(c)) { const L = pool[c.svc], o = L.find(o => o.car === c && !o.used) || L.find(o => !o.used && !cars.includes(o.car)) || L.find(o => !o.used); if (o) { o.used = c; o.car = c; } }
      for (const o of all) { const c = o.used; o.g.visible = !!c; if (o.cable) o.cable.visible = false; if (!c) continue; const amb = c.svc === 'amb', f = o.f;
        if (!amb) { c.rot = (c.rot || 0) + c.v * dt / f.hi.wheels[0].r; const p = Math.max(-.03, Math.min(.03, -(c.a || 0) * .006)), r = Math.max(-.045, Math.min(.045, (c.yawRate || 0) / Math.max(dt, .001) * c.v * .0022)); c.pitch = (c.pitch || 0) + ((c.v > .1 ? p : 0) - (c.pitch || 0)) * .1; c.roll = (c.roll || 0) + (r - (c.roll || 0)) * .08; }
        o.g.rotation.set(c.pitch || 0, Math.atan2(c.UX, c.UZ), c.roll || 0, 'YXZ'); o.g.position.set(c.X - c.UX * o.zc, c.y || 0, c.Z - c.UZ * o.zc); o.g.updateMatrixWorld(true);
        flash(o.R, o.g.matrixWorld, t, c.siren || c.svc === 'tow' && (c.hold || !!c.goal || !!c.load), c.id % 5); if (amb) continue;
        o.wh.forEach((w, i) => { w.rotation.x = c.rot; w.rotation.y = i < 2 ? -(c.steer || 0) : 0; }); lights(o, c, t, night); const I = crash?.I, u = I?.units?.find(u => u.c === c); o.dr.visible = !u?.ag;
        if (o.fl) { const w = I?.c, busy = u && u.st === 'travail' && !I.loaded && u.near > .5, k = busy ? 1 : 0; o.ra = (o.ra ?? 0) + (k - (o.ra ?? 0)) * Math.min(1, dt * 1.6); for (const h of o.fl) h.rotation.x = (1 - o.ra) * 1.45 - o.ra * .74;
          if (busy && u.way && w.wreck) { const W = wrecks.get(w.wreck); if (W?.g.visible) { const a = v3.set(...o.hook).applyMatrix4(o.g.matrixWorld).clone(), e = u.rev ? -1 : 1, b = new THREE.Vector3(0, .42, e * (W.f.hi.length / 2 - .12) + W.f.hi.zc).applyMatrix4(W.g.matrixWorld); o.cable.visible = true; o.cable.position.copy(a); o.cable.lookAt(b); o.cable.scale.set(1, 1, a.distanceTo(b)); } }
          if (c.load) { const L = c.load, W = wreck(L.wreck, L.k, L.col), s = L.rev ? -1 : 1; W.used = true; W.g.visible = true; const zc = W.f.hi.zc; mt.compose(v3.set(0, DECK - .01, -L.off - zc * s), new THREE.Quaternion().setFromEuler(new THREE.Euler(W.sag, s < 0 ? Math.PI : 0, W.list)), new THREE.Vector3(1, 1, 1)).premultiply(o.g.matrixWorld); mt.decompose(W.g.position, W.g.quaternion, W.g.scale); W.g.updateMatrixWorld(true); } }
      }
      for (const c of cars) { if (c.wreck && near(c)) { const W = wreck(c.wreck, c.k, c.col), li = c.lift || 0; W.used = true; W.g.visible = true; W.seen += dt; const x = c.X ?? c.x, z = c.Z ?? c.z; pose(W.g, x, z, c.UX ?? c.ux, c.UZ ?? c.uz, W.f.hi.zc, c.hz * .6, c.hx * .8, W.sag + (li > 0 ? (c.tilt || 0) : 0), W.list, li > 0 ? li * DECK : null); if (li > 0) W.g.position.y = W.g.userData.py = li * DECK;
          if (!li) { if (t % .8 < .42 && W.f.lamp) for (const s of [-1, 1]) for (const [k, d] of [['f', 1], ['b', -1]]) { if (W.front && (d === W.sg) && Math.sign(W.lx || 1) === -s) continue; const q = W.f.lamp[k]; v3.set(-s * q[0], q[1], q[2] - (W.front && d === W.sg ? d * W.dent * .6 : 0)).applyMatrix4(W.g.matrixWorld); fleet.lamp(v3, [c.UX * d, c.UZ * d], .15, .36, 0xff8a10); }
            W.pf = (W.pf || 0) - dt; if (W.pf < 0 && W.seen < 75) { W.pf = .16 + W.seen * .008; v3.set((Math.random() - .5) * .7, .92, W.f.hi.zc + W.f.hi.length * .36).applyMatrix4(W.g.matrixWorld); puff(v3.x, v3.y, v3.z, { T: 2.6, vy: .75, a: (W.front && W.sg > 0 ? .3 : .13) * Math.max(.25, 1 - W.seen / 80), r: .5 }); } } }
        if (c.skid && near(c)) { const q = c.skid, s = q.slip > .16 || q.brk, u = [-c.uz, c.ux]; for (let i = 0; i < 4; i++) { const f = (i < 2 ? 1 : -1) * c.wb / 2, l = (i % 2 ? 1 : -1) * (c.hx - .14), x = (c.X ?? c.x) + c.ux * f + u[0] * l, z = (c.Z ?? c.z) + c.uz * f + u[1] * l; if (s && (i > 1 || q.brk) && c.speed > 1.2) { mark(c, i, x, z); if (Math.random() < dt * 9 * Math.min(1, c.speed / 6)) puff(x, .22, z, { T: 1.5, vy: .5, a: .34, r: .55 }); } else { const L = last.get(c); if (L) L[i] = null; } } } else if (last.has(c)) last.delete(c); }
      for (const [k, o] of wrecks) if (!o.used) { o.g.visible = false; o.idle = (o.idle || 0) + dt; if (o.idle > 4) drop(k, o); } else o.idle = 0;
      const lum = night ? .2 : .82; for (const p of puffs) { if (p.t > p.T) { if (p.s.visible) p.s.visible = false; continue; } p.t += dt; const k = p.t / p.T, s = p.r * (1 + k * 3.2); p.s.visible = true; p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt; p.s.scale.setScalar(s); p.s.material.opacity = Math.max(0, p.a * (1 - k) * Math.min(1, p.t * 6)); p.s.material.color.setScalar(lum); }
      const I = crash?.I, w = I?.c, sh = I && I.st === 'scene' && I.first && w?.wreck && !w.lift && !I.loaded && !I.units.some(u => u.way); if (sh && I !== S.ci) { S.ci = I; S.cp = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => ({ x: w.x + w.ux * a * (w.hz + .4) - w.uz * b * (w.hx + .22), z: w.z + w.uz * a * (w.hz + .4) + w.ux * b * (w.hx + .22) })); }
      cones.forEach((g, i) => { const p = sh && S.cp[i]; g.visible = !!p && !M.near(p.x, p.z, 1).some(o => !o.gone && M.inBox(p.x, p.z, o, .15)) && !cars.some(c => c !== w && Math.abs(c.x - p.x) < 5 && Math.abs(c.z - p.z) < 5 && M.inBox(p.x, p.z, c, .2)); if (g.visible) g.position.set(p.x, Math.max(0, M.groundY(p.x, p.z)), p.z); });
    }, pool, wrecks };
  return S;
}
