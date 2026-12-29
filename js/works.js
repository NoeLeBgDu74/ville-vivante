// CHANTIERS : rien n'est posé d'avance. Une camionnette arrive par la route, deux ouvriers descendent, sortent le matériel,
// le posent pièce par pièce, travaillent, remballent dans l'ordre inverse et repartent.
// Logique seule (aucun affichage, testable dans Node) : l'affichage est WorksView, dans props.js.
import * as M from './map.js';
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BACK = 10.5, VLAT = 2.45, MAX = 2;                 // longueur de chantier derrière la camionnette, sa position dans la voie, nombre maximal
// matériel, dans l'ordre de pose : ds = distance derrière la camionnette, lat = position dans la voie
const KIT = [
  ['panneau', 14, 3.2], ['cone', 10.3, 3.1], ['cone', 9.1, 2.6], ['cone', 7.9, 2.1], ['cone', 6.8, 1.65], ['cone', 5.7, 1.42], ['barriere', 4.7, 2.45], ['cone', 3.3, 1.42], ['cone', 1.7, 1.42],
];
const JOBS = [[0], [1, 2, 3], [4, 5], [6], [7, 8]];      // ce qu'un ouvrier porte en un voyage
const DIM = { panneau: [.3, .16], cone: [.17, .17], barriere: [.85, .2] };
const PH = {
  pose: ['On pose les cônes et on s’y met.', 'Attention aux voitures, je place le panneau.', 'Allez, on balise d’abord.'],
  fin: ['C’est fini, on remballe !', 'Terminé, on range et on libère la rue.'],
  cone: ['Eh oh ! Mes cônes !', 'Regarde où tu roules, on travaille ici !'],
};
let last = null;

export class Works {
  constructor(traffic, peds, scene = null, hooks = {}) {
    last?.dispose(); last = this;
    this.tr = traffic; this.pd = peds; this.h = hooks; this.R = hooks.rnd || Math.random; this.list = []; this.gone = []; this.cool = 3; this.t = 0; this.near = true; this.fails = 0;
    this.stats = { appels: 0, poses: 0, finis: 0, annules: 0, forces: 0, sautes: 0, chutes: 0, duree: [], pose: [] };
    const K = []; traffic.specs.forEach((s, i) => { if (/Sprinter|Transporter/i.test(s.name || '')) K.push(i); }); if (!K.length) K.push(traffic.specs.reduce((b, s, i, a) => s.length > a[b].length ? i : b, 0)); this.K = K;
    if (scene) import('./props.js').then(m => { if (last === this) this.view = new m.WorksView(scene); });
  }
  eye() { return this.h.onFoot?.() || this.tr.player; }
  say(k, from) { const e = this.eye(); if (e && dist(e, from) < 45) this.h.say?.('« ' + PH[k][Math.floor(this.R() * PH[k].length)] + ' »', from); }
  draw(dt) { this.view?.update(this, dt, this.eye()); }
  dispose() { for (const w of [...this.list]) this.end(w, true); this.view?.dispose(); this.view = null; if (last === this) last = null; }

