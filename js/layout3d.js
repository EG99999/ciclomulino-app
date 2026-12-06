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
/* Mattoncini (v32, scelte di Elia del 6 dic 2026): gradoni veri. Fuori dalla fascia a bordo strada (TERRACE_BAND m dal centro) ogni riquadro della mesh
   è una piastra piana alla quota di terrainH nel suo centro (già arrotondata al mattoncino, 1,2 m, rispetto alla strada), coi muretti verticali fra un
   riquadro e l'altro. TER = null negli altri stili (Voxel compreso); sennò TER(i, l0, l1) → true se il riquadro (riga i, fra i campioni l0 e l1) tocca
   una strada laterale: lì il terreno resta inclinato com'era (la strada laterale ci è posata sopra) */
let TER = null;
export function setTerrace(f) { TER = f || null; }
export const TERRACE_BAND = 11;
/** quota (m, rispetto alla strada) della piastra a gradoni nella riga i (una ogni terrainStep m) fra i campioni laterali j e j+1; null = riquadro inclinato */
export function cellH(i, j, amp, quant, W = 90) {
  if (!TER || !quant) return null;
  const L = terrainLats(W), l0 = L[j], l1 = L[j + 1]; if (l1 == null || Math.max(Math.abs(l0), Math.abs(l1)) <= TERRACE_BAND + 1e-9 || TER(i, l0, l1)) return null;
  return terrainH((i + 0.5) * terrainStep(quant), (l0 + l1) / 2, amp, quant);
}
/** Mattoncini, gradoni: mezza pianta (lungo la strada, di lato) degli elementi di scenario larghi. Gli alberi poggiano sul tronco */
export const DECOR_FOOT = { vine: [3.1, 3.2], fence: [0.3, 3.1], hay: [1.3, 1.3], rock: [1.7, 1.5], cow: [1.2, 0.6], sheep: [0.8, 0.5], goat: [0.8, 0.5], bush: [1.1, 1.1], flower: [0.9, 0.9] };
/** true se coi gradoni la pianta (±rd, ±rl) sta a cavallo di uno scalino: lì un filare o una mucca resterebbero sospesi a metà */
export function onStep(d, lat, rd, rl, amp, quant, W = 90) {
  if (!TER || !quant) return false;
  let lo = Infinity, hi = -Infinity;
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const h = groundH(d + a * rd, lat + b * rl, amp, quant, W); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  return hi - lo > 0.6;
}
/** quota (assoluta) d'appoggio di un edificio largo ±rd m lungo la strada e ±rl di lato. Coi gradoni il gradone più basso sotto la sua pianta:
 *  mai sospeso sopra un salto, dietro entra nel gradone più alto come una casa addossata al pendio. Negli altri stili il terreno al centro, come prima */
export function footY(path, d, lat, rd, rl, amp, quant, W = 90) {
  let y = path.frame(d, lat).y + groundH(d, lat, amp, quant, W); if (!TER || !quant) return y;
  const nd = Math.max(1, Math.ceil(rd / 2.5)), nl = Math.max(1, Math.ceil(rl / 2.5));        // campioni ogni ≤ 2,5 m: i gradoni sono larghi almeno 5 m, nessuno sfugge
  for (let a = -nd; a <= nd; a++) for (let b = -nl; b <= nl; b++) { const dd = d + 0.95 * rd * a / nd, ll = lat + 0.95 * rl * b / nl; y = Math.min(y, path.frame(dd, 0).y + groundH(dd, ll, amp, quant, W)); }      // anche la strada sale: quote assolute
  return y;
}
/** quota del terreno COME LA DISEGNA LA MESH: terrainH sui vertici (campioni laterali × righe ogni terrainStep m), dentro ogni
 *  quadrato gli stessi due triangoli di Merger.strip. Tutto ciò che sta per terra (scenario, pedoni, strade laterali e le auto
 *  che ci passano) usa questa, così niente galleggia e niente sprofonda (prima: terrainH esatto contro una mesh rada, fino a 4 m di scarto). */
