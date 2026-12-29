// LA JOURNÉE DES HABITANTS : un prénom, une maison, un travail, des courses… et de vrais itinéraires sur les trottoirs.
import * as M from './map.js';
const NAMES = 'Camille Sacha Charlie Dominique Claude Alex Lou Morgan Noa Maxime Andréa Eden Sam Jo Louison Ange Yaël Alix Robin Swann Loïs Céleste Ariel Mahé Gwen Kim Dany Stéphane Pascale Frédérique Joëlle Manu Nour Élie Mika Axelle Solal Tristan Inès Malo Jade Aïssa Karim Léa Hugo Rosa Paul Mina'.split(' ');
// commerce → [phrase en chemin, phrase à l'intérieur]
const SHOP = {
  Boulangerie: ['va chercher du pain à la boulangerie', 'achète du pain'], Pharmacie: ['va à la pharmacie', 'est à la pharmacie'], 'Tabac Presse': ['va acheter le journal', 'choisit un journal'], 'Café du Centre': ['va boire un café', 'boit un café'], Coiffure: ['a rendez-vous chez le coiffeur', 'se fait couper les cheveux'], Fleuriste: ['va acheter des fleurs', 'choisit un bouquet'], Pizzeria: ['va manger une pizza', 'mange une pizza'], Boucherie: ['va à la boucherie', 'est à la boucherie'], Librairie: ['va à la librairie', 'feuillette un livre'], Opticien: ['va chez l’opticien', 'essaie des lunettes'], Primeur: ['va acheter des fruits et légumes', 'choisit des tomates'], 'Garage Auto': ['va voir où en est sa voiture au garage', 'discute avec le mécanicien'], Épicerie: ['va faire ses courses à l’épicerie', 'fait ses courses'], Banque: ['va à la banque', 'est à la banque'], Crêperie: ['va manger une crêpe', 'mange une crêpe'], Fromagerie: ['va acheter du fromage', 'goûte un fromage'],
};
const EAT = /Café|Pizz|Crêp/, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- coins de rue : certains tombaient sur la chaussée (bordure arrondie) ; on les ramène sur le trottoir ----------
{ const bad = (x, z, m) => M.near(x, z, 1.5).some(o => o.round ? Math.hypot(o.x - x, o.z - z) < o.round + m : M.inBox(x, z, o, m)), wet = (x, z, m) => { if (M.onRoad(x, z)) return true; for (let i = 0; i < 8; i++) if (M.onRoad(x + Math.cos(i * .785) * m, z + Math.sin(i * .785) * m)) return true; return false; };
  for (const n of M.wnodes) { if (n.links.some(l => l.kind === 'cross' || l.e) || !wet(n.x, n.z, .45)) continue; let b = null, m = 1e9;
    for (let r = .3; r < 6.5; r += .3) for (let i = 0; i < 24; i++) { const x = n.x + Math.cos(i * .2618) * r, z = n.z + Math.sin(i * .2618) * r; if (wet(x, z, .45) || bad(x, z, .45)) continue; let v = r; for (const l of n.links) { const o = l.a === n ? l.b : l.a, L = Math.hypot(o.x - x, o.z - z); for (let d = .5; d < L - .5; d += .5) { const X = x + (o.x - x) * d / L, Z = z + (o.z - z) * d / L; if (M.onRoad(X, Z)) v += .6; else if (bad(X, Z, .3)) v += .4; } } if (v < m) { m = v; b = [x, z]; } }
    if (!b) continue; [n.x, n.z] = b; for (const l of n.links) { l.len = Math.hypot(l.a.x - l.b.x, l.a.z - l.b.z); l.ux = (l.b.x - l.a.x) / l.len; l.uz = (l.b.z - l.a.z) / l.len; } } }

