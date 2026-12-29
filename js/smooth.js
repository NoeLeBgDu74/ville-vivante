// Recalcule des normales lisses (pondérées par l'aire) : efface l'aspect « cabossé » d'une carrosserie simplifiée, en gardant les arêtes.
import * as THREE from 'three';
export function smooth(g, deg = 40) {
  const P = g.attributes.position, N = g.attributes.normal, I = g.index; if (!I || !N) return; const cos = Math.cos(deg * Math.PI / 180), map = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const key = i => Math.round(P.getX(i) * 2e3) + ',' + Math.round(P.getY(i) * 2e3) + ',' + Math.round(P.getZ(i) * 2e3);
  for (let t = 0; t < I.count; t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; a.fromBufferAttribute(P, v[0]); b.fromBufferAttribute(P, v[1]).sub(a); c.fromBufferAttribute(P, v[2]).sub(a); const m = b.clone().cross(c), ar = m.length(), f = { m: m.normalize(), ar }; for (const i of v) { const k = key(i); let l = map.get(k); if (!l) map.set(k, l = []); l.push(f); } }
  for (let i = 0; i < P.count; i++) { a.fromBufferAttribute(N, i); b.set(0, 0, 0); for (const f of map.get(key(i)) || []) if (f.m.dot(a) > cos) b.addScaledVector(f.m, f.ar); if (b.lengthSq() > 0) { b.normalize(); N.setXYZ(i, b.x, b.y, b.z); } }
  N.needsUpdate = true;
}
