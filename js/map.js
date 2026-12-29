// CARTE : la source de vérité partagée. Routes, voies, carrefours, passages piétons, trottoirs, bâtiments, obstacles.
// Aucun rendu ici : le trafic, les piétons, le GPS et l'affichage lisent tous cette même carte.
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const LANE = 1.75, HALF = 3.5, PARK = 2.3, SIDE = 3.4, KERB = .14;
const R = rng(20267), pick = a => a[Math.floor(R() * a.length)];

// ---------- boîtes orientées ----------
export function box(x, z, hx, hz, ux, uz, extra) { return { x, z, hx, hz, ux, uz, r: Math.hypot(hx, hz), ...extra }; } // (ux,uz) = axe « long » (hz)
export function boxHit(a, b) { // SAT ; renvoie null ou {nx,nz,d} poussant a hors de b
  const dx = a.x - b.x, dz = a.z - b.z; if (dx * dx + dz * dz > (a.r + b.r) ** 2) return null;
  let best = Infinity, nx = 0, nz = 0;
  for (const [ax, az] of [[a.ux, a.uz], [-a.uz, a.ux], [b.ux, b.uz], [-b.uz, b.ux]]) {
    const pa = a.hz * Math.abs(a.ux * ax + a.uz * az) + a.hx * Math.abs(-a.uz * ax + a.ux * az), pb = b.hz * Math.abs(b.ux * ax + b.uz * az) + b.hx * Math.abs(-b.uz * ax + b.ux * az);
    const d = dx * ax + dz * az, o = pa + pb - Math.abs(d); if (o <= 0) return null;
    if (o < best) { best = o; const s = d < 0 ? -1 : 1; nx = ax * s; nz = az * s; }
  }
  return { nx, nz, d: best };
}
export function inBox(x, z, b, m = 0) { const dx = x - b.x, dz = z - b.z; return Math.abs(dx * b.ux + dz * b.uz) < b.hz + m && Math.abs(-dx * b.uz + dz * b.ux) < b.hx + m; }

// ---------- graphe routier ----------
export const nodes = [], edges = [];
const NX = 7, NZ = 6, GAP = 106, id = (i, j) => i + j * NX;
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) nodes.push({
  id: id(i, j), i, j, x: (i - (NX - 1) / 2) * GAP + 13 * Math.sin(j * 1.25 + i * .6), z: (j - (NZ - 1) / 2) * GAP + 13 * Math.sin(i * 1.05 + j * .8 + 2), arms: [], conns: [], reserved: new Set(), walks: [],
});
const removed = new Set(['8-9', '17-24', '25-26', '30-31', '11-18', '22-23', '33-40', '12-13']);
const STREETS = ['Rue Victor-Hugo', 'Rue de la Gare', 'Avenue Jean-Jaurès', 'Rue des Lilas', 'Rue du Moulin', 'Avenue de la République', 'Rue Pasteur', 'Rue des Écoles', 'Boulevard Gambetta', 'Rue du Marché', 'Rue de l’Église', 'Avenue Foch', 'Rue Voltaire'];
function link(a, b, name) {
  if (removed.has(a + '-' + b)) return;
  const A = nodes[a], B = nodes[b], dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz);
  edges.push({ id: edges.length, a: A, b: B, L, ux: dx / L, uz: dz / L, name, park: R() < .62, limit: 13.9, zones: [], obstacles: [] });
}
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { if (i < NX - 1) link(id(i, j), id(i + 1, j), STREETS[j]); if (j < NZ - 1) link(id(i, j), id(i, j + 1), STREETS[6 + i]); }
for (const e of edges) {
  e.a.arms.push({ e, out: true, ux: e.ux, uz: e.uz }); e.b.arms.push({ e, out: false, ux: -e.ux, uz: -e.uz });
  e.wo = HALF + (e.park ? PARK : 0) + SIDE;      // bord extérieur du trottoir
  if (e.id % 5 === 2) e.limit = 8.4;              // zone 30
}
// ordre angulaire des branches + recul nécessaire de chaque branche
for (const n of nodes) {
  n.arms.forEach(a => a.ang = Math.atan2(a.uz, a.ux)); n.arms.sort((p, q) => p.ang - q.ang); n.deg = n.arms.length; n.ctl = n.deg >= 3;
  n.arms.forEach(a => a.T = 6);
  n.arms.forEach((a, k) => {
    const b = n.arms[(k + 1) % n.deg]; let th = b.ang - a.ang; if (th <= 0) th += Math.PI * 2;
    a.next = b; b.prev = a; a.th = th;
    if (th < 2.75) { const t = (HALF + HALF * Math.cos(th)) / Math.sin(th); a.T = Math.max(a.T, t + 7.2); b.T = Math.max(b.T, t + 7.2); }
  });
  n.rad = Math.max(...n.arms.map(a => a.T));
}
for (const n of nodes) for (const a of n.arms) { if (a.out) a.e.Ta = a.T; else a.e.Tb = a.T; a.n = n; }
export const rightOf = (ux, uz) => [-uz, ux];
// point d'une rue : s depuis le nœud a, lat à droite (sens a→b)
export function edgePt(e, s, lat) { return { x: e.a.x + e.ux * s - e.uz * lat, z: e.a.z + e.uz * s + e.ux * lat }; }
export function edgeLocal(e, x, z) { const dx = x - e.a.x, dz = z - e.a.z; return { s: dx * e.ux + dz * e.uz, lat: -dx * e.uz + dz * e.ux }; }