  // ---------- où ----------
  span(e) { // positions possibles de la camionnette, valables dans les deux sens
    const r = l => [M.laneToEdge(l, 33), M.laneToEdge(l, l.stop - 21.5)].sort((a, b) => a - b), a = r(e.lf), b = r(e.lb), s0 = Math.max(a[0], b[0]), s1 = Math.min(a[1], b[1]); return s1 >= s0 && e.L > 66 ? [s0, s1] : null;
  }
  usable(e) { return !e.obstacles.length && !this.tr.props.some(o => o.e === e) && !e.zones.some(z => z.src !== this.tr.player) && !this.tr.cars.some(c => c.seg.e === e && (c.wreck || c.skid)); }
  pick() {
    const p = this.eye(), near = p && this.near, L = []; for (const e of M.edges) { const q = this.span(e); if (!q || !this.usable(e)) continue; const s = q[0] + this.R() * (q[1] - q[0]), o = M.edgePt(e, s, 0), d = p ? dist(p, o) : 200; if (d < 45 || near && (d < 60 || d > 150)) continue; L.push({ e, s, ...o }); }
    return L.length ? L[Math.floor(this.R() * L.length)] : null;
  }
  // le joueur appelle une équipe devant lui : renvoie true, ou la raison du refus
  request(x, z, ux = 0, uz = 0) {
    if (this.list.length >= MAX) return 'Les deux équipes sont déjà en chantier';
    const me = M.nearestEdge(x, z), dir = me.e.ux * ux + me.e.uz * uz >= 0 ? 1 : -1, L = [];
    for (const e of M.edges) { const q = this.span(e); if (!q || !this.usable(e)) continue; let s = (q[0] + q[1]) / 2; if (e === me.e) { s = clamp(me.s + dir * 42, q[0], q[1]); if ((s - me.s) * dir < 37) continue; } const o = M.edgePt(e, s, 0), d = Math.hypot(o.x - x, o.z - z), f = ((o.x - x) * ux + (o.z - z) * uz) / (d || 1); if (d < 135 && (f > .3 || !ux && !uz)) L.push({ e, s, ...o, d: e === me.e ? 0 : d * (1.6 - f) }); }
    L.sort((a, b) => a.d - b.d); if (!L.length) return 'Pas de place pour un chantier par ici'; for (const o of L.slice(0, 3)) if (this.call(o, true)) return true; return 'Aucune équipe disponible, réessaie';
  }

  // ---------- la camionnette ----------
  way(c, E, D) { let l = c.seg, w = l.len - c.s; for (let i = 0; i < 9; i++) { let b = null, m = 1e9; for (const k of l.conns) { const d = k.to.e === E ? 0 : k.to.e.L + (D.get(k.to.to) ?? 1e6); if (d < m) { m = d; b = k; } } if (!b) return 1e6; if (b.to.e === E) return w; l = b.to; w += l.len + 14; } return 1e6; }
  call(o, asked) {
    const T = this.tr, p = this.eye(), D = M.distTo(o.e), k = this.K[Math.floor(this.R() * this.K.length)]; let c = null, far = 190;
    for (let g = 0; g < 400 && !c; g++) { if (g % 40 === 39) far += 45; if (!T.spawn(T.cars.length, k, p)) continue; const q = T.cars[T.cars.length - 1]; if (q.seg.e === o.e || dist(q, o) < 60 || this.way(q, o.e, D) > far) { T.removeLast(q); continue; } c = q; }
    if (!c) return null; Object.assign(c, { svc: 'chantier', wild: false, mood: .5, calm: .95, col: .1 }); T.setGoal(c, o);
    const w = { e: o.e, s: o.s, x: o.x, z: o.z, c, st: 'route', t: 0, life: 0, items: [], men: [], jobs: [], asked, mark: { works: true, kind: 'chantier', x: o.x, z: o.z }, dur: 60 + this.R() * 90 }; o.e.obstacles.push(w.mark); this.list.push(w); this.stats.appels++; return w;
  }
  go(w, st) { w.st = st; w.t = 0; }

