// DÉCOR : construit la ville à partir de la carte partagée (map.js)
import { get } from './net.js';
import * as THREE from 'three';
import * as M from './map.js';
const { HALF, PARK, KERB, LANE } = M;
function tex(n, rep = 1, srgb = true) { const t = new THREE.Texture(); get('assets/tex/' + n + '.webp').then(b => { const im = new Image(); im.onload = () => { t.image = im; t.needsUpdate = true; URL.revokeObjectURL(im.src); }; im.src = URL.createObjectURL(b); }).catch(() => {}); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
export function canvasTex(w, h, f, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

// --- constructeur de géométrie fusionnée par cellule de 130 m ---
const face = (a, b, c, n) => { const x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = c[0] - a[0], y2 = c[1] - a[1], z2 = c[2] - a[2]; return (y1 * z2 - z1 * y2) * n[0] + (z1 * x2 - x1 * z2) * n[1] + (x1 * y2 - y1 * x2) * n[2] >= 0; };
class Geo {
  constructor(mat, o = {}) { this.mat = mat; this.o = o; this.cells = new Map(); }
  cell(x, z) { const k = Math.floor(x / 130) + ',' + Math.floor(z / 130); let c = this.cells.get(k); if (!c) this.cells.set(k, c = { p: [], n: [], u: [], c: [], i: [] }); return c; }
  quad(a, b, c, d, n, uv, col = [1, 1, 1]) { const g = this.cell(a[0], a[2]), k = g.p.length / 3; g.p.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) { g.n.push(...n); g.c.push(...col); } g.u.push(...uv); if (face(a, b, c, n)) g.i.push(k, k + 1, k + 2, k, k + 2, k + 3); else g.i.push(k, k + 2, k + 1, k, k + 3, k + 2); }
  tri(a, b, c, n, uv, col = [1, 1, 1]) { const g = this.cell(a[0], a[2]), k = g.p.length / 3; g.p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { g.n.push(...n); g.c.push(...col); } g.u.push(...uv); if (face(a, b, c, n)) g.i.push(k, k + 1, k + 2); else g.i.push(k, k + 2, k + 1); }
  flat(pts, y, s = .25, col) { // polygone horizontal en éventail (pts xz)
    for (let i = 1; i < pts.length - 1; i++) { const [a, b, c] = [pts[0], pts[i], pts[i + 1]], up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0; const q = up ? [a, b, c] : [a, c, b]; this.tri(...q.map(p => [p[0], y, p[1]]), [0, 1, 0], q.flatMap(p => [p[0] * s, p[1] * s]), col); }
  }
  // boîte orientée : centre (x,y,z), demi-tailles : hx (latéral), hy, hz (le long de u)
  box(x, y, z, hx, hy, hz, ux, uz, col, s = .3, skip = '') {
    const P = (a, b, c) => [x - uz * a + ux * c, y + b, z + ux * a + uz * c], F = (a, b, c, d, n, w, h, k) => { if (!skip.includes(k)) this.quad(a, b, c, d, n, [0, 0, w * s, 0, w * s, h * s, 0, h * s], col); };
    const rx = -uz, rz = ux;
    F(P(hx, -hy, hz), P(hx, -hy, -hz), P(hx, hy, -hz), P(hx, hy, hz), [rx, 0, rz], hz * 2, hy * 2, 'r'); F(P(-hx, -hy, -hz), P(-hx, -hy, hz), P(-hx, hy, hz), P(-hx, hy, -hz), [-rx, 0, -rz], hz * 2, hy * 2, 'l');
    F(P(-hx, -hy, hz), P(hx, -hy, hz), P(hx, hy, hz), P(-hx, hy, hz), [ux, 0, uz], hx * 2, hy * 2, 'f'); F(P(hx, -hy, -hz), P(-hx, -hy, -hz), P(-hx, hy, -hz), P(hx, hy, -hz), [-ux, 0, -uz], hx * 2, hy * 2, 'b');
    F(P(-hx, hy, hz), P(hx, hy, hz), P(hx, hy, -hz), P(-hx, hy, -hz), [0, 1, 0], hx * 2, hz * 2, 't');
  }
  build(scene) { for (const c of this.cells.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(c.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(c.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(c.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c.c, 3)); g.setIndex(c.i); const m = new THREE.Mesh(g, this.mat); m.castShadow = !!this.o.cast; m.receiveShadow = this.o.recv !== false; m.matrixAutoUpdate = false; if (this.o.order) m.renderOrder = this.o.order; scene.add(m); } }
}
// instances regroupées par cellule (pour ne dessiner que ce qui est visible)
export function scatter(scene, geo, mat, items, o = {}) {
  const S = o.cell || 130, cells = new Map(); for (const it of items) { const k = Math.floor(it.x / S) + ',' + Math.floor(it.z / S); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(it); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color(), out = [];
  for (const a of cells.values()) { const im = new THREE.InstancedMesh(geo, mat, a.length); a.forEach((it, i) => { e.set(0, it.yaw || 0, 0); q.setFromEuler(e); p.set(it.x, it.y || 0, it.z); it.sc ? s.set(...it.sc) : s.setScalar(it.s || 1); im.setMatrixAt(i, m.compose(p, q, s)); if (it.col !== undefined) im.setColorAt(i, col.set(it.col)); it.im = im; it.ii = i; }); im.castShadow = !!o.cast; im.receiveShadow = o.recv !== false; im.computeBoundingSphere(); scene.add(im); out.push(im); }
  return out;
}
const hex = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const night = { v: 0, mats: [] };

export function buildWorld(scene, { quality = 1 } = {}) {
  const R = M.rng(77), W = {}, std = o => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, ...o });
  // ---- sols ----
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ map: tex('leafy_grass_diff', 420), roughness: 1, color: 0x9fb57e })); grass.rotation.x = -Math.PI / 2; grass.position.y = -.03; grass.receiveShadow = true; scene.add(grass);
  const asphaltM = std({ map: tex('asphalt_02_diff'), normalMap: tex('asphalt_02_nor', 1, false), roughness: .93, color: 0x9a9a9d }); W.asphalt = asphaltM;
  const road = new Geo(asphaltM), pave = new Geo(std({ map: tex('square_concrete_pavers_diff'), normalMap: tex('square_concrete_pavers_nor', 1, false), color: 0xd4dbe2 })), kerb = new Geo(std({ color: 0xc9c6bf, roughness: .8 })), paint = new Geo(new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: .75, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const strip = (e, s0, s1, l0, l1, y, G = pave) => { const n = Math.max(1, Math.round((s1 - s0) / 25)); for (let i = 0; i < n; i++) { const a = s0 + (s1 - s0) * i / n, b = s0 + (s1 - s0) * (i + 1) / n, q = [[a, l0], [b, l0], [b, l1], [a, l1]].map(([s, l]) => { const p = M.edgePt(e, s, l); return [p.x, p.z]; }); G.flat(q, y, G === pave ? .2 : .2); } };
  const kerbLine = (pts, inx) => { // bordure : face verticale + dessus clair ; pts = ligne côté chaussée, inx = même ligne décalée vers le trottoir
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], c = inx[i + 1], d = inx[i]; let nx = a[0] - d[0], nz = a[1] - d[1]; const k = Math.hypot(nx, nz) || 1; nx /= k; nz /= k; const w = (b[0] - a[0]) * nz - (b[1] - a[1]) * nx > 0, A = w ? a : b, B = w ? b : a; kerb.quad([B[0], -.02, B[1]], [A[0], -.02, A[1]], [A[0], KERB + .004, A[1]], [B[0], KERB + .004, B[1]], [nx, 0, nz], [0, 0, 1, 0, 1, 1, 0, 1]); kerb.flat([a, b, c, d], KERB + .004); } };
  const seg = (e, s0, s1, l0, l1) => { const f = (s, l) => { const p = M.edgePt(e, s, l); return [p.x, p.z]; }; kerbLine([f(s0, l0), f(s1, l0)], [f(s0, l1), f(s1, l1)]); };
  const white = (e, s0, s1, l0, l1, col) => { const q = [[s0, l0], [s1, l0], [s1, l1], [s0, l1]].map(([s, l]) => { const p = M.edgePt(e, s, l); return [p.x, p.z]; }); paint.flat(q, .006, .2, col); };
  for (const e of M.edges) {
    const a = e.Ta, b = e.L - e.Tb, H = HALF; strip(e, a, b, -H, H, 0, road);
    for (const sd of [1, -1]) {
      if (e.park) {
        const p0 = a + 9.5, p1 = b - 9.5; strip(e, p0, p1, sd * H, sd * (H + PARK), 0, road); strip(e, a, p0, sd * H, sd * e.wo, KERB); strip(e, p1, b, sd * H, sd * e.wo, KERB); strip(e, p0, p1, sd * (H + PARK), sd * e.wo, KERB);
        seg(e, a, p0, sd * H, sd * (H + .17)); seg(e, p1, b, sd * H, sd * (H + .17)); seg(e, p0, p1, sd * (H + PARK), sd * (H + PARK + .17));
        for (const s of [p0, p1]) { const k = s === p0 ? -.17 : .17, f = (q, l) => { const p = M.edgePt(e, q, l); return [p.x, p.z]; }; kerbLine([f(s, sd * H), f(s, sd * (H + PARK))], [f(s + k, sd * H), f(s + k, sd * (H + PARK))]); }
        for (let s = p0 + .55; s < p1; s += 5.9) white(e, s - .05, s + .05, sd * (H + .05), sd * (H + PARK - .1)); white(e, p0, p1, sd * (H - .05), sd * (H + .05), [.8, .8, .8]);
      } else { strip(e, a, b, sd * H, sd * e.wo, KERB); seg(e, a, b, sd * H, sd * (H + .17)); }
      strip(e, a, b, sd * (e.wo - .0), sd * (e.wo + .12), KERB, kerb);
    }
    const s0 = a + (e.a.ctl ? 6 : 1), s1 = b - (e.b.ctl ? 6 : 1); for (let s = s0; s < s1 - 1; s += 4.5) white(e, s, Math.min(s1, s + 1.6), -.06, .06);
    for (const [n, T, dir] of [[e.a, a, 1], [e.b, b, -1]]) if (n.ctl) { for (let l = -HALF + .35; l < HALF - .3; l += 1) white(e, T + dir * .7, T + dir * 3.9, l, l + .5); const l0 = dir > 0 ? -HALF + .15 : .1, l1 = dir > 0 ? -.1 : HALF - .15; if (n.light) white(e, T + dir * 5.1, T + dir * 5.4, l0, l1); else for (let l = l0; l < l1 - .3; l += .7) white(e, T + dir * 5.1, T + dir * 5.35, l, l + .4); }
  }
  for (const n of M.nodes) {
    const ring = []; for (const a of n.arms) { const b = a.next; ring.push(a.at(a.T, -HALF), a.at(a.T, HALF)); ring.push(...a.kerb);
      const K = a.kerb, oa = [-a.uz * a.e.wo, a.ux * a.e.wo], ob = [b.uz * b.e.wo, -b.ux * b.e.wo], den = a.ux * b.uz - a.uz * b.ux; let O; if (Math.abs(den) < .25) O = [n.x + (oa[0] + ob[0]) / 2, n.z + (oa[1] + ob[1]) / 2]; else { const t = ((ob[0] - oa[0]) * b.uz - (ob[1] - oa[1]) * b.ux) / den; O = [n.x + oa[0] + a.ux * t, n.z + oa[1] + a.uz * t]; }
      const A = a.at(a.T, a.e.wo), B = b.at(b.T, -b.e.wo), out = K.map((_, i) => { const t = i / 8; const [p, q, f] = t < .5 ? [A, O, t * 2] : [O, B, t * 2 - 1]; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]; });
      for (let i = 0; i < 8; i++) pave.flat([K[i], K[i + 1], out[i + 1], out[i]], KERB, .2);
      kerbLine(K, K.map((k, i) => { const d = Math.hypot(out[i][0] - k[0], out[i][1] - k[1]) || 1; return [k[0] + (out[i][0] - k[0]) / d * .17, k[1] + (out[i][1] - k[1]) / d * .17]; }));
    }
    for (let i = 0; i < ring.length; i++) road.flat([[n.x, n.z], ring[i], ring[(i + 1) % ring.length]], 0, .2);
  }
  // ---- bâtiments ----
  const PLA = [0xf0e6d2, 0xe8d3b0, 0xead9c6, 0xd9c3a3, 0xf3ede0, 0xe2b98f, 0xd8cdbd, 0xefd9a8, 0xe6c3ae, 0xcfd3cf, 0xf5efe6, 0xdcae8c], SHU = [0x5d7f9c, 0x47705c, 0x8b3a34, 0xe9e6de, 0x6f6a5f, 0x3e5a78, 0x7e98a0, 0xa4835a, 0x5b4a3f];
  const wall = new Geo(std({ map: tex('white_plaster_02_diff'), normalMap: tex('white_plaster_02_nor', 1, false), roughness: .95 }), { cast: true }), roof = new Geo(std({ map: tex('clay_roof_tiles_02_diff'), normalMap: tex('clay_roof_tiles_02_nor', 1, false), roughness: .9, side: THREE.DoubleSide }), { cast: true }), trim = new Geo(std({ roughness: .7 }), { cast: true });
  const wins = [], shut = [], sills = [], doors = [], signs = [], fronts = [], rails = [];
  M.buildings.forEach((b, bi) => {
    const col = hex(PLA[bi * 7 % PLA.length]), sh = SHU[(bi * 5 + Math.floor(b.tone * 9)) % SHU.length], ux = b.ux, uz = b.uz, nx = b.nx, nz = b.nz, y0 = -.03, H = b.h, yaw = Math.atan2(nx, nz), g0 = b.shop ? 3.7 : 3.2;
    wall.box(b.x, H / 2 + y0, b.z, b.hx, H / 2, b.hz, ux, uz, col, .28, 't'); trim.box(b.x, .35, b.z, b.hx + .04, .4, b.hz + .02, ux, uz, col.map(c => c * .55), .3, 't');
    // toiture à deux pans, faîtage parallèle à la rue
    const rh = b.roof < .12 && b.central ? 0 : 1.6 + b.d * .16, ov = .45, P = (a, y, c) => [b.x + nx * a + ux * c, y, b.z + nz * a + uz * c], he = b.hz + .06, tint = hex([0xffffff, 0xe8cdbb, 0xd9b9a5, 0x9aa0a8][Math.floor(b.roof * 3.99)]);
    if (rh) { for (const s of [1, -1]) { const L = Math.hypot(b.hx + ov, rh), n = [nx * s * rh / L, (b.hx + ov) / L, nz * s * rh / L]; roof.quad(P(s * (b.hx + ov), H - .12, -he), P(s * (b.hx + ov), H - .12, he), P(0, H + rh, he), P(0, H + rh, -he), n, [0, 0, he * 2 * .3, 0, he * 2 * .3, L * .3, 0, L * .3], tint); trim.box(b.x + nx * s * (b.hx + ov - .05), H - .2, b.z + nz * s * (b.hx + ov - .05), .07, .09, he, ux, uz, [.45, .43, .4]); }
      for (const s of [1, -1]) wall.tri(P(-b.hx, H - .05, s * b.hz), P(b.hx, H - .05, s * b.hz), P(0, H + rh - .05, s * b.hz), [ux * s, 0, uz * s], [0, 0, b.d * .28, 0, b.d * .14, rh * .28], col), wall.tri(P(b.hx, H - .05, s * b.hz), P(-b.hx, H - .05, s * b.hz), P(0, H + rh - .05, s * b.hz), [ux * s, 0, uz * s], [0, 0, b.d * .28, 0, b.d * .14, rh * .28], col);
      const c = (b.tone - .5) * b.hz, y = H + rh * .75; const p = P(-b.hx * .3, y + .5, c); trim.box(p[0], p[1], p[2], .35, .95, .55, ux, uz, hex(0xa8674c)); }
    else { trim.box(b.x, H + .25, b.z, b.hx + .12, .3, b.hz + .02, ux, uz, col.map(c => c * .8)); }
    if (b.central) for (let f = 1; f < b.floors; f++) trim.box(b.x + nx * b.hx, g0 + (f - 1) * 3 - .12, b.z + nz * b.hx, .07, .08, b.hz, ux, uz, col.map(c => Math.min(1, c * 1.1)));
    // ouvertures
    const nw = Math.max(2, Math.floor(b.w / 2.7)), st = b.w / nw;
    for (const face of [1, -1]) for (let f = 0; f < b.floors; f++) for (let k = 0; k < nw; k++) {
      const c = -b.hz + st * (k + .5), y = f === 0 ? 1.75 : g0 + (f - 1) * 3 + 1.55; if (f === 0 && face > 0 && b.shop) continue; if (y > H - .7) continue;
      const yw = face > 0 ? yaw : yaw + Math.PI, at = (a, cc) => ({ x: b.x + nx * face * (b.hx + a) + ux * cc, z: b.z + nz * face * (b.hx + a) + uz * cc, yaw: yw });
      if (f === 0 && face > 0 && k === Math.floor(nw / 2)) { doors.push({ ...at(.03, c), y: 1.12, col: SHU[(bi * 3 + 1) % SHU.length] }); continue; }
      wins.push({ ...at(.03, c), y, sc: [1.15, f === 0 ? 1.35 : 1.6, 1], col: 0xffffff, lit: R() < .55 });
      sills.push({ ...at(.08, c), y: y - (f === 0 ? .72 : .85) });
      for (const s of [-1, 1]) shut.push({ ...at(.06, c + s * .88), y, sc: [1, f === 0 ? .86 : 1, 1], col: sh });
      if (b.central && f === 1 && face > 0 && b.tone > .45) rails.push({ ...at(.32, c), y: y - .8 });
    }
    if (b.shop) { fronts.push({ x: b.x + nx * (b.hx + .05), z: b.z + nz * (b.hx + .05), y: 1.5, yaw, sc: [b.w - .5, 2.7, 1], n: b }); signs.push(b);
      const aw = hex(b.shop[1]), q = (a, y, c) => P(b.hx + a, y, c), hw = b.hz - .3; for (let i = 0, n = Math.round(hw * 2 / .5); i < n; i++) { const c0 = -hw + i * hw * 2 / n, c1 = c0 + hw * 2 / n, cc = i % 2 ? [.93, .92, .88] : aw; trim.quad(q(1.15, 2.55, c0), q(1.15, 2.55, c1), q(.02, 3.02, c1), q(.02, 3.02, c0), [nx * .4, .9, nz * .4], [0, 0, 1, 0, 1, 1, 0, 1], cc); trim.quad(q(1.15, 2.32, c0), q(1.15, 2.32, c1), q(1.15, 2.55, c1), q(1.15, 2.55, c0), [nx, 0, nz], [0, 0, 1, 0, 1, 1, 0, 1], cc); } }
  });
  trim.mat.side = THREE.DoubleSide;
  const winT = canvasTex(128, 192, (c, w, h) => { c.fillStyle = '#f1efe8'; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#5c7183'); g.addColorStop(.5, '#2c3943'); g.addColorStop(1, '#18222a'); for (const x of [9, 68]) for (const y of [9, 70, 131]) { c.fillStyle = g; c.fillRect(x, y, 51, 52); } c.fillStyle = 'rgba(240,236,225,.34)'; for (const x of [9, 92]) { c.beginPath(); c.moveTo(x, 9); c.lineTo(x + 27, 9); c.lineTo(x === 9 ? x + 8 : x + 19, 183); c.lineTo(x, 183); c.fill(); } c.strokeStyle = 'rgba(0,0,0,.35)'; c.strokeRect(1, 1, w - 2, h - 2); });
  const winE = canvasTex(64, 96, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffd89a'); g.addColorStop(1, '#c98a45'); c.fillStyle = g; for (const x of [5, 34]) for (const y of [5, 35, 66]) c.fillRect(x, y, 25, 25); });
  const plane = new THREE.PlaneGeometry(1, 1), mk = (o) => new THREE.MeshStandardMaterial(o);
  const winM = mk({ map: winT, roughness: .22, metalness: .25 }), winL = mk({ map: winT, roughness: .25, metalness: .2, emissiveMap: winE, emissive: 0xffffff, emissiveIntensity: 0 }); night.mats.push([winL, 1.1]);
  scatter(scene, plane, winM, wins.filter(w => !w.lit)); scatter(scene, plane, winL, wins.filter(w => w.lit));
  const shT = canvasTex(64, 192, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); for (let y = 12; y < h - 10; y += 8) { c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(8, y, w - 16, 3); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(8, y + 3, w - 16, 1); } c.strokeStyle = 'rgba(0,0,0,.35)'; c.strokeRect(5, 6, w - 10, h - 12); });
  scatter(scene, new THREE.BoxGeometry(.56, 1.62, .05), mk({ map: shT, roughness: .8 }), shut); scatter(scene, new THREE.BoxGeometry(1.35, .08, .18), mk({ color: 0xd8d2c6 }), sills);
  const drT = canvasTex(64, 128, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 2; for (const y of [10, 70]) c.strokeRect(9, y, 46, 48); c.fillStyle = '#1b242b'; c.fillRect(14, 15, 36, 26); c.fillStyle = '#c9a44a'; c.fillRect(52, 64, 5, 6); });
  scatter(scene, new THREE.BoxGeometry(1.1, 2.25, .08), mk({ map: drT, roughness: .6 }), doors);
  { const g = new Geo(mk({ color: 0x1b1d20, metalness: .6, roughness: .5, vertexColors: true }), { cast: false }); for (const r of rails) { const ux = Math.cos(r.yaw), uz = -Math.sin(r.yaw); g.box(r.x, r.y + .85, r.z, .025, .025, .72, ux, uz); g.box(r.x, r.y - .02, r.z, .3, .05, .75, ux, uz, [5, 4.8, 4.5]); for (let i = -6; i <= 6; i++) g.box(r.x + ux * i * .115, r.y + .42, r.z + uz * i * .115, .01, .42, .01, ux, uz, undefined, .3, 'tb'); } g.build(scene); }
  // vitrines : un intérieur peint par genre de commerce
  const KIND = n => /Boul|From|Bouch/.test(n) ? 0 : /Primeur|Épic/.test(n) ? 1 : /Fleur/.test(n) ? 2 : /Libr|Tabac/.test(n) ? 3 : /Café|Pizz|Crêp/.test(n) ? 4 : 5;
  for (let kd = 0; kd < 6; kd++) {
    const r = M.rng(300 + kd), frT = canvasTex(768, 240, (c, w, h) => {
      const wall = ['#8a6a45', '#7c7a58', '#5f7a62', '#6d5240', '#6b4634', '#a9b4b8'][kd], g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fff1d2'); g.addColorStop(.14, wall); g.addColorStop(1, '#1d1a18');
      const pane = (x, pw) => { c.save(); c.beginPath(); c.rect(x, 14, pw, 196); c.clip(); c.fillStyle = g; c.fillRect(x, 14, pw, 196);
        for (let k = 0; k < pw / 48; k++) { const q = c.createRadialGradient(x + 24 + k * 48, 22, 1, x + 24 + k * 48, 22, 26); q.addColorStop(0, 'rgba(255,244,214,.95)'); q.addColorStop(1, 'rgba(255,230,180,0)'); c.fillStyle = q; c.fillRect(x, 14, pw, 50); }
        if (kd === 4) { for (let k = 0; k < 3; k++) { const X = x + 42 + k * 84; c.strokeStyle = '#1a1512'; c.lineWidth = 2; c.beginPath(); c.moveTo(X, 14); c.lineTo(X, 62); c.stroke(); c.fillStyle = '#ffd98c'; c.beginPath(); c.arc(X, 68, 8, 0, 7); c.fill(); c.fillStyle = '#3a2418'; c.fillRect(X - 26, 150, 52, 5); c.fillRect(X - 2, 150, 4, 60); for (const d of [-32, 32]) if (r() < .75) { c.fillStyle = ['#38465a', '#7c3a30', '#d9d0c0', '#4e5a3c'][Math.floor(r() * 4)]; c.beginPath(); c.ellipse(X + d, 152, 13, 27, 0, 0, 7); c.fill(); c.fillStyle = '#c79a78'; c.beginPath(); c.arc(X + d, 116, 8.5, 0, 7); c.fill(); c.fillStyle = '#2a1c14'; c.beginPath(); c.arc(X + d, 113, 8.5, 3.1, 6.3); c.fill(); } c.fillStyle = '#f5efe4'; c.fillRect(X - 9, 143, 8, 7); c.fillRect(X + 5, 143, 6, 7); } }
        else for (const [y, sh] of [[88, 1], [134, 1], [184, 1.25]]) { c.fillStyle = 'rgba(30,20,12,.55)'; c.fillRect(x, y - 38, pw, 38); c.fillStyle = kd === 5 ? '#dfe5e6' : '#c9a273'; c.fillRect(x, y, pw, 5);
          let X = x + 6; while (X < x + pw - 10) {
            if (kd === 0) { const a = 9 + r() * 7; c.fillStyle = `hsl(${26 + r() * 14},${55 + r() * 20}%,${42 + r() * 22}%)`; c.beginPath(); c.ellipse(X + a, y - 7 * sh, a, 7 * sh, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,235,190,.5)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(X + a - 4, y - 11 * sh); c.lineTo(X + a + 3, y - 5 * sh); c.stroke(); X += a * 2 + 3; }
            else if (kd === 1) { const hu = [4, 28, 48, 95, 110, 350][Math.floor(r() * 6)]; c.fillStyle = '#7a5a36'; c.fillRect(X, y - 10 * sh, 44, 10 * sh); for (let k = 0; k < 14; k++) { c.fillStyle = `hsl(${hu + r() * 8},70%,${40 + r() * 16}%)`; c.beginPath(); c.arc(X + 5 + (k % 7) * 5.7, y - (13 + Math.floor(k / 7) * 6) * sh, 4 * sh, 0, 7); c.fill(); } X += 49; }
            else if (kd === 2) { c.fillStyle = ['#6e4a35', '#54616b', '#8c8375'][Math.floor(r() * 3)]; c.fillRect(X + 7, y - 13 * sh, 13, 13 * sh); const hu = [350, 330, 48, 285, 12, 210][Math.floor(r() * 6)]; for (let k = 0; k < 9; k++) { c.fillStyle = k < 4 ? `hsl(110,35%,${26 + r() * 14}%)` : `hsl(${hu},72%,${56 + r() * 18}%)`; c.beginPath(); c.arc(X + 13 + (r() - .5) * 22, y - (20 + r() * 14) * sh, 4.6 * sh, 0, 7); c.fill(); } X += 30; }
            else if (kd === 3) { const a = 3.5 + r() * 4, hh = (20 + r() * 12) * sh; c.fillStyle = `hsl(${r() * 360},${25 + r() * 35}%,${28 + r() * 38}%)`; c.fillRect(X, y - hh, a, hh); c.fillStyle = 'rgba(255,240,200,.5)'; c.fillRect(X, y - hh * .8, a, 2); X += a + .7 + (r() < .06 ? 12 : 0); }
            else { const a = 9 + r() * 13, hh = (12 + r() * 16) * sh; c.fillStyle = ['#f3f5f4', '#4fa37c', '#e9eef0', '#6fa4c4', '#d8dfe2', '#c46a5c'][Math.floor(r() * 6)]; c.fillRect(X, y - hh, a, hh); c.fillStyle = 'rgba(20,60,70,.35)'; c.fillRect(X + 2, y - hh * .55, a - 4, 2.5); X += a + 4; } } }
        const f = c.createLinearGradient(x, 14, x + pw, 210); f.addColorStop(0, 'rgba(190,215,232,.42)'); f.addColorStop(.32, 'rgba(190,215,232,.08)'); f.addColorStop(.5, 'rgba(190,215,232,.26)'); f.addColorStop(.56, 'rgba(190,215,232,.03)'); f.addColorStop(1, 'rgba(60,80,95,.25)'); c.fillStyle = f; c.fillRect(x, 14, pw, 196); c.restore(); };
      c.fillStyle = ['#5b3a22', '#2f4a30', '#345244', '#2b3444', '#4c1f1f', '#3a4448'][kd]; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.12)'; for (const x of [16, 504]) c.strokeStyle = 'rgba(255,240,210,.35)', c.lineWidth = 2, c.strokeRect(x + 4, 217, 240, 16);
      pane(14, 250); pane(502, 252); pane(300, 168); c.fillStyle = 'rgba(15,12,10,.45)'; c.fillRect(300, 60, 168, 150); c.strokeStyle = '#e6d9b8'; c.lineWidth = 7; c.strokeRect(300, 14, 168, 222); c.lineWidth = 6; c.beginPath(); c.moveTo(384, 14); c.lineTo(384, 236); c.moveTo(300, 60); c.lineTo(468, 60); c.stroke(); c.fillStyle = '#d5b65c'; c.fillRect(372, 128, 5, 28); c.fillRect(391, 128, 5, 28);
      c.fillStyle = '#f7f2e6'; c.fillRect(316, 92, 46, 22); c.fillStyle = '#1f7a45'; c.font = '700 11px Arial'; c.textAlign = 'center'; c.fillText('OUVERT', 339, 107); });
    const frM = mk({ map: frT, roughness: .16, metalness: .15, emissiveMap: frT, emissive: 0xffe2b4, emissiveIntensity: .12 }); frM.userData.front = true; night.mats.push([frM, 1.1]); scatter(scene, plane, frM, fronts.filter(o => KIND(o.n.shop[0]) === kd)); }
  { // enseignes : un seul atlas
    const names = [...new Set(signs.map(b => b.shop[0]))], n = names.length, at = canvasTex(1024, 96 * n, c => names.forEach((s, i) => { const col = signs.find(b => b.shop[0] === s).shop[1]; c.fillStyle = '#' + new THREE.Color(col).multiplyScalar(.75).getHexString(); c.fillRect(0, i * 96, 1024, 96); c.strokeStyle = '#e9dcb5'; c.lineWidth = 4; c.strokeRect(10, i * 96 + 8, 1004, 80); c.fillStyle = '#fff6dc'; c.font = '600 58px Georgia'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.toUpperCase(), 512, i * 96 + 50); }));
    const m = mk({ map: at, roughness: .5, emissiveMap: at, emissive: 0xffffff, emissiveIntensity: 0 }); m.vertexColors = true; night.mats.push([m, .8]); const g = new Geo(m); for (const b of signs) { const i = names.indexOf(b.shop[0]), v1 = 1 - i / n, v0 = 1 - (i + 1) / n, hw = Math.min(b.hz - .3, 3.6), a = b.hx + .1, P = (c, y) => [b.x + b.nx * a + b.ux * c, y, b.z + b.nz * a + b.uz * c], f = (b.ux * b.nz - b.uz * b.nx) > 0 ? 1 : -1; g.quad(P(-hw * f, 3.08), P(hw * f, 3.08), P(hw * f, 3.68), P(-hw * f, 3.68), [b.nx, 0, b.nz], [0, v0, 1, v0, 1, v1, 0, v1]); } g.build(scene); }
  // ---- arbres : tronc + nuage de feuilles ----
  const leafT = canvasTex(256, 256, (c, w) => { const r = M.rng(4); for (let i = 0; i < 230; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * 104, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, l = 26 + r() * 30; c.save(); c.translate(x, y); c.rotate(r() * 6.3); c.fillStyle = `hsl(${82 + r() * 26},${34 + r() * 18}%,${l}%)`; c.beginPath(); c.ellipse(0, 0, 11, 5.5, 0, 0, 7); c.fill(); c.restore(); } });
  const leafGeo = (n, rad, sq) => { const r = M.rng(n), p = [], nn = [], u = [], ix = [], v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(); for (let i = 0; i < n; i++) { const th = r() * 6.283, ph = Math.acos(2 * r() - 1), d = rad * (.55 + .45 * Math.cbrt(r())); v.set(Math.sin(ph) * Math.cos(th) * d, Math.cos(ph) * d * sq, Math.sin(ph) * Math.sin(th) * d); a.set(r() - .5, r() - .5, r() - .5).normalize(); b.set(r() - .5, r() - .5, r() - .5).cross(a).normalize(); const s = rad * .5, k = p.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(v.x + (a.x * x + b.x * y) * s, v.y + (a.y * x + b.y * y) * s, v.z + (a.z * x + b.z * y) * s); const q = v.clone().normalize(); nn.push(q.x, q.y * .8 + .35, q.z); u.push((x + 1) / 2, (y + 1) / 2); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; };
  const leafM = mk({ map: leafT, alphaTest: .45, side: THREE.DoubleSide, roughness: .95 }); leafM.shadowSide = THREE.DoubleSide; const G = [0x9fb08a, 0xa3b57e, 0x8ca375, 0xb0ab7c], TR = M.trees;
  // les normales des feuilles ne doivent pas s'inverser côté dos
  leafM.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '').replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;')); };
  scatter(scene, new THREE.CylinderGeometry(.11, .2, 3.4, 7).translate(0, 1.7, 0), mk({ color: 0x5f4d3c, roughness: 1 }), TR.map(t => ({ x: t.x, z: t.z, s: t.s })), { cast: true });
  scatter(scene, leafGeo(quality ? 58 : 34, 2.15, .92).translate(0, 4.6, 0), leafM, TR.map((t, i) => ({ x: t.x, z: t.z, s: t.s, yaw: i * 1.7, col: G[i % 4] })), { cast: true });
  // ---- mobilier ----
  const metal = new Geo(std({ metalness: .5, roughness: .5 }), { cast: true });
  for (const l of M.lamps) { metal.box(l.x, 3, l.z, .05, 3, .05, 1, 0, [.12, .14, .14]); metal.box(l.x, .35, l.z, .1, .35, .1, 1, 0, [.12, .14, .14]); }
  const lampM = mk({ color: 0xfff3da, emissive: 0xffc987, emissiveIntensity: 0 }); night.mats.push([lampM, 5]); W.lampHeads = M.lamps.map(l => ({ x: l.x - l.nx * 1.05, z: l.z - l.nz * 1.05 }));
  // la lampe doit pencher vers la chaussée : (nx,nz) pointe vers la rue
  M.lamps.forEach((l, i) => { const e = M.nearestEdge(l.x, l.z), s = e.lat > 0 ? 1 : -1, tx = e.e.uz * s, tz = -e.e.ux * s; l.tx = tx; l.tz = tz; W.lampHeads[i] = { x: l.x + tx * 1.05, z: l.z + tz * 1.05 }; metal.box(l.x + tx * .55, 6, l.z + tz * .55, .03, .03, .6, tx, tz, [.12, .14, .14]); });
  scatter(scene, new THREE.SphereGeometry(.17, 8, 6).scale(1.2, .5, 1.2), lampM, W.lampHeads.map(p => ({ ...p, y: 5.95 })));
  // halos au sol sous les lampadaires (nuit)
  { const gt = canvasTex(128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,190,110,.62)'); g.addColorStop(.35, 'rgba(255,175,90,.3)'); g.addColorStop(1, 'rgba(255,160,70,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }); const m = new THREE.MeshBasicMaterial({ map: gt, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4 }); W.pools = scatter(scene, new THREE.CircleGeometry(8.5, 24).rotateX(-Math.PI / 2), m, W.lampHeads.map(p => ({ ...p, y: KERB + .02 })), { recv: false }); W.poolM = m; W.pools.push(...scatter(scene, new THREE.CircleGeometry(15, 28).rotateX(-Math.PI / 2), m, M.nodes.map(n => ({ x: n.x, z: n.z, y: KERB + .025 })), { recv: false })); for (const p of W.pools) p.renderOrder = 2; }
  const wood = [.38, .23, .12], dk = [.07, .08, .08];
  for (const o of M.props) { const { x, z, ux, uz, nx, nz } = o, B = (a, y, c, hx, hy, hz, col) => metal.box(x + nx * a + ux * c, y + KERB, z + nz * a + uz * c, hx, hy, hz, ux, uz, col);
    if (o.kind === 'banc') { for (const a of [-.16, 0, .16]) B(a, .45, 0, .065, .02, .78, wood); for (const h of [.65, .8]) B(-.24, h, 0, .015, .05, .78, wood); for (const c of [-.6, .6]) { B(0, .22, c, .2, .22, .03, dk); B(-.24, .6, c, .02, .28, .03, dk); } }
    else if (o.kind === 'poubelle') { B(0, .45, 0, .2, .42, .2, [.13, .28, .2]); B(0, .9, 0, .23, .04, .23, dk); }
    else if (o.kind === 'potelet') { B(0, .5, 0, .05, .5, .05, dk); B(0, .92, 0, .055, .06, .055, [.8, .8, .8]); }
    else if (o.kind === 'boite') { B(0, .75, 0, .2, .55, .2, [.95, .72, .05]); B(0, .15, 0, .06, .15, .06, dk); }
    else if (o.kind === 'bac') { B(0, .28, 0, .26, .28, .8, [.55, .5, .45]); }
    else if (o.kind === 'terrasse') { B(0, .72, 0, .34, .02, .34, [.75, .73, .68]); B(0, .36, 0, .04, .36, .04, dk); for (const c of [-.55, .55]) { B(0, .44, c, .2, .02, .2, [.6, .18, .12]); B(0, .22, c, .16, .22, .16, dk); B(0, .68, c * 1.35, .2, .22, .02, [.6, .18, .12]); } } }
  scatter(scene, leafGeo(22, .5, .6), leafM, M.props.filter(o => o.kind === 'bac').flatMap(o => [-.4, .4].map(c => ({ x: o.x + o.ux * c, z: o.z + o.uz * c, y: .85 })))); 
  { // jardins
    const hedge = new Geo(std({ map: tex('leafy_grass_diff'), color: 0x7f9a62, roughness: 1 }), { cast: true }), low = new Geo(std({ map: tex('white_plaster_02_diff'), roughness: .9 }), { cast: true }), tuft = [];
    for (const o of M.fences) { if (o.st === 0) { hedge.box(o.x, .5, o.z, .22, .5, o.hz, o.ux, o.uz, [.62, .8, .5], .9); for (let s = -o.hz + .2; s < o.hz; s += .62) tuft.push({ x: o.x + o.ux * s, z: o.z + o.uz * s, y: .82, yaw: s * 9, s: .9 + (s * 13 % 1) * .2, col: 0x93a877 }); }
      else if (o.st === 1) { low.box(o.x, .4, o.z, .12, .42, o.hz, o.ux, o.uz, [.8, .77, .7], .4); low.box(o.x, .86, o.z, .17, .04, o.hz + .03, o.ux, o.uz, [.62, .6, .56], .4); }
      else { const w = o.tone > .5 ? [.86, .85, .8] : [.42, .3, .2]; for (const y of [.35, .75]) metal.box(o.x, y, o.z, .02, .035, o.hz, o.ux, o.uz, w); for (let s = -o.hz + .06; s < o.hz; s += .27) metal.box(o.x - o.uz * .03 + o.ux * s, .5, o.z + o.ux * .03 + o.uz * s, .012, .5, .05, o.ux, o.uz, w); } }
    for (const p of M.paths) { const b = p.b, P = (a, c) => [b.x + b.nx * a + b.ux * c, b.z + b.nz * a + b.uz * c]; pave.flat([P(p.a, p.c - .6), P(p.z + .05, p.c - .6), P(p.z + .05, p.c + .6), P(p.a, p.c + .6)], .012, .3); }
    hedge.build(scene); low.build(scene); scatter(scene, leafGeo(9, .4, .75), leafM, tuft, { cell: 90 });
    // massifs au pied des façades : feuillage, et une fleur sur deux colorée
    const bush = [], bloom = [], rb = M.rng(77), FL = [0xff6f8a, 0xffd24a, 0xf4f0ff, 0xc98bff, 0xff8f4a]; for (const p of M.paths) { const b = p.b; if (p.z - p.a < 1.5 || rb() < .25) continue; const fc = FL[Math.floor(rb() * 5)]; for (let c = -b.hz + .5; c < b.hz - .3; c += .5 + rb() * .35) { if (Math.abs(c - p.c) < 1.05) continue; const a = b.hx + .36, k = .6 + rb() * .45, o = { x: b.x + b.nx * a + b.ux * c, z: b.z + b.nz * a + b.uz * c, y: .2 * k, yaw: rb() * 6, s: k, col: [0x7f9a62, 0x93a877, 0x6f8c58][Math.floor(rb() * 3)] }; bush.push(o); if (rb() < .7) bloom.push({ ...o, x: o.x + b.nx * .07, z: o.z + b.nz * .07, y: .36 * k, yaw: rb() * 6, col: fc }); } }
    scatter(scene, leafGeo(14, .44, .85), leafM, bush, { cell: 90 }); const dot = canvasTex(64, 64, c => { c.fillStyle = '#fff'; for (const [x, y] of [[16, 18], [44, 14], [30, 38], [50, 46], [12, 50]]) for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(x + Math.cos(i * 1.257) * 5, y + Math.sin(i * 1.257) * 5, 4.2, 0, 7); c.fill(); } }); scatter(scene, leafGeo(5, .36, .6), mk({ map: dot, alphaTest: .5, side: THREE.DoubleSide, roughness: .9 }), bloom, { cell: 90 }); }
  for (const p of M.parks) { for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10; metal.box(p.x + Math.cos(a) * 2.9, .28, p.z + Math.sin(a) * 2.9, .18, .32, .48, -Math.sin(a), Math.cos(a), [.72, .68, .6]); } metal.box(p.x, .8, p.z, .35, .8, .35, 1, 0, [.7, .66, .58]); const w = new THREE.Mesh(new THREE.CircleGeometry(2.8, 32), mk({ color: 0x3f7d8c, roughness: .05, metalness: .4 })); w.rotation.x = -Math.PI / 2; w.position.set(p.x, .4, p.z); scene.add(w); const c = new THREE.Mesh(new THREE.RingGeometry(3, 11, 40), mk({ color: 0x86775a, roughness: 1 })); c.rotation.x = -Math.PI / 2; c.position.set(p.x, -.01, p.z); c.receiveShadow = true; scene.add(c); }
  // ---- obstacles sur la chaussée ----
  const OR = hex(0xe8540c), WH = [.93, .93, .9], RE = hex(0xc21a14);
  W.flash = [];
  const cone = (x, z) => { for (const [y, h, w, c] of [[.03, .03, .2, OR], [.17, .11, .13, OR], [.34, .07, .09, WH], [.5, .09, .055, OR]]) metal.box(x, y, z, w, h, w, 1, 0, c); };
  for (const h of M.hazards) { const P = (a, c) => [h.x - h.uz * a + h.ux * c, h.z + h.ux * a + h.uz * c];
    if (h.kind === 'travaux') { for (const c of [-h.hz, h.hz]) { const [x, z] = P(0, c); for (let i = -3; i < 3; i++) { const q = P((i + .5) * .32, c); metal.box(q[0], .85, q[1], .16, .12, .025, h.ux, h.uz, i % 2 ? WH : RE); metal.box(q[0], .45, q[1], .16, .1, .02, h.ux, h.uz, i % 2 ? RE : WH); } for (const a of [-.85, .85]) { const q = P(a, c); metal.box(q[0], .48, q[1], .03, .48, .03, 1, 0, dk); } W.flash.push([x, 1.1, z]); } for (let c = -h.hz + 1; c < h.hz; c += 1.35) cone(...P(-.95, c)); const q = P(.1, 0); const G2 = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 5), mk({ color: 0x3b2a1c, roughness: 1 })); G2.rotation.set(-Math.PI / 2, 0, Math.atan2(h.ux, h.uz)); G2.position.set(q[0], .012, q[1]); G2.receiveShadow = true; scene.add(G2); for (let i = 0; i < 9; i++) { const s = P(.1 + (R() - .5) * .8, (R() - .5) * 4); metal.box(s[0], .12, s[1], .2 + R() * .2, .16, .25 + R() * .3, h.ux, h.uz, [.3, .22, .15]); } }
    else if (h.kind === 'cartons') for (const [a, c, y, s] of [[0, -.3, .25, .28], [.1, .35, .22, .25], [-.02, -.25, .7, .22], [-.25, .5, .12, .14]]) { const q = P(a, c); metal.box(q[0], y, q[1], s, y > .5 ? .2 : y, s, h.ux, h.uz, [.62, .44, .26]); }
    else if (h.kind === 'poubelles') for (const [c, col] of [[-.5, [.12, .32, .17]], [.45, [.75, .62, .1]]]) { const q = P(0, c); metal.box(q[0], .55, q[1], .33, .5, .33, h.ux, h.uz, [.18, .2, .2]); metal.box(q[0], 1.1, q[1], .36, .05, .38, h.ux, h.uz, col); }
    else if (h.kind === 'branche') { const q = P(0, 0); metal.box(q[0], .14, q[1], .09, .1, 1.05, h.ux, h.uz, [.3, .22, .15]); metal.box(q[0], .2, q[1], .75, .05, .05, h.ux, h.uz, [.3, .22, .15]); scatter(scene, leafGeo(18, .7, .5), leafM, [{ x: q[0], z: q[1], y: .4 }]); }
    else if (h.kind === 'panne') { const q = P(0, -h.hz - 3); metal.box(q[0], .3, q[1], .25, .22, .02, h.ux, h.uz, RE); metal.box(q[0], .28, q[1], .12, .1, .03, h.ux, h.uz, WH); cone(...P(-.7, -h.hz - 1.2)); }
  }
  // ---- feux tricolores ----
  W.lights = []; const lens = [];
  for (const n of M.nodes) if (n.light) for (const a of n.arms) { // feu à droite de la voie entrante : lat négatif côté sortant
    const [x, z] = a.at(a.T + 5.3, -(HALF + .5)), ux = a.ux, uz = a.uz; metal.box(x, 1.6, z, .05, 1.6, .05, 1, 0, [.25, .27, .27]); metal.box(x, 2.95, z, .15, .5, .1, ux, uz, [.05, .06, .06]);
    const [x2, z2] = a.at(a.T + 5.3, -HALF * .5); metal.box((x + x2) / 2, 5.3, (z + z2) / 2, 1.15, .05, .05, ux, uz, [.25, .27, .27]); metal.box(x, 3.9, z, .05, 1.45, .05, 1, 0, [.25, .27, .27]); metal.box(x2, 5.1, z2, .17, .55, .1, ux, uz, [.05, .06, .06]);
    const L = { n, axis: a.axis, i: lens.length }; for (const [px, pz, y, s] of [[x, z, 2.95, .26], [x2, z2, 5.1, .3]]) for (const k of [1, 0, -1]) lens.push({ x: px + ux * .11, z: pz + uz * .11, y: y + k * s * 1.18, s, yaw: Math.atan2(ux, uz), col: 0 }); W.lights.push(L); M.addObs(M.box(x, z, .1, .1, 1, 0, { kind: 'feu', round: .1 })); }
  if (lens.length) { const im = new THREE.InstancedMesh(new THREE.CircleGeometry(.42, 16), new THREE.MeshBasicMaterial({ toneMapped: false }), lens.length), o = new THREE.Object3D(); lens.forEach((l, i) => { o.position.set(l.x, l.y, l.z); o.rotation.y = l.yaw; o.scale.setScalar(l.s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, new THREE.Color(0)); }); im.frustumCulled = false; scene.add(im); W.lens = im; }
  // panneaux « cédez » / zone 30
  const sgn = canvasTex(256, 128, c => { c.clearRect(0, 0, 256, 128); c.fillStyle = '#c8161d'; c.beginPath(); c.moveTo(4, 12); c.lineTo(124, 12); c.lineTo(64, 118); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(26, 25); c.lineTo(102, 25); c.lineTo(64, 93); c.fill(); c.fillStyle = '#c8161d'; c.beginPath(); c.arc(192, 64, 60, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(192, 64, 46, 0, 7); c.fill(); c.fillStyle = '#111'; c.font = '700 56px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('30', 192, 67); });
  const sg = new Geo(new THREE.MeshStandardMaterial({ map: sgn, alphaTest: .5, side: THREE.DoubleSide, vertexColors: true, roughness: .4 }));
  const sign = (a, s, k) => { const [x, z] = a.at(s, -(HALF + .55)), ux = a.ux, uz = a.uz, rx = uz, rz = -ux; metal.box(x, 1.2, z, .03, 1.2, .03, 1, 0, [.6, .62, .62]); const c = [x + ux * .05, z + uz * .05]; sg.quad([c[0] - rx * .38, 2.1, c[1] - rz * .38], [c[0] + rx * .38, 2.1, c[1] + rz * .38], [c[0] + rx * .38, 2.85, c[1] + rz * .38], [c[0] - rx * .38, 2.85, c[1] - rz * .38], [ux, 0, uz], [k * .5, 0, k * .5 + .5, 0, k * .5 + .5, 1, k * .5, 1]); M.addObs(M.box(x, z, .06, .06, 1, 0, { kind: 'panneau', round: .07 })); };
  for (const n of M.nodes) for (const a of n.arms) { if (n.ctl && !n.light) sign(a, a.T + 6.2, 0); }
  sg.build(scene);
  for (const g of [road, pave, kerb, wall, roof, trim, metal]) g.build(scene); paint.o.order = 1; paint.build(scene);
  // nuages
  { const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), im = x.createImageData(n, n), L = [4, 8, 16, 32, 64, 128].map(k => { const a = new Float32Array(k * k); for (let i = 0; i < k * k; i++) a[i] = R(); return [k, a]; }), sm = t => t * t * (3 - 2 * t);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let v = 0, w = .5; for (const [k, a] of L) { const u = i / n * k, q = j / n * k, i0 = Math.floor(u), j0 = Math.floor(q), f = sm(u - i0), g = sm(q - j0), A = (p, r) => a[(r % k) * k + p % k]; v += w * ((A(i0, j0) * (1 - f) + A(i0 + 1, j0) * f) * (1 - g) + (A(i0, j0 + 1) * (1 - f) + A(i0 + 1, j0 + 1) * f) * g); w *= .55; } const d = Math.max(0, Math.min(1, (v - .5) * 3.4)), o = (j * n + i) * 4, sh = 255 - d * 45; im.data[o] = sh; im.data[o + 1] = sh; im.data[o + 2] = sh + 6; im.data[o + 3] = d * 235; }
    x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.colorSpace = THREE.SRGBColorSpace; const g = new THREE.CircleGeometry(1600, 48), pa = g.attributes.position, al = []; for (let i = 0; i < pa.count; i++) { const r = Math.hypot(pa.getX(i), pa.getY(i)) / 1600; pa.setZ(i, r * r * 210); al.push(1, 1, 1, 1 - r); } g.setAttribute('color', new THREE.Float32BufferAttribute(al, 4)); W.clouds = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })); W.clouds.rotation.x = Math.PI / 2; W.clouds.position.y = 330; W.clouds.renderOrder = -1; W.clouds.frustumCulled = false; scene.add(W.clouds); }
  // collines lointaines
  { const g = new THREE.CylinderGeometry(1050, 1100, 1, 96, 1, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); if (p.getY(i) > 0) p.setY(i, 45 + 30 * Math.sin(a * 3 + 1) + 22 * Math.sin(a * 7) + 9 * Math.sin(a * 17)); else p.setY(i, -5); } g.computeVertexNormals(); scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x5f7350, side: THREE.BackSide, roughness: 1 }))); }
  W.update = t => { W.clouds.material.map.offset.set(t * .0006, t * .0003); if (W.lens) { const c = W._c ||= new THREE.Color(); for (const L of W.lights) { const s = M.lightState(L.n, L.axis, t).c; for (let q = 0; q < 2; q++) for (let k = 0; k < 3; k++) { const on = 'rag'[k] === s; c.setHex(on ? [0xff2a18, 0xffa216, 0x2cff6a][k] : [0x2a0806, 0x2a1b05, 0x062a10][k]); W.lens.setColorAt(L.i + q * 3 + k, c); } } W.lens.instanceColor.needsUpdate = true; } };
  W.setNight = v => { night.v = v; W.poolM.opacity = v * .55; for (const p of W.pools) p.visible = v > 0; for (const [m, k] of night.mats) m.emissiveIntensity = v * k + (m.userData.front ? .14 : 0); };
  return W;
}
