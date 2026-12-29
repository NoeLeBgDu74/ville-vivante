// ARBITRE : repère les situations bloquées (étroitement, carrefour, face à face) et décide qui passe et qui recule.
// Groq propose, le code de la route local dispose : l'arbitre ne fait que régler l'ordre, chaque conducteur garde ses réflexes.
import * as M from './map.js';
import { localArbitrate } from './brain.js';
export class Referee {
  constructor(traffic, brain, hooks = {}) { this.tr = traffic; this.brain = brain; this.h = hooks; this.next = 2; this.seen = new Map(); this.n = 0; this.ai = 0; this.last = null; }
  step(dt) {
    if ((this.next -= dt) > 0) return; this.next = 1.2; const T = this.tr, p = T.player; for (const [k, t] of this.seen) if (T.t - t > 14) this.seen.delete(k);
    const wait = T.cars.filter(c => c.stillT > 7 && !c.empty && !c.slot && !c.back && !c.det && !c.amb && c.seg.kind === 'lane' && !/feu|suit|piéton|recule|STOP/.test(c.why)); if (!wait.length) return;
    wait.sort((a, b) => b.stillT - a.stillT); let left = 3;
    for (const c of wait) {
      const g = this.group(c); if (!g || this.seen.has(g.key)) continue; this.seen.set(g.key, T.t); this.decide(g, p && Math.hypot(p.x - c.x, p.z - c.z) < 110); if (!--left) break;
    }
  }
  group(c) { // deux files qui s'attendent autour d'un étroitement, ou plusieurs voitures à l'entrée d'un carrefour
    const l = c.seg, z = l.e.zones.find(z => !z.users.size && Math.abs(M.edgeToLane(l, l.fwd ? z.e0 : z.e1) - c.s) < 16), lead = q => { let b = null; for (const o of q.cars) if (!b || o.s > b.s) b = o; return b; };
    if (z) { const o = l.opp.cars.filter(o => o.stillT > 3 && Math.abs(M.edgeToLane(l.opp, l.opp.fwd ? z.e0 : z.e1) - o.s) < 16)[0]; return { type: 'rétrécissement', key: 'z' + l.e.id, z, cars: o ? [c, o] : [c] }; }
    const n = c.next?.n; if (!n || n.light || l.stop - c.s > 10) return null; const cars = n.arms.map(a => lead(a.out ? a.e.lb : a.e.lf)).filter(o => o && o.seg.to === n && o.stillT > 2 && o.seg.stop - o.s < 10 && !o.res); return cars.length > 1 && cars.includes(c) ? { type: 'carrefour bouché', key: 'n' + n.id, n, cars: cars.slice(0, 5) } : null;
  }
  async decide(g, near) {
    const T = this.tr, p = T.player, room = c => Math.max(0, Math.min(20, T.roomBehind(c)));
    const sit = { type: g.type, voitures: g.cars.map(c => ({ id: c.id, distance: +Math.max(0, c.seg.stop - c.s - c.oh).toFixed(1), attente: Math.round(c.stillT), peutReculer: room(c) > 2, placeDerriere: +room(c).toFixed(1), prioritaire: !!M.armOf(c.seg)?.main || !!(g.z && g.z.l !== c.seg), ligneContinue: !!g.z?.solid })) };
    let r = null; if (near && this.brain) { r = await this.brain.arbitrate(sit); if (r) this.ai++; } if (!r) r = localArbitrate(sit); if (!r) return; this.n++; this.last = { type: g.type, ...r };
    const by = id => g.cars.find(c => c.id === id && T.cars.includes(c) && c.stillT > 1), first = by(r.ordre[0]); if (!first) return;
    if (g.z && !g.z.users.size) { g.z.prio = first.seg === g.z.l ? 'm' : 'o'; g.z.pt = T.t; } else if (g.n && !g.n.starve) { g.n.starve = first; first.waitT = Math.max(first.waitT, 12); }
    for (const id of r.recule || []) { const c = by(id); if (c && c !== first && room(c) > 2) { c.back = Math.min(4, room(c) - .5); c.bkT = 0; } }
    if (near && r.phrase && p && Math.hypot(p.x - first.x, p.z - first.z) < 30) this.h.say?.('« ' + r.phrase + ' »', first);
  }
}
