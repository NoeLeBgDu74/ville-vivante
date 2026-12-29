// cerveau IA : cas cassés (réponses simulées) puis, avec l'argument « reel », de vrais appels au relais (10)
import { Brain, localReact, localArbitrate, localTalk } from '../js/brain.js';
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok ' : 'RATÉ', n, x); }, S = JSON.stringify, wait = ms => new Promise(r => setTimeout(r, ms));
const rep = (o, status = 200) => async () => new Response(S({ choices: [{ message: { content: typeof o === 'string' ? o : S(o) } }] }), { status });
const sit = { type: 'face à face', voitures: [{ id: 12, distance: 4, attente: 9, peutReculer: true, placeDerriere: 3 }, { id: 31, distance: 5, attente: 4, peutReculer: true, placeDerriere: 14 }] };
const B = f => new Brain({ fetcher: f }), arb = o => B(rep(o)).arbitrate(sit);
if (process.argv[2] !== 'reel') {
  ok('arbitrage valide', S(await arb({ ordre: ['A', 'B'], recule: ['B'], phrase: 'Allez-y !' })) === S({ ordre: [12, 31], recule: [31], phrase: 'Allez-y !' }));
  ok('id inventé', await arb({ ordre: ['A', 'Z'], recule: [] }) === null); ok('doublon', await arb({ ordre: ['A', 'A'], recule: [] }) === null); ok('ordre incomplet complété', S((await arb({ ordre: ['B'], recule: [] })).ordre) === '[31,12]'); ok('ordre vide', await arb({ ordre: [], recule: [] }) === null); ok('priorité bafouée', await B(rep({ ordre: ['A', 'B'], recule: [] })).arbitrate({ voitures: [sit.voitures[0], { ...sit.voitures[1], prioritaire: true }] }) === null);
  ok('le premier recule', await arb({ ordre: ['A', 'B'], recule: ['A'] }) === null); ok('ordre absent', await arb({}) === null); ok('recule mal formé', await arb({ ordre: ['A', 'B'], recule: 'B' }) === null);
  ok('joueur jamais reculé', await B(rep({ ordre: ['A', 'B'], recule: ['B'] })).arbitrate({ voitures: [sit.voitures[0], { ...sit.voitures[1], joueur: true }] }) === null);
  ok('situation vide', await B(rep({})).arbitrate(null) === null && await B(rep({})).arbitrate({ voitures: [sit.voitures[0]] }) === null);
  ok('JSON invalide', await B(rep('pas du json')).react({}) === null); ok('corps illisible', await B(async () => new Response('<html>')).react({}) === null); ok('réaction inconnue', await B(rep({ reaction: 'danse', phrases: ['a'] })).react({}) === null);
  ok('insulte filtrée', await B(rep({ reaction: 'enerve', phrases: ['Espèce de connard'] })).react({}) === null); ok('fetch qui lève', await B(() => { throw new Error('x'); }).talk({}) === null);
  { let n = 0; const b = B(async () => { n++; return rep({ ordre: ['A', 'B'], recule: [] })(); }); await b.arbitrate(sit); await b.arbitrate(sit); ok('cache', n === 1); }
  { let t = 0, n = 0; const b = new Brain({ clock: () => t, fetcher: async () => { n++; return new Response('', { status: 429 }); } }); await b.talk({}); const s = b.status; await b.talk({}); t = 19000; await b.talk({}); const m = n; t = 20001; await b.talk({}); ok('429 : pause 20 s', m === 1 && n === 2, s); }
  { let t = 0, n = 0; const b = new Brain({ clock: () => t, fetcher: async () => { n++; throw new TypeError('réseau'); } }); for (let i = 0; i < 5; i++) await b.talk({}); const m = n; const s = b.status; t = 90001; await b.talk({}); ok('réseau : coupé après 2', m === 2 && n === 3, s); }
  { let n = 0; const b = B(async () => { n++; return new Response('', { status: 500 }); }); for (let i = 0; i < 7; i++) await b.talk({}); ok('échecs répétés : coupé après 4', n === 4, b.status); }
  { let n = 0; const b = B(async () => { n++; return rep({ phrase: 'Oui.' })(); }); for (let i = 0; i < 15; i++) await b.talk({}); ok('12 par minute', n === 12); }
  { const b = B(() => new Promise(() => {})), t = Date.now(), v = await Promise.all([b.talk({}), b.thought({})]), d = Date.now() - t; ok('délai dépassé', v.every(x => x === null) && d < 4300 && !b.cur, d + ' ms'); }
  { let on = 0, mx = 0; const L = []; const b = B(async (u, o) => { mx = Math.max(mx, ++on); await wait(40); on--; const s = JSON.parse(o.body).messages[0].content; L.push(/pensée/.test(s) ? 'pensée' : /règles la circ/.test(s) ? 'arbitrage' : /accrocher/.test(s) ? 'réaction' : 'parole'); return rep({})(); }); await Promise.all([b.talk({}), b.thought({}), b.talk({}), b.react({}), b.arbitrate(sit)]); ok('une à la fois, par importance', mx === 1 && L.join() === 'parole,arbitrage,réaction,parole,pensée', L.join()); }
  { let n = 0; const f = async () => { n++; return rep({ phrase: 'Oui.' })(); }; globalThis.location = { origin: 'http://localhost:8310' }; const r = await B(f).talk({}); delete globalThis.location; const b = new Brain({ fetcher: f, enabled: false }); ok('origine refusée / IA coupée', r === null && await b.talk({}) === null && n === 0, b.status); }
  { const c = {}; for (let i = 0; i < 2000; i++) { const v = localReact({ vitesse: i % 60, caractere: ['calme', 'nerveux', ''][i % 3], arrete: i % 2 }); c[v.reaction] = (c[v.reaction] || 0) + 1; if (v.phrases.length !== 2) bad++; } ok('localReact', Object.keys(c).length === 4, S(c)); }
  { const a = localArbitrate(sit); ok('localArbitrate', S(a.ordre) === '[12,31]' && S(a.recule) === '[31]', S(a)); } ok('localTalk', new Set(Array.from({ length: 200 }, () => localTalk({ meteo: 'pluie' }))).size > 6);
  console.log(bad ? bad + ' RATÉS' : 'tout est bon');
} else if (process.argv[3] !== 'suite') {
  const b = new Brain(), T = []; const go = async (n, p) => { const t = Date.now(), v = await p; T.push(Date.now() - t); console.log(`${n} (${T.at(-1)} ms)`, S(v)); };
  await go('choc léger, calme', b.react({ vitesse: 9, voiture: 'Peugeot 206', caractere: 'calme', heure: 'après-midi', arrete: true, aPied: true }));
  await go('gros choc, fuite', b.react({ vitesse: 48, voiture: 'Renault Twingo', caractere: 'nerveux', heure: 'nuit', pluie: true, arrete: false, historique: ['le joueur a déjà touché cette voiture il y a 1 min'] }));
  await go('habitant en tort', b.react({ vitesse: 15, voiture: 'Fiat Uno', caractere: 'timide', heure: 'matin', arrete: true, tort: 'habitant' }));
  await go('face à face → [12,31] recule 31', b.arbitrate(sit));
  await go('carrefour à 4, 7 prioritaire', b.arbitrate({ type: 'carrefour bouché', voitures: [{ id: 5, distance: 6, attente: 20 }, { id: 7, distance: 8, attente: 6, prioritaire: true }, { id: 9, distance: 5, attente: 14 }, { id: 11, distance: 9, attente: 3, ligneContinue: true }] }));
  await go('joueur gêne', b.arbitrate({ type: 'rétrécissement', voitures: [{ id: 'joueur', joueur: true, distance: 5, attente: 12 }, { id: 22, distance: 6, attente: 15, peutReculer: true, placeDerriere: 10 }, { id: 23, distance: 13, attente: 9, peutReculer: true, placeDerriere: 25 }] }));
  await go('bonjour', b.talk({ prenom: 'Camille', activite: 'va acheter du pain', heure: 'matin', meteo: 'pluie' }));
  await go('question', b.talk({ prenom: 'Dominique', activite: 'rentre du travail', heure: 'soir', meteo: 'beau temps', texte: 'Tu sais où est la pizzeria ?' }));
  await go('pensée', b.thought({ prenom: 'Sacha', activite: 'se promène au parc', heure: 'après-midi', meteo: 'soleil' }));
  await go('file', Promise.all([b.thought({ prenom: 'Lou', activite: 'fait ses courses' }), b.react({ vitesse: 20, voiture: 'Mégane', caractere: 'râleur', arrete: true })]));
  T.sort((x, y) => x - y); console.log(`appels ${b.asked}, réponses ${b.ok}, médiane ${T[T.length >> 1]} ms, max ${T.at(-1)} ms ; ${b.status}`);
} else { // trois situations bloquées seulement
  const b = new Brain(); for (const x of [sit, { type: 'carrefour bouché', voitures: [{ id: 5, distance: 6, attente: 20 }, { id: 7, distance: 8, attente: 6, prioritaire: true }, { id: 9, distance: 5, attente: 14 }] }, { type: 'rétrécissement', voitures: [{ id: 'joueur', joueur: true, distance: 5, attente: 12 }, { id: 22, distance: 6, attente: 15, peutReculer: true, placeDerriere: 10 }, { id: 23, distance: 13, attente: 9, peutReculer: true, placeDerriere: 25 }] }]) { const t = Date.now(), v = await b.arbitrate(x); console.log(x.type, Date.now() - t, 'ms', S(v), b.status); }
}