export function groundH(d, lat, amp, quant = 0, W = 90) {
  const L = terrainLats(W), n = L.length, s = terrainStep(quant), l = clamp(lat, L[0], L[n - 1]);
  let j = 0; while (j < n - 2 && L[j + 1] < l) j++;
  const u = (l - L[j]) / (L[j + 1] - L[j]), i0 = Math.floor(d / s), v = d / s - i0, da = i0 * s, db = da + s, h = (dd, ll) => terrainH(dd, ll, amp, quant);
  const t = cellH(i0, j, amp, quant, W); if (t != null) return t;                 // Mattoncini: piastra piana del gradone
  const a = h(da, L[j]), b = h(da, L[j + 1]), c = h(db, L[j]), e = h(db, L[j + 1]);
  return u + v <= 1 ? a + u * (b - a) + v * (c - a) : e + (1 - u) * (c - e) + (1 - v) * (b - e);
}
/* ---------- strade fuori dalla carreggiata: incroci, rotonde, immissioni (stesse misure per disegno, auto e scenario) ---------- */
export const SIDE_DY = 0.105;                                 // le strade laterali stanno 10,5 cm sopra il terreno (coprono bordi e mezzeria della strada)
export const XROAD = { half: 4, reach: 45 };                  // strada laterale di un incrocio: ±4 m lungo la strada, fino a 45 m di lato
export const ROUND = { x: -0.95, r: 9.8, arm0: 7.5, half: 4, reach: 45 };   // rotonda: centro (m a destra), raggio della piazza; bracci laterali
/** allargamento dell'asfalto attorno alle rotonde, sul lato contromano (5 dic 2026, scelta di Elia): chi arriva contromano gira attorno all'isola
 *  (scene.js isleX) e i mezzi lunghi col muso girato escono dalla strada fino a ~5,6 m dalla mezzeria; poi tornano nella loro riga piano, fino a
 *  ~45 m dopo il centro. pts: [u = metri dal centro della rotonda lungo la strada, metri di asfalto in più oltre ROAD_HALF], a tratti dritti.
 *  Misurato sugli angoli dei mezzi disegnati (test/mezzi.test.js): se cambia il traffico attorno alle rotonde, il test lo dice. */
export const FLARE = { side: -1, pts: [[-50, 0], [-18, 2], [16, 2], [32, 0]] };
export function flareW(u) {
  const p = FLARE.pts; if (u <= p[0][0] || u >= p[p.length - 1][0]) return 0;
  let i = 0; while (u > p[i + 1][0]) i++;
  const [a, ea] = p[i], [b, eb] = p[i + 1]; return ea + (eb - ea) * (u - a) / (b - a);
}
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
/** forme delle strade fuori carreggiata che toccano [a, b): {k:'rect', d0, d1, l0, l1} | {k:'disc', d, l, r} | {k:'flare', d, side} (FLARE) | {k:'path', pts, w}; t = 'x' incrocio, 'r' rotonda, 'm' immissione.
 *  opts: { XING, TRACK, features, on(d) → false dove incroci e rotonde non ci sono (montagna), W } */
export function sideRoads(a, b, { XING, TRACK, features = [], on = () => true, W = 90, xOffset = 360 }) {
  const out = [], R = Math.min(XROAD.reach, W);
  for (let dc = Math.ceil((a - XROAD.half - xOffset) / XING) * XING + xOffset; dc < b + XROAD.half; dc += XING) if (on(dc)) out.push({ k: 'rect', t: 'x', d0: dc - XROAD.half, d1: dc + XROAD.half, l0: -R, l1: R });
  for (const f of features) {
    for (let zc = f.zc + Math.ceil((a - 130 - f.zc) / TRACK) * TRACK; zc < b + 130; zc += TRACK) {
      if (!on(zc)) continue;
      if (f.type === 'round') { out.push({ k: 'disc', t: 'r', d: zc, l: ROUND.x, r: ROUND.r }, { k: 'flare', t: 'r', d: zc, side: FLARE.side }); const r2 = Math.min(ROUND.reach, W); out.push({ k: 'rect', t: 'r', d0: zc - ROUND.half, d1: zc + ROUND.half, l0: ROUND.arm0, l1: r2 }, { k: 'rect', t: 'r', d0: zc - ROUND.half, d1: zc + ROUND.half, l0: -r2, l1: -ROUND.arm0 }); }
      else { const g = mergeGeom(zc); out.push({ k: 'rect', t: 'm', d0: g.lane.d0, d1: g.lane.d1 + g.lane.taper, l0: g.lane.l0, l1: g.lane.l1 }, { k: 'path', t: 'm', pts: mergePath(zc, Math.min(46, W)), w: g.half }); }
    }
  }
  return out;
}
/** true se un cerchio di raggio r centrato in (d, lat) tocca una delle strade. rFlare: distanza da tenere dall'allargamento delle rotonde (FLARE), che è
 *  strada principale più larga: case e lampioni stanno alla loro riga anche lì (0,25-0,3 m bastano); null = non conta (marciapiede e fossi: l'asfalto ci passa sopra) */