  step(dt) {
    this.t += dt; this.leaving();
    if ((this.cool -= dt) <= 0) { if (this.list.length < MAX && !this.off) { const o = this.pick(); if (o && this.call(o)) { this.cool = 60 + this.R() * 60; this.near = this.R() < .6; } else { this.cool = 4; if (++this.fails % 4 === 0) this.near = false; } } else this.cool = 5; }
    for (const w of [...this.list]) { w.t += dt; w.life += dt; for (const m of w.men) { this.hit(w, m); if (m.p.state === 'down') w.hurt = true; } if (w.zone && w.st !== 'sort' && !w.off && !this.jam(w, 3)) w.c.dazed = 0; if (w.zone) this.guide(w); try { // l'alternat suffit : inutile de tenter un détour serré à travers le matériel
      this[w.st](w, dt); this.knock(w, dt); } catch (e) { this.err = e; this.end(w, true); } }
  }
  P(w, s, lat) { return M.lanePt(w.l, s, lat, {}); }
  route(w) {
    const c = w.c, T = this.tr, l = c.seg; if (!T.cars.includes(c)) return this.end(w); if (c.wreck || w.t > 130) return this.cancel(w);
    if (l.kind !== 'lane' || l.e !== w.e) { w.l = null; if (l.kind === 'lane') c.passes = c.passes.filter(p => p.z !== w); return; }
    const g = M.edgeToLane(l, w.s), s = c.s - c.wb / 2; if (!w.l) { w.l = l; if (!this.clean(w)) return this.cancel(w); c.passes.push({ l, s0: g + c.wb / 2 - 3, s1: g + 9, lat: VLAT, z: w }); } // se range le long du trottoir
    if (g - s < 32) { c.hazard = true; c.vcap = Math.max(2, Math.sqrt(2 * 1.3 * Math.max(0, g - s))); } if (g - s < -5) return this.cancel(w);
    if (c.v < .15 && Math.abs(g - s) < 1.6) this.arrive(w, s);
  }
  clean(w) { const p = this.tr.player, q = p && M.edgeLocal(w.e, p.x, p.z); if (q && Math.abs(q.lat) < 4.4 && Math.abs(q.s - w.s) < 24 && p.speed < 2) return false; return !w.e.zones.some(z => z.src !== this.tr.player) && !this.tr.props.some(o => o.e === w.e); }
  arrive(w, s) {
    const c = w.c, l = w.l; if (!this.clean(w)) return this.cancel(w); c.hold = true; c.goal = null; c.vcap = undefined; w.px = c.x; w.pz = c.z; w.sr = s - c.hz; w.sc = s;
    w.zone = this.tr.zone(l, w.sr - BACK, s + c.hz, VLAT - c.hx - 1.42, c);                                   // les conducteurs voient la camionnette en warnings et les gens à pied : alternat
    w.items = KIT.map(([kind, ds, lat], i) => { const p = this.P(w, w.sr - ds, lat); return { i, kind, s: w.sr - ds, lat, hs: w.sr - ds, hlat: lat, x: p.x, z: p.z, ux: l.ux, uz: l.uz, st: 'van', v: 0, k: 0, tilt: 0, obs: null, who: null }; });
    w.jobs = JOBS.map(j => ({ put: j.map(i => w.items[i]) })); this.go(w, 'sort');
  }
  sort(w, dt) { // les ouvriers descendent, par le côté trottoir si la porte peut s'ouvrir, sinon par l'arrière
    const c = w.c, n = w.men.length; if (!n && w.t < 60 && this.follow(w)) { w.late = (w.late || 0) + dt; w.t = Math.min(w.t, 1); return; } // d'abord laisser partir ceux qui suivaient de près
    if (w.t < 1.3) return;
    if (n < 2 && w.t > 1.3 + n * 1.1) {
      const free = (s, lat) => { const p = this.P(w, s, lat); return !this.pd.blocked(p.x, p.z, null, .3) && !this.tr.cars.some(q => M.inBox(p.x, p.z, q, .3)); }, side = [0, 1, 2, 3].every(i => free(w.sc + 1.1 - i * 1.4, VLAT + c.hx + .5)) && free(w.sr - .5, VLAT + c.hx + .5);
      const s = side ? w.sc + 1.1 : w.sr - .7, lat = side ? VLAT + c.hx + .5 : 2.1 + n * .8, q = this.P(w, s, lat), p = this.pd.borrow(q.x, q.z);
      if (p) { p._o = [p.m, p.top, p.bot]; p.m = 3; p.top = .45; p.bot = .1; p.svc = 'ouvrier'; p.yaw = Math.atan2(-c.ux, -c.uz); w.men.push({ p, n, s, lat, side, job: null, bag: [], t: 0, stuck: 0, act: 'libre', tool: null }); }
    }
    if (w.men.length === 2 || w.t > 9 && w.men.length) { this.say('pose', c); this.go(w, 'pose'); } else if (w.t > 12) this.pack(w);
  }
  follow(w) { if ((w.late || 0) > 50) return false; return this.tr.cars.some(q => q !== w.c && q.seg.kind === 'lane' && (q.seg === w.l && q.s > w.sr - 21.5 && q.s - q.wb - q.oh < w.sr + 1 && !q.passes.some(p => p.z === w.zone) || q.det && dist(q, w.c) < 24)); }
  bad(w) { const c = w.c; return !this.tr.cars.includes(c) || c.wreck || c.skid || Math.hypot(c.x - w.px, c.z - w.pz) > .7; }
  // une voiture coincée au milieu du matériel (elle contournait autre chose) : on remballe pour la laisser sortir
  jam(w, T = 10) { return this.tr.cars.some(q => q !== w.c && q.seg === w.l && q.stillT > T && q.s > w.sr - 15 && q.s - q.wb - q.oh < w.sr + 1 && !q.passes.some(p => p.z === w.zone)); }
  // celle qui débouche juste avant les cônes (après avoir doublé ton auto, par exemple) attend son tour puis se déporte
  guide(w) {
    const z = w.zone, H = w.held ||= new Set(), busy = w.st !== 'sort' && w.items.some(o => o.st !== 'van'), T = this.tr;
    for (const q of [...H]) if (!busy || q.seg !== w.l || q.det || q.passes.length || q.s < z.s0 - 11 || !T.cars.includes(q)) { q.vcap = undefined; H.delete(q); } if (!busy) return;
    for (const q of T.cars) { if (q === w.c || q.seg !== w.l || q.det || q.back || q.self || q.svc && q.vcap !== undefined && !H.has(q) || q.s <= z.s0 - 10.6 || q.s > z.s0 + BACK - 1 || q.passes.some(p => p.z === z)) continue;
      if (q.s < z.s0 - 4.6 && T.canEnterZone(q, z)) { z.users.add(q); z.dir = w.l; q.passes.push({ l: w.l, s0: Math.max(z.s0, q.s + 12), s1: z.s1, lat: z.lat, z }); if (H.delete(q)) q.vcap = undefined; } else { q.vcap = 0; H.add(q); } }
  }
  pose(w, dt) {
    if (this.bad(w) || w.hurt || this.jam(w)) return this.pack(w); for (const m of w.men) this.man(w, m, dt);
    if (!w.jobs.length && w.men.every(m => !m.job) || w.t > 150) { this.stats.pose.push(w.t); this.stats.poses++; w.jobs = w.jobs.filter(j => !j.put); this.go(w, 'travail'); }
  }
  travail(w, dt) {
    if (this.bad(w) || w.hurt || this.jam(w)) return this.pack(w);
    for (const o of w.items) if (o.st === 'tombe' && !o.who && !w.jobs.some(j => j.fix === o)) w.jobs.push({ fix: o });
    for (const m of w.men) { if (m.job || w.jobs.length && !m.bag.length) { m.tool = null; this.man(w, m, dt); continue; }
      if ((m.wt = (m.wt ?? 0) - dt) <= 0) { m.wt = 8 + this.R() * 9; m.spot = m.n ? [w.sr - 1.2 - this.R() * 1.1, 2.9] : [w.sr - 2.9 - this.R() * .8, 2.2]; }
      m.tool = m.n ? 'balai' : 'pelle'; if (this.walk(w, m, ...m.spot, dt)) { const f = this.P(w, m.s - 1, m.n ? 2.4 : 2.6); this.look(m.p, f.x - m.p.x, f.z - m.p.z, dt); m.busy = true; } else m.busy = false; }
    if (this.tr.cars.some(q => q.seg.e === w.e && !q.svc && q.stillT > 35)) w.dur = 0; // la file s'éternise : on abrège
    if (w.t > w.dur && w.men.every(m => !m.job)) { this.say('fin', w.men[0]?.p || w.c); this.pack(w); }
  }
  pack(w) { // tout remballer, dans l'ordre inverse
    if (w.st === 'range' || w.st === 'part') return; for (const m of w.men) { m.tool = null; m.busy = false; if (m.job) { for (const o of m.job.put || []) if (o.who === m && !m.bag.includes(o)) o.who = null; if (m.job.fix && !m.bag.includes(m.job.fix)) m.job.fix.who = null; } m.job = m.bag.length ? { stow: true } : null; m.act = 'libre'; m.t = 0; }
    w.jobs = [...JOBS].reverse().map(j => ({ get: [...j].reverse().map(i => w.items[i]).filter(o => o && /sol|tombe|vol|pose/.test(o.st) && !w.men.some(m => m.bag.includes(o))) })).filter(j => j.get.length); this.go(w, 'range');
  }
  range(w, dt) {
    const van = this.tr.cars.includes(w.c) && !w.c.skid && Math.hypot(w.c.x - w.px, w.c.z - w.pz) < 3; w.lost = !van; for (const m of w.men) this.man(w, m, dt);
    const out = w.items.filter(o => o.st !== 'van'), p = this.eye(), away = !p || dist(p, w.c) > 45 && dist(p, w) > 45;
    if (!w.jobs.length && w.men.every(m => !m.job)) {
      if (van) { let ok = true; for (const m of [...w.men]) { const s = m.side ? w.sc + 1.1 : w.sr - .7, lat = m.side ? VLAT + w.c.hx + .5 : 2.1 + m.n * .8; if (this.walk(w, m, s, lat, dt) || w.t > 200) { this.free(m, true); w.men.splice(w.men.indexOf(m), 1); } else ok = false; } if (ok) this.go(w, 'part'); return; }
      if (out.every(o => o.who) && (away || w.t > 90)) return this.end(w);
    }
    if (w.t > 150 && away || w.t > 240) { this.stats.forces++; this.end(w); }
  }
  // attend que plus personne ne double (elle ferme elle-même l'alternat), puis s'insère
  part(w) {
    const c = w.c, z = w.zone, T = this.tr; if (!T.cars.includes(c)) return this.end(w);
    if (!w.off) { if (z) { z.users.add(c); z.dir = c; } const in1 = T.cars.some(o => o !== c && o.seg === w.l && (o.det || o.passes.some(p => p.z === z)) && o.s - o.wb - o.oh < w.sc + c.hz + 14 && (o.s > w.sr - 5 || o.s > w.sr - 15 && o.v > 1)), pl = T.player, plb = pl && pl.speed > 1 && dist(pl, c) < 12; if ((in1 || plb) && w.t < 60 || w.t < 1.2) return;
      w.off = true; w.s1 = c.s; w.t = 0; if (c.wreck) { c.svc = null; return this.end(w); } this.away(c); c.passes = c.passes.filter(p => p.z === w); for (const p of c.passes) p.s1 = c.s - c.wb; return; }
    if (c.seg !== w.l || c.s - w.s1 > 9 || w.t > 12) this.end(w);
  }
  away(c) { c.hold = false; c.vcap = undefined; c.goal = null; c.dazed = 0; c.hazard = false; c.stillT = 0; if (c.seg.kind === 'lane' && !c.res) { c.next = null; this.tr.choose(c); } this.gone.push({ c, t: this.t }); }
  leaving() { const p = this.eye(); if (this.gone.length) this.gone = this.gone.filter(g => { if (!this.tr.cars.includes(g.c)) return false; const a = this.t - g.t; if (a > 6 && (!p || dist(p, g.c) > 125) || a > 150 && (!p || dist(p, g.c) > 60)) { this.tr.removeLast(g.c); return false; } return true; }); }
  cancel(w) { const c = w.c; if (w.asked) this.h.say?.('L’équipe n’a pas pu s’arrêter ici', c); this.stats.annules++; if (this.tr.cars.includes(c)) { c.passes = c.passes.filter(p => p.z !== w); this.away(c); } this.end(w, false, true); }
  // fin : plus aucun objet, ouvrier ni zone ne subsiste
  end(w, quick, none) {
    const i = this.list.indexOf(w); if (i < 0) return; this.list.splice(i, 1); for (const o of w.items) { this.lift(o); o.st = 'van'; } for (const m of w.men) this.free(m, true); w.men = [];
    for (const q of w.held || []) q.vcap = undefined; if (w.zone) { const z = w.zone; w.zone = null; z.users.clear(); z.dir = null; w.e.zones = w.e.zones.filter(q => q !== z); } w.e.obstacles = w.e.obstacles.filter(o => o !== w.mark);
    const c = w.c; if (!none && this.tr.cars.includes(c) && !this.gone.some(g => g.c === c)) { if (c.wreck) c.svc = null; else this.away(c); } if (!none && !quick) { this.stats.finis++; this.stats.duree.push(Math.round(w.life)); }
  }
  free(m, far) { const p = m.p; if (p._o) { [p.m, p.top, p.bot] = p._o; p._o = null; } p.svc = null; if (p.agent) this.pd.release(p, far); }