// ---------- lieux : chaque porte est reliée à son trottoir ----------
const walkOf = new Map(); for (const l of M.wlinks) if (l.kind === 'walk' && l.e) walkOf.set(l.e.id + ':' + l.sd, l);
const along = (l, x, z) => (x - l.a.x) * l.ux + (z - l.a.z) * l.uz;
const free = (x, z, m) => !M.onRoad(x, z) && !M.near(x, z, 1.5).some(o => o.round ? Math.hypot(o.x - x, o.z - z) < o.round + m : M.inBox(x, z, o, m));
function place(kind, l, x, z, extra) { const t = clamp(along(l, x, z), 1.2, Math.max(1.2, l.len - 1.2)); return { kind, l, t, x, z, ...extra }; }
export const PLACES = { home: [], work: [], shop: [], eat: [], park: [], walk: [], school: [] };
for (const b of M.buildings) {
  const l = walkOf.get(b.e.id + ':' + b.sd); if (!l) continue; const c = b.doorC ?? 0;
  let q = null; for (const d of [0, .8, -.8, 1.6, -1.6]) { const x = b.x + b.nx * (b.hx + .42) + b.ux * (c + d), z = b.z + b.nz * (b.hx + .42) + b.uz * (c + d), t = along(l, x, z); if (t < .3 || t > l.len - .3 || !free(x, z, .26)) continue; q = place('home', l, x, z, { b }); break; } if (!q) continue;
  if (b.shop) { q.kind = 'shop'; q.name = b.shop[0]; (EAT.test(q.name) ? PLACES.eat : PLACES.shop).push(q); PLACES.work.push(q);
    for (const k of [-.32, .32]) { const x = b.x + b.nx * (b.hx + .95) + b.ux * b.hz * k, z = b.z + b.nz * (b.hx + .95) + b.uz * b.hz * k; if (free(x, z, .3)) (q.win ||= []).push([x, z]); } }
  else { PLACES.home.push(q); if (b.central) PLACES.work.push(q); }
}
if (PLACES.home.length) PLACES.school.push(PLACES.home.reduce((a, b) => Math.hypot(b.x - 60, b.z - 60) < Math.hypot(a.x - 60, a.z - 60) ? b : a));
for (const l of walkOf.values()) { PLACES.walk.push(place('walk', l, l.a.x + l.ux * l.len / 2, l.a.z + l.uz * l.len / 2));
  for (const p of M.parks) for (const f of [.2, .4, .6, .8]) { const x0 = l.a.x + l.ux * l.len * f, z0 = l.a.z + l.uz * l.len * f, d = Math.hypot(p.x - x0, p.z - z0); if (d > 75 || d < 15) continue; for (const q of [6, 9]) { const x = x0 + (p.x - x0) / d * q, z = z0 + (p.z - z0) / d * q; if (M.soilAt(x, z) === 0 && free(x, z, .6) && !M.near(x, z, 8).some(o => o.kind === 'bat')) PLACES.park.push(place('park', l, x, z)); } } }

// ---------- itinéraire : distances depuis tous les coins jusqu'à une destination (calculées une seule fois) ----------
const cost = l => l.len + (l.kind === 'cross' ? 9 : 0);
export function field(d) {
  if (d.D) return d.D; const D = new Float32Array(M.wnodes.length).fill(1e9), H = [], push = (n, v) => { if (v >= D[n.id]) return; D[n.id] = v; let i = H.length; H.push([v, n]); while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break;[H[p], H[i]] = [H[i], H[p]]; i = p; } };
  push(d.l.a, d.t); push(d.l.b, d.l.len - d.t);
  while (H.length) { const [v, n] = H[0], e = H.pop(); if (H.length) { H[0] = e; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[i][0] <= H[c][0]) break;[H[c], H[i]] = [H[i], H[c]]; i = c; } } if (v > D[n.id]) continue; for (const l of n.links) push(l.a === n ? l.b : l.a, v + cost(l)); }
  return d.D = D;
}
export function nextLink(p) { const D = field(p.dest); let b = null, m = 1e18; for (const l of p.to.links) { if (l === p.link) continue; const w = l === p.dest.l ? (l.a === p.to ? p.dest.t : l.len - p.dest.t) : cost(l) + D[(l.a === p.to ? l.b : l.a).id]; if (w < m) { m = w; b = l; } } return b; }
// sur son trottoir, de quel côté partir ?
export function aim(p) { const l = p.link, d = p.dest; if (!d || !l || l.kind === 'cross') return; const t = along(l, p.x, p.z); if (l === d.l) p.to = d.t > t ? l.b : l.a; else { const D = field(d); p.to = t + D[l.a.id] < l.len - t + D[l.b.id] ? l.a : l.b; } p.nl = null; }
export const reached = p => p.link === p.dest.l && Math.abs(along(p.link, p.x, p.z) - p.dest.t) < .8;