export function onSideRoad(shapes, d, lat, r = 0, rFlare = r) {
  for (const s of shapes) {
    if (s.k === 'flare') {
      if (rFlare == null) continue;
      const u = d - s.d, p = FLARE.pts; if (u <= p[0][0] - rFlare || u >= p[p.length - 1][0] + rFlare) continue;
      let e = Math.max(flareW(u - rFlare), flareW(u), flareW(u + rFlare)); for (const [pu, pe] of p) if (pu > u - rFlare && pu < u + rFlare) e = Math.max(e, pe);
      const l = s.side * lat; if (e > 0 && l > ROAD_HALF - rFlare && l < ROAD_HALF + e + rFlare) return true;
      continue;
    }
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
  return null;                                     // in paese non si sparge niente a caso: case, chiesa e lampioni li mette townDecor
}
/** raggio (m) che ogni elemento occupa attorno al suo centro, ruotato come capita (casa e chiesa: townDecor controlla la loro pianta vera) */
export const DECOR_R = { house: 5.2, vine: 4.4, fence: 3.2, tree: 2.7, pine: 2.7, rock: 2.4, hay: 1.9, bush: 1.7, cow: 1.8, sheep: 1.2, goat: 1.2, cyp: 1.3, flower: 1.8, lamp: 1.2, casa: 7.2, chiesa: 16 };
/* ---------- paesi lombardi (patch «mondo», strato 3, scelte di Elia): case basse in fila coi coppi, ogni tanto un palazzo di 4-6 piani
   col portico, una chiesa col campanile e il sagrato, lampioni sul marciapiede. Niente grattacieli.
   Le case stanno su una griglia di posti da 11 m (distanza assoluta: ogni posto lo costruisce il pezzo che contiene il suo centro);
   larghe al più 9,2 m (0,84 del posto), così all'interno delle curve più strette (raggio 125 m) non si sovrappongono.
   La facciata sta a 6,6 m dal centro: fuori dai pedoni (fino a 5,2 m) e dai pali degli incroci (5,2 m). I lampioni a 6,1 m: la lanterna, che sporge
   verso la strada, resta fuori dalla fascia dei pedoni (4,2-4,7 m). */
export const TOWN = { facade: 6.6, slot: 11, lampLat: 6.1, lampEvery: 33, gap: 0.07, churchFront: 7, churchHalf: 15 };
/** misure della casa k: w lungo la strada, dp in profondità, fl piani, pal = palazzo col portico */
export function casaDims(k) {
  const pal = hsh(k + 41) < 0.11, fl = pal ? 4 + Math.floor(hsh(k + 43) * 3) : 2 + (hsh(k + 45) < 0.45 ? 1 : 0);
  return { w: 8 + hsh(k + 47) * 1.2, dp: pal ? 11 : 8 + hsh(k + 49) * 2.5, fl, pal, h: fl * 3.1 + 0.5 };
}
/** misure della chiesa (lungo la strada: navata ±6,5 m, campanile fino a +11 m; in profondità 22 m dietro il sagrato) */
export const CHURCH = { w: 13, dp: 22, h: 13, tower: 4.2, towerH: 30, towerA: 9 };
/** chiesa del paese t (townOf): distanza e lato; null se lì c'è una strada laterale (allora quel paese non ha la chiesa: meglio che una chiesa sulla strada) */
const CHURCH_OFF = [0, 30, -30, 60, -60, 90, -90, 120, -120, 160, -160];
export function churchOf(t, envOf, roadsAt) {
  if (!t) return null;
  for (const side of [t.side, -t.side]) for (const off of CHURCH_OFF) {                 // un'immissione lunga (fino a ~150 m) o un incrocio: più in là, poi dall'altra parte
    const d = t.church + off, lat = side * (TOWN.facade + TOWN.churchFront + CHURCH.dp / 2), roads = roadsAt ? roadsAt(d - 40, d + 40) : null;
    if (envOf(d - CHURCH.w) !== 'city' || envOf(d + CHURCH.towerA + 3) !== 'city') continue;
    if (roads && footOnRoad(roads, d - 7, d + 12, side * (TOWN.facade + (TOWN.churchFront + CHURCH.dp) / 2), TOWN.churchFront + CHURCH.dp)) continue;      // chiesa e sagrato
    return { d, side, lat };
  }
  return null;
}
/** sagrato: piazza lastricata davanti alla chiesa, da una casa all'altra (le case vicine sono larghe almeno 8 m: ±4 m dal centro dello slot è sotto i loro muri) */
export function sagratoOf(ch) {
  const S = TOWN.slot, sPrev = Math.floor((ch.d - TOWN.churchHalf) / S - 0.5), sNext = Math.ceil((ch.d + TOWN.churchHalf + 4) / S - 0.5);
  return [(sPrev + 0.5) * S + 4, (sNext + 0.5) * S - 4];
}
/** true se il rettangolo [a0, a1] lungo la strada × profondità dp (centrato su lat, sagrato compreso) tocca una strada laterale: griglia di punti più fitta delle strade */
function footOnRoad(roads, a0, a1, lat, dp) {
  const s = Math.sign(lat) || 1, b0 = Math.abs(lat) - dp / 2, na = Math.max(2, Math.ceil((a1 - a0) / 3)), nb = Math.max(2, Math.ceil(dp / 3));
  for (let i = 0; i <= na; i++) for (let j = 0; j <= nb; j++) if (onSideRoad(roads, a0 + (a1 - a0) * i / na, s * (b0 + dp * j / nb), 1.6, 0.3)) return true;
  return false;
}
/* ---------- cartelli col nome del paese (scelte di Elia: in tutti gli stili; con PAESE bloccato a mano niente cartelli) ----------
   Bianchi col bordo nero; quello di fine paese ha la barra rossa. A destra, rivolti a chi arriva: palo a 5,55 m (prima del fosso, 5,7 m),
   pannello largo 1,5 m (da 4,8 a 6,3 m: fuori dai pedoni, 4,2-4,7 m) alto 0,75 m, da 1,55 m in su. */
export const SIGN = { lat: 5.55, w: 1.5, h: 0.75, y: 1.55, before: 6, after: 4 };
/** cartelli fra a e b: [{ d, kind: 'in' | 'out', name }]. Si cercano su una griglia assoluta (ogni 2 m), così i pezzi vicini trovano gli stessi;
 *  ogni cartello lo costruisce il pezzo che contiene d. Fra due paesi attaccati: fine del primo e inizio del secondo, 3 m prima e 3 m dopo. */
export function townSigns(a, b, { envOf, townOf, roadsAt = null }) {
  const STEP = 2, M = 40, out = [], key = d => { if (d < 0 || envOf(d) !== 'city') return null; const t = townOf(d); return t && t.name ? t.name : null; };
  const place = (d0, kind, name, dir) => {                              // su una strada laterale: più in là (fuori dal paese), 4 m alla volta
    for (let i = 0; i < 6; i++) { const d = d0 + dir * i * 4; if (d < 0) return; if (!roadsAt || !onSideRoad(roadsAt(d - 12, d + 12), d, SIGN.lat, SIGN.w / 2 + 0.6)) { if (d >= a && d < b) out.push({ d, kind, name }); return; } }
  };
  let d = Math.floor(Math.max(0, a - M) / STEP) * STEP, prev = key(d);
  for (d += STEP; d < b + M; d += STEP) {
    const k = key(d); if (k === prev) continue;
    const edge = d - STEP / 2, both = !!(prev && k);
    if (prev) place(edge + (both ? -3 : SIGN.after), 'out', prev, 1);
    if (k) place(edge + (both ? 3 : -SIGN.before), 'in', k, -1);
    prev = k;
  }
  return out;
}
/** case, chiesa e lampioni del paese nel pezzo c. opts: { envOf, townOf, path, amp, quant, W, roadsAt(a, b) → sideRoads } */
export function townDecor(c, { envOf, townOf, path, amp, quant = 0, W = 90, roadsAt = null }) {
  const out = [], d0 = c * CH, d1 = d0 + CH, S = TOWN.slot, roads = roadsAt ? roadsAt(d0 - 20, d1 + 20) : null;
  const put = (type, d, lat, k, side) => { const f = path.frame(d, lat), [rd, rl] = type === 'casa' ? [casaDims(k).w / 2, casaDims(k).dp / 2] : type === 'chiesa' ? [9, CHURCH.dp / 2] : [0, 0]; out.push({ type, env: 'city', x: f.x, y: footY(path, d, lat, rd, rl, amp, quant, W), z: f.z, yaw: f.yaw, k, d, lat, side }); };      // case e chiesa: sui gradoni appoggiate al più basso (footY)
  const churches = new Map(), chOf = d => { const t = townOf(d); if (!t) return null; const key = t.i + ':' + t.start; if (!churches.has(key)) churches.set(key, churchOf(t, envOf, roadsAt)); return churches.get(key); };
  for (let s = Math.floor(d0 / S); (s + 0.5) * S < d1 + S; s++) {
    const dS = (s + 0.5) * S; if (dS < d0 || dS >= d1) continue;
    if (envOf(dS - S / 2 + 0.5) !== 'city' || envOf(dS + S / 2 - 0.5) !== 'city') continue;
    const ch = chOf(dS);
    for (const side of [-1, 1]) {
      const k = s * 2 + (side > 0 ? 1 : 0) + 90001; if (hsh(k + 7) < TOWN.gap) continue;                         // ogni tanto un cortile o un vicolo
      if (ch && ch.side === side && dS > ch.d - TOWN.churchHalf && dS < ch.d + TOWN.churchHalf + 4) continue;   // lì c'è la chiesa col sagrato
      const { w, dp } = casaDims(k), lat = side * (TOWN.facade + dp / 2);
      if (roads && footOnRoad(roads, dS - w / 2, dS + w / 2, lat, dp)) continue;
      put('casa', dS, lat, k, side);
    }
  }
  for (const [, ch] of churches) if (ch && ch.d >= d0 && ch.d < d1) put('chiesa', ch.d, ch.lat, Math.round(ch.d) + 7, ch.side);
  for (let n = Math.floor(d0 / TOWN.lampEvery); (n + 0.5) * TOWN.lampEvery < d1 + TOWN.lampEvery; n++) {
    const d = (n + 0.5) * TOWN.lampEvery, side = n % 2 ? 1 : -1, lat = side * TOWN.lampLat; if (d < d0 || d >= d1 || envOf(d) !== 'city') continue;
    if (roads && onSideRoad(roads, d, lat, 6, 0.25)) continue;                            // né sugli incroci né accanto al palo del semaforo (9 m prima)
    put('lamp', d, lat, n, side);
  }
  return out;
}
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
      if (DECOR_FOOT[type] && onStep(d, lat, ...DECOR_FOOT[type], amp, quant, W)) continue;      // Mattoncini: niente filari, recinti o animali a cavallo di un gradone
      const f = path.frame(d, lat), y = type === 'house' ? footY(path, d, lat, r * 0.75, r * 0.75, amp, quant, W) : f.y + groundH(d, lat, amp, quant, W);      // la cascina: sui gradoni mai sospesa (footY)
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