// ---------- voies ----------
export const lanes = [];
for (const e of edges) for (const fwd of [true, false]) {
  const from = fwd ? e.a : e.b, to = fwd ? e.b : e.a, ux = fwd ? e.ux : -e.ux, uz = fwd ? e.uz : -e.uz;
  const Ts = fwd ? e.Ta : e.Tb, Te = fwd ? e.Tb : e.Ta;
  const l = { kind: 'lane', id: lanes.length, e, fwd, from, to, ux, uz, Ts, len: e.L - Ts - Te, ox: from.x + ux * Ts, oz: from.z + uz * Ts, conns: [], cars: [], limit: e.limit };
  l.stop = to.ctl ? l.len - 5.4 : l.len;
  lanes.push(l); e[fwd ? 'lf' : 'lb'] = l;
}
for (const e of edges) { e.lf.opp = e.lb; e.lb.opp = e.lf; }
// position sur une voie : s le long, lat = distance à droite de l'axe central
export function lanePt(l, s, lat, o) { o.x = l.ox + l.ux * s - l.uz * lat; o.z = l.oz + l.uz * s + l.ux * lat; o.ux = l.ux; o.uz = l.uz; return o; }
export const laneToEdge = (l, s) => l.fwd ? l.Ts + s : l.e.L - l.Ts - s;
export const edgeToLane = (l, s) => l.fwd ? s - l.Ts : l.e.L - l.Ts - s;

