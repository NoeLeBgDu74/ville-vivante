// peur des piétons : tu passes à une distance donnée d'eux (ou droit dessus) ; combien s'effraient, combien sont touchés
import * as M from '../js/map.js'; import {Traffic} from '../js/traffic.js'; import {Peds} from '../js/peds.js';
for (const v of [8, 14, 20]) for (const gap of [0, .3, .6, 1, 2]) { let fear = 0, hit = 0, n = 0; // gap = espace entre la carrosserie et l'épaule
  const t = new Traffic([{length:4,width:1.7,w:1,wb:2.5}], 0, 3), pd = new Peds(60, t, 5, 9); for (let i = 0; i < 90; i++) pd.step(1/30);
  for (const p of [...pd.list]) { if (p.road || p.state !== 'walk') continue; const l = p.link; if (l.kind === 'cross') continue; n++; const ux = l.ux, uz = l.uz, hx = .94, lat = gap === 0 ? .2 : gap + hx + .25;
    const x0 = p.x + uz * lat, z0 = p.z - ux * lat, T0 = 2.2, pl = { kind:'player', ux, uz, vx: ux*v, vz: uz*v, speed: v, hx, hz: 2.38, brk: 0, x: x0 - ux*v*T0, z: z0 - uz*v*T0 }; t.setPlayer(pl); pd.hits = 0; p.fear = 0; p.state = 'walk'; let f = 0;
    // le piéton marche : on vise sa position future sur son axe
    const px = p.x, pz = p.z; for (let k = 0; k < T0*30+20; k++) { pl.x += pl.vx/30; pl.z += pl.vz/30; const was = p.state; pd.one(p, 1/30); if (p.fear > 0) f = 1; if (p.state === 'down' && was !== 'down') { hit++; f = 0; break; } } fear += f; p.x = px; p.z = pz; p.state = 'walk'; p.fear = 0; p.vx = p.vz = 0; }
  console.log(`v ${(v*3.6).toFixed(0)} km/h  écart ${gap} m : effrayés ${fear}/${n}, touchés ${hit}`); }
