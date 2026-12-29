// MOTEURS : chaque modèle a sa voix, calculée à partir de sa vraie mécanique (nombre de cylindres, ordre d'allumage, régime, échappement, diesel, turbo).
// cyl : cylindres ; fire : décalages d'allumage (fraction de cycle) ; res : résonances de l'échappement [Hz, amortissement, gain] ; knock : claquement diesel ; rough : irrégularité ; top : rapport long en km/h par 1000 tr/min
const even = n => Array.from({ length: n }, (_, i) => i / n);
export const ENGINES = {
  'peugeot-206': { idle: 780, max: 6200, res: [[110, 7, 1], [330, 9, .5], [900, 12, .2]], rough: .05, vol: .8, top: 32 },
  'peugeot-306': { idle: 1300, max: 9200, res: [[190, 6, 1], [620, 7, .9], [1900, 8, .6]], rough: .16, vol: 1.7, top: 20 },
  'renault-twingo': { idle: 750, max: 5800, res: [[150, 8, 1], [480, 9, .45], [1200, 14, .15]], rough: .07, vol: .7, top: 30 },
  'renault-megane': { idle: 820, max: 4600, res: [[85, 7, 1], [260, 8, .45]], rough: .06, knock: .55, turbo: .3, vol: .85, top: 45 },
  'renault-scenic': { idle: 840, max: 4500, res: [[95, 7, 1], [240, 8, .4]], rough: .07, knock: .7, turbo: .25, vol: .85, top: 42 },
  'citroen-xsara': { idle: 800, max: 4600, res: [[78, 7, 1], [300, 9, .35]], rough: .06, knock: .8, turbo: .3, vol: .85, top: 44 },
  'fiat-uno': { idle: 900, max: 6600, res: [[130, 6, 1], [420, 7, .8], [1400, 9, .35]], rough: .1, turbo: 1, vol: 1.15, top: 28 },
  'kia-soul': { idle: 700, max: 6300, res: [[120, 9, 1], [280, 10, .35]], rough: .02, vol: .6, top: 38 },
  'toyota-corolla': { idle: 850, max: 5600, res: [[125, 6, 1], [380, 7, .6], [1000, 9, .3]], rough: .13, vol: .95, top: 27 },
  'vw-transporter': { idle: 800, max: 4400, fire: [0, .235, .5, .735], res: [[165, 5, 1], [540, 6, .9], [1500, 7, .5]], rough: .2, vol: 1.1, top: 24 }, // flat-four à air : il « ronronne-cliquette »
  'mercedes-sprinter': { idle: 760, max: 4200, res: [[62, 6, 1], [190, 7, .5]], rough: .08, knock: 1, turbo: .5, vol: 1.1, top: 34 },
  crf: { cyl: 1, idle: 1700, max: 9500, res: [[120, 4, 1], [430, 5, .9], [1300, 7, .4]], rough: .14, vol: 1.5, top: 13 }, // monocylindre : « pop pop pop »
  gsx: { idle: 1250, max: 13000, res: [[230, 6, 1], [760, 7, .8], [2300, 8, .5]], rough: .05, vol: 1.25, top: 16 },
  v8: { cyl: 8, fire: [0, .125, .235, .375, .5, .61, .75, .875], idle: 700, max: 7600, res: [[88, 5, 1], [270, 6, .8], [820, 8, .4]], rough: .1, vol: 1.7, top: 40 },
  v10: { cyl: 10, idle: 900, max: 8600, res: [[180, 6, 1], [560, 7, .9], [1700, 8, .55]], rough: .05, vol: 1.8, top: 38 },
  v12: { cyl: 12, idle: 850, max: 8800, res: [[210, 7, 1], [640, 8, .9], [2100, 9, .5]], rough: .03, vol: 1.7, top: 39 },
  flat6: { cyl: 6, idle: 850, max: 9000, res: [[150, 5, 1], [510, 6, 1], [1600, 7, .55]], rough: .07, vol: 1.7, top: 34 },
  v6t: { cyl: 6, idle: 750, max: 7000, res: [[105, 6, 1], [330, 7, .7], [980, 9, .3]], rough: .05, turbo: .9, vol: 1.5, top: 40 },
};
export const engineOf = s => ENGINES[s?.eng] || ENGINES[s?.id] || (s?.moto ? /crf|honda/i.test(s.id + s.name) ? ENGINES.crf : ENGINES.gsx : ENGINES['peugeot-206']);
const REF = [1500, 5200], cache = new Map(); // deux enregistrements par moteur : bas et haut régime
// une boucle de 16 cycles : une détonation par cylindre, passée dans les résonances de la ligne d'échappement
export function render(sp, ref, rate = 22050) {
  const cyl = sp.cyl || 4, fire = sp.fire || even(cyl), cyc = Math.round(rate * 120 / ref), N = cyc * 16, x = new Float32Array(N * 2); let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647 * 2 - 1, amp = fire.map(() => 1 + R() * sp.rough * 2);
  const ev = []; for (let c = 0; c < 16; c++) fire.forEach((f, i) => ev.push([Math.max(0, Math.floor((c + f + R() * sp.rough * .012) * cyc)), amp[i] * (1 + R() * sp.rough)]));
  const pl = Math.max(20, Math.round(rate * .0028)), kn = Math.round(rate * .004); for (const [t0, a] of ev) for (const o of [0, N]) { for (let i = 0; i < pl && t0 + o + i < 2 * N; i++) x[t0 + o + i] += a * Math.sin(Math.PI * i / pl) * (1 + R() * .25); if (sp.knock) for (let i = 0; i < kn && t0 + o + i < 2 * N; i++) x[t0 + o + i] += a * sp.knock * .8 * R() * Math.exp(-i / kn * 4); }
  const y = new Float32Array(N * 2); for (const [f, q, g] of sp.res) { const w = 2 * Math.PI * Math.min(f, rate * .42) / rate, r = Math.exp(-w / q * 1.4), a1 = 2 * r * Math.cos(w), a2 = -r * r, k = (1 - r) * g * 2; let y1 = 0, y2 = 0; for (let i = 0; i < 2 * N; i++) { const v = x[i] * k + a1 * y1 + a2 * y2; y2 = y1; y1 = v; y[i] += v; } }
  const out = y.slice(N); let m = 0, e = 0; for (const v of out) m += v; m /= N; for (let i = 0; i < N; i++) { out[i] = Math.tanh((out[i] - m) * .9); e += out[i] ** 2; } const g = .22 / Math.sqrt(e / N || 1); for (let i = 0; i < N; i++) out[i] *= g; return out;
}
function buffers(A, sp) { let b = cache.get(sp); if (!b) cache.set(sp, b = REF.map(r => { const d = render(sp, r), q = A.createBuffer(1, d.length, 22050); q.getChannelData(0).set(d); return q; })); return b; }
// régime d'une voiture PNJ d'après sa vitesse : elle monte ses rapports comme un vrai conducteur
export function npcRpm(c, sp, dt) {
  if (Math.abs(c.v) < .4 && (c.wild || c.sp?.sport || c.chase) && /feu/.test(c.why || '')) { // au feu rouge, certains font vrombir leur moteur
    c.rvN = (c.rvN ?? 1 + Math.random() * 2) - dt; if (c.rvN <= 0) { c.rvK = c.rvK > 0 ? c.rvK - 1 : 1 + Math.floor(Math.random() * 3); c.rvG = c.rvK > 0 ? .34 : 0; c.rvN = c.rvK > 0 ? .62 : 2 + Math.random() * 4; } c.rvG = (c.rvG || 0) - dt; const on = c.rvG > 0, t = on ? sp.idle + (sp.max - sp.idle) * .72 : sp.idle; c.erpm = (c.erpm || sp.idle) + (t - (c.erpm || sp.idle)) * Math.min(1, dt * (on ? 8 : 4)); return { rpm: c.erpm, load: on ? 1 : .12 }; }
  const kmh = Math.abs(c.v) * 3.6, R = [.24, .42, .62, .82, 1], load = Math.max(0, Math.min(1, (c.a || 0) / 2.5)), up = sp.idle + (sp.max - sp.idle) * (c.wild || c.chase ? .8 : .3 + load * .22), rpm = g => kmh / (sp.top * R[g]) * 1000; let g = c.eg || 0;
  c.egT = (c.egT || 0) - dt; if (c.egT <= 0) { if (g < 4 && rpm(g) > up) { g++; c.egT = .5; } else if (g > 0 && rpm(g) < sp.idle * 1.35) { g--; c.egT = .3; } } c.eg = g; const tgt = Math.max(sp.idle, Math.min(sp.max, rpm(g))); c.erpm = (c.erpm || sp.idle) + (tgt - (c.erpm || sp.idle)) * Math.min(1, dt * 9); return { rpm: c.erpm, load };
}
export class Voice {
  constructor(A, out) { this.A = A; const g = this.gn = A.createGain(), f = this.fl = A.createBiquadFilter(), p = this.pn = A.createStereoPanner(); g.gain.value = 0; f.type = 'lowpass'; f.connect(g).connect(p).connect(out); const o = this.tb = A.createOscillator(), tg = this.tg = A.createGain(); o.type = 'sine'; tg.gain.value = 0; o.connect(tg).connect(g); o.start(); this.sp = null; this.src = []; }
  set(sp) { if (this.sp === sp) return; for (const q of this.src) { q.s.stop(); q.s.disconnect(); q.g.disconnect(); } this.sp = sp; this.src = sp ? buffers(this.A, sp).map(b => { const s = this.A.createBufferSource(), g = this.A.createGain(); s.buffer = b; s.loop = true; s.loopEnd = b.duration; g.gain.value = 0; s.connect(g).connect(this.fl); s.start(0, Math.random() * b.duration); return { s, g }; }) : []; }
  play(rpm, load, vol, pan, bright, dop = 1) { const t = this.A.currentTime, S = (q, v, k = .05) => q.setTargetAtTime(v, t, k), sp = this.sp; if (!sp) return; const x = Math.min(1, Math.max(0, (rpm - 1800) / 2600));
    S(this.src[0].s.playbackRate, rpm / REF[0] * dop); S(this.src[1].s.playbackRate, rpm / REF[1] * dop); S(this.src[0].g.gain, Math.cos(x * 1.571)); S(this.src[1].g.gain, Math.sin(x * 1.571)); S(this.fl.frequency, (500 + load * 2600 + rpm * .25) * bright); S(this.gn.gain, vol * sp.vol * (.55 + load * .45)); S(this.pn.pan, pan);
    const q = sp.turbo || 0; S(this.tb.frequency, 1800 + rpm * .9 + load * 900, .15); S(this.tg.gain, q * .025 * load * Math.min(1, rpm / 3000), .15); }
  mute(k = .06) { this.gn.gain.setTargetAtTime(0, this.A.currentTime, k); }
}