// ---------- liaisons de carrefour ----------
export const conns = [];
function bez(p0, p1, p2, p3, t) { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]; }
for (const n of nodes) {
  const ins = lanes.filter(l => l.to === n), outs = lanes.filter(l => l.from === n);
  for (const a of ins) for (const b of outs) {
    if (a.e === b.e) continue; const o = {};
    lanePt(a, a.len, LANE, o); const p0 = [o.x, o.z]; lanePt(b, 0, LANE, o); const p3 = [o.x, o.z];
    const d = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]), cos = a.ux * b.ux + a.uz * b.uz, k = d * (cos > .9 ? .33 : a.ux * b.uz - a.uz * b.ux > 0 ? .52 : .39);
    const p1 = [p0[0] + a.ux * k, p0[1] + a.uz * k], p2 = [p3[0] - b.ux * k, p3[1] - b.uz * k];
    const raw = []; for (let i = 0; i <= 80; i++) raw.push(bez(p0, p1, p2, p3, i / 80));
    const cum = [0]; for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    const len = cum[80], N = Math.ceil(len / .5), pts = []; let q = 0;
    for (let i = 0; i <= N; i++) { const s = len * i / N; while (q < 79 && cum[q + 1] < s) q++; const f = (s - cum[q]) / (cum[q + 1] - cum[q] || 1); pts.push([raw[q][0] + (raw[q + 1][0] - raw[q][0]) * f, raw[q][1] + (raw[q + 1][1] - raw[q][1]) * f]); }
    const cr = a.ux * b.uz - a.uz * b.ux, turn = cos > .8 ? 0 : cr > 0 ? 1 : -1;   // 1 = droite, -1 = gauche
    let bend = 0; for (let i = 2; i < pts.length; i++) { const x1 = pts[i - 1][0] - pts[i - 2][0], z1 = pts[i - 1][1] - pts[i - 2][1], x2 = pts[i][0] - pts[i - 1][0], z2 = pts[i][1] - pts[i - 1][1]; bend = Math.max(bend, Math.abs(Math.atan2(x1 * z2 - z1 * x2, x1 * x2 + z1 * z2)) / (len / N)); }
    const c = { kind: 'conn', id: conns.length, n, from: a, to: b, pts, len, turn, step: len / N, vmax: Math.max(3.8, Math.min(13.9, Math.sqrt(2.3 / Math.max(bend, .012)))), conflicts: new Set() };
    a.conns.push(c); n.conns.push(c); conns.push(c);
  }
  for (const c of n.conns) for (const d of n.conns) {
    if (c.id >= d.id || c.from === d.from) continue;
    let hit = c.to === d.to; for (const p of c.pts) { if (hit) break; for (const q of d.pts) if ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 < 2.75 * 2.75) { hit = true; break; } }
    if (hit) { c.conflicts.add(d); d.conflicts.add(c); }
  }
}
export function connPt(c, s, o) {
  const f = Math.max(0, Math.min(c.pts.length - 1.0001, s / c.step)), i = Math.floor(f), t = f - i, p = c.pts[i], q = c.pts[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], d = Math.hypot(dx, dz) || 1;
  o.x = p[0] + dx * t; o.z = p[1] + dz * t; o.ux = dx / d; o.uz = dz / d; return o;
}
// ---------- feux tricolores : les grands carrefours à 4 branches ----------
for (const n of nodes) if (n.deg === 4 && (n.i + n.j) % 2 === 1 || n.deg === 4 && n.i === 3) {
  n.light = { t0: R() * 40 }; n.arms.forEach(a => a.axis = Math.abs(a.ux) > Math.abs(a.uz) ? 0 : 1);
}
export const CYC = { green: 15, amber: 3, red: 2 }; const HALFC = CYC.green + CYC.amber + CYC.red;
export const REDT = HALFC * 2 - CYC.green - CYC.amber; // durée du rouge
export function lightState(n, axis, t) { // {c:'g|a|r', left: secondes restantes dans cet état}
  let p = (t + n.light.t0) % (HALFC * 2); if (axis === 1) p = (p + HALFC) % (HALFC * 2);
  if (p < CYC.green) return { c: 'g', left: CYC.green - p }; if (p < CYC.green + CYC.amber) return { c: 'a', left: CYC.green + CYC.amber - p }; return { c: 'r', left: HALFC * 2 - p };
}
for (const l of lanes) if (l.to.light) l.axis = l.to.arms.find(a => a.e === l.e).axis;

