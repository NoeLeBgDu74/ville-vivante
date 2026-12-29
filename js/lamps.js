// FEUX : place réelle des optiques de chaque modèle, relevée sur les planches de tools/lamps.html (x = écart au milieu, y = hauteur, en mètres).
// h : phare, f : clignotant avant, t : feu arrière et stop, b : clignotant arrière. La profondeur est mesurée sur la carrosserie au chargement.
import * as THREE from 'three';
export const LAMPS = {
  'peugeot-206': { h: [.57, .62], f: [.69, .64], t: [.70, .80], b: [.61, .77] },
  'peugeot-306': { h: [.55, .60], f: [.68, .60], t: [.64, .74], b: [.50, .72] },
  'renault-twingo': { h: [.50, .66], f: [.50, .58], t: [.65, .70], b: [.655, .80] },
  'renault-megane': { h: [.66, .74], f: [.79, .74], t: [.66, .93], b: [.73, .86] },
  'renault-scenic': { h: [.59, .80], f: [.72, .84], t: [.71, .87], b: [.67, .95] },
  'citroen-xsara': { h: [.68, .80], f: [.76, .85], t: [.77, 1.0], b: [.77, .88], lens: [.05, .1] },
  'fiat-uno': { h: [.52, .67], f: [.60, .50], t: [.66, .78], b: [.66, .68], lens: [.07, .05] },
  'kia-soul': { h: [.66, .83], f: [.75, .84], t: [.66, 1.10], b: [.67, .96] },
  'toyota-corolla': { h: [.49, .56], f: [.62, .56], t: [.47, .65], b: [.62, .65] },
  'vw-transporter': { h: [.53, .79], f: [.61, .97], t: [.56, .68], b: [.56, .68] },
  'mercedes-sprinter': { h: [.70, .83], f: [.80, .92], t: [.86, .85], b: [.86, 1.18] },
  'mclaren-720s': { h: [.70, .55], f: [.62, .51], t: [.66, .70], b: [.75, .71] },
  'lamborghini-aventador-svj': { h: [.70, .55], f: [.62, .52], t: [.66, .83], b: [.50, .84] },
  'porsche-911-gt3': { h: [.70, .71], f: [.69, .47], t: [.62, .74], b: [.74, .74] },
};
// profondeur de la carrosserie en (x, y), vue de face (dir = 1) ou de dos (-1)
export function depthAt(parts, x, y, dir) {
  let best = null; for (const { geo } of parts) { const p = geo.attributes.position.array, I = geo.index.array; for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ax = p[a] - x, bx = p[b] - x, cx = p[c] - x; if (ax > 0 && bx > 0 && cx > 0 || ax < 0 && bx < 0 && cx < 0) continue;
    const ay = p[a + 1] - y, by = p[b + 1] - y, cy = p[c + 1] - y; if (ay > 0 && by > 0 && cy > 0 || ay < 0 && by < 0 && cy < 0) continue;
    const u = bx * cy - cx * by, v = cx * ay - ax * cy, w = ax * by - bx * ay, s = u + v + w; if (Math.abs(s) < 1e-9 || u / s < 0 || v / s < 0 || w / s < 0) continue;
    const z = (u * p[a + 2] + v * p[b + 2] + w * p[c + 2]) / s; if (best === null || z * dir > best * dir) best = z; } }
  return best;
}
// { h, f, t, b } → [x, y, z] dans le repère du modèle (x > 0 = gauche), plus la place de la barre lumineuse sur le toit
export function placeLamps(id, hi) {
  const L = LAMPS[id], o = {}; if (!L) return null;
  for (const k of ['h', 'f', 't', 'b']) { const [x, y] = L[k], d = k === 'h' || k === 'f' ? 1 : -1; let z = null; for (const e of [0, .03, .06, .1]) if ((z = depthAt(hi.parts, x - e, y, d)) !== null) break; o[k] = [x, y, z ?? d * hi.length / 2]; }
  if (L.lens) o.lens = L.lens; return o;
}
export function roofBar(hi) { // l'endroit le plus avancé où le toit est encore plat
  const top = {}; let mx = 0; for (const { geo } of hi.parts) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < .7) { const z = Math.round(p.getZ(i) * 5), y = p.getY(i); if (y > (top[z] || 0)) top[z] = y; if (y > mx) mx = y; } }
  const zs = Object.keys(top).map(Number).filter(z => top[z] > mx - .05); const z = Math.max(...zs) / 5 - .2; return [0, top[Math.round(z * 5)] ?? mx, z];
}
