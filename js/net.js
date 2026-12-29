// Téléchargement robuste : tout part en parallèle, une connexion qui cale est coupée puis relancée.
const STALL = 7000, TRIES = 9, PAR = 6, TOTAL = 24e6, raw = window.fetch.bind(window), cache = new Map(), queue = [];
let busy = 0; export const net = { bytes: 0, total: TOTAL, retries: 0, on: null, fail: null };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function once(url, big) {
  const ac = new AbortController(); let got = 0, tm; const arm = () => { clearTimeout(tm); tm = setTimeout(() => ac.abort(), STALL); }; arm();
  try {
    const r = await raw(url, { signal: ac.signal }); if (!r.ok) throw new Error(r.status + ' ' + url);
    const rd = r.body.getReader(), parts = []; for (;;) { const { done, value } = await rd.read(); if (done) break; arm(); parts.push(value); got += value.length; if (big) net.bytes += value.length, net.on?.(); }
    return new Blob(parts, { type: r.headers.get('content-type') || '' });
  } catch (e) { if (big) net.bytes -= got; throw e; } finally { clearTimeout(tm); }
}
async function robust(url, big) {
  for (let i = 0; ; i++) try { return await once(url, big); } catch (e) { if (i + 1 >= TRIES) { net.fail?.(url); throw e; } net.retries++; net.on?.(); await wait(Math.min(4000, 300 * 2 ** i)); }
}
const pump = () => { while (busy < PAR && queue.length) { const j = queue.shift(); busy++; robust(j.url, j.big).then(j.ok, j.ko).finally(() => { busy--; pump(); }); } };
export function get(url, big = false) { let p = cache.get(url); if (!p) { p = new Promise((ok, ko) => queue.push({ url, big, ok, ko })); p.catch(() => cache.delete(url)); cache.set(url, p); pump(); } return p; }
export const prefetch = list => { for (const u of list) get(u, true).catch(() => {}); };
// les chargeurs de three.js passent par fetch : on leur sert les fichiers du jeu par ce chemin
window.fetch = async (q, o) => { const u = typeof q === 'string' ? q : q.url, i = u.search(/(models|assets)\/[\w\/.-]+$/); if (i < 0 || (i > 0 && !u.startsWith(location.origin))) return raw(q, o); const k = u.slice(i), b = await get(k); cache.delete(k); return new Response(b, { status: 200 }); };
const CARS = ['peugeot-206', 'peugeot-306', 'renault-twingo', 'renault-megane', 'renault-scenic', 'citroen-xsara', 'fiat-uno', 'kia-soul', 'toyota-corolla', 'vw-transporter', 'mercedes-sprinter'];
prefetch(['assets/hdri/noon.hdr', ...CARS.flatMap(c => ['models/cars/' + c + '.glb', 'models/cars/' + c + '.lod.glb']), 'models/cars/player.glb', ...['casual-man', 'woman-casual', 'beach-character', 'worker', 'punk'].map(p => 'models/people/' + p + '.glb')]);
