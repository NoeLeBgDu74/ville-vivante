// ---------- figures des PNJ casse-cou : seulement voie dégagée, loin de tout ----------
export function clearAhead(c, player, need = 45) { // mètres libres devant, 0 si l'endroit ne s'y prête pas
  const l = c.seg; if (l.kind !== 'lane' || c.s - c.wb - c.oh < 6 || c.res || c.slot || c.det || c.back > 0 || c.push || c.empty || c.dazed > 0 || c.yieldS || c.passes.length || Math.abs(c.off) > .15 || c.hit) return 0;
  let d = l.stop - c.s - c.oh; const s1 = c.s + need; for (const z of l.e.zones) { const a = l.fwd ? z.e0 - l.Ts : l.e.L - l.Ts - z.e1, b = l.fwd ? z.e1 - l.Ts : l.e.L - l.Ts - z.e0; if (b > c.s - 4 && a < s1) return 0; }
  for (const o of l.cars) if (o !== c && o.s > c.s) d = Math.min(d, o.s - o.wb - o.oh - c.s - c.oh); if (player) { const x = player.x - c.x, z = player.z - c.z, f = x * c.ux + z * c.uz, q = Math.abs(-x * c.uz + z * c.ux); if (f > -3 && f < need && q < 3) return 0; } return d;
}
export function npcTricks(cars, player, dt) {
  for (const c of cars) { if (!c.sp?.moto) continue; c.wh ??= 0; c.whV ??= 0; c.whT = (c.whT ?? 2 + c.mood * 5) - dt; let tgt = 0; const v = c.v;
    if (c.wild && !c.trick && c.whT < 0) { const d = v > 6 ? clearAhead(c, player) : 0; if (d >= 45) { c.trick = { nom: 'wheeling', t: 0, amp: .5 + c.mood * .28 }; } else c.whT = .3; }
    if (c.wild && !c.trick && c.a < -1.6 && v < 4.5 && v > 2 && !(c.hit?.kind === 'ped') && c.whS !== c.seg) { c.whS = c.seg; if (((c.id * 7 + c.seg.id * 13) % 10) < 2) c.trick = { nom: 'stoppie', t: 0, amp: -.26 - c.mood * .12 }; }
    if (c.trick) { const K = c.trick; K.t += dt; if (K.nom === 'wheeling') { const stop = v < 5 || clearAhead(c, player, 14 + v * 1.1) < 14 + v * 1.1; if (stop || K.t > 4.5) K.end = true; tgt = K.end ? 0 : K.amp + Math.sin(K.t * 3.1 + c.id) * .05; } else { if (v < .25 || K.t > 1.6 || c.a > 0) K.end = true; tgt = K.end ? 0 : K.amp; } if (K.end && Math.abs(c.wh) < .01) { c.trick = null; c.whT = 9 + (c.id % 5) * 3 + c.mood * 8; } }
    const k = c.trick?.end ? 26 : 15; c.whV += ((tgt - c.wh) * k - c.whV * 7.2) * dt; const o = c.wh; c.wh += c.whV * dt; if (!tgt && o * c.wh <= 0) { c.wh = 0; c.whV = 0; } }
}