// ---------- réseau piéton : trottoirs, coins, passages ----------
export const wnodes = [], wlinks = [], crossings = [];
const WL = 5.2;
function wn(x, z, extra) { const w = { id: wnodes.length, x, z, links: [], ...extra }; wnodes.push(w); return w; }
function wl(a, b, kind, extra) { const l = { id: wlinks.length, a, b, kind, len: Math.hypot(a.x - b.x, a.z - b.z), ...extra }; l.ux = (b.x - a.x) / l.len; l.uz = (b.z - a.z) / l.len; a.links.push(l); b.links.push(l); wlinks.push(l); return l; }
for (const n of nodes) {
  for (const a of n.arms) { // P = côté « suivant » (droite du sens sortant), M = côté « précédent »
    const at = (s, lat) => [n.x + a.ux * s - a.uz * lat, n.z + a.uz * s + a.ux * lat];
    a.wP = wn(...at(a.T + 2.3, WL)); a.wM = wn(...at(a.T + 2.3, -WL)); a.at = at;
    if (n.ctl) { const c = { id: crossings.length, n, arm: a, e: a.e, users: new Set(), waiting: new Set(), x: at(a.T + 2.3, 0)[0], z: at(a.T + 2.3, 0)[1] }; crossings.push(c); a.cross = c; c.link = wl(a.wM, a.wP, 'cross', { c }); }
  }
  for (const a of n.arms) { // coin entre a et a.next
    const b = a.next, p = [-a.uz * WL, a.ux * WL], q = [b.uz * WL, -b.ux * WL], den = a.ux * b.uz - a.uz * b.ux; let x, z;
    if (Math.abs(den) < .25) { x = n.x + (p[0] + q[0]) / 2; z = n.z + (p[1] + q[1]) / 2; } else { const t = ((q[0] - p[0]) * b.uz - (q[1] - p[1]) * b.ux) / den; x = n.x + p[0] + a.ux * t; z = n.z + p[1] + a.uz * t; }
    const w = wn(x, z); a.corner = w; wl(a.wP, w, 'walk', { half: 1 }); wl(w, b.wM, 'walk', { half: 1 });
  }
}
for (const e of edges) {
  const A = e.a.arms.find(a => a.e === e), B = e.b.arms.find(a => a.e === e);
  for (const sd of [1, -1]) {
    const w0 = sd > 0 ? A.wP : A.wM, w1 = sd > 0 ? B.wM : B.wP;
    if (!e.park) wl(w0, w1, 'walk', { half: .9, e, sd });
    else { const lat = sd * (HALF + PARK + 1.8), p = edgePt(e, e.Ta + 8.5, lat), q = edgePt(e, e.L - e.Tb - 8.5, lat), a = wn(p.x, p.z), b = wn(q.x, q.z); wl(w0, a, 'walk', { half: .5 }); wl(a, b, 'walk', { half: .8, e, sd }); wl(b, w1, 'walk', { half: .5 }); }
  }
}

