// Écran de chargement : la petite voiture suit la vraie progression et contourne les obstacles, comme les habitants du jeu
(() => {
  const $ = q => document.querySelector(q), road = $('#road'), car = $('#tcar'), pct = $('#pct'), tip = $('#tip'); let p = 0, y = 0, a = 0, last = performance.now(), tipT = 0, ti = Math.floor(Math.random() * 9);
  // [position sur la route, voie : -1 en haut, 1 en bas, dessin]
  const cone = '<circle r="11" fill="#e8601c"/><circle r="6" fill="#f4f1ea"/><circle r="2.6" fill="#e8601c"/>', sofa = '<rect x="-17" y="-27" width="34" height="54" rx="7" fill="#8c3040"/><rect x="-8" y="-20" width="23" height="19" rx="4" fill="#b2475a"/><rect x="-8" y="1" width="23" height="19" rx="4" fill="#b2475a"/>',
    twingo = '<rect x="-31" y="-15" width="62" height="30" rx="10" fill="#4f9b57"/><rect x="8" y="-11" width="9" height="22" rx="3" fill="#10181a"/><rect x="-22" y="-11" width="7" height="22" rx="3" fill="#10181a"/>';
  const O = [[.2, 1, cone], [.245, 1, cone], [.45, -1, sofa], [.68, 1, twingo], [.87, -1, cone]];
  $('#props').remove(); for (const [x, s, d] of O) { const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); e.setAttribute('viewBox', '-34 -34 68 68'); e.innerHTML = d; e.style.cssText = `position:absolute;width:clamp(58px,8vw,104px);left:${x * 100}%;top:${50 + s * 25}%;transform:translate(-50%,-50%)`; road.insertBefore(e, car); }
  const T = ['Un conducteur que tu bloques recule, puis te contourne. Laisse-lui la place.', 'Chaque habitant a un prénom, une maison et un travail. Suis-en un avec la touche F.', 'À moto, garde Maj enfoncé en accélérant pour lever la roue avant.', 'La touche J ouvre ta portière. À pied, la touche L engage la conversation.', 'Touche V : vois ce que pensent les conducteurs et le chemin qu’ils ont prévu.', 'Ligne blanche continue : personne ne double. Enfin, presque personne.', 'Sous la pluie, tout le monde freine plus tôt. Toi aussi, tu devrais.', 'Pose un canapé au milieu de la route avec X et regarde la ville s’organiser.', 'Cabosse quelqu’un et il descendra peut-être te dire ce qu’il en pense.'];
  function f(t) {
    const dt = Math.min(.05, (t - last) / 1000); last = t; const k = window.LOADP || 0; p += Math.max(0, k - p) * Math.min(1, dt * (k >= 1 ? 7 : 2.2));
    let want = 1; for (const [x, s] of O) if (p > x - .1 && p < x + .07) want = -s; const v = (want - y) * Math.min(1, dt * 3.4); y += v; a += (v / Math.max(dt, .001) * 9 - a) * Math.min(1, dt * 8);
    const W = road.clientWidth - car.clientWidth; car.style.transform = `translate(${p * W}px, calc(-50% + ${y * road.clientHeight * .25}px)) rotate(${a}deg)`; pct.textContent = Math.round(p * 100);
    if ((tipT -= dt) < 0) { tipT = 5; tip.textContent = T[ti++ % T.length]; }
    if (window.LOADED && p > .985) { document.body.classList.add('ready'); return; } requestAnimationFrame(f);
  }
  requestAnimationFrame(f);
})();