// ---------- emploi du temps ----------
export const outside = h => h >= 7 && h < 18 ? .95 : h >= 18 && h < 21.5 ? .62 : h >= 5 && h < 7 ? .4 : .28; // part des habitants dehors
export function init(p, R) {
  const near = (L, x, z, n) => { let b = null, m = 1e9; for (let i = 0; i < n; i++) { const q = L[Math.floor(R() * L.length)], d = Math.hypot(q.x - x, q.z - z); if (d < m) { m = d; b = q; } } return b; };
  p.name = NAMES[Math.floor(R() * NAMES.length)]; p.home = near(PLACES.home, p.x, p.z, 5); p.job = near(PLACES.work, p.home.x, p.home.z, 9); p.here = null; plan(p, R, 15);
}
export function plan(p, R, h) {
  const day = h >= 7 && h < 18, eve = h >= 18 && h < 21.5, W = day ? { work: 24, shop: 30, eat: 10, park: 12, home: 10, walk: 10, school: 3 } : eve ? { home: 45, shop: 14, eat: 22, park: 7, walk: 12 } : { home: 78, eat: 10, walk: 12 };
  let k, g = 0, d; do { let r = R() * Object.values(W).reduce((a, b) => a + b, 0); for (k in W) if ((r -= W[k]) < 0) break; const L = PLACES[k]; if (!L.length) { d = null; continue; }
    if (k === 'home') d = p.home; else if (k === 'work') d = p.job; else { let m = 1e9; for (let i = 0; i < 9; i++) { const q = L[Math.floor(R() * L.length)], v = Math.hypot(q.x - p.x, q.z - p.z); if (v > 25 && v < m) { m = v; d = q; } } } } while ((!d || d === p.here) && g++ < 8);
  p.dest = d || p.home; p.act = k; p.look = p.dest.win && R() < .28 ? p.dest.win[Math.floor(R() * p.dest.win.length)] : null;
  const s = SHOP[p.dest.name]; p.doing = p.look ? 'va faire du lèche-vitrine' : k === 'home' ? 'rentre à la maison' : k === 'work' ? 'va au travail' + (s ? ' (' + p.dest.name.toLowerCase() + ')' : '') : k === 'park' ? 'va prendre l’air au parc' : k === 'walk' ? 'se promène dans le quartier' : k === 'school' ? 'va chercher les enfants à l’école' : s[0];
}
// ce que fait l'habitant une fois arrivé : [secondes, texte, à l'intérieur ?]
export function stay(p, R, h) {
  const s = SHOP[p.dest.name], k = p.act; if (p.look) return [5 + R() * 7, 'regarde la vitrine', false]; if (k === 'park') return [10 + R() * 18, 'profite du parc', false];
  return [k === 'home' && (h >= 21.5 || h < 6) ? 40 + R() * 60 : 12 + R() * 28, k === 'home' ? 'est à la maison' : k === 'work' ? 'travaille' : k === 'school' ? 'attend la sortie de l’école' : s ? s[1] : 'est à l’intérieur', true];
}