// ---------- obstacles fixes (index spatial) ----------
export const obstacles = []; const CELL = 12, grid = new Map(), key = (i, j) => i * 4099 + j;
export function addObs(o) {
  o.id = obstacles.length; obstacles.push(o);
  for (let i = Math.floor((o.x - o.r) / CELL); i <= Math.floor((o.x + o.r) / CELL); i++) for (let j = Math.floor((o.z - o.r) / CELL); j <= Math.floor((o.z + o.r) / CELL); j++) { const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o); }
  return o;
}
export function delObs(o) { o.gone = true; for (let i = Math.floor((o.x - o.r) / CELL); i <= Math.floor((o.x + o.r) / CELL); i++) for (let j = Math.floor((o.z - o.r) / CELL); j <= Math.floor((o.z + o.r) / CELL); j++) { const c = grid.get(key(i, j)), k = c ? c.indexOf(o) : -1; if (k >= 0) c.splice(k, 1); } }
let stamp = 0;
export function near(x, z, r, out = []) {
  out.length = 0; stamp++;
  for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const c = grid.get(key(i, j)); if (c) for (const o of c) if (o._s !== stamp) { o._s = stamp; out.push(o); } }
  return out;
}
// ---------- bâtiments ----------
export const buildings = [], parks = [], trees = [];
const blockOf = (i, j) => { const q = [nodes[id(i, j)], nodes[id(i + 1, j)], nodes[id(i + 1, j + 1)], nodes[id(i, j + 1)]]; return { i, j, q, x: q.reduce((s, n) => s + n.x, 0) / 4, z: q.reduce((s, n) => s + n.z, 0) / 4 }; };
export const blocks = []; for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) blocks.push(blockOf(i, j));
const parkAt = new Set(['2-1', '4-3', '1-3', '5-0']);
for (const b of blocks) b.park = parkAt.has(b.i + '-' + b.j);
export function inBlock(b, x, z) { let c = true; for (let k = 0; k < 4; k++) { const p = b.q[k], q = b.q[(k + 1) % 4]; if ((q.x - p.x) * (z - p.z) - (q.z - p.z) * (x - p.x) < 0) c = false; } return c; }
export function roadDist(x, z) { // distance au bord extérieur du trottoir le plus proche (négatif = rue ou trottoir)
  let m = Infinity; for (const e of edges) { const l = edgeLocal(e, x, z), s = Math.max(0, Math.min(e.L, l.s)); m = Math.min(m, Math.hypot(l.s - s, l.lat) - e.wo); } return m;
}
const SHOPS = [['Boulangerie', 0x9c4a1c], ['Pharmacie', 0x11804a], ['Tabac Presse', 0xb01c22], ['Café du Centre', 0x5a1f22], ['Coiffure', 0x2b2f38], ['Fleuriste', 0x3f7a3a], ['Pizzeria', 0xb5341f], ['Boucherie', 0x8c1a1a], ['Librairie', 0x22456e], ['Opticien', 0x1c5d78], ['Primeur', 0x4a7d23], ['Garage Auto', 0x2a3a4a], ['Épicerie', 0x7a5a1a], ['Banque', 0x1e3f73], ['Crêperie', 0x2b5da0], ['Fromagerie', 0xb98a22]];
let shopN = 0;
for (const e of edges) for (const sd of [1, -1]) {
  const mid = edgePt(e, e.L / 2, sd * (e.wo + 12)), bk = blocks.find(b => inBlock(b, mid.x, mid.z)), outer = !bk;
  if (bk && bk.park) continue; const central = !outer && Math.hypot(mid.x, mid.z) < 190;
  let s = 9;
  while (s < e.L - 14) {
    const w = central ? 9 + R() * 6 : 10 + R() * 7, d = central ? 11 + R() * 2 : 9 + R() * 3, set = central ? 0 : (outer ? 3 + R() * 3 : 1.5 + R() * 2.5);
    const c = edgePt(e, s + w / 2, sd * (e.wo + set + d / 2 + .05)), b = box(c.x, c.z, d / 2, w / 2, e.ux, e.uz, { kind: 'bat' });
    let ok = true;
    for (const f of edges) { if (f === e) continue; const l = box((f.a.x + f.b.x) / 2, (f.a.z + f.b.z) / 2, f.wo + .3, f.L / 2 + 3, f.ux, f.uz); if (boxHit(b, l)) { ok = false; break; } }
    if (ok) for (const o of near(b.x, b.z, b.r + 1)) if (o.kind === 'bat' && boxHit({ ...b, hx: b.hx - .06, hz: b.hz - .06 }, o)) { ok = false; break; }
    if (!ok) { s += 1.5; continue; }
    const fl = central ? 3 + Math.floor(R() * 3) : 1 + Math.floor(R() * 2.4), shop = central && R() < .72 ? SHOPS[shopN++ % SHOPS.length] : null;
    Object.assign(b, { floors: fl, h: fl * 3 + (shop ? .7 : .2), w, d, sd, e, s: s + w / 2, shop, central, tone: R(), roof: R(), nx: e.uz * sd, nz: -e.ux * sd }); // (nx,nz) = vers la rue
    addObs(b); buildings.push(b); s += w + (central && R() < .85 ? .02 : 2.5 + R() * 5);
  }
}
// ---------- mobilier : lampadaires, arbres, bancs, poubelles ----------
export const lamps = [], props = [];
const obsC = (x, z, r, kind, extra) => addObs(box(x, z, r, r, 1, 0, { kind, round: r, ...extra }));
for (const e of edges) for (const sd of [1, -1]) {
  const s0 = e.Ta + 11, s1 = e.L - e.Tb - 11, kl = e.park ? HALF + PARK + .45 : HALF + .45; let n = 0;
  for (let s = s0; s <= s1; s += 8.6, n++) {
    const p = edgePt(e, s, sd * kl), k = (n + (sd > 0 ? 0 : 1)) % 3;
    if (k === 0) { lamps.push({ x: p.x, z: p.z, nx: e.uz * sd, nz: -e.ux * sd }); obsC(p.x, p.z, .12, 'lampadaire'); }
    else if (k === 1 && e.park) { trees.push({ x: p.x, z: p.z, s: .75 + R() * .3, street: true }); obsC(p.x, p.z, .22, 'arbre'); }
    else if (k === 2 && R() < .6) { const t = pick(['banc', 'poubelle', 'potelet', 'bac', 'poubelle', 'boite']); const long = t === 'banc' || t === 'bac'; const o = box(p.x, p.z, long ? .27 : .24, long ? .8 : .24, e.ux, e.uz, { kind: t, nx: -e.uz * sd, nz: e.ux * sd }); addObs(o); props.push(o); }
  }
}
// terrasses de café contre les façades
for (const b of buildings) if (b.shop && /Café|Pizz|Crêp/.test(b.shop[0])) for (const k of [-1, 1]) { const x = b.x + b.nx * (b.hx + .55) + b.ux * k * b.hz * .55, z = b.z + b.nz * (b.hx + .55) + b.uz * k * b.hz * .55, o = box(x, z, .45, .75, b.ux, b.uz, { kind: 'terrasse', nx: b.nx, nz: b.nz }); addObs(o); props.push(o); }
// ---------- places de stationnement ----------
export const parked = [], slots = [];
for (const e of edges) if (e.park) for (const sd of [1, -1]) for (let s = e.Ta + 13; s < e.L - e.Tb - 12; s += 5.9) {
  const p = edgePt(e, s, sd * (HALF + PARK / 2 + .12)); slots.push({ l: sd > 0 ? e.lf : e.lb, s: edgeToLane(sd > 0 ? e.lf : e.lb, s), x: p.x, z: p.z });
  if (R() < .42) continue; const o = box(p.x, p.z, .9, 2.15, e.ux * sd, e.uz * sd, { kind: 'garée', m: R(), col: R() }); addObs(o); parked.push(o);
}
// ---------- obstacles SUR la chaussée ----------
export const hazards = [];
const laneList = lanes.filter(l => l.len > 78).sort((a, b) => ((a.id * 7919) % 101) - ((b.id * 7919) % 101)), used = new Set();
const TYPES = ['travaux', 'livraison', 'cartons', 'travaux', 'livraison', 'panne', 'poubelles', 'branche'];
for (const l of laneList) {
  if (hazards.length >= 16) break; if (used.has(l.e.id)) continue; used.add(l.e.id);
  const kind = TYPES[hazards.length % TYPES.length], dim = { travaux: [1.0, 4.2, 2.35], livraison: [.99, 2.8, 2.45], panne: [.88, 2.1, 2.5], cartons: [.5, .7, 2.75], poubelles: [.45, .9, 2.95], branche: [.8, 1.1, 2.55] }[kind];
  const s = l.len * (.42 + R() * .1), o = lanePt(l, s, dim[2], {}), h = box(o.x, o.z, dim[0], dim[1], l.ux, l.uz, { kind, lane: l, s, lat: dim[2], hazard: true });
  if (kind !== 'travaux') addObs(h); hazards.push(h); l.e.obstacles.push(h);
}
// ---------- clôtures des jardins : haie, muret ou piquets, avec un passage devant la porte ----------
export const fences = [], paths = [];
for (const b of buildings) { if (b.central) continue; const gap = Math.abs(edgeLocal(b.e, b.x, b.z).lat) - b.hx - b.e.wo; if (gap < 1.3) continue;
  const nw = Math.max(2, Math.floor(b.w / 2.7)), c = -b.hz + b.w / nw * (Math.floor(nw / 2) + .5), a = b.hx + gap - .3, st = Math.floor(b.tone * 97) % 4; b.doorC = c; paths.push({ b, a: b.hx, z: b.hx + gap, c });
  if (st === 3) continue; for (const [s0, s1] of [[-b.hz - .5, c - .8], [c + .8, b.hz + .5]]) { if (s1 - s0 < .8) continue; const m = (s0 + s1) / 2, x = b.x + b.nx * a + b.ux * m, z = b.z + b.nz * a + b.uz * m, o = box(x, z, .17, (s1 - s0) / 2, b.ux, b.uz, { kind: 'clôture', st, tone: b.tone }); if ([-1, 0, 1].some(k => roadDist(x + b.ux * k * o.hz, z + b.uz * k * o.hz) < .08) || near(x, z, o.r + 1).some(q => q !== b && q.kind !== 'clôture' && boxHit(o, q.round ? { ...q, hx: q.round, hz: q.round, ux: 1, uz: 0 } : q))) continue; addObs(o); fences.push(o); } }
