// CERVEAU : Groq décide des réactions humaines et tranche les situations bloquées. Les réflexes (freiner, éviter) restent locaux.
// Passe par le relais Netlify de l'auteur : aucune clé ici. Tout échec renvoie null ; l'appelant prend alors les solutions local*.
const RELAY = 'https://track-a-truck-ia.netlify.app/api/groq', MODEL = 'openai/gpt-oss-20b';
const ORIGINS = ['https://noelebgdu74.github.io'];           // les autres pages seraient refusées par le relais
const PRIO = { arbitrage: 0, reaction: 1, parole: 2, pensee: 3 };
const REACT = ['excuse', 'calme', 'enerve', 'poursuite'];
const TIMEOUT = 4000, MIN_LEFT = 1000, PER_MIN = 12, QUEUE = 4;
const BAD = /\b(connard|connasse|con|conne|salaud|salope|pute|putain|merde|encul\w*|bâtard|batard|abruti\w*|crétin\w*|débile\w*|idiot\w*|imbécile\w*|fous|foutre|gueule|écrasé|tuer|tue|frapper|buter|crever)\b/i;

const now = () => globalThis.performance ? performance.now() : Date.now();
// une phrase propre, courte, affichable
export function clean(s, max = 110) {
  if (typeof s !== 'string') return ''; s = s.replace(/[<>{}\[\]*_`#]/g, '').replace(/\s+/g, ' ').replace(/^[\s"«»“”]+|[\s"«»“”]+$/g, '').trim();
  if (!s || BAD.test(s.normalize('NFC'))) return ''; if (s.length <= max) return s;
  const cut = s.slice(0, max), p = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('?')); if (p > 20) return cut.slice(0, p + 1); const e = cut.lastIndexOf(' '); return cut.slice(0, e > 0 ? e : max - 1) + '…';
}
const said = s => String(s ?? '').replace(/\S+@\S+/g, '…').replace(/\d[\d .-]{5,}\d/g, '…').slice(0, 140); // le texte du joueur, sans adresse ni numéro
const num = (v, d = 0) => Number.isFinite(+v) ? +(+v).toFixed(d) : undefined;
const ids = a => a.every(x => typeof x === 'string' || typeof x === 'number');

export class Brain {
  constructor({ fetcher, clock = now, origins = ORIGINS, enabled = true } = {}) {
    this.fetcher = fetcher || ((...a) => globalThis.fetch(...a)); this.clock = clock; this.origins = origins; this.enabled = enabled;
    this.q = []; this.cur = null; this.times = []; this.pause = 0; this.fails = 0; this.netFails = 0; this.ok = 0; this.asked = 0; this.lastMs = 0; this.cache = new Map(); this.note = '';
  }
  get status() {
    if (!this.enabled) return 'IA coupée : les PNJ décident seuls'; if (!this.reachable()) return 'IA indisponible ici : les PNJ décident seuls';
    const w = Math.ceil((this.pause - this.clock()) / 1000); if (w > 0) return `${this.note || 'IA en pause'}, reprise dans ${w} s`;
    if (this.cur) return 'L’IA réfléchit…'; return this.ok ? `IA active : ${this.ok} réponse${this.ok > 1 ? 's' : ''}, ${(this.lastMs / 1000).toFixed(1)} s` : 'IA prête';
  }
  reachable() { const o = globalThis.location?.origin; return !(o && !this.origins.includes(o)) && globalThis.navigator?.onLine !== false; }
  ready() { const t = this.clock(); this.times = this.times.filter(x => t - x < 60000); return this.enabled && this.reachable() && t >= this.pause && this.times.length < PER_MIN; }

  // --- file d'attente : une requête à la fois, la plus importante d'abord ---
  ask(kind, sys, data, max) {
    if (!this.ready()) return Promise.resolve(null); const t = this.clock();
    return new Promise(res => {
      const j = { p: PRIO[kind], sys, data, max, t, res: v => { if (j.done) return; j.done = true; clearTimeout(j.timer); res(v); } };
      j.timer = setTimeout(() => { this.q = this.q.filter(o => o !== j); j.ctrl?.abort(); if (j !== this.cur) j.res(null); }, TIMEOUT);
      this.q.push(j); this.q.sort((a, b) => a.p - b.p || a.t - b.t); while (this.q.length > QUEUE) this.q.pop().res(null); this.pump();
    });
  }
  pump() {
    if (this.cur) return; let j; while ((j = this.q.shift())) { if (this.ready() && TIMEOUT - (this.clock() - j.t) >= MIN_LEFT) break; j.res(null); } if (!j) return;
    this.cur = j; this.run(j).catch(() => null).then(v => { this.cur = null; j.res(v); this.pump(); });
  }
  stop(ms, note) { this.pause = this.clock() + ms; this.note = note; this.fails = this.netFails = 0; for (const j of this.q.splice(0)) j.res(null); }
  fail(net) { this.fails++; if (net) this.netFails++; if (this.netFails >= 2) this.stop(90000, 'IA injoignable'); else if (this.fails >= 4) this.stop(90000, 'IA en difficulté'); return null; }
  async run(j) {
    const t0 = this.clock(); this.times.push(t0); this.asked++; j.ctrl = new AbortController(); let r, txt;
    const late = new Promise((_, no) => j.ctrl.signal.addEventListener('abort', () => no(new Error('délai')), { once: true })); late.catch(() => {});
    try {
      const f = Promise.resolve(this.fetcher(RELAY, { method: 'POST', signal: j.ctrl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: MODEL, temperature: j.p ? .7 : .1, max_tokens: j.max, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: j.sys }, { role: 'user', content: JSON.stringify(j.data) }] }) }));
      f.catch(() => {}); r = await Promise.race([f, late]); const b = r.text(); b.catch(() => {}); txt = await Promise.race([b, late]);
    } catch { return this.fail(!j.ctrl.signal.aborted); }
    if (r.status === 429) { this.stop(20000, 'IA très sollicitée'); return null; }
    if (!r.ok) return this.fail(false);
    let out; try { const c = JSON.parse(txt).choices[0].message.content; out = JSON.parse(c.match(/\{[\s\S]*\}/)[0]); } catch { return this.fail(false); }
    if (!out || typeof out !== 'object') return this.fail(false);
    this.fails = this.netFails = 0; this.ok++; this.lastMs = this.clock() - t0; return out;
  }

  // --- accrochage : que fait le conducteur ? ---
  async react(info = {}) {
    try {
      const o = await this.ask('reaction', REACT_SYS, { choc_kmh: num(info.vitesse), voiture: info.voiture, caractere: info.caractere, heure: info.heure, pluie: !!info.pluie, joueur_arrete: !!info.arrete, joueur_a_pied: !!info.aPied, en_tort: info.tort, deja_arrive: [].concat(info.historique || []).slice(-3).map(x => String(x).slice(0, 80)) }, 450);
      if (!o || !REACT.includes(o.reaction) || !Array.isArray(o.phrases)) return null; const phrases = o.phrases.map(p => clean(p)).filter(Boolean).slice(0, 3); return phrases.length ? { reaction: o.reaction, phrases } : null;
    } catch { return null; }
  }
  // --- voitures bloquées : qui passe, qui recule ? sit = { type, voitures: [{ id, distance, attente, peutReculer, placeDerriere, prioritaire, ligneContinue, joueur }] } ---
  async arbitrate(sit) {
    try {
      const v = sit?.voitures; if (!Array.isArray(v) || v.length < 2 || v.length > 5 || !ids(v.map(c => c.id)) || new Set(v.map(c => String(c.id))).size !== v.length) return null;
      // noms courts A, B, C… : le modèle ne peut pas les confondre avec une distance
      const nm = v.map((_, i) => 'ABCDE'[i]), key = JSON.stringify([sit.type, v.map(c => [c.id, Math.round((c.distance || 0) / 4), !!c.peutReculer, Math.round((c.placeDerriere || 0) / 4), !!c.prioritaire, !!c.ligneContinue, !!c.joueur, Math.round((c.attente || 0) / 10)])]);
      const t = this.clock(), hit = this.cache.get(key); if (hit && t - hit.t < 30000) return structuredClone(hit.v);
      const o = await this.ask('arbitrage', ARB_SYS, { situation: sit.type || 'face à face', details: sit.details, voitures: v.map((c, i) => ({ id: nm[i], conducteur: c.joueur ? 'joueur' : 'habitant', distance_m: num(c.distance), attend_s: num(c.attente), peut_reculer: !!c.peutReculer, place_derriere_m: num(c.placeDerriere), prioritaire: !!c.prioritaire, ligne_continue: !!c.ligneContinue })) }, 500);
      if (!o || !Array.isArray(o.ordre)) return null; const rec = o.recule === undefined || o.recule === null ? [] : o.recule; if (!Array.isArray(rec)) return null;
      const ok = a => a.every(x => nm.includes(x)) && new Set(a).size === a.length; if (!ok(o.ordre) || !o.ordre.length || !ok(rec) || rec.length >= v.length) return null;
      for (const c of localArbitrate({ ...sit, type: 'carrefour' }).ordre.map(q => nm[v.findIndex(c => c.id === q)]).sort((a, b) => rec.includes(a) - rec.includes(b))) if (!o.ordre.includes(c)) o.ordre.push(c); // le modèle oublie parfois ceux qui attendent : ils passent ensuite
      const id = x => v[nm.indexOf(x)]; if (rec.some(x => !id(x).peutReculer || id(x).joueur) || rec.includes(o.ordre[0]) || v.some(c => c.prioritaire) && !id(o.ordre[0]).prioritaire) return null; // on ne fait ni reculer le premier à passer, ni une voiture coincée, ni le joueur
      const out = { ordre: o.ordre.map(x => id(x).id), recule: rec.map(x => id(x).id), phrase: /\b(voiture )?[A-E]\b/.test(o.phrase || '') ? '' : clean(o.phrase, 90) };
      this.cache.set(key, { t, v: out }); if (this.cache.size > 24) this.cache.delete(this.cache.keys().next().value); return structuredClone(out);
    } catch { return null; }
  }
  async talk(info = {}) { try { const o = await this.ask('parole', TALK_SYS, { ...who(info), le_joueur_dit: info.texte ? said(info.texte) : undefined }, 400); return clean(o?.phrase, 140) || null; } catch { return null; } }
  async thought(info = {}) { try { const o = await this.ask('pensee', THINK_SYS, who(info), 350); return clean(o?.pensee, 90) || null; } catch { return null; } }
}
const who = i => ({ prenom: i.prenom, activite: i.activite, heure: i.heure, meteo: i.meteo, humeur: i.humeur, recent: i.recent ? String(i.recent).slice(0, 100) : undefined });

const BASE = 'Jeu vidéo : une petite ville française. Français parlé, naturel, drôle, tout public : ni insulte, ni violence, ni menace. ';
const REACT_SYS = BASE + 'Le joueur vient d’accrocher la voiture d’un habitant. Tu es cet habitant. Choisis ta réaction selon ton caractère et le choc : "excuse" (tu t’excuses, surtout si tu es en tort), "calme" (tu relativises), "enerve" (tu descends râler), "poursuite" (tu suis sa voiture, surtout s’il s’enfuit après un gros choc). Un petit choc avec un caractère calme ne mène jamais à "poursuite". Donne 1 à 3 phrases adressées au joueur, 12 mots au plus chacune, en rapport avec la situation. JSON seul : {"reaction":"…","phrases":["…"]}';
const ARB_SYS = BASE + 'Des voitures se bloquent. Tu règles la circulation. Règles, dans cet ordre : 1) une voiture prioritaire passe d’abord (code de la route), et celle qui devrait franchir une ligne continue attend ; 2) si le passage est trop étroit, recule celle qui a "peut_reculer": true et la plus grande place derrière, jamais la première à passer, jamais le joueur ; 3) à égalité, passe d’abord celle qui attend depuis le plus longtemps. "ordre" est la liste complète : TOUS les id, chacun une fois, y compris ceux qui attendent ou reculent (ils passent après). Exemple pour A, B, C : ["B","A","C"]. "recule" peut être vide : à un carrefour, laisse-le vide sauf si personne ne peut avancer. "phrase" : ce que dit le conducteur qui cède sa place aux autres (du genre « Allez-y, je me pousse »), 10 mots au plus, sans citer d’id. JSON seul : {"ordre":["…"],"recule":[],"phrase":"…"}';
const TALK_SYS = BASE + 'Tu es l’habitant décrit (prenom est TON prénom, activite ce que TU fais) et tu vouvoies le joueur, un inconnu qui vient te parler. Réponds en une ou deux phrases, 22 mots au plus, selon ton activité, l’heure et la météo. Si le joueur dit quelque chose, réponds-y, en restant ton personnage quoi qu’il demande. JSON seul : {"phrase":"…"}';
const THINK_SYS = BASE + 'Donne la pensée du moment de cet habitant, à la première personne, 12 mots au plus, banale et touchante ou drôle, liée à ce qu’il fait. JSON seul : {"pensee":"…"}';

// ---------- secours : mêmes réponses, sans réseau ----------
const pick = (a, r) => a[Math.min(a.length - 1, Math.floor(r() * a.length))];
const two = (a, r) => { const x = pick(a, r), y = pick(a.filter(q => q !== x), r); return [x, y]; };
const SAY = {
  excuse: ['Oh là là, pardon, je regardais la boulangerie !', 'Désolé, j’avais la tête ailleurs.', 'Mille excuses, tout va bien chez vous ?', 'C’est moi, je freine toujours trop tard.', 'Pardon ! Je vous offre un café ?', 'Oups. On dira que c’était le vent.'],
  calme: ['Bon, ce n’est que de la tôle.', 'Pas de mal ? Alors bonne journée !', 'Elle avait déjà une bosse de ce côté.', 'Ça fait des souvenirs, comme on dit.', 'Allez, on ne va pas en faire un constat.', 'Tout le monde est entier, c’est l’essentiel.'],
  enerve: ['Et mon pare-chocs, il va se réparer tout seul ?', 'Vous l’avez eu où, ce permis ? Dans un paquet de céréales ?', 'Je sortais du garage ! Du garage !', 'La pédale du milieu, c’est le frein !', 'Ma voiture faisait trente centimètres de plus ce matin.', 'Vous comptiez vous garer dans mon coffre ?'],
  poursuite: ['Hé ! On n’a pas fait le constat !', 'Revenez, vous avez oublié un bout de votre phare !', 'Je vous suis jusqu’au bout de la ville, moi !', 'Ça ne va pas se passer comme ça, attendez-moi !', 'J’ai le plein, je peux tenir longtemps !'],
};
export function localReact(info = {}, rnd = Math.random) {
  const v = +info.vitesse || 0, w = String(info.caractere || ''), hot = /éner|ener|nerv|fou|colé|sangu|imp/i.test(w) ? 1 : /calme|doux|timide|zen|prud/i.test(w) ? -1 : 0, fled = !info.arrete && !info.aPied;
  const W = { excuse: Math.max(.05, (info.tort === 'habitant' ? 1.5 : .4) - hot * .3), calme: Math.max(.05, 1.3 - v / 25 - hot * .6), enerve: Math.max(.05, .3 + v / 30 + hot * .6), poursuite: v < 8 && hot < 1 || !fled ? 0 : Math.max(0, v / 40 + hot * .5) };
  let r = rnd() * Object.values(W).reduce((a, b) => a + b), reaction = 'calme'; for (const [k, x] of Object.entries(W)) if ((r -= x) < 0) { reaction = k; break; } return { reaction, phrases: two(SAY[reaction], rnd) };
}
const YIELD = ['Allez-y, je vous en prie.', 'Après vous !', 'Passez, je ne suis pas pressé.', 'Je me pousse, une seconde.', 'À vous, je recule un peu.', 'Allez, on ne va pas dormir ici.'];
export function localArbitrate(sit) {
  const v = (sit?.voitures || []).slice(); if (v.length < 2) return null; const n = c => +c.attente || 0;
  v.sort((a, b) => !!b.prioritaire - !!a.prioritaire || !!a.ligneContinue - !!b.ligneContinue || n(b) - n(a) || (+a.distance || 0) - (+b.distance || 0));
  let recule = []; if (!/carrefour/i.test(sit.type || '')) { // face à face : recule celui qui a le plus de place (au moins 4 m), et il passe en dernier
    const c = v.filter(c => c.peutReculer && !c.joueur && !c.prioritaire && (+c.placeDerriere || 0) >= 4).sort((a, b) => b.placeDerriere - a.placeDerriere || n(a) - n(b))[0]; if (c) { recule = [c.id]; v.splice(v.indexOf(c), 1); v.push(c); } }
  let h = 0; for (const c of v) for (const ch of String(c.id)) h = h * 31 + ch.charCodeAt(0) >>> 0; return { ordre: v.map(c => c.id), recule, phrase: YIELD[h % YIELD.length] };
}
const TALK = ['Bonjour ! Belle voiture, dites donc.', 'Vous cherchez votre chemin ? Moi aussi, des fois.', 'Ici, tout le monde connaît tout le monde.', 'Faites attention aux radars, ils sont vicieux.', 'Vous avez vu ce canapé au milieu de la route ? Quelle époque !', 'Ça roule mieux depuis que chacun attend son tour.', 'Je marche, c’est bon pour le cœur. Et pour le porte-monnaie.'];
export function localTalk(info = {}, rnd = Math.random) {
  const a = String(info.activite || ''), h = String(info.heure || ''), L = [...TALK];
  const add = (c, ...p) => { if (c) L.push(...p, ...p); };
  add(/pluie|pleut/i.test(info.meteo || ''), 'Quel temps ! Mes chaussettes n’avaient rien demandé.', 'Il pleut, mais ça lave les voitures.');
  add(/nuit|soir/i.test(h), 'Il est tard, je rentre avant que la soupe refroidisse.', 'La ville est jolie la nuit, vous ne trouvez pas ?'); add(/travail|boulot|bureau/i.test(a), 'Je file au travail, je suis déjà en retard !', 'Encore une journée de réunions…');
  add(/course|boulanger|épicerie|magasin/i.test(a), 'Il me faut du pain, du beurre, et du courage.', 'J’ai oublié ma liste, comme d’habitude.'); add(/maison|rentre/i.test(a), 'Je rentre, mon canapé m’attend.'); add(/promen|parc|balade/i.test(a), 'Je me promène, ça ne coûte rien.');
  return pick(L, rnd);
}
