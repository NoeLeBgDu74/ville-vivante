// TRAFIC : chaque conducteur lit la carte (voies, priorités, obstacles) + voit ce qui bouge, et anticipe.
import * as M from './map.js';
const { LANE, HALF } = M;
const A_MAX = 3.1, B_COMF = 3.1, B_MAX = 8.5;
const PL = 4.77, RAMP = 11;           // stationnement : position latérale d'une place, longueur de la manœuvre
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const IN = 12, OUT = 12;         // longueurs de déport / rabattement
const tmp = {}, tmp2 = {}, list = [];

// écart latéral d'un détour libre : déport, longe l'obstacle, rabattement
const detW = (D, x) => D.o * (x < D.A ? smooth(x / D.A) : x < D.A + D.H ? 1 : 1 - smooth((x - D.A - D.H) / D.B));

export class Traffic {
  constructor(specs, count, seed = 5) {
    this.R = M.rng(seed); this.specs = specs; this.cars = []; this.t = 0; this.player = null; this.peds = null; this.props = []; this.contacts = 0; this.parkT = 3; this.count = count; this.wildK = .18; for (const o of M.parked) this.bySlot(o);
    for (const e of M.edges) e.zones = [];
    for (const h of M.hazards) {   // les obstacles connus de la carte deviennent des « zones à contourner »
      const lat = Math.min(LANE, h.lat - h.hx - 1.42);
      this.zone(h.lane, h.s - h.hz, h.s + h.hz, lat, h);
    }
    const tot = specs.reduce((s, m) => s + m.w, 0);
    for (let i = 0, g = 0; i < count && g < count * 60; g++) {
      let r = this.R() * tot, k = 0; while ((r -= specs[k].w) > 0) k++;
      if (this.spawn(i, k)) i++;
    }
  }
  // --- places de parking : qui part, qui arrive ---
  bySlot(o) { let b = null, m = 9; for (const q of (this._sl ||= this.slotGrid()).get(Math.floor(o.x / 20) * 999 + Math.floor(o.z / 20)) || []) { const d = Math.hypot(q.x - o.x, q.z - o.z); if (d < m) { m = d; b = q; } } if (b && m < 1.5) { o.slot = b; } }
  slotGrid() { const g = new Map(); for (const q of M.slots) for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) { const k = (Math.floor(q.x / 20) + i) * 999 + Math.floor(q.z / 20) + j; if (!g.has(k)) g.set(k, []); g.get(k).push(q); } return g; }
  sideFree(l, a, b, ig) { // rien de garé ni de posé entre a et b le long du trottoir
    for (let s = a; s <= b + 1; s += 2) { M.lanePt(l, Math.min(s, b), PL, tmp); for (const o of M.near(tmp.x, tmp.z, 2.4, this._nr ||= [])) if (o !== ig && !o.gone && (o.round ? Math.hypot(o.x - tmp.x, o.z - tmp.z) < o.round + 1 : M.inBox(tmp.x, tmp.z, o, 1.05))) return false; } return true;
  }
  laneClear(l, s, me) { // personne n'arrive dans mon dos
    for (const o of l.cars) if (o !== me && o.s - o.wb - o.oh < s + 13 && o.s > s - 9 - o.v * 4.2) return false;
    if (s < 45) for (const o of l.from.reserved) if (o.res && o.res.to === l) return false;
    for (const o of this.cars) if (o !== me && o.slot && o.slot.l === l && Math.abs(o.slot.s - s) < 26) return false;
    const p = this.player; if (p) { const q = M.edgeLocal(l.e, p.x, p.z), ps = M.edgeToLane(l, q.s); if (Math.abs(q.lat) < 6 && ps < s + 14 && ps > s - 10 - p.speed * 4.5) return false; } for (const o of this.cars) if (o.siren && !o.hold && Math.hypot(o.x - l.ox - l.ux * s, o.z - l.oz - l.uz * s) < 110) return false; return true;
  }
  parking(dt) {
    if ((this.parkT -= dt) > 0) return; this.parkT = .7; const cs = this.cars;
    if (cs.length < this.count + 5) for (let g = 0; g < 5; g++) { // une voiture garée s'en va
      const o = M.parked[Math.floor(this.R() * M.parked.length)], q = o?.slot; if (!q || o.gone || q.l.e.zones.length || q.s + 28 > q.l.stop || q.s < 9 || !this.sideFree(q.l, q.s + 2.4, q.s + 10.5, o) || !this.laneClear(q.l, q.s)) continue;
      const k = o.k ?? 0; let c = null; for (let i = 0; i < 40 && !c; i++) if (this.spawn(cs.length, k)) c = cs[cs.length - 1]; if (!c) break;
      Object.assign(c, { seg: q.l, s: q.s + c.wb / 2, v: 0, col: o.col, next: null, slot: { l: q.l, s: q.s, s0: q.s + c.wb / 2, out: true, t: 0 }, hid: true }); this.choose(c); this.place(c, true); o.gone = true; M.parked.splice(M.parked.indexOf(o), 1); this.onLeave?.(o, c); break;
    }
    if (cs.length > this.count - 5) for (let g = 0; g < 14; g++) { // une autre cherche une place
      const c = cs[Math.floor(this.R() * cs.length)], l = c.seg; if (l.kind !== 'lane' || c.slot || c.self || c.chase || c.det || c.back || c.empty || c.amb || c.svc || c.wreck || c.skid || c.rage > 0 || c.res || c.passes.length || c.sx !== undefined || c.dazed > 0 || c.v < 3 || l.e.zones.length || c.sp.length > 4.6 || c.sp.moto) continue;
      const q = M.slots.find(q => q.l === l && q.s > c.s + 24 && q.s < l.stop - 12 && this.sideFree(l, q.s - 13.5, q.s + 2.5)); if (!q || cs.some(o => o !== c && o.slot && o.slot.l === l && Math.abs(o.slot.s - q.s) < 26)) continue;
      c.slot = { l, s: q.s, s0: q.s + c.wb / 2, out: false, t: 0, q }; break;
    }
  }
  park(c) { // garée : redevient un obstacle fixe de la carte
    const q = c.slot.q, o = M.addObs(M.box(c.x, c.z, Math.min(.95, c.hx), c.hz, c.ux, c.uz, { kind: 'garée', m: this.R(), col: c.col, k: c.k, slot: q })); M.parked.push(o); c.slot = null; this.onPark?.(o, c); this.removeLast(c);
  }
  // zone d'alternat autour d'un obstacle dans la voie `l`
  zone(l, s0, s1, lat, src) {
    const z = { l, s0, s1, lat, src, users: new Set(), dir: null, wait: 0, enc: lat < .98, t: this.t };
    const a = M.laneToEdge(l, s0 - IN - 1), b = M.laneToEdge(l, s1 + OUT + 5); z.e0 = Math.min(a, b); z.e1 = Math.max(a, b); z.solid = z.enc && M.solidAt(l.e, z.e0, z.e1); l.e.zones.push(z); return z;
  }
  spawn(i, k, avoid) {
    const l = M.lanes[Math.floor(this.R() * M.lanes.length)], sp = this.specs[k], s = 8 + this.R() * (l.len - 24);
    if (l.e.zones.some(z => { const q = M.laneToEdge(l, s); return q > z.e0 - 6 && q < z.e1 + 6; })) return false;
    M.lanePt(l, s, LANE, tmp);
    for (const c of this.cars) if ((c.x - tmp.x) ** 2 + (c.z - tmp.z) ** 2 < 13 * 13) return false;
    if (avoid && (avoid.x - tmp.x) ** 2 + (avoid.z - tmp.z) ** 2 < 110 * 110) return false;
    const c = this.cars[i] || { id: i }; this.cars[i] = c; this.leave(c);
    const hx = sp.width / 2, wb = sp.wb, oh = (sp.length - wb) / 2;
    Object.assign(c, { k, sp, hx, hz: sp.length / 2, wb, oh, col: c.col ?? this.R(), seg: l, s, v: 0, a: 0, off: 0, next: null, next2: null, res: null, passes: [], zone: null, um: null, waitT: 0, stuckT: 0, stillT: 0, blinker: 0, hazard: false, steer: 0, roll: 0, horn: 0, mood: this.R(), calm: 1 + this.R() * .13, headway: .8 + this.R() * .4, ovW: 0, ovT: -9, ovV: 0, slot: null, hid: false, push: null, dazed: 0, det: null, back: 0, rv: 0, blk: 0, bkT: 0, chase: null, empty: false, wild: this.R() < Math.min(1, this.wildK * (sp.sport ? 3.06 : sp.moto ? 2.5 : 1)) && sp.length < 4.8, dr: 0, stopOk: null, lineZ: null, sb: 0, siren: false, svc: null, hold: false, vcap: undefined, wreck: null, skid: null, rage: 0, load: null, goal: null, sx: undefined, sz: undefined, settle: false, yieldS: 0, why: '', kind: 'npc', dx: l.ux, dz: l.uz, react: 0 });
    c.r = Math.hypot(c.hx, c.hz); this.choose(c); this.place(c, true); return true;
  }
  leave(c) { const e = c.seg?.kind === 'lane' ? c.seg.e : null; if (e) for (const z of e.zones) if (z.users.delete(c) && !z.users.size) z.dir = null; if (c.res) { c.res.n.reserved.delete(c); c.res = null; } if (c.zone) { c.zone.users.delete(c); c.zone = null; } if (c.pastRes) { c.pastRes.n.reserved.delete(c); c.pastRes = null; } }
  choose(c) { // itinéraire : deux liaisons d'avance, moins de demi-tours et de rues encombrées
    const go = c.goal, pick = l => { if (go) { let b = null, m = 1e9; for (const q of l.conns) { const w = q.to.e === go.e ? 0 : q.to.e.L + (go.D.get(q.to.to) ?? 1e6); if (w < m) { m = w; b = q; } } if (b) return b; } let b = null, m = -1; for (const q of l.conns) { const w = this.R() * (q.turn === 0 ? 2.4 : 1) / (1 + (q.to.cars.length || 0) * .16); if (w > m) { m = w; b = q; } } return b; };
    if (!c.next) c.next = pick(c.seg.kind === 'lane' ? c.seg : c.seg.to); c.next2 = pick(c.next.to);
  }
  // position latérale voulue sur la voie (contournements compris)
  latAt(c, l, s) {
    let lat = LANE, dn = 0, dp = 0; for (const p of c.passes) if (p.l === l) { const w = Math.min(smooth((s - (p.s0 - IN)) / (IN - 1.6)), 1 - smooth((s - (p.s1 + c.wb + 1.6)) / OUT)); const g = (p.lat - LANE) * w; dn = Math.min(dn, g); dp = Math.max(dp, g); } lat += dn + dp; // deux écarts qui se chevauchent ne s'additionnent pas
    if (c.slot && c.slot.l === l) { const q = c.slot; lat += (PL - LANE) * (q.out ? 1 - smooth((s - q.s0) / RAMP) : smooth((s - q.s0 + RAMP + 4) / RAMP)); }
    if (c.sb) lat -= LANE * c.sb * Math.min(1, Math.max(0, (l.len - 1 - s) / 9)) * Math.min(1, s / 8 + .001);
    return lat;
  }
  // point du trajet à la distance d devant l'essieu avant
  ahead(c, d, o) {
    let g = c.seg, s = c.s + d, nx = c.next, k = 0;
    while (s > g.len && k < 4) { s -= g.len; g = g.kind === 'lane' ? nx : (nx = k > 0 || c.seg.kind === 'lane' ? c.next2 : c.next, g.to); k++; if (!g) break; }
    if (!g) { g = c.seg; s = g.len; }
    if (g.kind === 'lane') M.lanePt(g, s, this.latAt(c, g, s), o); else M.connPt(g, s, o);
    const off = c.off * Math.max(0, 1 - d / 14) + (c.det ? detW(c.det, c.det.s + d) : 0); if (off) { o.x -= o.uz * off; o.z += o.ux * off; } o.g = g; o.s = s; return o;
  }
  place(c, init) {
    this.ahead(c, 0, tmp); c.fx = tmp.x; c.fz = tmp.z;
    if (init) { c.dx = tmp.ux; c.dz = tmp.uz; c.rx = c.fx - c.dx * c.wb; c.rz = c.fz - c.dz * c.wb; }
    const dx = c.fx - c.rx, dz = c.fz - c.rz, d = Math.hypot(dx, dz) || 1, ox = c.dx, oz = c.dz; c.dx = dx / d; c.dz = dz / d;
    c.rx = c.fx - c.dx * c.wb; c.rz = c.fz - c.dz * c.wb; c.x = (c.fx + c.rx) / 2; c.z = (c.fz + c.rz) / 2; c.ux = c.dx; c.uz = c.dz;
    this.ahead(c, 1.2, tmp); const st = Math.atan2(tmp.uz * c.dx - tmp.ux * c.dz, tmp.ux * c.dx + tmp.uz * c.dz); c.steer += (Math.max(-.6, Math.min(.6, st)) - c.steer) * .25;
    c.yawRate = ox * c.dz - oz * c.dx;
  }
  setPlayer(p) { this.player = p; }
  // objet posé sur la chaussée par le joueur : tout le monde l'apprend aussitôt. Renvoie l'obstacle, ou la raison du refus.
  drop(x, z, ux, uz, hx, hz, kind) {
    const e = M.nearestEdge(x, z).e, l = e.ux * ux + e.uz * uz > 0 ? e.lf : e.lb, q = M.edgeLocal(e, x, z), s = M.edgeToLane(l, q.s);
    if (Math.abs(q.lat) > HALF + .5) return 'Vise la chaussée';
    if (s - hz - IN - 4 < 2 || s + hz + OUT + 7 > l.stop) return 'Trop près du carrefour';
    if (e.zones.some(z => z.dyn && z.src.gone)) return 'Une voiture passe encore, réessaie';
    if (e.obstacles.length || this.props.some(o => o.e === e)) return 'Il y a déjà un obstacle dans cette rue';
    for (const c of this.cars) { if (c.slot && c.seg.kind === 'lane' && c.seg.e === e) return 'Une voiture manœuvre, réessaie'; const cs = c.seg === l ? c.s : c.seg.to === l && c.seg.kind === 'conn' ? c.s - c.seg.len : null; if (cs !== null && cs - c.wb - c.oh < s + hz + 3 && cs > s - hz - IN - 8 - c.v * c.v / 5) return 'Une voiture arrive, réessaie'; }
    for (const c of l.opp.cars) if (c.off < 0 || c.passes.length) return 'Une voiture arrive, réessaie';
    const p = M.lanePt(l, s, LANE + .25, {}), o = M.addObs(M.box(p.x, p.z, hx, hz, l.ux, l.uz, { kind, prop: true, e })); this.props.push(o); return o;
  }
  undrop(o) { const i = this.props.indexOf(o); if (i >= 0) this.props.splice(i, 1); M.delObs(o); }

  step(dt) {
    this.t += dt; const cs = this.cars;
    for (const l of M.lanes) l.cars.length = 0;
    for (const c of cs) { if (c.seg.kind === 'lane' && !c.hid && !c.skid && !c.wreck && !c.um) c.seg.cars.push(c); }
    for (const l of M.lanes) if (l.cars.length > 1) l.cars.sort((a, b) => a.s - b.s);
    this.dynZones();
    this.sirens(dt); this.parking(dt); this.chases(dt); for (const c of cs) this.think(c, dt);
    for (const c of cs) this.move(c, dt);
    for (const c of cs) if (c.slot && !c.slot.out && c.v < .06 && c.slot.s0 - c.s < .9) { this.park(c); break; }
    for (const n of M.nodes) if (n.starve && (!cs.includes(n.starve) || n.starve.res || n.starve.next?.n !== n || n.starve.seg.kind !== 'lane')) n.starve = null;
  }
  // ambulance : qui l'entend ? même rue, ou carrefour qu'elle va aborder
  sirens(dt) {
    for (const c of this.cars) { c.yieldS = 0; c.yieldBy = null; } for (const n of M.nodes) n.sir = null;
    const beside = c => c.seg.kind === 'lane' && c.seg.cars.some(o => o !== c && o.s < c.s + 9 && o.s > c.s - c.sp.length - 5.5);
    for (const c of this.cars) if (c.sb && !(c.siren && !c.hold) && !beside(c)) c.sb = Math.max(0, c.sb - dt * .6 * Math.min(1, c.v / 3));
    for (const S of this.cars) if (S.siren && !S.hold && !S.skid && !S.wreck) this.siren1(S, dt, beside);
  }
  siren1(S, dt, beside) {
    const l = S.seg.kind === 'lane' ? S.seg : S.seg.to, s = S.seg.kind === 'lane' ? S.s : S.s - S.seg.len;
    if (l.len - s < 75) l.to.sir ||= S; S.next.n.sir ||= S;
    const near = (q, d) => { for (const c of q.cars) if (c !== S && !c.siren) { const e = q === l ? c.s - s : q === l.opp ? (l.len - c.s) - s : 0; if (e > -4 && e < d) { c.yieldS = Math.max(c.yieldS, q === l ? 2 : 1); c.yieldBy = S; } } };
    near(l, 75); near(l.opp, 60); const nl = S.next.to; if (S.stillT > 3) S.rel = 7; S.rel = Math.max(0, (S.rel || 0) - dt); if (S.seg.kind === 'conn') for (const c of nl.cars) if (c.s < 50 && !c.siren) { c.yieldS = 2; c.yieldBy = S; }
    // roule au milieu si ceux de devant se sont rangés
    let mid = 0; if (S.seg === l && !S.passes.length && !l.e.zones.some(z => { const q = M.laneToEdge(l, s), a = l.fwd ? z.e0 - q : q - z.e1, b = l.fwd ? z.e1 - q : q - z.e0; return b > -8 && a < 30; })) { const ah = l.cars.filter(c => c !== S && c.s > s && c.s - s < 45); if (ah.length && ah.some(c => c.off > .55) && !l.opp.cars.some(c => { const e = l.len - c.s - s; return e > -4 && e < 45 && c.off < .55; })) mid = 1; }
    if (!mid && S.sb > .02 && beside(S) && l.len - s > 11) mid = S.sb;                                  // ne se rabat qu'une fois tout l'arrière dégagé
    S.sb += Math.max(-dt * .7, Math.min(dt * .7, mid - S.sb)) * Math.min(1, Math.max(.4, S.v / 3));
  }
  // un véhicule arrêté au milieu de la voie (toi, ou un accidenté) devient un obstacle à contourner
  dynZones() {
    const B = [...this.props]; const p = this.player;
    if (p && p.still > 2.2) B.push(p); for (const c of this.cars) if (c.dazed > 0 && c.stillT > 1) B.push(c);
    for (const e of M.edges) if (e.zones.length) e.zones = e.zones.filter(z => !z.dyn || z.users.size || B.includes(z.src) && Math.hypot(z.src.x - z.px, z.src.z - z.pz) < .5);
    for (const b of B) for (const e of M.edges) {
      const q = M.edgeLocal(e, b.x, b.z); if (q.s < e.Ta || q.s > e.L - e.Tb || Math.abs(q.lat) > HALF + 1.2) continue;
      const c = Math.abs(b.ux * e.ux + b.uz * e.uz), sn = Math.sqrt(Math.max(0, 1 - c * c)), el = b.hz * c + b.hx * sn, ew = b.hx * c + b.hz * sn;
      for (const l of [e.lf, e.lb]) {
        const s = M.edgeToLane(l, q.s), lat = l.fwd ? q.lat : -q.lat; if (lat + ew < .35) continue;             // ne gêne pas cette voie
        if (e.zones.some(z => z.l === l && z.src === b)) continue;
        const left = lat - ew - 1.42, right = lat + ew + 1.42; let go = left; if (right <= 2.55) go = right; if (go < -2.35) continue;
        const s0 = s - el, s1 = s + el; if (s0 - IN - 3 < 2 || s1 + OUT + 6 > l.stop) continue;                    // pas la place avant le carrefour
        if (!b.prop && l.cars.some(o => o !== b && o.s > s1 && o.s < s1 + 16 && o.v < 1)) continue;                       // c'est une file d'attente
        const z = this.zone(l, s0, s1, Math.min(go, LANE + .8), b); z.dyn = true; z.px = b.x; z.pz = b.z;
      }
    }
  }
  canEnterZone(c, z) {
    if (z.users.size && z.dir !== c.seg) return false;
    const me = z.l === c.seg ? 'm' : 'o';
    if (z.prio && z.prio !== me && !c.siren) return false;                                      // l'autre côté attend depuis longtemps : à lui
    if (!c.siren && (me === 'm' ? z.wo : z.wait) > 2) { let q = null; for (const o of c.seg.cars) if (o !== c && o.s > c.s && (!q || o.s < q.s)) q = o; const out = Math.max(M.edgeToLane(c.seg, z.e0), M.edgeToLane(c.seg, z.e1)); if (q && q.v < 1.5 && q.s - q.wb - q.oh < out + c.sp.length + 1) return false; } // je ne m'engage pas si je ne peux pas ressortir
    const l = c.seg, opp = l.opp, a = M.edgeToLane(opp, z.e0), b = M.edgeToLane(opp, z.e1), o0 = Math.min(a, b), o1 = Math.max(a, b);
    if (z.l !== l) return !z.users.size || z.dir === l;
    const T = (z.s1 + OUT + c.wb - c.s) / Math.max(4.5, c.v * .7 + 2), polite = z.wait > 9;
    const dang = (s, v, hz) => { const d = o0 - (s + hz); return s - hz * 2 < o1 && (z.prio === 'm' ? d < v * v / 5 - 1.2 : d < 0 || (polite ? d < v * v / 5 + 5 : d < v * T + 5)); };
    for (const q of opp.cars) if (dang(q.s, q.v, q.oh)) return false;
    for (const e of l.to.reserved) if (e.res && e.res.to === opp && !polite && o0 < 30) return false;
    // autres zones qui chevauchent (obstacles des deux côtés)
    for (const w of l.e.zones) if (w !== z && w.e0 < z.e1 && w.e1 > z.e0 && w.users.size && w.dir !== l) return false;
    const p = this.player; if (p) { const q = M.edgeLocal(l.e, p.x, p.z); if (Math.abs(q.lat) < HALF + 1) { const vv = (p.vx * l.ux + p.vz * l.uz), s = M.edgeToLane(opp, q.s); if (vv < -1 && s < o1 && o0 - s < -vv * T + 8) return false; } }
    return true;
  }
  // un piéton est-il engagé (ou sur le point de l'être) ?
  crossBusy(cr, c, exit) { if (!cr) return false; if (cr.users.size) return true; return false; }
  canReserve(c, conn, dist) {
    const n = conn.n; if (!n.ctl) { for (const o of n.reserved) if (o.res !== conn && o.res && conn.conflicts.has(o.res)) return 'croise'; }
    if (n.starve && !n.light && !c.siren && c.yieldS !== 2 && n.starve !== c && !/bouch|alternat/.test(n.starve.rsn) && n.starve.next && conn.conflicts.has(n.starve.next) && !n.starve.next.to.e.zones.some(z => z.users.has(c))) return 'cède'; // sauf si c'est moi qui occupe la rue qu'il attend
    if (n.sir && n.sir !== c && !c.siren && c.yieldS !== 2) return 'laisse l’ambulance';
    if (n.light && !c.siren && c.yieldS !== 2) { const L = M.lightState(n, c.seg.axis, this.t); const fin = c.chase && (c.waitT > .3 || c.v < 5) || conn.turn === -1 && c.waitT > 7 && dist < 1.5 && (L.c === 'a' || L.c === 'r' && L.left > M.REDT - 1.6); if (L.c === 'r' && !fin) return 'feu rouge'; if (L.c === 'a' && !fin && c.v * c.v / (2 * 3.2) < dist) return 'feu orange'; }
    for (const o of n.reserved) { const r = o.res || o.pastRes; if (o !== c && r && r !== conn && conn.conflicts.has(r)) return 'croise'; }
    // place pour dégager le carrefour
    let need = c.sp.length + 3.2, lim = 1e9; const q0 = conn.to.cars; for (let i = q0.length - 1; i >= 0; i--) { const o = q0[i]; lim = Math.min(o.s + o.oh + o.v * o.v / 5, lim - 2) - o.sp.length; } // où la file va s'arrêter
    for (const o of n.reserved) if (o !== c && o.res && o.res.to === conn.to) need += o.sp.length + 2.6;
    if (lim < need - .8) return 'sortie bouchée';
    for (const z of conn.to.e.zones) if (z.users.size && z.dir !== conn.to) { const s0 = Math.min(M.edgeToLane(conn.to, z.e0), M.edgeToLane(conn.to, z.e1)); if (s0 < need + 2) return 'alternat'; }
    const p = this.player;
    if (p) { const q = M.edgeLocal(conn.to.e, p.x, p.z), s = M.edgeToLane(conn.to, q.s), lat = conn.to.fwd ? q.lat : -q.lat; if (s > -2 && s - p.hz < need && lat > -.6 && lat < HALF + .5 && p.speed < 3) return 'sortie bouchée'; }
    if (n.ctl) {
      const out = conn.to.fwd ? conn.to.e.a.arms.find(a => a.e === conn.to.e) : conn.to.e.b.arms.find(a => a.e === conn.to.e), inn = n.arms.find(a => a.e === c.seg.e);
      if (inn.cross.users.size || (dist > 1.5 && !n.light && inn.cross.waiting.size && c.v * c.v / 5 < dist)) { c.yield = inn.cross; return 'piéton'; }
      if (out.cross.users.size && dist < 6) return 'piéton';
    }
    if (p && !this._ign && !c.self && p.speed < .4 && p.still > .8) { const m = c.hx + .3; for (let i = 0; i < conn.pts.length; i += 2) if (M.inBox(conn.pts[i][0], conn.pts[i][1], p, m)) return 'tu gênes'; }
    // STOP : arrêt complet à la ligne avant de regarder
    const am = M.armOf(c.seg); if (am.stop && !c.siren && c.stopOk !== c.seg) { if (dist < 1.6 && c.v < .25 && c.stillT > .5 || c.chase && dist < 7 && c.v < 5.5) c.stopOk = c.seg; else return 'STOP'; }
    // priorités
    if (!c.siren && c.yieldS !== 2) if (c.waitT < 5 + c.mood * 3 || n.light && conn.turn === -1 && c.waitT < 14) for (const l of n.conns) {
      if (l.from === c.seg || !conn.conflicts.has(l)) continue;
      const o = this.leadOf(l.from); if (!o || o.res || o.next !== l) continue; const d = l.from.stop - o.s - o.oh; if (d > 34) continue;
      const eta = d / Math.max(o.v, 2.5); if (eta > 3.6 || o.waitT > 1.2 && o.waitT < c.waitT) continue;
      if (n.light) { if (M.lightState(n, l.from.axis, this.t).c === 'g' && conn.turn === -1 && l.turn !== -1) return 'priorité'; continue; }
      const os = M.armOf(l.from).stop; if (os && !am.stop) continue; if (am.stop && !os) return 'priorité';
      const cross = c.seg.ux * l.from.uz - c.seg.uz * l.from.ux; // il vient de ma droite s'il roule vers ma gauche
      if (cross < -.35 || (cross > -.35 && cross < .35 && conn.turn === -1 && l.turn !== -1)) return 'priorité';
    }
    if (p && p.speed > .6) { // le joueur traverse-t-il ma trajectoire dans les 3 prochaines secondes ?
      const near2 = (p.x - n.x) ** 2 + (p.z - n.z) ** 2; if (near2 < 45 * 45) for (let k = 0; k <= 6; k++) { const px = p.x + p.vx * k * .5, pz = p.z + p.vz * k * .5; if ((px - c.x) * c.ux + (pz - c.z) * c.uz < 1) continue; for (let i = 0; i < conn.pts.length; i += 2) if (M.inBox(conn.pts[i][0], conn.pts[i][1], { x: px, z: pz, ux: p.ux, uz: p.uz, hx: p.hx, hz: p.hz }, 1.25)) return 'te laisse passer'; }
    }
    return null;
  }
  leadOf(l) { for (let i = l.cars.length - 1; i >= 0; i--) if (!l.cars[i].res) return l.cars[i]; return null; }

  think(c, dt) {
    c.stillT = c.v < .15 ? c.stillT + dt : 0; if (c.horn > 0) c.horn -= dt; c.yield = null;
    if (c.push) { c.a = 0; c.back = 0; c.det = null; return; }
    if (c.skid) { c.a = 0; c.back = 0; c.det = null; c.why = 'perd le contrôle !'; return; }
    if (c.um) { if (c.wreck || c.svc) c.um = null; else { c.a = 0; c.back = 0; c.det = null; c.why = 'fait demi-tour'; return; } }
    if (c.wreck) { c.a = -6; c.v = 0; c.back = 0; c.det = null; c.hazard = true; c.dazed = Math.max(c.dazed, .3); c.why = 'accidenté'; return; }
    if (c.hold) { c.a = -5; c.back = 0; c.det = null; c.hazard = true; c.dazed = Math.max(c.dazed, .3); c.why = 'en intervention'; return; }
    if (c.empty) { c.a = -6; c.back = 0; c.det = null; c.hazard = true; c.dazed = Math.max(c.dazed, .3); c.why = 'le conducteur est descendu'; return; }
    if (c.back > 0) { c.a = 0; c.v = 0; c.bkT += dt; const room = this.roomBehind(c); c.rv = room > .15 ? Math.min(1.5, c.rv + dt * 1.6, .35 + room) : 0; c.why = room > .15 ? 'recule' : 'attend pour reculer'; if (c.bkT > 9 || c.back < .05) { c.back = 0; c.rv = 0; } return; }
    c.rv = 0; if (c.askB && this.t - c.askB.t < .3 && c.v < .3 && (c.askB.nz || c.seg.kind === 'lane' && !c.res) && !c.slot && !c.det && this.roomBehind(c) > .5) { c.back = c.askB.d; c.bkT = 0; return; }
    if (c.dazed > 0) { c.dazed -= dt; c.hazard = true; c.a = -6; c.why = 'accroché !'; if (c.dazed <= 0) c.hazard = false; return; }
    const l = c.seg.kind === 'lane' ? c.seg : null; let v0 = (l || c.seg.to).limit * c.calm * (c.siren ? 1.25 : c.chase ? 1.8 : c.rage > 0 ? 1.8 : c.wild ? c.sp.sport || c.sp.moto ? 1.65 : 1.55 : 1), why = ''; if (c.rage > 0) c.rage -= dt; const AM = c.rage > 0 || c.chase ? 4.6 : c.wild ? c.sp.sport || c.sp.moto ? 4.6 : 3.7 : A_MAX, BC = c.wild || c.chase ? 3.8 : B_COMF; if (this.t - c.ovT < .4) v0 = Math.min(v0, c.ovV);
    let acc = 99; const v = c.v, wet = this.grip || 1;
    const idm = (gap, vl, w) => { const s = 2.0 + Math.max(0, v * c.headway + v * (v - vl) / (2 * Math.sqrt(AM * BC))), a = AM * (1 - (v / Math.max(v0, .1)) ** 4 - (s / Math.max(gap, .08)) ** 2); if (a < acc) { acc = a; why = w; } const lim = Math.max(0, gap - .25); if (v * v > 2 * B_MAX * wet * lim + vl * vl) { acc = Math.min(acc, -B_MAX * wet); c.panic = true; } };
    const stopAt = (gap, w) => { const need = v * v / (2 * Math.max(.2, gap)); const s = .6 + v * .9 + v * v / (2 * Math.sqrt(AM * BC)); let a = AM * (1 - (v / v0) ** 4 - (s / Math.max(gap + .5, .15)) ** 2); if (gap < .4) a = Math.min(a, -4); if (need > 4) a = Math.min(a, -Math.min(B_MAX, need * 1.15)); if (a < acc) { acc = a; why = w; } };
    c.panic = false; const free = AM * (1 - (v / v0) ** 4); acc = free; let blocked = '';
    // virages à venir
    let d = c.seg.len - c.s; const slow = (conn, dist) => { const vm = conn.vmax * (c.rage > 0 ? 1.8 : c.wild && conn.turn ? 1.38 : c.chase ? 1.5 : 1.14 + .14 * c.mood) * Math.sqrt(wet), lim = Math.sqrt(vm * vm + 2 * (c.rage > 0 || c.chase ? 3.6 : c.wild ? 3.2 : 2.5) * Math.max(0, dist)); if (v > lim) acc = Math.min(acc, Math.max(-4, (lim - v) * 3)); else acc = Math.min(acc, (lim - v) * 1.6 + .15); };
    if (c.seg.kind === 'conn') slow(c.seg, 0); if (l) slow(c.next, d);
    // carrefour : réserver sa trajectoire ou s'arrêter à la ligne
    if (l && !c.res) {
      const ds = l.stop - c.s - c.oh; const stopD = v * v / (2 * BC);
      if (ds < stopD + 9) {
        const first = !l.cars.some(o => o !== c && !o.res && o.s > c.s); let r = first ? this.canReserve(c, c.next, Math.max(0, ds)) : 'file';
        if (r && ds < -1.6 && first && !c.next.n.reserved.size) r = this.t % 1 < .5 ? null : r;
        if (!r) { c.res = c.next; c.res.n.reserved.add(c); if (c.res.n.starve === c) c.res.n.starve = null; c.waitT = 0; }
        else { c.rsn = r; stopAt(ds, r); blocked = r; if (r === 'tu gênes' && v < .3 && ds < 3 && c.waitT > 1 + c.mood && this.t > (c.detT || 0) && !c.det && !c.back) { c.detT = this.t + .7; blocked = 'cherche à te contourner'; this.tryDetour(c, this.player, l); } if (v < .1 && first && c.waitT > 12 && /bouch|alternat|croise|laisse passer/.test(r) && !c.goal && !c.siren && l.conns.length > 1 && this.t - (c.reT || -99) > 6) { c.reT = this.t; const o = l.conns.filter(q => q !== c.next && !this.canReserve(c, q, Math.max(0, ds))); if (o.length) { c.next = o[Math.floor(this.R() * o.length)]; c.next2 = null; this.choose(c); } } if (v < .5 && first) { c.waitT += dt; if (c.waitT > 11 && r !== 'feu rouge' && r !== 'file' && !c.next.n.starve) c.next.n.starve = c; } }
      }
    }
    if (c.slot && l === c.slot.l) { const q = c.slot; q.t += dt;
      if (q.out) { if (c.hid) { if (q.t > 1.6 && this.laneClear(l, q.s, c)) c.hid = false; else { acc = -2; why = q.t > 1.6 ? 'attend pour sortir' : 'quitte sa place'; } } else { acc = Math.min(acc, (3.6 - v) * 1.4); why = 'quitte sa place'; if (c.s > q.s0 + RAMP + c.wb + 2) c.slot = null; } }
      else { const g = q.s0 - c.s; if (g < 30) { const vm = Math.sqrt(9 + 2 * 1.3 * Math.max(0, g - 15)); acc = Math.min(acc, (vm - v) * 1.4); why = 'se gare'; } stopAt(Math.max(.05, g + .5), 'se gare'); if (g < -2) c.slot = null; } }
    if (l && c.goal && c.goal.e === l.e && !c.chase) { const g = M.edgeToLane(l, c.goal.s) - c.s + c.wb / 2; if (g > -4 && g < 60) stopAt(Math.max(.1, g), 'tu es arrivé'); }
    if (c.vcap !== undefined && (c.vcap - v) * 1.7 < acc) { acc = Math.max(-4, (c.vcap - v) * 1.7); why = 'arrive sur l’accident'; }
    // zones de contournement
    if (l) for (const z of l.e.zones) {
      const mine = z.l === l; if (z.src === c || c.chase && z.src === this.player) continue; if (c.det) { if (z.users.delete(c) && !z.users.size) z.dir = null; continue; }
      if (mine && c.slot && !c.slot.out) { if (c.s < c.slot.s0 - RAMP - 4) c.slot = null; else continue; } // un obstacle surgit pendant que je me gare : je renonce, ou je finis mon créneau
      const q = M.edgeToLane(l, l.fwd ? z.e0 : z.e1), qe = M.edgeToLane(l, l.fwd ? z.e1 : z.e0); // entrée / sortie dans mon sens
      if (c.s - c.wb - c.oh > (mine ? z.s1 + c.wb + 3 : qe) || c.s > qe + 6) { if (z.users.delete(c)) { if (!z.users.size) z.dir = null; } continue; }
      const dist = q - c.s - c.oh; if (dist > 1 && z.users.has(c) && l.cars.some(o => o !== c && o.s > c.s && o.s < q + 3 && !z.users.has(o))) { z.users.delete(c); if (!z.users.size) z.dir = null; c.passes = c.passes.filter(p => p.z !== z); } if (dist > v * v / (2 * B_COMF) + 14 || z.users.has(c)) continue;
      if (mine && !c.passes.some(p => p.z === z)) {
        if (c.s > z.s0 - 10.6) continue;                                                  // trop près : marche arrière ou détour (voir plus bas)
      }
      if (!z.enc) { if (mine && !c.passes.some(p => p.z === z)) c.passes.push({ l, s0: z.s0, s1: z.s1, lat: z.lat, z }); continue; }
      const front = !l.cars.some(o => o !== c && o.s > c.s && o.s < q + 3 && !z.users.has(o));
      if (mine && z.solid && !c.siren && c.lineZ !== z && !z.users.size) { if (front && v < .3 && dist < 3) { c.lineT = (c.lineT || 0) + dt; if (c.lineT > 1.2) { c.lineZ = z; c.lineT = 0; } } stopAt(dist, 'ligne continue : s’arrête avant'); blocked = 'ligne'; continue; } // on ne double pas sur une ligne continue ; si la voie est vraiment bouchée, on s'arrête, on regarde, puis on passe
      if (front && (this.canEnterZone(c, z) || !mine && z.prio === 'm' && !z.users.size && dist < v * v / 6)) {
        if (mine) z.wait = 0; else z.wo = 0; if (z.prio === (mine ? 'm' : 'o')) z.prio = null;
        if (mine) { z.users.add(c); z.dir = l; if (!c.passes.some(p => p.z === z)) c.passes.push({ l, s0: z.s0, s1: z.s1, lat: z.lat, z }); why = 'contourne'; }
        else if (dist < 3 || v > 1) { z.users.add(c); z.dir = l; }
      } else if (!mine && dist < -1.2) { if (!z.users.size || z.dir === l) { z.users.add(c); z.dir = l; } } // déjà dedans : je me déclare et je dégage
      else { stopAt(dist, mine ? 'attend pour doubler' : 'laisse passer'); if (v < .6 && front) { if (mine) z.wait += dt; else z.wo = (z.wo || 0) + dt; if (z.prio && this.t - z.pt > .6) z.prio = null; if (!z.prio) z.prio = z.wait > 10 ? 'm' : z.wo > 16 ? 'o' : null; if (z.prio === (mine ? 'm' : 'o') || !z.pt) z.pt = this.t; } blocked = 'alternat'; }
    }
    c.passes = c.passes.filter(p => p.l === c.seg && c.s < p.s1 + c.wb + 2 + OUT);
    // --- vision : balaye le couloir que la voiture va réellement occuper ---
    const look = Math.max(c.blk > 0 ? 16 : 0, 7 + v * v / (2 * 2.2) + v * 1.1), near = this.dyn(c, look + 8), hw = c.hx + (c.det ? .14 : .28), N = Math.ceil(look / .8);
    let gap = 99, hit = null;
    if (near.length) for (let i = 0; i <= N && !hit; i++) {
      const dd = i * .8; this.ahead(c, dd, tmp2);
      for (const o of near) {
        if (c.det?.pass && o === c.det.ob) continue;
        if (c.det && o === c.det.ob && (o.x - c.det.ox) ** 2 + (o.z - c.det.oz) ** 2 < .01) continue; // déjà vérifié : ça passe
        if (o.kind === 'ped') { if (!o.road && o.vx * o.vx + o.vz * o.vz < 4) { const x = o.x - tmp2.x, z = o.z - tmp2.z; if (x * x + z * z < (hw + .2) ** 2) { hit = o; gap = dd - c.oh - .5; break; } continue; } const T = Math.min(2.2, dd / Math.max(v, 2)); let k = T * .5; for (; k <= T + .01; k += Math.max(.01, T * .5)) { const x = o.x + o.vx * k - tmp2.x, z = o.z + o.vz * k - tmp2.z; if (x * x + z * z < (hw + .5) ** 2) { hit = o; break; } if (T < .02) break; } const x = o.x - tmp2.x, z = o.z - tmp2.z; if (x * x + z * z < (hw + (o.road ? .45 : .2)) ** 2) hit = o; if (hit) { gap = dd - c.oh - .7; break; } }
        else if (M.inBox(tmp2.x, tmp2.z, o, hw)) { hit = o; gap = dd - c.oh; break; }
        else if (o === this.player && o.speed > 1 && !c.chase) { const T = Math.min(1.8, dd / Math.max(v, 3)); if (M.inBox(tmp2.x, tmp2.z, { x: o.x + o.vx * T, z: o.z + o.vz * T, ux: o.ux, uz: o.uz, hx: o.hx, hz: o.hz }, hw + .1)) { const hv = o.vx * tmp2.ux + o.vz * tmp2.uz; if (hv < v * .8) { hit = o; gap = dd - c.oh; break; } } }
      }
    }
    if (hit && hit === this.player && hit.speed < .4 && hit.still > 1 && !c.det && !c.chase && gap > 7.5 && !this.playerWaits(l)) stopAt(gap - 8.6, 'te voit arrêté'); // garde la place de déboîter
    else if (hit) { const vl = Math.max(0, hit.vx !== undefined ? hit.vx * tmp2.ux + hit.vz * tmp2.uz : hit.v * (hit.ux * tmp2.ux + hit.uz * tmp2.uz)); idm(gap, hit.kind === 'ped' ? 0 : vl, hit.kind === 'ped' ? 'piéton devant' : hit === this.player ? 'te voit' : 'suit'); }
    // quelqu'un déborde sur ma voie pour contourner un obstacle : je l'attends
    if (l && !c.det) for (const o of l.opp.cars) if (o.det && o.det.o < -.8) { const e = l.len - (o.s + o.det.A + o.det.H + o.det.B - o.det.s), g = e - c.s - c.oh; if (g > -1.5 && g < 40 && l.len - o.s > c.s) { stopAt(Math.max(.3, g - 2), 'laisse passer'); } }
    if (l) for (const o of this.cars) if (o.um && o.seg === l && o.s > c.s) { const g = o.s - 6 - c.s - c.oh; if (g < 40) stopAt(Math.max(.1, g), 'laisse manœuvrer'); if (g < 0 && v < .1 && !c.back && !c.res && this.roomBehind(c) > .5) { c.back = Math.min(8, -g + .5); c.bkT = 0; } }
    if (l?.cede && !c.siren && this.t - l.cede.t < 2 && !l.cede.by.det) { const g = l.cede.s - c.s - c.oh; if (g > -.5 && g < 45 && g > v * v / 7 - 1) stopAt(Math.max(.2, g), 'laisse passer'); }
    // obstacle immobile juste devant (toi, une voiture en panne ou abandonnée) : je le contourne, en reculant d'abord s'il est trop près
    const st = hit && (hit === this.player ? hit.speed < .4 && hit.still > .8 && !c.chase && !this.playerWaits(l) : hit.kind === 'npc' && hit.dazed > 0 && hit.v < .1); c.blk = st && gap < 13 && v < .5 && !c.slot ? c.blk + dt : st ? c.blk : 0;
    if ((c.wild || c.chase) && l && hit?.kind === 'npc' && !c.det && gap < 32 && v > 3 && this.t > c.ovW && !(c.rage > 0)) { c.ovW = this.t + .12; this.overtake(c, hit, l, gap, v0, BC); }
    if (c.det?.pass) { const o = c.det.ob; o.ovT = this.t; acc = Math.min(acc === 99 ? free : acc, (Math.min(v0, c.det.v) - v) * 1.8); why = 'double'; }
    else if (c.det) { acc = Math.min(acc, (4.2 - v) * 1.5); if (!why || why === 'suit') why = 'te contourne'; if (hit !== this.player && hit?.kind !== 'npc') why = 'contourne'; }
    else if (st && c.blk > 1.4 + c.mood * 1.6) { acc = Math.min(acc, -1.5); why = 'cherche à te contourner'; } // reste à distance le temps de trouver
    if (!c.det && st && c.blk > 1.4 + c.mood * 1.6 && this.t > (c.detT || 0)) { c.detT = this.t + .6 + c.mood * .3; if (!this.tryDetour(c, hit, l) && c.stillT > 20 + c.mood * 8 && l && !c.back) this.uTurn(c, l); }
    // nez à nez pendant un contournement : celui d'en face recule un peu ; s'il ne peut pas, c'est moi
    if (c.det && !c.det.pass && v < .1 && c.stillT > 4) { const o = this.cars.find(o => o !== c && o.v < .3 && !o.wreck && !o.empty && !o.hold && !(o.dazed > 0) && o.ux * c.ux + o.uz * c.uz < -.3 && Math.abs(o.x - c.x) < 9 && Math.abs(o.z - c.z) < 9 && (o.x - c.x) * c.ux + (o.z - c.z) * c.uz > 0); if (o && this.t > (c.nzT || 0) && !o.back) { c.nzT = this.t + 6; if (!o.det && this.roomBehind(o) > 1) o.askB = { t: this.t, d: o.seg.kind === 'conn' ? Math.min(9, o.s + 2) : 6, nz: true }; else if (this.roomBehind(c) > .5) { c.back = Math.min(c.det.s, 7); c.bkT = 0; } } }
    if (c.chase?.u && l && !c.det && !c.back) { acc = Math.min(acc, -3.8); why = 'fait demi-tour'; if (v < .15 && !this.uTurn(c, l)) { c.umT = this.t + 7; c.chase.u = false; } }
    // une sirène : je serre à droite et je ralentis jusqu'à l'arrêt
    let side = 0; if (c.yieldS && !c.slot && !c.yieldBy?.rel && !c.svc && l && !c.passes.length && !c.res && c.s > 17 && l.stop - c.s > 13 && !l.e.zones.some(z => z.l === l && c.s > z.s0 - 24 && c.s < z.s1 + 12)) { side = .78; const vt = c.yieldS === 1 ? 4.5 : c.off > .7 ? 0 : 3.2, a2 = v > vt ? Math.max(-2.6, (vt - v) * 1.3) : .3; if (a2 < acc) { acc = a2; why = 'se range pour l’ambulance'; } }
    // écart d'urgence : si tu fonces sur lui, il serre à droite
    const p = this.player; let want = 0;
    if (p && l && !c.slot && p.speed > 3 && !c.passes.length && !l.e.zones.some(z => z.l === l && c.s > z.s0 - 22 && c.s < z.s1 + 10)) { const rx = p.x - c.x, rz = p.z - c.z, fd = rx * c.ux + rz * c.uz, clos = v - (p.vx * c.ux + p.vz * c.uz); if (fd > 2 && fd < 38 && clos > 2 && p.vx * c.ux + p.vz * c.uz < -1) { const T = fd / clos, la = -(rx + p.vx * T) * c.uz + (rz + p.vz * T) * c.ux; if (Math.abs(la) < 2.15 && T < 3 && !c.det) { want = .78; c.why = 't’évite'; if (Math.abs(la) < 1.7 && T < 2.2 && c.horn <= -1.5) c.horn = .7; } } }
    if (side) want = side; c.off += Math.max(-dt * (side ? .9 : 2.2), Math.min(dt * (side ? .9 : 2.2), want - c.off)) * Math.min(1, v / 3);
    // klaxon quand on le bloque
    if (c.chase && p && c.horn < -2.2 - c.mood * 2 && Math.hypot(p.x - c.x, p.z - c.z) < 26) c.horn = .5; if (hit === p && p && v < .3 && c.stillT > 5 && c.horn < -4 - c.mood * 6) c.horn = .35 + c.mood * .5; if (c.horn <= 0) c.horn -= dt;
    // démarrage humain : petit temps de réaction
    if (v < .1 && acc > .3) { c.react += dt; if (c.react < (c.wild ? .08 : .15 + c.mood * .35)) acc = 0; } else if (acc <= 0) c.react = 0;
    c.a += (acc - c.a) * (acc < c.a - 1 || acc < -3 ? .9 : .35); if (c.panic) c.a = Math.min(c.a, acc); c.why = why || blocked || (free > .4 ? 'accélère' : 'roule'); c.gap = hit ? gap : 99; c.hit = hit;
    const nx = c.res || (d < 32 ? c.next : null); c.blinker = c.det ? (c.det.s < c.det.A + c.det.H * .5 ? Math.sign(c.det.o) : -Math.sign(c.det.o)) : c.slot ? (c.slot.out ? -1 : c.slot.s0 - c.s < 32 ? 1 : 0) : c.passes.some(q => q.z.enc && c.s < q.s0) ? -1 : c.passes.some(q => q.z.enc && c.s > q.s1) ? 1 : nx ? nx.turn : 0;
  }
  // dépassement : voie d'en face libre tout du long, place pour se rabattre, puis pour freiner avant le carrefour
  overtake(c, o, l, gap, v0, BC) {
    if (o.seg !== l || c.res || o.res || c.slot || c.passes.length || c.sx !== undefined || o.slot || o.det || o.back || o.passes.length || o.siren || o.svc || o.chase || o.self || o.dazed > 0 || o.hazard || o.v < 1.5 || o.off > .3 || c.goal && !c.chase || c.yieldS || c.s < c.wb || l.cars.some(q => q !== c && q !== o && q.s > c.s && q.s < o.s)) return false;
    const v = c.v, ve = Math.max(4.5, o.v * .75), vt = Math.min(v0, Math.max(v, ve + 9)), // celui qu'on double lève le pied
       AM = c.sp.sport || c.sp.moto ? 4.6 : 3.7, need = gap + o.sp.length + c.sp.length + 2.5 + ve * .3; if (vt - ve < 3) return false;
    let t = 0, u = v, x = 0; while (t < 6 && x - ve * t < need) { u = Math.min(vt, u + AM * .09); x += u * .1; t += .1; } if (t >= 6) return false;
    const A = Math.max(6, v * .9), B = Math.max(8, u * .8), H = Math.max(1, x - A + 1), tot = A + H + B, T = t + B / u; if (gap < 1.2 + Math.max(0, (v - o.v) * A / Math.max(v, 1)) * .8) return false;
    if (c.s + c.oh + tot - B * .9 + u * u / 10.5 + 1 > l.stop) return false;
    const a = M.laneToEdge(l, c.s), b = M.laneToEdge(l, c.s + tot); if (l.e.zones.some(z => z.e1 > Math.min(a, b) - 4 && z.e0 < Math.max(a, b) + 4) || M.solidAt(l.e, Math.min(a, b), Math.max(a, b))) return false;
    for (const q of l.cars) if (q !== c && q !== o && q.s > o.s && q.s - q.wb - q.oh + q.v * T * .7 < c.s + tot + c.oh + 3 + u * .5) return false;
    for (const q of l.opp.cars) { const d = l.len - q.s - c.s; if (d > -c.sp.length - 3 && d < tot + 12 + Math.max(q.v, 4) * T * 1.15) return false; }
    for (const q of l.to.reserved) if ((q.res || q.pastRes)?.to === l.opp && l.len - c.s < tot + 14 + Math.max(q.v, 6) * T) return false;
    const p = this.player; if (p) { const q = M.edgeLocal(l.e, p.x, p.z), d = M.edgeToLane(l, q.s) - c.s; if (Math.abs(q.lat) < HALF + 1.5 && d > -12 && d < tot + 15 + p.speed * T * 1.2) return false; }
    if (this.peds) for (const q of this.peds) if (q.road) { const k = M.edgeLocal(l.e, q.x, q.z), d = M.edgeToLane(l, k.s) - c.s; if (Math.abs(k.lat) < HALF + .5 && d > -3 && d < tot + 6) return false; }
    c.det = { o: -(c.hx + o.hx + (c.sp.moto ? .75 : .95)), A, H, B, s: 0, ob: o, ox: o.x, oz: o.z, pass: true, v: vt }; o.ovT = this.t; o.ovV = ve; c.off = 0; this.doubles = (this.doubles || 0) + 1; return true;
  }
  // le joueur attend-il normalement (feu rouge, file, cédez) ? alors on patiente derrière lui
  playerWaits(l) {
    const p = this.player; if (!l || !p) return false; if (this._pw?.t === this.t && this._pw.l === l) return this._pw.r; const q = M.edgeLocal(l.e, p.x, p.z), s = M.edgeToLane(l, q.s) + p.hz, lat = l.fwd ? q.lat : -q.lat; let r = false;
    if (lat > .2 && lat < HALF && p.ux * l.ux + p.uz * l.uz > .8) { if (l.to.light && s > l.stop - 26 && s < l.stop + 1.5 && M.lightState(l.to, l.axis, this.t).c !== 'g') r = true; else if (l.to.ctl && !l.to.light && s > l.stop - 7 && s < l.stop + 1.5 && p.still < 7) r = true; else if (l.cars.some(o => o.s - o.wb - o.oh > s - .5 && o.s - o.wb - o.oh < s + 9 && o.v < 1 && !(o.dazed > 0))) r = true; }
    this._pw = { t: this.t, l, r }; return r;
  }
  // place libre derrière la voiture (m) ; demande au suivant de reculer s'il est collé
  roomBehind(c) {
    let room = c.seg.kind === 'lane' ? c.s - c.wb * .2 : 9; const tail = c.s - c.wb - c.oh;
    if (c.seg.kind === 'lane') { for (const o of c.seg.cars) if (o !== c && o.s < c.s) { const g = tail - o.s - o.oh - .9; if (g < room) { room = g; if (g < c.back) o.askB = { t: this.t, d: Math.min(8, c.back + .5) }; } } if (tail < 6) for (const o of c.seg.from.reserved) if (o !== c && (o.res || o.pastRes)?.to === c.seg) room = Math.min(room, 0); }
    const bx = c.x - c.ux * (c.hz + 1.1), bz = c.z - c.uz * (c.hz + 1.1); const B = { x: bx, z: bz, ux: c.ux, uz: c.uz, hx: c.hx + .15, hz: 1.1 };
    if (this.player && this.player !== c && !c.self && M.boxHit(B, this.player)) return 0; for (const o of this.cars) if (o !== c && Math.abs(o.x - bx) < 6 && Math.abs(o.z - bz) < 6 && M.boxHit(B, o)) { if (o.seg === c.seg || o.seg === c.seg.from) o.askB = { t: this.t, d: Math.min(8, c.back + .5) }; return 0; }
    if (this.peds) for (const q of this.peds) if (Math.abs(q.x - bx) < 4 && Math.abs(q.z - bz) < 4 && M.inBox(q.x, q.z, B, .4)) return 0;
    return room;
  }
  // cherche un passage libre autour d'un obstacle immobile : simule la voiture (4 coins) le long du détour
  tryDetour(c, ob, l) { this._ign = true; const r = this.detour0(c, ob, l); this._ign = false; return r; }
  detour0(c, ob, l) {
    if (this.detour1(c, ob, l)) return true;
    if (l && !c.goal && l.stop - c.s - c.oh < 9 && c.s + c.oh < l.stop + 2) { // au carrefour : une autre direction est peut-être libre
      const n0 = c.next, n2 = c.next2, r0 = c.res; if (r0) { r0.n.reserved.delete(c); c.res = null; } if (n0.n.ctl) c.stopOk = l;
      for (const q of l.conns) { if (q === n0) continue; c.next = q; c.next2 = null; this.choose(c); if (this.canReserve(c, q, 0)) continue; if (this.freePath(c, { o: 0, A: 1, H: q.len + 8, B: 1, s: 0 }) || this.detour1(c, ob, l)) { if (!c.res) { c.res = q; q.n.reserved.add(c); } c.waitT = 0; c.blk = 0; c.back = 0; return true; } }
      c.next = n0; c.next2 = n2; if (r0) { c.res = r0; r0.n.reserved.add(c); }
    }
    if (c.near0 < 7.5 && c.back <= 0 ) { const w = Math.min(8, 8.6 - c.near0); if (c.res && l) { c.res.n.reserved.delete(c); c.res = null; } c.back = w; if (this.roomBehind(c) < .5) { if (l && c.seg.cars.every(o => o === c || o.s > c.s)) c.back = 0; } c.bkT = 0; if (c.back) this.backs = (this.backs || 0) + 1; }
    return false;
  }
  detour1(c, ob, l) {
    const co = Math.abs(ob.ux * c.ux + ob.uz * c.uz), si = Math.sqrt(Math.max(0, 1 - co * co)), ext = ob.hz * co + ob.hx * si, f = (ob.x - c.fx) * c.ux + (ob.z - c.fz) * c.uz, near0 = f - ext - c.oh, far0 = f + ext, ps0 = c.passes, of0 = c.off; let best = null; c.passes = []; c.off = 0; // vérifié exactement comme il sera suivi
    const zones = l && l.e.zones.some(z => z.src !== ob && z.users.size && z.dir !== l && Math.max(M.edgeToLane(l, z.e0), M.edgeToLane(l, z.e1)) > c.s && Math.min(M.edgeToLane(l, z.e0), M.edgeToLane(l, z.e1)) < c.s + far0 + 14);
    if (!zones) for (const o of [-1.1, 1, -1.7, 1.6, -2.3, 2.2, -2.9, -3.4]) {
      if (near0 < (c.stillT > 7 ? 1.2 : 3)) break; const A = Math.min(9, Math.max(3.4, near0 - .1)), H = Math.max(1.5, far0 + c.wb + c.oh + .8 - A), B = 8, D = { o, A, H, B, s: 0, ob, ox: ob.x, oz: ob.z }, tot = A + H + B; if (best && Math.abs(o) >= Math.abs(best.o)) continue;
      if (l && !c.res && c.s + c.oh + tot > l.stop - .5) { if (c.next.n.ctl) c.stopOk = c.seg; if (this.canReserve(c, c.next, 0)) continue; }
      if (o < -.8 && l) { let no = false; for (const q of l.opp.cars) { const ps = l.len - q.s, d = ps - c.s; if (d < -2 || q === ob || (q.v < .1 && (q.why === 'laisse passer' || q.why === 'cherche à te contourner') && d > A + H)) continue; if (d < tot + 6 + (q.v > .1 ? q.v * tot / 3.2 : 0)) { no = true; break; } } if (!no) for (const q of l.to.reserved) if (q.res?.to === l.opp && l.len - c.s < tot + 30 && !(l.opp.cede?.by === c)) no = true; if (no) continue; }
      if (this.freePath(c, D)) best = D;
    }
    if (best) { if (l && !c.res && c.s + c.oh + best.A + best.H + best.B > l.stop - .5) { c.res = c.next; c.res.n.reserved.add(c); if (c.res.n.starve === c) c.res.n.starve = null; c.waitT = 0; } c.passes = []; c.off = 0; c.det = best; c.blk = 0; c.tries = 0; this.detours = (this.detours || 0) + 1; return true; }
    c.passes = ps0; c.off = of0; c.near0 = near0; if (l && near0 > 1 && c.stillT > 12 && !(l.cede && this.t - l.cede.t < 2) && !(l.opp.cede && l.opp.cede.by !== c && this.t - l.opp.cede.t < 2)) l.opp.cede = { t: this.t, by: c, s: l.len - (c.s + Math.max(3.4, near0) + far0 - near0 + c.wb + 11) }; // assez attendu : il demande le passage à ceux d'en face
    return false;
  }
  freePath(c, D) {
    let rx = c.rx, rz = c.rz; const b = { ux: 0, uz: 0, hx: c.hx + .16, hz: c.hz + .1 }, tot = D.A + D.H + D.B, old = c.det; c.det = D; let ok = true;
    for (let d = 0; d <= tot && ok; d += .3) {
      this.ahead(c, d, tmp); const dx = tmp.x - rx, dz = tmp.z - rz, q = Math.hypot(dx, dz) || 1; b.ux = dx / q; b.uz = dz / q; rx = tmp.x - b.ux * c.wb; rz = tmp.z - b.uz * c.wb; b.x = (tmp.x + rx) / 2; b.z = (tmp.z + rz) / 2; if (d < .5) continue;
      for (const [f, s] of [[c.hz, c.hx], [c.hz, -c.hx]]) if (!M.onRoad(b.x + b.ux * f - b.uz * s, b.z + b.uz * f + b.ux * s)) ok = false;
      for (const o of M.near(b.x, b.z, 4, this._fp ||= [])) if (!o.gone && (o.round ? M.inBox(o.x, o.z, b, o.round) : M.boxHit(b, o))) { ok = false; break; }
      if (ok) for (const o of this.cars) if (o !== c && (o.v < 1 || o.seg !== c.seg) && Math.abs(o.x - b.x) < 6 && Math.abs(o.z - b.z) < 6 && M.boxHit(b, o)) { ok = false; break; }
      if (ok && this.player && !c.self && M.boxHit(b, this.player)) ok = false;
      if (ok && this.peds) for (const p of this.peds) if (Math.abs(p.x - b.x) < 4 && Math.abs(p.z - b.z) < 4 && (p.road || p.tgt) && M.inBox(p.x, p.z, b, .5)) { ok = false; break; }
    }
    c.det = old; return ok;
  }
  // poursuite : il vise ta position et la remet à jour
  // rue barrée, aucun passage : demi-tour en plusieurs manœuvres (essayé à blanc d'abord)
  uTurn(c, l) {
    if (c.sp.moto || c.goal && !c.chase || c.res || c.siren || c.amb || c.svc || c.self || this.t < (c.umT || 0)) return false; c.umT = this.t + 3;
    for (const o of l.opp.cars) { const d = l.len - o.s - c.s; if (d > -4 && d < 12 + o.v * 5) return false; } if (this.cars.some(o => o !== c && o.um && Math.abs(o.x - c.x) < 30 && Math.abs(o.z - c.z) < 30)) return false;
    M.lanePt(l.opp, Math.max(0, l.len - c.s), LANE, tmp); const q = { side: Math.sign((tmp.x - c.x) * -c.uz + (tmp.z - c.z) * c.ux) || 1, g: 1, n: 0, st: 0, v: 0, t: 0, w: 0, ux: l.opp.ux, uz: l.opp.uz }, b = { x: c.x, z: c.z, ux: c.ux, uz: c.uz, sp: c.sp, me: c, hx: c.hx, hz: c.hz };
    const k = { ...q }; let r = 0; for (let i = 0; i < 900 && !r; i++) r = this.uStep(c, b, k, 1 / 20, false); if (r !== 1) { let o = null; for (const p of l.cars) if (p !== c && p.s < c.s && (!o || p.s > o.s)) o = p; if (o && c.s - o.s < 16) o.askB = { t: this.t, d: 8, nz: true }; return false; } // pas la place : le suivant recule un peu
    c.um = q; c.blinker = -1; c.hazard = false; this.uturns = (this.uturns || 0) + 1; return true;
  }
  uFree(c, b, live) {
    const B = this._ub ||= {}; Object.assign(B, { x: b.x, z: b.z, ux: b.ux, uz: b.uz, hx: b.hx + .12, hz: b.hz + .18 });
    for (const f of [c.hz, -c.hz]) for (const s of [c.hx, -c.hx]) { const k = c.um?.fail ? .85 : 1; if (!M.onRoad(b.x + (b.ux * f - b.uz * s) * k, b.z + (b.uz * f + b.ux * s) * k)) return 1; }
    for (const o of M.near(b.x, b.z, 5, this._fp ||= [])) if (!o.gone && (o.round ? M.inBox(o.x, o.z, B, o.round) : M.boxHit(B, o))) return 1;
    for (const o of this.cars) if (o !== c && Math.abs(o.x - b.x) < 8 && Math.abs(o.z - b.z) < 8 && M.boxHit(B, o)) return o.v < .3 ? 1 : 2; if (this.player && M.boxHit(B, this.player)) return 1;
    if (live && this.peds) { B.hx += .5; B.hz += .7; for (const p of this.peds) if (Math.abs(p.x - b.x) < 5 && Math.abs(p.z - b.z) < 5 && M.inBox(p.x, p.z, B, .2)) return 2; } return 0;
  }
  uStep(c, b, q, h, live) { // 1 = terminé, -1 = impossible
    q.t += h; const al = b.ux * q.ux + b.uz * q.uz; if (al > .9 && q.g > 0) { const f = this.fitLane(b, .9, 1.9); if (f && f.l === c.seg.opp) return 1; } if (q.n > 8 || q.t > 44) return -1;
    if (q.w > 0) { q.w -= h; q.v = 0; q.st += Math.max(-h * 2.2, Math.min(h * 2.2, q.g * q.side * .62 - q.st)); return 0; }
    if (q.g < 0 && al > .93) { q.g = 1; q.n++; q.v = 0; q.w = .5; return 0; }
    let ws = q.g * q.side * .62; if (al > .5 && q.g > 0) { const l = c.seg.opp, e = M.edgeLocal(l.e, b.x, b.z); M.lanePt(l, Math.max(0, Math.min(l.len, M.edgeToLane(l, e.s) + 5)), LANE, tmp2); const x = tmp2.x - b.x + b.ux * c.wb / 2, z = tmp2.z - b.z + b.uz * c.wb / 2; ws = Math.max(-.62, Math.min(.62, Math.atan(2 * c.wb * (b.ux * z - b.uz * x) / (x * x + z * z)))); } // en sortie : il vise sa nouvelle voie
    q.v += Math.max(-h * 3, Math.min(h * 1.6, 1.9 - q.v)); q.st += Math.max(-h * 2.2, Math.min(h * 2.2, ws - q.st));
    const go = d => { const a = Math.atan2(b.uz, b.ux), w = d * Math.tan(q.st) / c.wb, rx = b.x - b.ux * c.wb / 2 + b.ux * d, rz = b.z - b.uz * c.wb / 2 + b.uz * d; const ux = Math.cos(a + w), uz = Math.sin(a + w); return { x: rx + ux * c.wb / 2, z: rz + uz * c.wb / 2, ux, uz, hx: c.hx, hz: c.hz }; };
    const look = go(q.g * (q.v * h + q.v * q.v / 6)), bad = this.uFree(c, look, live); if (bad === 2) { q.v = 0; return 0; } if (bad) { q.v = 0; q.g = -q.g; q.n++; q.w = .7; return 0; }
    const m = go(q.g * q.v * h); b.x = m.x; b.z = m.z; b.ux = m.ux; b.uz = m.uz; return 0;
  }
  uMove(c, dt) {
    const q = c.um, l = c.seg; if (l.kind !== 'lane') { c.um = null; return; } if (!c.empty) l.opp.cede = { t: this.t, by: c, s: l.len - c.s - 11 }; const r = c.empty ? 0 : this.uStep(c, c, q, dt, true);
    c.dx = c.ux; c.dz = c.uz; const g = q.g * (c.empty ? 0 : q.w > 0 ? 0 : q.v), k = c.wb / 2; c.v = Math.max(0, g); c.vx = c.ux * g; c.vz = c.uz * g; c.speed = Math.abs(g); c.rv = g < 0 ? -g : 0; c.steer = q.st; c.fx = c.x + c.ux * k; c.fz = c.z + c.uz * k; c.rx = c.x - c.ux * k; c.rz = c.z - c.uz * k; if (q.t > 2) c.stillT = 0;
    if (r === 1) { c.um = null; c.blinker = 0; c.umT = this.t + 40; if (!this.relane(c, c.v)) c.um = q; } else if (r === -1) { q.fail = (q.fail || 0) + 1; if (q.fail > 1) { c.um = null; c.blinker = 0; c.umT = this.t + 25; if (this.relane(c, 0)) return; c.um = q; } q.n = 0; q.t = 3; q.g = -q.g; for (const o of this.cars) if (o !== c && Math.abs(o.x - c.x) < 10 && Math.abs(o.z - c.z) < 10 && o.v < .2 && o.seg.kind === 'lane') o.askB = { t: this.t, d: 4, nz: true }; }
  }
  startChase(c) { if (c.wreck || c.svc) return; c.chase = { t: 0, g: 0 }; c.dazed = 0; c.hazard = false; }
  endChase(c) { c.chase = null; if (!c.self) c.goal = null; }
  chases(dt) { // il suit la rue où tu es vraiment (pas celle d'à côté quand tu traverses un carrefour), et fait demi-tour s'il t'a dépassé
    const p = this.player || this.cars.find(c => c.self); if (!p) return;
    for (const c of this.cars) if (c.chase) { const q = c.chase; q.t += dt; const rx = p.x - c.x, rz = p.z - c.z, d = Math.hypot(rx, rz), f = rx * c.ux + rz * c.uz;
      if ((q.g -= dt) < 0) { q.g = .3; const l = c.seg.kind === 'lane' ? c.seg : null, n = M.nearestEdge(p.x, p.z); let e = n.e, at = n.s; const N = n.s < (e.Ta || 0) ? e.a : n.s > e.L - (e.Tb || 0) ? e.b : null;
        if (N && p.speed > 1) { let m = -9; for (const a of N.arms) { const o = a.e.a === N ? 1 : -1, z = M.edgeLocal(a.e, p.x, p.z), w = (a.e.lf.ux * p.ux + a.e.lf.uz * p.uz) * o - Math.abs(z.lat) * .05; if (w > m) { m = w; e = a.e; at = o > 0 ? 3 : a.e.L - 3; } } } // en plein carrefour : la rue vers laquelle tu tournes
        const old = c.next, R = c.res && l && c.s + c.oh < l.stop + .5 ? c.res : null; if (R) c.res = null; c.goal = { e, s: at, D: q.e === e ? c.goal?.D || M.distTo(e) : M.distTo(e) }; q.e = e; if (!c.res && l) c.next = null; this.choose(c); if (R) { if (c.next === old) c.res = R; else R.n.reserved.delete(c); }
        q.far = 0; if (l) { const S = M.edgeToLane(l, at), B = Math.max(0, c.s); q.far = l.e === e ? (S < c.s - 9 ? 99 : 0) : (l.len - c.s + (c.goal.D.get(l.to) ?? 0)) - (B + 45 + (c.goal.D.get(l.from) ?? 0)); } }
      const l = c.seg.kind === 'lane' ? c.seg : null, w = l && !c.res && !c.um && d > 9 && q.far > 0 && c.s > 12 && l.stop - c.s > 9 + c.v * c.v / 7; q.w = w ? (q.w || 0) + dt : 0; if (q.w > .3 && this.t > (c.umT || 0)) q.u = true; if (!l || c.um || q.far <= 0 || l.stop - c.s < 8) q.u = false; }
  }
  dyn(c, r) { // tout ce qui bouge et qui est devant
    list.length = 0; const R2 = r * r; const f = o => { if (o === c) return; const dx = o.x - c.x, dz = o.z - c.z, d2 = dx * dx + dz * dz; if (d2 > R2) return; if (dx * c.ux + dz * c.uz < -2.5) return; list.push(o); };
    for (const o of this.cars) f(o); if (this.player) f(this.player); if (this.peds) for (const p of this.peds) f(p); return list;
  }
  move(c, dt) {
    if (c.skid) return this.slide(c, dt); if (c.um && !c.push) return this.uMove(c, dt);
    if (c.push) { // projeté par un choc avec toi
      const q = c.push; c.x += q.vx * dt; c.z += q.vz * dt; const a = Math.atan2(c.uz, c.ux) + q.w * dt; c.ux = Math.cos(a); c.uz = Math.sin(a); const k = Math.exp(-2.6 * dt); q.vx *= k; q.vz *= k; q.w *= Math.exp(-3.2 * dt);
      for (const o of [...this.cars, ...M.near(c.x, c.z, 4)]) { if (o === c || o.kind === 'garée' && o.gone) continue; const h = M.boxHit(c, o); if (h) { c.x += h.nx * h.d; c.z += h.nz * h.d; const vn = q.vx * h.nx + q.vz * h.nz; if (vn < 0) { q.vx -= 1.3 * vn * h.nx; q.vz -= 1.3 * vn * h.nz; } } }
      c.dx = c.ux; c.dz = c.uz; c.fx = c.x + c.ux * c.wb / 2; c.fz = c.z + c.uz * c.wb / 2; c.rx = c.x - c.ux * c.wb / 2; c.rz = c.z - c.uz * c.wb / 2;
      if (Math.hypot(q.vx, q.vz) < .25) { c.push = null; c.v = 0; c.vx = c.vz = c.speed = 0; if (!c.wreck) this.rejoin(c); } return;
    }
    if (c.back > 0) { // marche arrière le long de sa voie
      const B0 = [this.player && !c.self && (M.boxHit(c, this.player) || {}), c.x, c.z, c.ux, c.uz, c.fx, c.fz, c.rx, c.rz, c.s];
      const d = Math.min(c.back, c.rv * dt, Math.max(0, c.s - .05)); c.back -= d; c.s -= d; if (c.det && (c.det.s -= d) <= .02) c.det = null; if (c.s <= .06) { if (c.seg.kind === 'conn' && c.back > .1) { const k = c.seg; k.n.reserved.delete(c); c.res = null; c.seg = k.from; c.s = k.from.len - .02; c.next = k; c.next2 = null; this.choose(c); } else c.back = 0; } c.v = 0; if (d > 0) { this.place(c); const h = c.seg.kind === 'lane' && c.s > c.wb ? this.ahead(c, -c.wb, tmp) : null; if (h) { const k = Math.min(1, d * 1.2); c.rx += (h.x - c.rx) * k; c.rz += (h.z - c.rz) * k; const dx = c.fx - c.rx, dz = c.fz - c.rz, q = Math.hypot(dx, dz) || 1; c.dx = c.ux = dx / q; c.dz = c.uz = dz / q; c.rx = c.fx - c.dx * c.wb; c.rz = c.fz - c.dz * c.wb; c.x = (c.fx + c.rx) / 2; c.z = (c.fz + c.rz) / 2; }
        const h2 = B0[0] && M.boxHit(c, this.player); if (h2 && h2.d > .02 && h2.d > (B0[0].d || 0)) { [, c.x, c.z, c.ux, c.uz, c.fx, c.fz, c.rx, c.rz, c.s] = B0; c.dx = c.ux; c.dz = c.uz; if (c.det) c.det.s += d; c.back = 0; } }
      c.vx = -c.ux * c.rv; c.vz = -c.uz * c.rv; c.speed = c.rv; return;
    }
    if (c.wreck) { c.v = c.vx = c.vz = c.speed = 0; return; }
    c.v = Math.max(0, c.v + c.a * dt); if (c.v < .04 && c.a <= 0) c.v = 0; if (c.gap < .15 && c.hit) c.v = 0; let ds = c.v * dt; c.s += ds; if (c.det?.pass) { const D = c.det, o = D.ob; if (D.s > D.A + D.H - .5 && D.s < D.A + D.H + 1 && o.seg === c.seg && c.s - c.wb - c.oh < o.s + 1.2 && D.H < 90) D.H += ds; } if (c.det && (c.det.s += ds) > c.det.A + c.det.H + c.det.B) c.det = null;
    if (c.settle) { // se remet dans l'axe après un choc
      this.ahead(c, 0, tmp); const ex = c.fx - tmp.x, ez = c.fz - tmp.z, k = Math.max(0, 1 - ds * .16); c.sx = (c.sx ?? ex) * k; c.sz = (c.sz ?? ez) * k;
    }
    while (c.s >= c.seg.len) {
      c.s -= c.seg.len; c.passes = c.passes.filter(p => p.l !== c.seg);
      if (c.seg.kind === 'lane') { for (const z of c.seg.e.zones) if (z.users.delete(c) && !z.users.size) z.dir = null; if (!c.res) { c.res = c.next; c.res.n.reserved.add(c); } c.seg = c.next; c.next = c.next2; c.next2 = null; this.choose(c); }
      else { c.pastRes = c.res; c.res = null; c.seg = c.seg.to; }
    }
    if (c.pastRes && c.s > c.wb + c.oh + .8) { c.pastRes.n.reserved.delete(c); if (c.res && c.res.n === c.pastRes.n) c.res.n.reserved.add(c); c.pastRes = null; }
    if (c.det && ds > 0 && !c.det.pass && this.player && !c.self && (c.det.ex || 0) < .4 && Math.abs(this.player.x - c.x) < 7 && Math.abs(this.player.z - c.z) < 7 && M.boxHit({ x: c.x, z: c.z, ux: c.ux, uz: c.uz, hx: c.hx + .13, hz: c.hz, r: c.r + .13 }, this.player)) { const k = Math.min(.03, ds * .25); c.det.ex = (c.det.ex || 0) + k; c.det.o += Math.sign(c.det.o) * k; } // trop près de toi : il s'écarte encore un peu
    const K = c.det && [c.s, c.fx, c.fz, c.rx, c.rz, c.x, c.z, c.dx, c.dz, c.ux, c.uz, c.det.s - ds];
    this.place(c); if (K && ds > 0) for (const o of this.cars) if (o !== c && o.v < 1 && Math.abs(o.x - c.x) < 7 && Math.abs(o.z - c.z) < 7) { const h = M.boxHit(c, o); if (!h) continue; const w = M.boxHit({ x: K[5], z: K[6], ux: K[9], uz: K[10], hx: c.hx, hz: c.hz, r: c.r }, o); if (w && w.d >= h.d) continue; if (c.seg.kind === 'lane' && c.s >= ds) { [c.s, c.fx, c.fz, c.rx, c.rz, c.x, c.z, c.dx, c.dz, c.ux, c.uz, c.det.s] = K; c.v = 0; } break; } // quelqu'un s'est arrêté dans mon détour : je n'insiste pas
    if (c.sx !== undefined) { c.fx += c.sx; c.fz += c.sz; const dx = c.fx - c.rx, dz = c.fz - c.rz, d = Math.hypot(dx, dz) || 1; c.ux = c.dx = dx / d; c.uz = c.dz = dz / d; c.rx = c.fx - c.dx * c.wb; c.rz = c.fz - c.dz * c.wb; c.x = (c.fx + c.rx) / 2; c.z = (c.fz + c.rz) / 2; if (Math.hypot(c.sx, c.sz) < .02) { c.sx = c.sz = undefined; c.settle = false; } }
    c.vx = c.ux * c.v; c.vz = c.uz * c.v; c.speed = c.v;
    // conducteur fou : la voiture se met en travers dans les virages
    { const w = c.wild && c.seg.kind === 'conn' && c.seg.turn && c.v > 3.5 && c.s > 2 ? c.seg.turn * Math.min(.42, (c.v - 3) * .12) : 0; c.dr += (w - c.dr) * Math.min(1, dt * (w ? 3.2 : 2.4)); if (Math.abs(c.dr) > .01) { const C = Math.cos(c.dr), S = Math.sin(c.dr), ux = c.ux, uz = c.uz; c.ux = ux * C - uz * S; c.uz = uz * C + ux * S; } }
    // bloqué trop longtemps, loin des yeux : il repart ailleurs
    c.stuckT = c.v < .3 ? c.stuckT + dt : 0;
    if (c.stuckT > 55 && !c.empty && !c.chase && !c.self && !c.amb && !c.svc && (!this.player || Math.hypot(this.player.x - c.x, this.player.z - c.z) > 130)) { this.stuck = (this.stuck || 0) + 1; (this.stuckWhy ||= []).push(c.why); this.spawn(c.id, c.k, this.player); }
  }
  // démarre / arrête une intervention du SAMU
  callAmbulance(k, avoid) { if (this.siren) return; for (let g = 0; g < 60; g++) if (this.spawn(this.cars.length, k, avoid)) { const c = this.cars[this.cars.length - 1]; c.siren = true; c.amb = true; c.col = 0; this.siren = c; return c; } }
  endAmbulance() { const c = this.siren; if (c) { c.siren = false; this.siren = null; } }
  removeLast(c) { const i = this.cars.indexOf(c); if (i < 0) return; this.leave(c); if (c.next?.n?.starve === c) c.next.n.starve = null; this.cars.splice(i, 1); this.cars.forEach((q, j) => q.id = j); if (this.siren === c) this.siren = null; }
  // le pilote automatique reprend ta voiture là où elle est
  adopt(p, k, l, s) { let c; for (let g = 0; g < 200 && !c; g++) if (this.spawn(this.cars.length, k)) c = this.cars[this.cars.length - 1]; if (!c) return null; c.self = true; c.wild = false; c.calm = 1; c.mood = .4; c.seg = l; c.s = s; c.v = Math.max(0, p.vf); c.next = null; this.choose(c); c.dx = c.ux = p.ux; c.dz = c.uz = p.uz; c.x = p.x; c.z = p.z; const h = c.wb / 2; c.fx = p.x + p.ux * h; c.fz = p.z + p.uz * h; c.rx = p.x - p.ux * h; c.rz = p.z - p.uz * h; this.rejoin(c); if (Math.hypot(c.sx, c.sz) > 3.2) { c.sx = c.sz = undefined; c.settle = false; this.place(c, true); } return c; }
  setGoal(c, p) { if (!p) { c.goal = null; return; } const n = M.nearestEdge(p.x, p.z); c.goal = { e: n.e, s: n.s, D: M.distTo(n.e) }; if (!c.res && c.seg.kind === 'lane') c.next = null; this.choose(c); }
  // choc reçu (vitesse en m/s, rotation)
  hit(c, vx, vz, w) { if (c.skid) { c.skid.vx += vx; c.skid.vz += vz; c.skid.w += w; this.contacts++; return; } c.hitV = c.v; c.um = c.det = null; c.back = 0; c.push = { vx, vz, w }; c.dazed = 4 + c.mood * 4; c.v = 0; c.horn = .5; this.contacts++; }
  // ---------- perte de contrôle : modèle « bicyclette » avec pneus qui saturent ----------
  // b : {x,z,ux,uz,vx,vz,w} ; q : réglages du dérapage ; obs : obstacles touchables ; live : pour de vrai (sinon simulation)
  slideStep(b, q, h, obs, live) {
    q.t += h; const L = q.sp.length, a = q.sp.wb / 2, k2 = (L * .29) ** 2, nx = -b.uz, nz = b.ux, G = 9.81, mu = .88 * q.grip;
    const vl = b.vx * b.ux + b.vz * b.uz, vn = b.vx * nx + b.vz * nz, sp = Math.hypot(vl, vn), power = q.t < q.tp, cl = (x, m) => Math.max(-m, Math.min(m, x));
    // conducteur : gaz et volant braqué, puis contre-braque (s'en sort) ou freine roues bloquées (subit)
    const lock = q.brk || !q.save && q.t > q.tp + q.late, mr = power ? mu * q.mr : mu * Math.min(1, q.mr + (q.t - q.tp) * 1.1); let st = q.kick;
    if (!power && !lock) { const p = q.path; while (q.i < p.length - 1 && (p[q.i].x - b.x) * p[q.i].ux + (p[q.i].z - b.z) * p[q.i].uz < 0) q.i++; const g = p[Math.min(p.length - 1, q.i + 5)], dx = g.x - b.x, dz = g.z - b.z, e = Math.atan2(dx * nx + dz * nz, dx * b.ux + dz * b.uz); st = cl(e * .95 - b.w * .3, .62); }
    q.steer = (q.steer || 0) + (st - (q.steer || 0)) * Math.min(1, h * 9);
    if (lock || sp < 1.2) { const k = sp > .01 ? Math.min(sp / h, mu * .82 * G) / sp : 0; b.vx -= b.vx * k * h; b.vz -= b.vz * k * h; b.w *= Math.exp(-(sp < 1.2 ? 6 : 1.1) * h); }
    else {
      const sg = vl < 0 ? -1 : 1, Ff = -G * .5 * cl(8 * (Math.atan2(vn + b.w * a, Math.abs(vl) + .4) - q.steer * sg), mu), Fr = -G * .5 * cl(8 * Math.atan2(vn - b.w * a, Math.abs(vl) + .4), mr);
      const ax = (power ? 3.2 : q.save ? (vl > 6 ? -2.2 : vl < 4 ? 1.2 : -.4) : -1.5) - Ff * Math.sin(q.steer) * .6, an = Ff + Fr;
      b.vx += (b.ux * ax + nx * an) * h; b.vz += (b.uz * ax + nz * an) * h; b.w += (a * Ff - a * Fr) / k2 * h;
    }
    q.slip = Math.abs(Math.atan2(vn, Math.abs(vl) + .5));
    if (live && this.pedAhead(b)) { const v = Math.hypot(b.vx, b.vz), k = v > .01 ? Math.max(0, 1 - 15 * h / v) : 0; b.vx *= k; b.vz *= k; b.w *= k; q.brk = q.dodged = true; }
    const da = b.w * h, C = Math.cos(da), S = Math.sin(da), ux = b.ux, uz = b.uz; b.ux = ux * C - uz * S; b.uz = uz * C + ux * S; const m = Math.hypot(b.ux, b.uz); b.ux /= m; b.uz /= m; b.x += b.vx * h; b.z += b.vz * h; q.turned = (q.turned || 0) + da;
    // chocs : impulsion au point de contact, avec rotation
    for (const o of obs) {
      if (o.gone || o === b.me) continue; const H = M.boxHit(b, o); if (!H) continue; const n = H.nx, z = H.nz; b.x += n * H.d; b.z += z * H.d;
      let px = 0, pz = 0; if (o.round) { px = o.x - b.x; pz = o.z - b.z; } else { let best = 1e9; for (const f of [b.hz, -b.hz]) for (const s of [b.hx, -b.hx]) { const x = b.ux * f - b.uz * s, y = b.uz * f + b.ux * s, d = x * n + y * z; if (d < best - .05) { best = d; px = x; pz = y; } else if (d < best + .05) { px = (px + x) / 2; pz = (pz + y) / 2; } } }
      const rvx = b.vx - b.w * pz - (o.vx || 0), rvz = b.vz + b.w * px - (o.vz || 0), v = rvx * n + rvz * z; if (v >= 0) continue; const rn = px * z - pz * n, j = -1.12 * v / (1 + rn * rn / k2) * (o.kind === 'npc' || o.kind === 'player' ? .55 : 1);
      b.vx += j * n; b.vz += j * z; b.w += j * rn / k2; const vt = -rvx * z + rvz * n, jt = cl(-vt * .5, .35 * j); b.vx -= jt * z; b.vz += jt * n; b.w = cl(b.w, 5);
      if (-v > 1 && o.kind === 'npc') { q.car = o; if (live && !(o.dazed > 0) && !o.skid) this.hit(o, cl(v * n * .3, 2), cl(v * z * .3, 2), cl(rn * .1, .4)); }
      if (-v > (q.imp || 0)) { q.imp = -v; q.what = o.kind; q.hf = px * b.ux + pz * b.uz; q.hs = -px * b.uz + pz * b.ux; } if (-v > 2.2) { q.brk = true; if (live) this.onCrash?.(b.me, -v, o); }
    }
  }
  pedAhead(b) { // quelqu'un à pied sur la trajectoire de la prochaine seconde : il écrase le frein
    if (!this.peds) return false; const v = Math.hypot(b.vx, b.vz); for (const p of this.peds) { const dx = p.x - b.x, dz = p.z - b.z; if (dx * dx + dz * dz > 260) continue; for (let t = 0; t <= Math.min(1, .15 + v / 15); t += .12) { const a = b.w * t, C = Math.cos(a), S = Math.sin(a), o = { x: b.x + b.vx * t, z: b.z + b.vz * t, ux: b.ux * C - b.uz * S, uz: b.uz * C + b.ux * S, hx: b.hx, hz: b.hz }; if (M.inBox(p.x + (p.vx || 0) * t, p.z + (p.vz || 0) * t, o, .55)) return true; } } return false;
  }
  // imagine le dérapage avant qu'il n'arrive : personne à pied sur le trajet, issue voulue, rue pas entièrement barrée
  lose(c, save) {
    if (c.sp.moto || c.skid || c.wreck || c.push || c.det || c.slot || c.v < 4) return null; const path = []; for (let d = 0; d < 70; d += 1.2) path.push({ ...this.ahead(c, d, {}) }); const p = this.player, G = this.grip || 1; let best = null, bs = -1e9;
    const turn = c.seg.kind === 'conn' ? c.seg.turn : 0, S0 = { x: c.x, z: c.z, ux: c.ux, uz: c.uz, vx: c.dx * c.v, vz: c.dz * c.v, w: turn * c.v / 14, hx: c.hx, hz: c.hz, r: c.r, me: c }; const close = (o, r) => Math.abs(o.x - c.x) < r && Math.abs(o.z - c.z) < r, near = this.cars.filter(o => o !== c && close(o, 70)), PD = (this.peds || []).filter(q => close(q, 45));
    for (let n = 0; n < 16; n++) {
      const sd = turn && this.R() < .8 ? turn : this.R() < .5 ? 1 : -1, P = { sp: c.sp, grip: G, path, i: 0, t: 0, save, kick: sd * (.12 + this.R() * .4), mr: .12 + this.R() * .4, tp: .35 + this.R() * (save ? .6 : 1), late: this.R() * .7 }, q = { ...P }, b = { ...S0 }; let ok = true, mx = 0, end = 0;
      for (let t = 0; t < 6 && ok; t += 1 / 30) {
        const obs = [...M.near(b.x, b.z, 4)]; for (const o of near) { const k = o.v > .1 ? Math.min(t, 2.5) * o.v : 0, x = o.x + o.ux * k, z = o.z + o.uz * k; if (Math.abs(x - b.x) < 7 && Math.abs(z - b.z) < 7) obs.push({ x, z, ux: o.ux, uz: o.uz, hx: o.hx, hz: o.hz, r: o.r, kind: 'npc', vx: o.vx, vz: o.vz }); }
        this.slideStep(b, q, 1 / 60, obs, false); this.slideStep(b, q, 1 / 60, obs, false); mx = Math.max(mx, Math.abs(q.turned));
        for (const o of PD) { const k = Math.min(t, 3), x = o.x + (o.vx || 0) * k, z = o.z + (o.vz || 0) * k; if (Math.abs(x - b.x) < 6 && Math.abs(z - b.z) < 6 && (M.inBox(x, z, b, 1.3) || M.inBox(o.x, o.z, b, 1.1))) { ok = false; break; } }
        if (p && Math.hypot(p.x + (p.vx || 0) * Math.min(t, 1.5) - b.x, p.z + (p.vz || 0) * Math.min(t, 1.5) - b.z) < 8) ok = false;
        if (Math.abs(b.x) > M.LIM.x || Math.abs(b.z) > M.LIM.z) ok = false;
        if (this.settled(b, q)) { end = t; break; }
      }
      if (!ok || !end) continue; const imp = q.imp || 0; let sc = this.R() * 2;
      if (save) { if (imp > 1.2 || q.car || mx < .4) continue; const f = this.fitLane(b); if (!f || this.tight(f)) continue; sc += Math.min(mx, 6.3); }
      else { if (imp < 3.4 || q.car && this.R() < .6) continue; const e = M.nearestEdge(b.x, b.z).e, E = M.edgeLocal(e, b.x, b.z), co = Math.abs(b.ux * e.ux + b.uz * e.uz), ew = b.hx * co + b.hz * Math.sqrt(Math.max(0, 1 - co * co)); if (Math.max(E.lat - ew + HALF, HALF - E.lat - ew) < 2.75) continue; if ((E.s < e.Ta + 3 || E.s > e.L - e.Tb - 3) && E.lat - ew < 4 && E.lat + ew > -4) continue; sc += Math.min(imp, 9) * .5 + (q.what === 'garée' ? -1 : 0); }
      if (sc > bs) { bs = sc; best = P; best.plan = { imp, turned: mx, what: q.what, end }; }
    }
    if (!best) return null; this.leave(c); c.rage = 0; c.passes = []; c.off = 0; c.sb = 0; c.det = null; c.sx = c.sz = undefined; c.settle = false; c.dr = 0; c.panic = false; if (c.next?.n?.starve === c) c.next.n.starve = null;
    c.skid = { ...best, vx: S0.vx, vz: S0.vz, w: S0.w, imp: 0, t: 0, i: 0 }; c.horn = 0; this.losses = (this.losses || 0) + 1; return c.skid;
  }
  settled(b, q) { const v = Math.hypot(b.vx, b.vz); if (v < .3 && Math.abs(b.w) < .15) return true; return q.save && !q.brk && q.t > q.tp + .6 && Math.abs(b.w) < .35 && q.slip < .12 && b.vx * b.ux + b.vz * b.uz > 1.5 && !!this.fitLane(b, .93, 1.3); }
  // la voiture est-elle posée à peu près dans une voie ? (dans un sens ou dans l'autre)
  fitLane(b, al = .8, dl = 2.1) { const e = M.nearestEdge(b.x, b.z).e; for (const l of [e.lf, e.lb]) { if (l.ux * b.ux + l.uz * b.uz < al) continue; const wb = (b.sp || b.me.sp).wb, q = M.edgeLocal(e, b.x + b.ux * wb / 2, b.z + b.uz * wb / 2), s = M.edgeToLane(l, q.s), lat = l.fwd ? q.lat : -q.lat; if (Math.abs(lat - LANE) < dl && s > 2 && s < l.stop - 3) return { l, s }; } return null; }
  tight(f) { return f.l.e.zones.some(z => z.l === f.l && f.s > z.s0 - 26 && f.s < z.s1 + 14); } // un obstacle connu est juste là
  relane(c, v = 0) { const f = this.fitLane(c); if (!f) return false; if (this.tight(f)) v = 0; this.leave(c); c.wreck = c.skid = c.push = null; c.seg = f.l; c.s = f.s; c.passes = []; c.det = null; c.back = 0; c.next = c.next2 = null; c.stopOk = null; c.dx = c.ux; c.dz = c.uz; const h = c.wb / 2; c.fx = c.x + c.ux * h; c.fz = c.z + c.uz * h; c.rx = c.x - c.ux * h; c.rz = c.z - c.uz * h; this.choose(c); this.rejoin(c); c.v = Math.max(0, v); c.a = 0; c.stillT = c.stuckT = c.waitT = 0; c.hazard = false; return true; }
  slide(c, dt) {
    const q = c.skid, b = this._sb ||= {}; Object.assign(b, { x: c.x, z: c.z, ux: c.ux, uz: c.uz, vx: q.vx, vz: q.vz, w: q.w, hx: c.hx, hz: c.hz, r: c.r, me: c });
    const obs = [...M.near(c.x, c.z, 5)]; for (const o of this.cars) if (o !== c && Math.abs(o.x - c.x) < 8 && Math.abs(o.z - c.z) < 8) obs.push(o); if (this.player) obs.push(this.player); const N = Math.max(1, Math.round(dt * 60));
    for (let i = 0; i < N; i++) this.slideStep(b, q, dt / N, obs, true);
    c.x = b.x; c.z = b.z; c.ux = c.dx = b.ux; c.uz = c.dz = b.uz; q.vx = c.vx = b.vx; q.vz = c.vz = b.vz; q.w = b.w; c.speed = Math.hypot(b.vx, b.vz); c.v = Math.max(0, b.vx * b.ux + b.vz * b.uz); c.steer = q.steer; c.yawRate = 0; const h = c.wb / 2; c.fx = c.x + c.ux * h; c.fz = c.z + c.uz * h; c.rx = c.x - c.ux * h; c.rz = c.z - c.uz * h;
    if (!this.settled(b, q) && q.t < 9) return; const imp = q.imp || 0; c.skid = null;
    if (imp < 2.8 && this.relane(c, c.v)) { if (c.v < .5) c.dazed = 1.6; this.onLoss?.(c, q, true); }
    else { c.wreck = { dmg: imp, hf: q.hf || 0, hs: q.hs || 0, what: q.what || 'calé', t: this.t }; c.v = c.vx = c.vz = c.speed = 0; this.onLoss?.(c, q, false); }
  }
  rejoin(c) { // après un choc : retrouve le point du trajet le plus proche
    let b = Infinity, bs = c.s; for (let s = Math.max(0, c.s - 9); s <= Math.min(c.seg.len - .1, c.s + 9); s += .25) { const g = c.seg; if (g.kind === 'lane') M.lanePt(g, s, this.latAt(c, g, s), tmp); else M.connPt(g, s, tmp); const d = (tmp.x - c.fx) ** 2 + (tmp.z - c.fz) ** 2; if (d < b) { b = d; bs = s; } }
    c.s = bs; c.off = 0; this.ahead(c, 0, tmp); c.sx = c.fx - tmp.x; c.sz = c.fz - tmp.z; c.settle = true;
  }
}