// ---------- radars automatiques ----------
export const radars = [];
for (const e of [...edges].filter(e => e.limit > 10 && !e.obstacles.length).sort((a, b) => b.L - a.L)) { if (radars.length >= 5) break; if (radars.some(r => Math.hypot(r.x - (e.a.x + e.b.x) / 2, r.z - (e.a.z + e.b.z) / 2) < 190)) continue; for (let s = e.L * .5; s < e.L * .75; s += 1.7) { const sd = e.id % 2 ? 1 : -1, p = edgePt(e, s, sd * (HALF + (e.park ? PARK : 0) + .75)); if (near(p.x, p.z, 1.5).some(o => inBox(p.x, p.z, o, 1.1))) continue; const o = box(p.x, p.z, .26, .26, e.ux, e.uz, { kind: 'radar', e, s }); addObs(o); radars.push(o); break; } }
// aucun chantier d'avance : ce sont les équipes de works.js qui viennent les installer (l'emplacement n'a servi qu'à garder la même ville)
for (let i = hazards.length - 1; i >= 0; i--) if (hazards[i].kind === 'travaux') { const h = hazards[i], o = h.lane.e.obstacles; o.splice(o.indexOf(h), 1); hazards.splice(i, 1); }
// ---------- parcs ----------
for (const b of blocks) {
  const N = b.park ? 34 : 9; let t = 0;
  for (let k = 0; k < N && t < 400; t++) { const x = b.x + (R() - .5) * 95, z = b.z + (R() - .5) * 95; if (!inBlock(b, x, z) || roadDist(x, z) < 2.5 || near(x, z, 4).some(o => inBox(x, z, o, 2.2)) || (b.park && Math.hypot(x - b.x, z - b.z) < 13)) continue; trees.push({ x, z, s: .9 + R() * .6 }); obsC(x, z, .28, 'arbre'); k++; }
  if (b.park) { parks.push(b); addObs(box(b.x, b.z, 3.1, 3.1, 1, 0, { kind: 'fontaine', round: 3.2 })); }
}
export const LIM = { x: (NX - 1) / 2 * GAP + 95, z: (NZ - 1) / 2 * GAP + 95 };
for (let k = 0, t = 0; k < 420 && t < 4000; t++) { const x = (R() - .5) * 2 * (LIM.x + 60), z = (R() - .5) * 2 * (LIM.z + 60); if (blocks.some(b => inBlock(b, x, z)) || roadDist(x, z) < 5 || near(x, z, 5).some(o => inBox(x, z, o, 3))) continue; trees.push({ x, z, s: .9 + R() * .9 }); obsC(x, z, .3, 'arbre'); k++; }

