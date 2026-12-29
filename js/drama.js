// RÉACTIONS DES CONDUCTEURS : après un accrochage, chacun réagit à sa façon (repart, s'excuse, descend discuter, te poursuit).
import * as M from './map.js';

const PH = {
  calme: ['Rien de cassé ? Bon, je file, j’ai du pain à acheter.', 'Ce n’est que de la tôle, bonne journée !', 'Ça fera une histoire à raconter ce soir.', 'Pas grave, elle avait déjà vécu.', 'Allez, on oublie, je suis en retard.', 'Un petit bisou de pare-chocs, ça arrive.'],
  excuse: ['Oh pardon, je crois que je rêvassais !', 'Désolé, je cherchais ma station de radio…', 'Toutes mes excuses, j’étais mal placé.', 'Pardon ! Je vous dois un croissant.', 'Je suis confus, vraiment. Tout va bien ?', 'Désolé, c’est la première fois… aujourd’hui.'],
  constat: ['Bonjour ! On regarde ça ensemble ?', 'Ça va, vous n’avez rien ?', 'Bon, on respire, tout le monde est entier.', 'Je dirais… trois coups de polish et c’est réglé.', 'Je note : une rayure, zéro blessé.', 'Vous avez un stylo ? Moi non plus. On laisse tomber.'],
  enerve: ['Non mais, vous avez vu ma portière ?', 'Je venais juste de la laver !', 'Et le frein, c’est pour décorer ?', 'Le code de la route, ça se relit, vous savez !', 'Mon garagiste va encore partir en vacances grâce à vous.', 'Je l’avais garée dans ma tête, cette voiture neuve !', 'On ne joue pas aux autos tamponneuses, ici !'],
  repete: ['Encore vous ? On va finir par se tutoyer.', 'Deux fois ! Vous faites collection ?', 'Je vais installer des coussins sur les portières.'],
  fuite: ['Hé ! Revenez, on n’a pas fini !', 'Ah non, pas si vite !', 'Il s’en va ! Je remonte en voiture !'],
  chasse: ['Je vous suis, on va discuter !', 'Vous n’irez pas loin, je connais la ville !', 'Arrêtez-vous, j’ai deux mots à vous dire !'],
  attrape: ['Ah ! Enfin arrêté !', 'Ouf… vous conduisez vite, dites donc.', 'Voilà, on peut parler maintenant.'],
  pieton: ['À pied, vous êtes déjà plus prudent.', 'Ah, vous voilà ! C’est à vous, ce bolide ?', 'Belle marche. Et ma carrosserie, alors ?'],
  abandon: ['Bon, tant pis, je rentre chez moi.', 'Pff… il est trop rapide pour moi.', 'Je laisse tomber, mon café refroidit.'],
  fin: ['Allez, soyez prudent !', 'Bon, on en reste là. Bonne route !', 'Sans rancune, mais doucement !', 'Je remonte, sinon je vais m’énerver pour rien.'],
  tombe: ['Aïe… bon, je retourne m’asseoir.', 'Ouille ! La marche, ce n’est plus de mon âge.'],
};
export const PHRASES = PH;
const MAX = 3, LIM = { sonne: 9, descend: 28, parle: 11, remonte: 32, chasse: 50 };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Drama {
  constructor(traffic, peds, hooks = {}) { this.tr = traffic; this.pd = peds; this.h = hooks; this.list = []; this.last = {}; this.stats = { incidents: 0, descendus: 0, poursuites: 0, reactions: {} }; this.R = hooks.rnd || Math.random; }
  // une phrase au hasard, jamais deux fois de suite la même
  pick(k) { const L = PH[k]; let i = Math.floor(this.R() * L.length); if (L.length > 1 && i === this.last[k]) i = (i + 1) % L.length; this.last[k] = i; return L[i]; }
  target() { return this.h.onFoot?.() || this.tr.player; }
  talk(I, txt, from) { const T = this.target(); if (!T || !txt || dist(from || I.c, T) > 45) return; this.h.say?.('« ' + txt + ' »'); }

  // le joueur percute la voiture c à v m/s
  onHit(c, v) {
    if (!c || c.self || c.amb || c.siren || !(v > 1)) return;
    const o = this.list.find(I => I.c === c); if (o) { o.hits++; o.v = Math.max(o.v, v); if (o.st === 'chasse') o.t = Math.min(o.t, 30); return; }
    if (this.list.length >= MAX) return;
    const I = { c, v, st: 'sonne', t: 0, life: 0, hits: 1, kind: null, ai: null, asked: false, ped: null, said: 0, sayT: 0, k: 'constat' }; c.nHit = (c.nHit || 0) + 1; this.list.push(I); this.stats.incidents++;
    const B = this.h.brain; if (B?.react) { I.asked = true; try { Promise.resolve(B.react({ vitesse_kmh: Math.round(v * 3.6), choc: v > 6 ? 'fort' : v > 3 ? 'moyen' : 'léger', deja_touche: c.nHit - 1, caractere: c.wild ? 'casse-cou' : c.mood > .7 ? 'nerveux' : c.mood < .3 ? 'très calme' : 'ordinaire', joueur: this.h.onFoot?.() ? 'à pied' : 'en voiture' })).then(r => { if (I.st === 'sonne') I.ai = r && ['excuse', 'calme', 'enerve', 'poursuite'].includes(r.reaction) ? r : null; I.asked = false; }, () => { I.asked = false; }); } catch { I.asked = false; } }
  }
  local(I) { // décision sans IA : la plupart restent calmes
    const c = I.c, g = (c.mood ?? .5) * .5 + Math.min(.25, I.v * .025) + (c.wild ? .15 : 0) + Math.min(.4, ((c.nHit || 1) - 1) * .2), r = this.R();
    const chase = Math.max(0, g - .33) * .4, ang = chase + g * .5; return r < chase ? 'poursuite' : r < ang ? 'enerve' : r < ang + (1 - ang) * .4 ? 'excuse' : 'calme';
  }
  // phrase suivante : d'abord celles de l'IA, sinon la réserve locale
  line(I, k) { const a = I.ai?.phrases; if (Array.isArray(a)) while (I.said < a.length) { const s = a[I.said++]; if (typeof s === 'string' && s.trim()) return s.trim().replace(/[«»"]/g, '').slice(0, 120); } return this.pick(k); }

  free(x, z) { for (const o of M.near(x, z, 1.4)) if (!o.gone && (o.round ? Math.hypot(o.x - x, o.z - z) < o.round + .3 : M.inBox(x, z, o, .3))) return false; for (const o of this.tr.cars) if (Math.abs(o.x - x) < 5 && Math.abs(o.z - z) < 5 && M.inBox(x, z, o, .28)) return false; const p = this.tr.player; return !(p && M.inBox(x, z, p, .28)); }
  door(c, s = 1) { const a = c.hx + .5, f = .25; return { x: c.x + c.uz * a * s + c.ux * f, z: c.z - c.ux * a * s + c.uz * f }; } // s = 1 : portière gauche
  exit(I, k) { // il ouvre sa portière et vient te voir
    const c = I.c; if (!this.pd.borrow || c.push || c.v > .15) return false;
    let s = 1, d = this.door(c, 1); if (!this.free(d.x, d.z)) { s = -1; d = this.door(c, -1); if (!this.free(d.x, d.z)) return false; }
    const p = this.pd.borrow(d.x, d.z); if (!p) return false;
    if (c.chase) this.tr.endChase(c); c.empty = true; c.dazed = Math.max(c.dazed, .5); I.ped = p; I.side = s; I.k = k; p.face = null; p.tgt = null; p.atTgt = false; this.go(I, 'descend'); this.stats.descendus++; return true;
  }
  go(I, st) { I.st = st; I.t = 0; I.sayT = 0; I.n = 0; }
  leave(I) { // le conducteur est à bord : la voiture repart
    const c = I.c; if (I.ped) { const p = I.ped; p.tgt = null; p.face = null; I.ped = null; this.pd.release?.(p); } if (this.tr.cars.includes(c)) { if (c.chase) this.tr.endChase(c); c.empty = false; c.dazed = Math.min(c.dazed, .3); if (!c.dazed) c.hazard = false; } I.over = true;
  }
  chase(I, k = 'chasse') { const c = I.c; if (I.ped) { const p = I.ped; p.tgt = null; p.face = null; I.ped = null; this.pd.release?.(p); } c.empty = false; c.dazed = 0; c.hazard = false; this.tr.startChase(c); this.go(I, 'chasse'); I.chased = (I.chased || 0) + 1; this.stats.poursuites++; this.talk(I, this.line(I, k)); }
  beside(I) { // où se placer pour te parler
    const f = this.h.onFoot?.(), T = f || this.tr.player, p = I.ped; if (f) return { x: T.x, z: T.z, r: 1.5 };
    const side = -(p.x - T.x) * T.uz + (p.z - T.z) * T.ux < 0 ? -1 : 1; for (const s of [side, -side]) { const a = (T.hx || .94) + .75, x = T.x - T.uz * a * s + T.ux * .2, z = T.z + T.ux * a * s + T.uz * .2; if (this.free(x, z)) return { x, z, r: .5 }; }
    return { x: T.x, z: T.z, r: 3.2 };
  }

  // marcher vers g en contournant sa voiture et la tienne : passe par le meilleur coin si une carrosserie est sur le chemin
  walk(I, g, run) {
    const p = I.ped, B = [I.c]; if (this.tr.player) B.push(this.tr.player);
    const cut = (a, b, o, m) => { const n = Math.ceil(dist(a, b) / .25); for (let i = 1; i < n; i++) if (M.inBox(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n, o, m)) return true; return false; };
    let to = g; for (const o of B) { if (dist(p, o) > 14 || !cut(p, g, o, .15)) continue; let m = Infinity; for (const f of [-1, 1]) for (const q of [-1, 1]) { const a = (o.hz + .75) * f, b = (o.hx + .7) * q, w = { x: o.x + o.ux * a - o.uz * b, z: o.z + o.uz * a + o.ux * b }, d0 = dist(p, w); if (d0 < .7) continue; const cost = d0 + dist(w, g) + (cut(p, w, o, .15) ? 20 : 0) + (cut(w, g, o, .15) ? 6 : 0) + (this.free(w.x, w.z) ? 0 : 8); if (cost < m) { m = cost; to = { ...w, r: .45 }; } } break; }
    p.tgt = { x: to.x, z: to.z, r: to.r, run: !!run };
  }

  step(dt) { for (const I of this.list) { try { this.one(I, dt); } catch (e) { this.err = e; this.leave(I); } } if (this.list.some(I => I.over)) this.list = this.list.filter(I => !I.over); }
  one(I, dt) {
    const c = I.c, T = this.target(); I.t += dt; I.life += dt;
    // voiture disparue ou réapparue ailleurs : on range tout
    const jump = I.px !== undefined && Math.hypot(c.x - I.px, c.z - I.pz) > 25; I.px = c.x; I.pz = c.z;
    if (!T || !this.tr.cars.includes(c) || jump || I.life > 240) return this.leave(I);
    const d = dist(c, T), sp = this.h.onFoot?.() ? 0 : T.speed || 0; const p = I.ped;
    if (p && (!c.empty || !(this.pd.list || []).includes(p))) return this.leave(I);
    switch (I.st) {
      case 'sonne': {
        c.dazed = Math.max(c.dazed, .5); if (I.t > LIM.sonne) return this.leave(I); if (c.push || c.v > .1 || I.t < 1.1 || I.asked && !I.ai && I.t < 2.5) return;
        const k = I.kind = I.ai?.reaction || this.local(I); I.asked = false; this.stats.reactions[k] = (this.stats.reactions[k] || 0) + 1; const near = d < 22 && sp < 1.5, again = c.nHit > 1;
        if (k === 'poursuite' || k === 'enerve') { if (near && this.exit(I, again ? 'repete' : 'enerve')) return; if (!near && k === 'poursuite' && d < 150) return this.chase(I); this.talk(I, this.line(I, again ? 'repete' : 'enerve')); this.h.horn?.(c); return this.leave(I); }
        if (k === 'calme' && near && I.v > 3 && this.R() < .5 && this.exit(I, 'constat')) return;
        this.talk(I, this.line(I, k)); return this.leave(I);
      }
      case 'descend': {
        if (this.fell(I)) return; if (sp > 2.5 && dist(p, T) > 9 || dist(p, T) > 34) return this.lost(I); if (I.t > LIM.descend) return this.back(I);
        if ((I.n -= dt) <= 0) { I.n = .4; I.goal = this.beside(I); this.walk(I, I.goal, I.kind !== 'calme' && dist(p, T) > 7); } p.face = { x: T.x, z: T.z };
        if (dist(p, I.goal) < I.goal.r + .35 || dist(p, T) < 2.1) { p.tgt = null; this.go(I, 'parle'); I.lines = 2 + (this.R() < .5 ? 1 : 0); } return;
      }
      case 'parle': {
        if (this.fell(I)) return; p.face = { x: T.x, z: T.z }; if (dist(p, T) > 6.5) return sp > 1.5 ? this.lost(I) : this.go(I, 'descend');
        if (I.t > LIM.parle) return this.back(I);
        if ((I.sayT -= dt) <= 0) { if (I.lines-- <= 0) return this.back(I); I.sayT = 2.9; const first = !I.spoke; I.spoke = true; this.talk(I, I.lines === 0 && !first ? this.pick('fin') : this.line(I, first && this.h.onFoot?.() ? 'pieton' : first && I.chased ? 'attrape' : I.k), p); } return;
      }
      case 'remonte': {
        if (p.state === 'down') { if (I.t > LIM.remonte) this.leave(I); return; } const q = this.door(c, I.side); p.face = null; if ((I.n -= dt) <= 0) { I.n = .3; this.walk(I, { ...q, r: .35 }, I.rush); }
        if (dist(p, q) < .75 || I.t > LIM.remonte || I.t > 12 && dist(p, q) < 2.5) { if (I.rush && !this.h.onFoot?.() && (I.chased || 0) < 2 && d > 12 && d < 160) return this.chase(I); if (I.rush && d < 60) this.talk(I, this.pick('abandon')); return this.leave(I); } return;
      }
      case 'chasse': {
        if (!c.chase && !(c.dazed > 0) && !c.push) return this.leave(I); if (I.t > LIM.chasse || d > 170) { this.talk(I, this.pick('abandon')); return this.leave(I); }
        const still = this.h.onFoot?.() || sp < .5; I.wait = still && d < 17 && c.v < .3 && !(c.dazed > .4) && !c.push ? (I.wait || 0) + dt : 0;
        if (I.wait > .9) { I.wait = 0; I.spoke = false; I.ai = null; if (!this.exit(I, 'enerve')) { this.talk(I, this.pick('attrape')); return this.leave(I); } } return;
      }
    }
  }
  fell(I) { if (I.ped.state !== 'down') return false; this.talk(I, this.pick('tombe'), I.ped); this.back(I); return true; }
  back(I, rush) { I.rush = !!rush; this.go(I, 'remonte'); }
  lost(I) { // tu t'en vas pendant qu'il est à pied
    const angry = I.kind === 'enerve' || I.kind === 'poursuite'; if (angry) this.talk(I, this.pick('fuite'), I.ped); this.back(I, angry && !this.h.onFoot?.());
  }
}
