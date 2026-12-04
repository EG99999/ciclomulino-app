// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Disposizione (deterministica) di alberi, case, animali, ostacoli e incroci lungo il tracciato 3D.
// Funzioni pure: stesso input → stesso risultato (testabili senza Three.js).
export const CH = 120;                    // lunghezza di un "pezzo" di mondo (m)
export const ROAD_HALF = 3.8;             // mezza larghezza della strada (m)
/* marciapiede: i pedoni camminano a PED_LAT dal centro (±0,25 m, il cane va davanti). Verso la strada il bordo dei mezzi più larghi
   arriva a 4,17 m (ciclisti contromano); verso i campi lo scenario comincia da DECOR_IN (5,2 m); il muso delle auto ferme alla linea degli incroci è a 4,97 m. */
export const PED_LAT = ROAD_HALF + 0.65, DECOR_IN = ROAD_HALF + 1.4;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const hsh = n => { n = Math.imul(n ^ (n >>> 15), 2246822519); n = Math.imul(n ^ (n >>> 13), 3266489917); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* quanto è mosso il terreno alla distanza d (patch «mondo», dic 2026): 1 = come lo stile; in pianura e nei paesi quasi piatto, in Prealpi di più.
   Lo imposta il renderer 3D (world3d: dall'ambiente); senza (test, 2D) vale 1. Passa da qui OGNI quota del terreno (mesh, groundH, strade laterali, scenario, persone, mezzi). */
let KF = null;
export function setTerrainK(f) { KF = f || null; }
/** quota del terreno rispetto alla strada a lat metri dal centro (0 vicino alla strada) */
export function terrainH(d, lat, amp, quant = 0) {
  if (KF) amp *= KF(d);
  const a = Math.abs(lat); let h = amp * smooth(6, 45, a) * (0.55 * Math.sin(d * 0.011 + lat * 0.05) + 0.36 * Math.sin(d * 0.027 - lat * 0.08 + 2) + 0.2);
  if (quant) h = Math.round(h / quant) * quant; return h;
}
/** campioni laterali (m) della mesh del terreno per uno stile largo W: ogni 5 m fino a 46 m dalla strada, poi radi (24 con W = 90, il doppio di prima) */
const LATS = new Map();
export function terrainLats(W = 90) {
  let a = LATS.get(W); if (a) return a;
  a = [-W, -W * 0.55, -4.4, 4.4, W * 0.55, W]; for (let l = 6; l <= 46; l += 5) a.push(l, -l);
  if (W >= 105) for (let l = 58; l < W - 6; l += 12) a.push(l, -l);       // stile Realistico (terreno largo 110 m): campi fitti anche lontano, sennò i colori si stemperano
  a = a.filter(v => Math.abs(v) <= W + 1e-9).sort((x, y) => x - y).filter((v, i, s) => !i || v - s[i - 1] > 0.5);
  LATS.set(W, a); return a;
}
/** passo (m) delle righe della mesh del terreno lungo la strada: 6 m con il terreno a gradini (voxel), sennò 4 m */
export const terrainStep = quant => quant ? 6 : 4;
/** quota del terreno COME LA DISEGNA LA MESH: terrainH sui vertici (campioni laterali × righe ogni terrainStep m), dentro ogni
 *  quadrato gli stessi due triangoli di Merger.strip. Tutto ciò che sta per terra (scenario, pedoni, strade laterali e le auto
 *  che ci passano) usa questa, così niente galleggia e niente sprofonda (prima: terrainH esatto contro una mesh rada, fino a 4 m di scarto). */
export function groundH(d, lat, amp, quant = 0, W = 90) {
  const L = terrainLats(W), n = L.length, s = terrainStep(quant), l = clamp(lat, L[0], L[n - 1]);
  let j = 0; while (j < n - 2 && L[j + 1] < l) j++;
  const u = (l - L[j]) / (L[j + 1] - L[j]), i0 = Math.floor(d / s), v = d / s - i0, da = i0 * s, db = da + s, h = (dd, ll) => terrainH(dd, ll, amp, quant);
  const a = h(da, L[j]), b = h(da, L[j + 1]), c = h(db, L[j]), e = h(db, L[j + 1]);
  return u + v <= 1 ? a + u * (b - a) + v * (c - a) : e + (1 - u) * (c - e) + (1 - v) * (b - e);
}
/* ---------- strade fuori dalla carreggiata: incroci, rotonde, immissioni (stesse misure per disegno, auto e scenario) ---------- */
export const SIDE_DY = 0.105;                                 // le strade laterali stanno 10,5 cm sopra il terreno (coprono bordi e mezzeria della strada)
export const XROAD = { half: 4, reach: 45 };                  // strada laterale di un incrocio: ±4 m lungo la strada, fino a 45 m di lato
export const ROUND = { x: -0.95, r: 9.8, arm0: 7.5, half: 4, reach: 45 };   // rotonda: centro (m a destra), raggio della piazza; bracci laterali
/** immissione al km zc: corsia di accelerazione (che dopo la fine, zc + 12, si stringe in 30 m: lì l'auto finisce di immettersi) e curva della strada laterale. La curva è quella delle auto in scene.js (stepAuto, stato 'in'):
 *  Bézier da (zs−4, 40 m) a (zs+10, 5,8 m) con zs = zc − 94. Se cambia lì, va cambiata qui. */
export function mergeGeom(zc) { const zs = zc - 94; return { lane: { d0: zc - 102, d1: zc + 12, l0: ROAD_HALF, l1: 7.7, mid: 5.8, taper: 30 }, P0: [zs - 4, 40], P1: [zs - 4, 5.8], P2: [zs + 10, 5.8], half: 2 }; }
/** punti [d, lat] lungo il centro della strada laterale di un'immissione: dritta dal bordo (reach) fino a 40 m, poi la curva */
export function mergePath(zc, reach = 46) {
  const g = mergeGeom(zc), out = [];
  for (let l = Math.max(reach, 40.5); l > 40.01; l -= Math.max(1, (reach - 40) / 3)) out.push([g.P0[0], l]);
  for (let i = 0; i <= 20; i++) { const t = i / 20, q = 1 - t; out.push([q * q * g.P0[0] + 2 * q * t * g.P1[0] + t * t * g.P2[0], q * q * g.P0[1] + 2 * q * t * g.P1[1] + t * t * g.P2[1]]); }
  return out;
}
/** forme delle strade fuori carreggiata che toccano [a, b): {k:'rect', d0, d1, l0, l1} | {k:'disc', d, l, r} | {k:'path', pts, w}; t = 'x' incrocio, 'r' rotonda, 'm' immissione.
 *  opts: { XING, TRACK, features, on(d) → false dove incroci e rotonde non ci sono (montagna), W } */
export function sideRoads(a, b, { XING, TRACK, features = [], on = () => true, W = 90, xOffset = 360 }) {
  const out = [], R = Math.min(XROAD.reach, W);
  for (let dc = Math.ceil((a - XROAD.half - xOffset) / XING) * XING + xOffset; dc < b + XROAD.half; dc += XING) if (on(dc)) out.push({ k: 'rect', t: 'x', d0: dc - XROAD.half, d1: dc + XROAD.half, l0: -R, l1: R });
  for (const f of features) {
    for (let zc = f.zc + Math.ceil((a - 130 - f.zc) / TRACK) * TRACK; zc < b + 130; zc += TRACK) {
      if (!on(zc)) continue;
      if (f.type === 'round') { out.push({ k: 'disc', t: 'r', d: zc, l: ROUND.x, r: ROUND.r }); const r2 = Math.min(ROUND.reach, W); out.push({ k: 'rect', t: 'r', d0: zc - ROUND.half, d1: zc + ROUND.half, l0: ROUND.arm0, l1: r2 }, { k: 'rect', t: 'r', d0: zc - ROUND.half, d1: zc + ROUND.half, l0: -r2, l1: -ROUND.arm0 }); }
      else { const g = mergeGeom(zc); out.push({ k: 'rect', t: 'm', d0: g.lane.d0, d1: g.lane.d1 + g.lane.taper, l0: g.lane.l0, l1: g.lane.l1 }, { k: 'path', t: 'm', pts: mergePath(zc, Math.min(46, W)), w: g.half }); }
    }
  }
  return out;
}
/** true se un cerchio di raggio r centrato in (d, lat) tocca una delle strade */
export function onSideRoad(shapes, d, lat, r = 0) {
  for (const s of shapes) {
    if (s.k === 'rect') { if (d > s.d0 - r && d < s.d1 + r && lat > s.l0 - r && lat < s.l1 + r) return true; }
    else if (s.k === 'disc') { if (Math.hypot(d - s.d, lat - s.l) < s.r + r) return true; }
    else for (let i = 0; i < s.pts.length - 1; i++) {
      const [d0, l0] = s.pts[i], [d1, l1] = s.pts[i + 1], vx = d1 - d0, vy = l1 - l0, L2 = vx * vx + vy * vy || 1, t = clamp(((d - d0) * vx + (lat - l0) * vy) / L2, 0, 1);
      if (Math.hypot(d - d0 - vx * t, lat - l0 - vy * t) < s.w + r) return true;
    }
  }
  return false;
}
/** cosa mettere in un ambiente (country | hills | mountains | city) dato un numero casuale r in [0,1) */
export function decorType(env, r) {
  if (env === 'country') return r < .32 ? 'tree' : r < .42 ? 'house' : r < .52 ? 'cow' : r < .6 ? 'sheep' : r < .66 ? 'hay' : r < .8 ? 'bush' : r < .92 ? 'flower' : 'fence';
  if (env === 'hills') return r < .34 ? 'cyp' : r < .42 ? 'house' : r < .56 ? 'vine' : r < .64 ? 'sheep' : r < .78 ? 'bush' : r < .88 ? 'tree' : 'flower';
  if (env === 'mountains') return r < .4 ? 'pine' : r < .62 ? 'rock' : r < .72 ? 'goat' : r < .88 ? 'bush' : 'pine';
  return r < .5 ? 'bld' : r < .75 ? 'lamp' : r < .9 ? 'banner' : 'bld';
}
/** raggio (m) che ogni elemento occupa attorno al suo centro, ruotato come capita */
export const DECOR_R = { bld: 6.6, house: 5.2, vine: 4.4, fence: 3.2, tree: 2.7, pine: 2.7, rock: 2.4, hay: 1.9, bush: 1.7, cow: 1.8, sheep: 1.2, goat: 1.2, cyp: 1.3, flower: 1.8, lamp: 1.2, banner: 1.2 };
/** elenco degli elementi di scenario del pezzo c. opts: { envOf(d), path, amp, quant, lim, density, W, roads } (roads = sideRoads(...): lì niente scenario).
 *  Facoltativi (stile Realistico): R = ingombri al posto di DECOR_R, inner(env) = da dove comincia lo scenario (m dal centro), pick(env, r) = tipo, salt = altra serie casuale */
export function chunkDecor(c, opts) {
  const { envOf, path, amp, quant = 0, lim = 40, density = 7, W = 90, roads = null, R = DECOR_R, inner = null, pick = decorType, salt = 0 } = opts, out = [], d0 = c * CH;
  for (let j = 0; j * density < CH; j++) {
    const seed = c * 1009 + j * 31 + salt * 7919, d = d0 + j * density + hsh(seed + 1) * density * 0.9;
    for (let side = -1; side <= 1; side += 2) {
      if (hsh(seed + (side > 0 ? 7 : 3)) < 0.28) continue;                 // non ovunque: lascia respirare il paesaggio
      const env = envOf(d), type = pick(env, hsh(seed + 17 + side * 5)), r = R[type] || 2, base = (inner ? inner(env) : DECOR_IN) + r, lat = side * (base + hsh(seed + 11 + side) * Math.max(6, lim - base));      // mai un edificio o una casa sulla strada: la distanza minima dipende da quanto è grande
      if (!type) continue;
      if (roads && onSideRoad(roads, d, lat, r)) continue;     // né sulle strade laterali di incroci, rotonde e immissioni
      const f = path.frame(d, lat), y = f.y + groundH(d, lat, amp, quant, W);
      out.push({ type, env, x: f.x, y, z: f.z, yaw: f.yaw, k: seed + (side > 0 ? 1 : 0), d, lat });
    }
  }
  return out;
}
/** ostacoli (buche/lavori) e incroci nel pezzo c. hazards = array {z, lane, w, type, k} con z modulo TRACK */
export function chunkHazards(c, hazards, TRACK) {
  const a = c * CH, b = a + CH, out = [];
  for (const h of hazards) { const j0 = Math.ceil((a - h.z) / TRACK), d = h.z + j0 * TRACK; if (d >= a && d < b) out.push({ ...h, d }); }
  return out;
}
export function chunkCrossings(c, XING, offset = 360) {
  const a = c * CH, b = a + CH, out = []; for (let d = Math.ceil((a - offset) / XING) * XING + offset; d < b; d += XING) if (d >= a) out.push(d); return out;
}
