// PORTIÈRES ET VITRES : la portière du conducteur est découpée proprement dans la carrosserie (contour relevé dans tools/doors.html), puis montée sur sa charnière.
// Une voiture dont la portière ou la vitre bouge quitte le dessin groupé et passe à un modèle articulé ; elle y revient une fois refermée.
import * as THREE from 'three';
// contours [z, y] côté gauche ; up : ouverture vers le haut (ciseaux) ; belt : bas de la vitre
export const DOORS = {
  m4: { belt: .97, poly: [[.83, .29], [-.32, .33], [-.44, .43], [-.545, .79], [-.49, 1.33], [-.02, 1.33], [.29, 1.24], [.79, .95], [.87, .79]] },
  'peugeot-206': { belt: .88, poly: [[.67, .33], [-.49, .33], [-.58, .72], [-.545, 1.28], [-.02, 1.28], [.34, 1.15], [.69, .88], [.75, .72]] },
  'peugeot-306': { belt: .88, poly: [[.79, .28], [-.45, .28], [-.486, .88], [-.47, 1.32], [.1, 1.31], [.65, .9], [.79, .79]] },
  'renault-twingo': { belt: .9, poly: [[.64, .32], [-.32, .325], [-.51, .51], [-.526, .87], [-.51, 1.32], [.22, 1.32], [.69, 1.02], [.75, .87], [.74, .42]] },
  'renault-megane': { belt: .97, poly: [[.89, .28], [-.07, .31], [-.15, .985], [-.21, 1.39], [.14, 1.38], [.52, 1.25], [.94, .97], [.94, .9]] },
  'renault-scenic': { belt: 1.06, poly: [[.786, .3], [-.12, .3], [-.215, 1.06], [-.3, 1.53], [.29, 1.46], [.786, 1.08]] },
  'citroen-xsara': { belt: 1.06, poly: [[.85, .33], [-.127, .33], [-.12, 1.06], [-.21, 1.53], [.26, 1.5], [.59, 1.12], [.87, .79]] },
  'fiat-uno': { belt: .97, poly: [[.61, .35], [-.5, .35], [-.535, .87], [-.525, 1.39], [.1, 1.38], [.525, .98], [.61, .87]] },
  'kia-soul': { belt: 1.09, poly: [[.73, .37], [-.29, .37], [-.33, 1.09], [-.425, 1.48], [.21, 1.47], [.59, 1.14], [.77, 1.01]] },
  'toyota-corolla': { belt: .77, poly: [[.75, .23], [-.205, .23], [-.21, .74], [-.32, 1.19], [.24, 1.17], [.64, .8], [.76, .67]] },
  'vw-transporter': { belt: 1.31, poly: [[1.81, .5], [.757, .752], [.757, 1.7], [1.54, 1.7], [1.74, 1.28], [1.81, .8]] },
  'mercedes-sprinter': { belt: 1.3, poly: [[1.627, .69], [.538, .69], [.538, 1.91], [.65, 1.96], [1.21, 1.91], [1.627, 1.4]] },
  'mclaren-720s': { belt: .82, up: .8, out: .45, poly: [[.87, .25], [-.1, .16], [-.4, .585], [-.355, 1.06], [.19, 1.13], [.54, .96], [1.015, .77]] },
  'lamborghini-aventador-svj': { belt: .8, up: 1.05, out: .08, poly: [[.88, .245], [-.35, .316], [-.465, .835], [-.49, 1.095], [.22, 1.095], [.83, .79], [.9, .645]] },
  'porsche-911-gt3': { belt: .9, poly: [[.73, .283], [-.236, .29], [-.4, .387], [-.557, .717], [-.66, 1.18], [-.05, 1.2], [.19, 1.095], [.63, .897], [.73, .79]] },
};
const hull = P => { const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), h = q => { const r = []; for (const x of q) { while (r.length > 1 && cr(r.at(-2), r.at(-1), x) <= 0) r.pop(); r.push(x); } r.pop(); return r; }; return [...h(p), ...h(p.reverse())]; };
// coupe une géométrie : { rest, door } ; les triangles à cheval sont recoupés sur le contour, l'arête est donc nette
export function cut(geo, spec, width) {
  const H = hull(spec.poly), E = H.map((a, i) => { const b = H[(i + 1) % H.length]; return [a[0], a[1], b[0] - a[0], b[1] - a[1]]; }), z0 = Math.min(...H.map(p => p[0])), z1 = Math.max(...H.map(p => p[0])), y0 = Math.min(...H.map(p => p[1])), y1 = Math.max(...H.map(p => p[1]));
  const N = ['position', 'normal', 'color', 'uv'].filter(n => geo.attributes[n]), S = N.map(n => geo.attributes[n].itemSize), W = S.reduce((a, b) => a + b, 0), I = geo.index.array, get = i => { const v = new Float32Array(W); let o = 0; N.forEach((n, k) => { const a = geo.attributes[n]; for (let j = 0; j < S[k]; j++) v[o++] = a.getComponent(i, j); }); return v; };
  const A = [], B = [], keep = [], fan = (out, p) => { for (let i = 2; i < p.length; i++) out.push(p[0], p[i - 1], p[i]); }, P = geo.attributes.position; let n = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2], x = (P.getX(a) + P.getX(b) + P.getX(c)) / 3, ys = [P.getY(a), P.getY(b), P.getY(c)], zs = [P.getZ(a), P.getZ(b), P.getZ(c)], ym = (ys[0] + ys[1] + ys[2]) / 3;
    if (x < width / 2 - (ym > spec.belt ? .2 + (ym - spec.belt) * .75 : .24) || Math.max(...ys) < y0 || Math.min(...ys) > y1 || Math.max(...zs) < z0 || Math.min(...zs) > z1) { keep.push(a, b, c); continue; }
    let p = [get(a), get(b), get(c)]; for (const [ez, ey, dz, dy] of E) { const s = p.map(v => dz * (v[1] - ey) - dy * (v[2] - ez)); if (s.every(q => q >= -1e-6)) continue; const inn = [], out = []; for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length; (s[i] >= 0 ? inn : out).push(p[i]); if (s[i] >= 0 !== s[j] >= 0) { const k = s[i] / (s[i] - s[j]), m = p[i].map((v, q) => v + (p[j][q] - v) * k); inn.push(m); out.push(m); } } fan(A, out); p = inn; if (p.length < 3) break; }
    if (p.length >= 3) { fan(B, p); n++; }
  }
  const mk = V => { const g = new THREE.BufferGeometry(); let o = 0; N.forEach((nm, k) => { const a = new Float32Array(V.length * S[k]); V.forEach((v, i) => { for (let j = 0; j < S[k]; j++) a[i * S[k] + j] = v[o + j]; }); o += S[k]; g.setAttribute(nm, new THREE.BufferAttribute(a, S[k])); }); return g; };
  if (!n) return { rest: geo, door: null }; const rest = new THREE.BufferGeometry(); for (const k in geo.attributes) rest.setAttribute(k, geo.attributes[k]); rest.setIndex(keep); return { rest, edge: A.length ? mk(A) : null, door: mk(B) };
}
const DARK = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: .85, side: THREE.DoubleSide }), cache = new Map();
function plan(id, parts, width) { // calculé une seule fois par modèle
  let r = cache.get(id); if (r) return r; const D = DOORS[id]; r = { D, parts: [], glass: false }; const z = Math.max(...D.poly.map(p => p[0])); let X = 0;
  parts.forEach((a, i) => { const c = cut(a.geo, D, width), q = { i, key: a.key, mat: a.mat, rest: c.rest, edge: c.edge, door: c.door }; if (c.door) { const P = c.door.attributes.position; if (a.key === 'glass') { let hi = false; for (let k = 0; k < P.count; k++) if (P.getY(k) > D.belt + .1) hi = true; r.glass ||= hi; q.win = hi; } else for (let k = 0; k < P.count; k++) if (P.getZ(k) > z - .25 && P.getY(k) < D.belt) X = Math.max(X, P.getX(k)); } r.parts.push(q); });
  r.hinge = [(X || width / 2) - .05, 0, z - .02]; cache.set(id, r); return r;
}
export class Rig {
  constructor(id, parts, width) {
    const pl = this.pl = plan(id, parts, width), [hx, hy, hz] = pl.hinge, root = this.root = new THREE.Group(), piv = this.piv = new THREE.Group(); piv.position.set(hx, hy, hz); root.add(piv); this.tint = []; this.win = [];
    for (const q of pl.parts) { const mat = q.key === 'paint' || q.key.startsWith('tex') ? q.mat.clone() : q.mat; if (mat !== q.mat) this.tint.push(mat); const add = (g, to) => { const m = new THREE.Mesh(g, mat); m.castShadow = q.key !== 'glass'; m.receiveShadow = true; if (q.key === 'glass') m.renderOrder = 3; to.add(m); return m; };
      add(q.rest, root); if (q.edge) add(q.edge, root); if (!q.door) continue; const m = add(q.door, piv); m.position.set(-hx, -hy, -hz); if (q.win) this.win.push(m); else if (q.key !== 'glass') { const b = new THREE.Mesh(q.door, DARK); b.position.set(-hx - .035, -hy, -hz); piv.add(b); } }
    root.matrixAutoUpdate = false; this.set(0, 0);
  }
  set(door, win) { const D = this.pl.D, e = door * door * (3 - 2 * door); this.piv.rotation.set(e * (D.up || 0), -e * (D.up ? D.out : 1.08), 0, 'YXZ'); for (const m of this.win) { const h = -this.pl.hinge[1]; m.position.y = h - win * (Math.max(...D.poly.map(p => p[1])) - D.belt) * 1.02; m.visible = win < .985; } }
  color(c) { for (const m of this.tint) m.color.copy(c); }
}
// état des portières et vitres d'une voiture : c.doorT / c.winT = position voulue (0 à 1)
export function moveDoors(c, dt) { const s = (k, t, v) => { const d = (t || 0) - (c[k] || 0); c[k] = (c[k] || 0) + Math.sign(d) * Math.min(Math.abs(d), dt * v); return c[k]; }; if (c.doorP > 0) c.doorP -= dt; return s('door', c.doorP > 0 ? 1 : c.doorT, 1.7) + s('win', c.winT, .45) > .001; }