// rue la plus proche + hauteur du sol
export function nearestEdge(x, z) { let m = Infinity, r = null; for (const e of edges) { const l = edgeLocal(e, x, z), s = Math.max(0, Math.min(e.L, l.s)), d = Math.hypot(l.s - s, l.lat); if (d < m) { m = d; r = { e, s, lat: l.lat, d }; } } return r; }
// sol pré-calculé sur une grille de 0,5 m : 1 = chaussée, 2 = trottoir, 0 = reste
const GS = .5, GX = LIM.x + 20, GZ = LIM.z + 20, GW = Math.ceil(2 * GX / GS), GH = Math.ceil(2 * GZ / GS), soil = new Uint8Array(GW * GH);
function paint(cx, cz, rad, f) { const i0 = Math.max(0, Math.floor((cx - rad + GX) / GS)), i1 = Math.min(GW - 1, Math.ceil((cx + rad + GX) / GS)), j0 = Math.max(0, Math.floor((cz - rad + GZ) / GS)), j1 = Math.min(GH - 1, Math.ceil((cz + rad + GZ) / GS)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const v = f((i + .5) * GS - GX, (j + .5) * GS - GZ), k = j * GW + i; if (v === 1 || (v === 2 && !soil[k])) soil[k] = v; } }
for (const e of edges) paint((e.a.x + e.b.x) / 2, (e.a.z + e.b.z) / 2, e.L / 2 + 12, (x, z) => { const l = edgeLocal(e, x, z), la = Math.abs(l.lat); if (l.s < 0 || l.s > e.L) return Math.hypot(l.s < 0 ? l.s : l.s - e.L, l.lat) < e.wo ? 2 : 0; if (la < HALF || (e.park && la < HALF + PARK && l.s > e.Ta + 9.5 && l.s < e.L - e.Tb - 9.5)) return 1; return la < e.wo ? 2 : 0; });
for (const n of nodes) for (const a of n.arms) { // arrondis de carrefour
  const b = a.next, p = a.at(a.T, HALF), q = b.at(b.T, -HALF), den = a.ux * b.uz - a.uz * b.ux; let c;
  if (Math.abs(den) < .25) c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; else { const t = ((q[0] - p[0]) * b.uz - (q[1] - p[1]) * b.ux) / den; c = [p[0] + a.ux * t, p[1] + a.uz * t]; const w = Math.max(0, Math.min(.42, (1.95 - a.th) * .75)); c = [c[0] + ((p[0] + q[0]) / 2 - c[0]) * w, c[1] + ((p[1] + q[1]) / 2 - c[1]) * w]; }
  a.kerb = []; for (let i = 0; i <= 8; i++) { const t = i / 8, u = 1 - t; a.kerb.push([u * u * p[0] + 2 * u * t * c[0] + t * t * q[0], u * u * p[1] + 2 * u * t * c[1] + t * t * q[1]]); }
  const T = [[n.x, n.z], ...a.kerb], inTri = (x, z, A, B, C) => { const d = (p, q) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]), u = d(A, B), v = d(B, C), w = d(C, A); return (u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0); };
  paint(n.x, n.z, 14, (x, z) => { for (let i = 1; i < T.length - 1; i++) if (inTri(x, z, T[0], T[i], T[i + 1])) return 1; return 0; });
}
export function soilAt(x, z) { const i = Math.floor((x + GX) / GS), j = Math.floor((z + GZ) / GS); return i < 0 || j < 0 || i >= GW || j >= GH ? 0 : soil[j * GW + i]; }
export const onRoad = (x, z) => soilAt(x, z) === 1;
export function groundY(x, z) { const s = soilAt(x, z); return s === 1 ? 0 : s === 2 ? KERB : -.02; }
// GPS : plus court chemin entre nœuds
export function route(from, to) {
  const D = new Map([[from, 0]]), P = new Map(), Q = new Set(nodes);
  while (Q.size) { let b = null; for (const n of Q) if (D.has(n) && (!b || D.get(n) < D.get(b))) b = n; if (!b || b === to) break; Q.delete(b); for (const a of b.arms) { const m = a.e.a === b ? a.e.b : a.e.a, d = D.get(b) + a.e.L; if (!D.has(m) || d < D.get(m)) { D.set(m, d); P.set(m, b); } } }
  const r = [to]; while (P.has(r[0])) r.unshift(P.get(r[0])); return r;
}