  // ---------- un ouvrier ----------
  lift(o) { if (o.obs) { if (!o.obs.gone) M.delObs(o.obs); o.obs = null; } }
  put(w, o) { o.st = 'sol'; o.k = 1; o.tilt = 0; o.who = null; const [hx, hz] = DIM[o.kind]; o.obs = M.addObs(M.box(o.x, o.z, hx, hz, o.ux, o.uz, { kind: o.kind === 'cone' ? 'cône' : o.kind === 'barriere' ? 'barrière' : 'panneau de chantier', prop: true, works: true })); }
  clear(w, o) { // personne ne passe ni n'est arrêté à cet endroit
    const [hx, hz] = DIM[o.kind], b = { x: o.x, z: o.z, ux: o.ux, uz: o.uz, hx: hx + .22, hz: hz + .5, r: hx + hz + .6 }, pl = this.tr.player; if (pl && (M.boxHit(b, pl) || pl.speed > 1.5 && dist(pl, o) < 9 + pl.speed * 1.5 && (o.x - pl.x) * pl.vx + (o.z - pl.z) * pl.vz > 0)) return false;
    for (const c of this.tr.cars) { if (c === w.c || Math.abs(c.x - o.x) > 26 || Math.abs(c.z - o.z) > 26) continue; if (M.boxHit(b, c)) return false; if (c.det && dist(c, o) < 9) return false; if (c.seg === w.l && c.s - c.wb - c.oh < o.s && c.s > o.s - 7 - c.v * 2 && !c.passes.some(p => p.z === w.zone)) return false; }
    for (const p of this.pd.list) if (!w.men.some(m => m.p === p) && Math.abs(p.x - o.x) < 2 && Math.abs(p.z - o.z) < 2 && M.inBox(p.x, p.z, b, .1)) return false; return true;
  }
  man(w, m, dt) {
    const p = m.p; if (p.state === 'down') { for (const o of m.bag) { const q = this.P(w, m.s - .6, clamp(m.lat + .3 * (m.bag.indexOf(o) - 1), 1.45, 3.3)); Object.assign(o, { x: q.x, z: q.z, s: m.s - .6, lat: 2.4, st: 'tombe', who: null, k: 1, tilt: 1 }); w.jobs.unshift({ get: [o] }); } m.bag = []; if (m.job) { if (m.job.get) { const r = m.job.get.filter(o => /sol|tombe|vol/.test(o.st) && !w.jobs.some(j => j.get?.includes(o))); for (const o of r) o.who = null; if (r.length) w.jobs.unshift({ get: r }); } m.job = null; } w.hurt = true; this.still(m); return; }
    if (!m.job) { m.job = w.jobs.shift() || null; m.act = 'libre'; m.t = 0; if (!m.job) { if (w.st !== 'travail' && w.st !== 'range') this.walk(w, m, w.sr - .9, m.n ? 2.9 : 2, dt); else this.still(m); return; } }
    const j = m.job, rear = () => this.walk(w, m, w.sr - .75, m.n ? 2.85 : 2.05, dt);
    const late = o => w.items.some(q => q.i > o.i && /sol|tombe|vol|pose/.test(q.st) && q.who !== m), early = o => w.items.some(q => q.i < o.i && q.st !== 'sol' && !q.skip);
    if (j.put) { // du coffre à la chaussée
      if (m.act === 'libre') { if (rear()) { m.act = 'prend'; m.t = 0; for (const o of j.put) { o.st = 'main'; o.who = m; m.bag.push(o); } } return; }
      if (m.act === 'prend') { this.still(m, w.c); m.t += dt; for (const o of m.bag) o.v = Math.min(1, m.t / .9); if (m.t > 1) { m.act = 'porte'; m.t = 0; } return; }
      const o = m.bag[0]; if (!o) { m.job = null; return; }
      if (m.act === 'porte') { const st = this.stand(w, o); if (early(o)) { this.walk(w, m, Math.min(w.sr - .9, st[0] + 1.6), m.n ? 2.9 : 2.2, dt); if ((m.t += dt) > 70) this.skip(m, o); return; } if (this.walk(w, m, ...st, dt)) { this.still(m, o); if (this.clear(w, o)) { m.act = 'pose'; m.t = 0; } else if ((m.t += dt) > 14) this.skip(m, o); } return; }
      if (m.act === 'pose') { this.still(m, o); m.t += dt; if (!this.clear(w, o) && m.t < .5) { m.act = 'porte'; o.k = 0; m.t = 0; return; } o.k = Math.min(1, m.t / .7); if (m.t > .7) { m.bag.shift(); this.put(w, o); m.act = 'porte'; m.t = 0; } }
      return;
    }
    if (j.stow) { // ranger dans la camionnette (ou emporter à pied si elle n'est plus là)
      if (!m.bag.length) { m.job = null; return; }
      if (w.lost) { if (this.walk(w, m, w.sr - 3, 4.9, dt)) m.job = null; return; }
      if (m.act !== 'range') { if (rear()) { m.act = 'range'; m.t = 0; } return; } this.still(m, w.c); m.t += dt; for (const o of m.bag) { o.k = 0; o.v = Math.max(0, 1 - m.t / .8); } if (m.t > .85) { for (const o of m.bag) { o.st = 'van'; o.who = null; o.v = 0; } m.bag = []; m.job = null; } return;
    }
    const L = j.fix ? [j.fix] : j.get, o = L.find(o => !m.bag.includes(o) && /sol|tombe|vol/.test(o.st)); // ramasser
    if (!o) { if (j.fix && m.bag.length) { const f = m.bag[0]; m.job = { put: [f] }; Object.assign(f, { s: f.hs, lat: f.hlat, ...this.home(w, f), v: 1 }); m.act = 'porte'; m.t = 0; } else m.job = m.bag.length ? { stow: true } : null; if (m.act === 'ramasse') m.act = 'libre'; return; }
    o.who = m; if (o.st === 'vol') return this.still(m, o); if (!j.fix && o.st === 'sol' && late(o) && (m.wait = (m.wait || 0) + dt) < 25) { this.walk(w, m, Math.min(w.sr - .9, o.s + 2), m.n ? 2.9 : 2.2, dt); return; }
    if (m.act !== 'ramasse') { if (this.walk(w, m, ...this.stand(w, o), dt)) { m.act = 'ramasse'; m.t = 0; } return; }
    this.still(m, o); m.t += dt; o.k = 1 - Math.min(1, m.t / .6); if (o.obs) { this.lift(o); o.st = 'pose'; } if (m.t > .6) { o.st = 'main'; o.k = 0; o.v = 1; o.tilt = 0; m.bag.push(o); m.act = 'libre'; m.wait = 0; } else if (o.st === 'pose') o.st = 'sol';
  }
  home(w, o) { const p = this.P(w, o.hs, o.hlat); return { x: p.x, z: p.z }; }
  stand(w, o) { return [Math.min(o.s + (o.kind === 'barriere' ? .6 : .55), w.sr - .5), clamp(o.lat + (o.lat < 1.9 ? .4 : 0), 1.8, 4.6)]; }
  skip(m, o) { m.bag.splice(m.bag.indexOf(o), 1); m.bag.push(o); o.skip = true; this.stats.sautes++; m.t = 0; if (m.bag.every(q => q.skip)) m.job = { stow: true }, m.act = 'libre'; }
  still(m, f) { const p = m.p; p.tgt = { x: p.x, z: p.z, r: 9 }; p.vx = p.vz = 0; p.speed = 0; p.road = M.onRoad(p.x, p.z); if (f) p.face = { x: f.x, z: f.z }; if (p.state !== 'down') p.anim = 0; }
  look(p, x, z, dt) { let a = Math.atan2(x, z) - p.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); p.yaw += clamp(a, -7 * dt, 7 * dt); p.face = null; }
  // marche dans le couloir protégé : à l'aller côté chaussée, au retour côté trottoir ; laisse passer les voitures
  walk(w, m, s, lat, dt) {
    const p = m.p; this.still(m); p.face = null; const e = M.edgeLocal(w.l.e, p.x, p.z); m.s = M.edgeToLane(w.l, e.s); m.lat = w.l.fwd ? e.lat : -e.lat; const ds = s - m.s, D = Math.hypot(ds, lat - m.lat); if (D < .14) return true;
    let gs = s, gl = lat; const beside = m.s > w.sr - .35 && !w.lost, into = s > w.sr - .35 && !w.lost; if (beside !== into) { const wl = Math.max(m.side ? VLAT + w.c.hx + .5 : 0, beside ? m.lat : lat); gs = w.sr - .55; gl = wl; if (beside ? false : m.lat > wl - .25) { gs = s; } if (beside && m.s <= w.sr - .3) { gs = s; gl = lat; } }
    else if (!beside && Math.abs(ds) > 1.7) { gs = m.s + Math.sign(ds) * 1.4; gl = ds < 0 ? 2.35 : 3.05; const B = w.items[6]; if (B?.st === 'sol' && (m.s - B.s) * (s - B.s) < 0) gl = 3.75; } if (m.stuck > 2 && m.stuck < 12) gl = 3.9;
    const q = this.P(w, gs, gl), dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1, v = Math.min(1.55, .5 + D * 1.5), n = Math.min(v * dt, d), x = p.x + dx / d * n, z = p.z + dz / d * n;
    if (m.stuck < 12) { const no = o => M.inBox(x, z, o, .3) && !M.inBox(p.x, p.z, o, .28); for (const o of this.tr.cars) if (Math.abs(o.x - x) < 18 && Math.abs(o.z - z) < 18) { const k = o.v * .8; if (k > .1 ? M.inBox(x, z, { x: o.x + o.ux * k, z: o.z + o.uz * k, ux: o.ux, uz: o.uz, hx: o.hx, hz: o.hz + k }, .4) && !M.inBox(p.x, p.z, o, .4) : o !== w.c && no(o)) { m.stuck += dt; return false; } } const pl = this.tr.player; if (pl && no(pl)) { m.stuck += dt; return false; } }
    m.stuck = m.stuck >= 12 ? (m.stuck + dt > 15 ? 0 : m.stuck + dt) : Math.max(0, m.stuck - dt * .5); p.x = x; p.z = z; p.vx = dx / d * v; p.vz = dz / d * v; p.speed = v; p.road = M.onRoad(x, z); p.anim = 1; p.phase = (p.phase || 0) + n; this.look(p, dx, dz, dt); return false;
  }
  hit(w, m) { const p = m.p, q = this.tr.player; if (!q || p.state === 'down' || q.speed <= 2.2 || !M.inBox(p.x, p.z, q, .22)) return; Object.assign(p, { state: 'down', t: 0, vx: q.vx * .75, vz: q.vz * .75, road: false }); this.pd.hits = (this.pd.hits || 0) + 1; this.pd.onHit?.(p); this.stats.chutes++; }
  // un objet renversé par le joueur vole un peu, puis reste couché en attendant qu'on le relève
  knock(w, dt) {
    for (const o of w.items) {
      if (o.st === 'sol' && o.obs?.gone) { o.obs = null; const q = this.tr.player || { vx: 0, vz: 0 }, vs = q.vx * w.l.ux + q.vz * w.l.uz, vl = -q.vx * w.l.uz + q.vz * w.l.ux; o.s0 = o.s; o.l0 = o.lat; o.s1 = clamp(o.s + vs * .35, w.sr - 15, w.sr - .9); o.l1 = clamp(o.lat + vl * .35 + (this.R() - .3), 1.45, 4.4); o.st = 'vol'; o.f = 0; o.k = 1; if (o.who && !o.who.bag.includes(o)) o.who = null; this.say('cone', w.men[0]?.p || w.c); }
      if (o.st === 'vol') { o.f = Math.min(1, o.f + dt / .8); const e = 1 - (1 - o.f) ** 2; o.s = o.s0 + (o.s1 - o.s0) * e; o.lat = o.l0 + (o.l1 - o.l0) * e; o.tilt = e; o.up = Math.sin(o.f * Math.PI) * .6; const p = this.P(w, o.s, o.lat); o.x = p.x; o.z = p.z; if (o.f >= 1) { o.st = 'tombe'; o.up = 0; } }
    }
  }
}