// distance de chaque carrefour jusqu'à une rue (pour le pilote automatique)
export function distTo(e) {
  const D = new Map([[e.a, 0], [e.b, 0]]), Q = new Set(nodes);
  while (Q.size) { let b = null; for (const n of Q) if (D.has(n) && (!b || D.get(n) < D.get(b))) b = n; if (!b) break; Q.delete(b); for (const a of b.arms) { const m = a.e.a === b ? a.e.b : a.e.a, d = D.get(b) + a.e.L; if (!D.has(m) || d < D.get(m)) D.set(m, d); } }
  return D;
}

// ---------- lignes au sol : connues des conducteurs ET dessinées telles quelles ----------
// carrefour en T sans feu : la rue qui débouche a un STOP, la rue principale garde la priorité
for (const n of nodes) if (n.ctl && !n.light && n.deg === 3) { let m = 2, k = 0; for (let i = 0; i < 3; i++) { const p = n.arms[(i + 1) % 3], q = n.arms[(i + 2) % 3], d = p.ux * q.ux + p.uz * q.uz; if (d < m) { m = d; k = i; } } if (m < -.7) { n.arms[k].stop = true; n.arms.forEach((a, i) => { if (i !== k) a.main = true; }); } }
const SOLID = 14;
for (const e of edges) { // solid : ligne continue ; works : tronçon sans ligne continue autour d'un obstacle, pour pouvoir le contourner
  e.solid = []; e.works = hazards.filter(h => h.lane.e === e).map(h => { const s = laneToEdge(h.lane, h.s); return [s - h.hz - 12, s + h.hz + 12]; });
  const free = (a, b, up) => { for (const [x, y] of e.works) if (x < b && y > a) { if (up) b = x; else a = y; } if (b - a > 4) e.solid.push([a, b]); };
  if (e.a.ctl) free(e.Ta + 5.4, e.Ta + 5.4 + SOLID, true); if (e.b.ctl) free(e.L - e.Tb - 5.4 - SOLID, e.L - e.Tb - 5.4, false);
}
export const solidAt = (e, a, b) => e.solid.some(([x, y]) => x < b && y > a);
export const armOf = l => l._arm ||= l.to.arms.find(a => a.e === l.e);
