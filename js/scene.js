// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Mondo pixel: strada pseudo-3D con pendenze e curve, 4 ambienti che cambiano da soli,
// traffico, pedoni, animali, uccelli, incroci, ciclista con inclinazione e gesti, visuale in prima persona.
import { gradeOf } from './plan.js';
import { speedFor } from './physics.js';
import { stepTraffic, riderStep, SIZE as TSIZE, HOME, BODY } from './traffic.js';
import { townSigns, townDecor, casaDims, sideRoads, sagratoOf, TOWN, CHURCH, SIGN, FLARE, flareW } from './layout3d.js';

export const V = {
  theme: 'auto',      // 'auto' | country | hills | mountains | city
  cam: 'third',       // 'third' | 'first'
  dist: 0, curve: 0, lean: 0, leanRad: 0, Hc: 74, reduced: false, phase: 0, running: false, stand: false,
  view: 'prof', prog: 0, time: 0, speed: 0, vSolo: 0, slope: 0, cad: 0, power: 0, hard: false,
  env: 'country', gesture: null, bubble: null,
  // lat: posizione laterale (x = lat·0,7·3,8 m a destra della mezzeria). Dal 4 dic 2026 il ciclista sta a circa 1 m dal bordo (2,8 m: lat 1,05)
  // hop: salto in metri (vero, 20 cm); jump: lo stesso in pixel per il disegno 2D. capV: frenata virtuale (m/s, Infinity = libero); draft: scia (0…0,3)
  lat: 1.05, latT: 1.05, latV: 0, rest: 1.05, inv: 0, auto: true, jump: 0, hop: 0, jumpT: -1, shake: 0, hitT: 0, events: [], bike: 0, capV: Infinity, draft: 0,
  kit: { jersey: '#ff7a1a', jersey2: '#ffd070', pattern: 'zip', shorts: '#1a1a28', helmet: '#f4f1ff', skin: '#f0b890', emblem: '', emblemColor: '#ffffff', text: '', img: null },
  bikeC: null, traffic: true, hazards: true, gestures: true, clearAt: null, _ld: null
};
export let SCALE = 3;                      // risoluzione interna 960x540: bordi morbidi, niente pixel grossi
let ZM = 1;                                  // zoom: 1ª persona più vicina alla strada
export const ENV_ORDER = ['country', 'hills', 'mountains', 'city'];
export const ENV_NAME = { country: 'PIANURA', hills: 'FRANCIACORTA', mountains: 'PREALPI', city: 'PAESE' };      // nomi lombardi (patch «mondo», scelta di Elia)
export const ENV_LEN = 900;                  // metri per ambiente (poi cambia in automatico)
const TRACK = 3600, XING = 720;              // il mondo si ripete ogni 3600 m; un incrocio ogni 720 m
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let steps = [], TOTAL = 1, el = new Float32Array(2), elMin = 0, elMax = 1;
const typeCol = { warmup: '#ffcc33', interval: '#ff5a5f', recovery: '#4be37a', cooldown: '#4bc4ff', rest: '#9a93c9' };
export const typeLbl = { warmup: 'RISCALD.', interval: 'WORK', recovery: 'RECUPERO', cooldown: 'DEFATICA', rest: 'PAUSA' };
const $ = id => document.getElementById(id);

export function setProfile(plan, ftp, speedFor) {
  steps = plan.steps; TOTAL = Math.max(1, Math.round(plan.total));
  el = new Float32Array(TOTAL + 1);
  for (let i = 1; i <= TOTAL; i++) {
    const s = steps.find(x => i - 1 >= x.start && i - 1 < x.start + x.dEst) || steps[steps.length - 1];
    el[i] = el[i - 1] + s.slope / 100 * speedFor(s.mid, s.slope);
  }
  elMin = Math.min(...el); elMax = Math.max(...el);
  V.prog = 0; wkReset();                      // seduta nuova: strada e ambienti del workout si riprevedono da capo (patch «mondo»)
}

/* ---------- utilità ---------- */
const hsh = n => { n = Math.imul(n ^ (n >>> 15), 2246822519); n = Math.imul(n ^ (n >>> 13), 3266489917); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
const hexc = {};
const hex = h => hexc[h] || (hexc[h] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
const mixc = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
let cv, c, sv, sc, rc, rctx;
const Q = v => Math.round(v * SCALE) / SCALE;
const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Q(x), Q(y), Math.max(1 / SCALE, Q(w)), Math.max(1 / SCALE, Q(h))); };
/** qualità grafica: 1 = veloce, 2 = media, 3 = alta (risoluzione interna 320x180 × q) */
export function setQuality(q) { const n = clamp(Math.round(q), 1, 3); if (n === SCALE) return; SCALE = n; if (cv) { cv.width = 320 * SCALE; cv.height = 180 * SCALE; } }
export function initCanvas() {
  cv = $('scene'); cv.width = 320 * SCALE; cv.height = 180 * SCALE; c = cv.getContext('2d'); sv = $('side'); sc = sv.getContext('2d');
  rc = document.createElement('canvas'); rc.width = 56; rc.height = 72; rctx = rc.getContext('2d');
}

/* ---------- bici da corsa (colori ispirati alle livree; nessun logo) ---------- */
export const BIKES = [
  { id: 'propel', name: 'Giant Propel Advanced', frame: '#1b1b21', accent: '#e8433a', deep: 1 },
  { id: 'tarmac', name: 'Specialized Tarmac SL8', frame: '#d6232a', accent: '#111111', deep: 0 },
  { id: 'madone', name: 'Trek Madone SLR', frame: '#17171c', accent: '#e63c2f', deep: 1 },
  { id: 'dogma', name: 'Pinarello Dogma F', frame: '#1f4bd8', accent: '#e8e8f0', deep: 1 },
  { id: 'supersix', name: 'Cannondale SuperSix EVO', frame: '#12a5a5', accent: '#111111', deep: 0 },
  { id: 'tcr', name: 'Giant TCR Advanced', frame: '#15151a', accent: '#3ec46d', deep: 0 },
  { id: 'v4rs', name: 'Colnago V4Rs', frame: '#c8102e', accent: '#f4f1ff', deep: 1 },
  { id: 'aeroad', name: 'Canyon Aeroad', frame: '#ececf2', accent: '#16161c', deep: 1 },
  { id: 'teammachine', name: 'BMC Teammachine', frame: '#b8322a', accent: '#16161c', deep: 0 },
  { id: 'oltre', name: 'Bianchi Oltre', frame: '#3cc9c1', accent: '#ffffff', deep: 1 },
  { id: 's5', name: 'Cervélo S5', frame: '#0e0e12', accent: '#e8b83a', deep: 1 },
  { id: 'addict', name: 'Scott Addict RC', frame: '#e8e8ee', accent: '#f0c400', deep: 0 },
  { id: 'filante', name: 'Wilier Filante', frame: '#e8791c', accent: '#1a1a20', deep: 1 },
  { id: 'venge', name: 'Specialized Venge', frame: '#1c1c22', accent: '#e63c2f', deep: 1 },
  { id: 'emonda', name: 'Trek Émonda', frame: '#e8e8ee', accent: '#d6232a', deep: 0 },
  { id: 'ultimate', name: 'Canyon Ultimate', frame: '#2a3a8a', accent: '#f4f1ff', deep: 0 },
  { id: 'r5', name: 'Cervélo R5', frame: '#c8102e', accent: '#16161c', deep: 0 },
  { id: 'foil', name: 'Scott Foil', frame: '#16161c', accent: '#f0c400', deep: 1 },
  { id: 'prince', name: 'Pinarello Prince', frame: '#d8b04a', accent: '#16161c', deep: 0 }
];
export const curBike = () => { const b = BIKES[V.bike] || BIKES[0]; return V.bikeC ? { ...b, ...V.bikeC } : b; };
export function setBike(id) { const i = BIKES.findIndex(b => b.id === id); V.bike = i >= 0 ? i : 0; return BIKES[V.bike]; }

/* ---------- palette degli ambienti ---------- */
const TH = {
  country:   { sky0: '#4fb6ee', sky1: '#cdeeff', sun: '#fff3a0', cloud: '#ffffff', far: '#6aa7a0', far2: '#4f8f8a', g1: '#3fae3a', g2: '#36a032', road1: '#585864', road2: '#50505c', edge1: '#e8e8e8', edge2: '#d93a3a', obj: 'tree' },
  hills:     { sky0: '#f2a65a', sky1: '#fde9b0', sun: '#fff7d0', cloud: '#fff1d6', far: '#d29a62', far2: '#b87d4c', g1: '#a3b84f', g2: '#94aa44', road1: '#6a6258', road2: '#625a50', edge1: '#e8e0d0', edge2: '#b0643c', obj: 'cyp' },
  mountains: { sky0: '#6f98e0', sky1: '#d4e4ff', sun: '#ffffff', cloud: '#f0f5ff', far: '#8c93a8', far2: '#6e7690', g1: '#5d8a5a', g2: '#527d52', road1: '#5a5f6b', road2: '#525763', edge1: '#f0f0f0', edge2: '#c8c8d0', obj: 'pine' },
  // paese lombardo di giorno (strato 3, scelta di Elia «anche il 2D»): cielo come in pianura, orti dietro le case, cordoli di pietra; far/far2 = muri e coppi lontani nella foschia
  city:      { sky0: '#4fb6ee', sky1: '#cdeeff', sun: '#fff3a0', cloud: '#ffffff', far: '#d2c2a6', far2: '#b98a70', g1: '#5fa043', g2: '#57963c', road1: '#5a5a64', road2: '#53535d', edge1: '#dcd7cb', edge2: '#c4beb1', obj: 'bld' }
};
const COLKEYS = Object.keys(TH.country).filter(k => k !== 'obj');
function envAt(z) { return ENV_ORDER[((Math.floor(z / ENV_LEN) % 4) + 4) % 4]; }      // anche dietro la partenza (distanze negative)
let ROUTE = null;
/** percorso reale attivo (o null = mondo generato) */
export function setRoute(r) { ROUTE = r; }
/* ---------- strada e ambienti dal workout (patch «mondo», dic 2026, scelte di Elia) ----------
   Nei workout senza percorso vero la strada 3D sale nei work e scende nei recuperi, e l'ambiente segue la pendenza: pianura in piano (con un paese
   ogni tanto), Franciacorta nelle salite leggere, Prealpi in quelle dure; in discesa resti dove sei; mai un cambio prima di 900 m.
   La pendenza davanti si prevede da dove sei nel piano e dalla velocità che avrai (watt dello step). Una cella di 4 m, una volta chiesta, non cambia più:
   i pezzi di mondo già costruiti restano giusti anche se si rifanno. Se piano e strada si scollano (Tab, soste, stacco) si riprevede dal pezzo di mondo dopo.
   Senza piano (gioco con la tastiera, pedalata libera) resta il giro dei 4 ambienti ogni 900 m e le colline decorative. */
export const ENV_MIN = 900, CITY_LEN = 650, CITY_GAP = 2400, WK_CELL = 4, WK_SYNC = 25, CHUNK = 120;
const WK = { want: false, d0: -160, g: [], tx: [], segs: [], lastCityEnd: -1e9, gen: 0, cut: null, cutGen: 0, syncFrom: -Infinity };
/** strada e ambiente dal workout attivi? (main.js: solo allenamenti e test, senza percorso vero) */
export function wkOn() { return WK.want && !ROUTE && steps.length > 0; }
export function setWorkoutTerrain(on) { on = !!on; if (on !== WK.want) { WK.want = on; wkReset(); } }
/** numero della strada generata (cambia a ogni seduta nuova) e ultimo punto da cui si è riprevisto: il 3D li usa per rifare tracciato e pezzi di mondo */
export function wkGen() { return WK.gen; }
export function wkCut() { return { at: WK.cut, gen: WK.cutGen }; }
/** stato interno (test e revisione) */
export const wkState = () => WK;
function wkReset() { WK.g = []; WK.tx = []; WK.segs = []; WK.lastCityEnd = -1e9; WK.cut = null; WK.gen++; WK.syncFrom = -Infinity; }
const stepGrade = s => clamp(s.grade != null ? s.grade : (s.slope || 0), -10, 14);
/** ambiente per una pendenza: null = in discesa, resta quello di prima */
export const envClass = g => g >= 4.5 ? 'mountains' : g >= 2 ? 'hills' : g <= -1.5 ? null : 'country';
/** pendenza (%) dello step in cui sarai alla distanza d e momento del piano (s) in cui ci arriverai, previsti da adesso */
export function wkPredict(d) {
  const tNow = clamp(V.prog || 0, 0, 1) * TOTAL, spd = s => Math.max(2, speedFor(s.mid || 150, stepGrade(s)));
  let i = steps.findIndex(s => tNow >= s.start && tNow < s.start + s.dEst); if (i < 0) i = tNow <= 0 ? 0 : steps.length - 1;
  let s = steps[i], left = d - V.dist, t = tNow;
  if (left <= 0) return { g: stepGrade(s), t: tNow };
  let tLeft = Math.max(0, s.start + s.dEst - tNow), v = spd(s);      // velocità dai watt dello step (in ERG sono quelli): quella del momento sbaglia subito dopo un cambio di step
  for (;;) { const run = tLeft * v; if (left <= run || i >= steps.length - 1) return { g: stepGrade(s), t: t + left / v }; left -= run; t += tLeft; i++; s = steps[i]; tLeft = s.dEst; v = spd(s); }
}
/** fissa le celle fino alla distanza d: pendenza (cambia al massimo di 0,4 punti ogni 4 m: niente gradini) e ambienti */
function wkFreeze(d) {
  const need = Math.floor((d - WK.d0) / WK_CELL) + 1;
  for (let n = WK.g.length; n <= need; n++) {
    const x = WK.d0 + n * WK_CELL, p = wkPredict(x + WK_CELL / 2);
    WK.tx.push(p.t); WK.g.push(n ? WK.g[n - 1] + clamp(p.g - WK.g[n - 1], -0.4, 0.4) : p.g); wkScanEnv(x, p.g);
  }
}
function wkScanEnv(x, g) {
  const S = WK.segs, cls = envClass(g);
  if (!S.length) { const start = cls === 'country' || !cls ? 'city' : cls; S.push({ d0: x, env: start }); return; }      // in piano si parte dal paese
  const cur = S[S.length - 1], len = x - cur.d0; let next = null;
  // un paese solo se la salita non comincia subito dopo (sennò le Prealpi arriverebbero 650 m tardi); se la salita comincia in paese, il paese finisce presto
  const cityOk = () => { if (x - WK.lastCityEnd < CITY_GAP) return false; for (let o = 100; o <= CITY_LEN + 300; o += 100) { const c = envClass(wkPredict(x + o).g); if (c === 'hills' || c === 'mountains') return false; } return true; };
  if (cur.env === 'city') { if (len >= CITY_LEN || (cls === 'hills' || cls === 'mountains') && len >= 250) next = cls && cls !== 'country' ? cls : 'country'; }
  else if (cls && cls !== cur.env && len >= ENV_MIN) next = cls === 'country' && cityOk() ? 'city' : cls;
  else if (cur.env === 'country' && cls === 'country' && len >= ENV_MIN * 1.6 && cityOk()) next = 'city';
  if (next && next !== cur.env) { if (cur.env === 'city') WK.lastCityEnd = x; S.push({ d0: x, env: next }); }
}
/** pendenza della strada generata (%) alla distanza d */
export function wkGrade(d) { wkFreeze(d); return WK.g[clamp(Math.floor((d - WK.d0) / WK_CELL), 0, WK.g.length - 1)]; }
/** ambiente della strada generata alla distanza d */
export function wkEnv(d) {
  wkFreeze(d); const S = WK.segs; let lo = 0, hi = S.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S[m].d0 <= d) lo = m; else hi = m - 1; }
  return S[lo].env;
}
/** riprevisione: da «at» (inizio di un pezzo di mondo) in poi pendenze e ambienti si rifanno; prima restano */
function wkTruncate(at) {
  const k = Math.max(1, Math.round((at - WK.d0) / WK_CELL)); if (k >= WK.g.length) return;
  WK.g.length = k; WK.tx.length = k;
  while (WK.segs.length > 1 && WK.segs[WK.segs.length - 1].d0 >= at) WK.segs.pop();
  WK.lastCityEnd = -1e9; for (let i = 1; i < WK.segs.length; i++) if (WK.segs[i - 1].env === 'city') WK.lastCityEnd = WK.segs[i].d0;
  WK.cut = WK.d0 + k * WK_CELL; WK.cutGen++; WK.syncFrom = WK.cut;
}
/** ogni fotogramma: se dove sei la strada era prevista per un altro momento del piano (più di 25 s), si riprevede dal prossimo pezzo di mondo */
export function wkSync() {
  if (!wkOn() || !V.running || !(V.speed > 1.5) || V.dist < WK.syncFrom) return;
  const i = Math.floor((V.dist - WK.d0) / WK_CELL), te = WK.tx[i]; if (te == null) return;
  if (Math.abs(clamp(V.prog || 0, 0, 1) * TOTAL - te) > WK_SYNC) wkTruncate((Math.floor(V.dist / CHUNK) + 1) * CHUNK);
}
/** ambiente alla distanza assoluta z (m): dal percorso reale se c'e', dal workout, altrimenti il giro dei 4 ambienti */
const envOf = z => ROUTE ? ROUTE.env(z) : wkOn() ? wkEnv(z) : envAt(z);
/** ambiente alla distanza assoluta d, compreso quello scelto a mano */
export const envD = d => V.theme !== 'auto' ? V.theme : envOf(d);
/* ---------- paesi (patch «mondo», strato 3, scelte di Elia): dove comincia, dov'è la chiesa, come si chiama ----------
   Strada del workout: i tratti PAESE della previsione, coi nomi veri dei paesi attorno a Chiari (a giro, da un punto diverso a ogni seduta).
   Percorso vero: i paesi grandi del file (c = 1), chiesa al centro vero e nome vero. Giro dei 4 ambienti: un paese ogni 3,6 km.
   PAESE bloccato a mano: paese continuo, una chiesa ogni 1,3 km e niente cartelli. La chiesa sta a una distanza fissa dall'inizio:
   la fine del paese, quando si costruisce il primo pezzo, può non essere ancora prevista. Niente Math.random qui (i test lo fissano). */
export const TOWN_NAMES = ['Castrezzato', 'Rovato', 'Coccaglio', 'Cologne', 'Pontoglio', 'Rudiano', 'Castelcovati', 'Trenzano', "Urago d'Oglio", 'Roccafranca',
  'Comezzano-Cizzago', "Palazzolo sull'Oglio", 'Erbusco', 'Travagliato', 'Berlingo', 'Lograto', 'Cazzago San Martino', 'Pompiano', 'Orzinuovi', 'Maclodio', 'Chiari'];
export const TOWN_LOCK = 1300, CHURCH_AT = 200;
const townName = i => TOWN_NAMES[((i % TOWN_NAMES.length) + TOWN_NAMES.length) % TOWN_NAMES.length];
const churchSide = n => hsh(Math.round(n) * 7 + 4111) < 0.5 ? -1 : 1;
/** paese alla distanza assoluta d: { i, start, church (distanza della chiesa), side (lato della chiesa), name } oppure null */
export function townOf(d) {
  if (V.theme !== 'auto') { if (V.theme !== 'city') return null; const i = Math.floor(d / TOWN_LOCK), s = i * TOWN_LOCK; return { i, start: s, church: s + TOWN_LOCK / 2, side: churchSide(i), name: townName(i + 3) }; }
  if (ROUTE) {
    if (ROUTE.env(d) !== 'city') return null;
    const L = ROUTE.len, lap = Math.floor(d / L); let best = null;
    ROUTE.places.forEach((p, j) => { if (!p.c) return; for (const l of [lap - 1, lap, lap + 1]) { const c = l * L + p.d; if (Math.abs(c - d) < 600 && (!best || Math.abs(c - d) < Math.abs(best.church - d))) best = { i: l * ROUTE.places.length + j, start: c - 600, church: c, side: churchSide(c), name: p.n }; } });
    return best;
  }
  if (envOf(d) !== 'city') return null;
  if (wkOn()) {
    const S = WK.segs; let j = 0, n = 0; while (j + 1 < S.length && S[j + 1].d0 <= d) j++;
    for (let i = 0; i < j; i++) if (S[i].env === 'city') n++;
    return { i: n, start: S[j].d0, church: S[j].d0 + CHURCH_AT, side: churchSide(S[j].d0), name: townName(n + Math.floor(hsh(WK.gen * 977 + 13) * TOWN_NAMES.length)) };
  }
  const P = ENV_LEN * 4, i = Math.floor((d - ENV_LEN * 3) / P), s = i * P + ENV_LEN * 3;
  return { i, start: s, church: s + ENV_LEN / 2, side: churchSide(s), name: townName(i * 7) };
}
/** cartelli d'inizio e fine paese fra a e b (layout3d.townSigns), per il 3D e per il Pixel 2D; con un ambiente bloccato a mano niente cartelli (scelta di Elia) */
export function townSignsAt(a, b, roadsAt = null) { return V.theme !== 'auto' ? [] : townSigns(a, b, { envOf: envD, townOf, roadsAt }); }
/* ---------- paesi nel Pixel 2D (strato 3, scelta di Elia «anche il 2D»): case in fila, chiesa e lampioni li mette layout3d.townDecor come nel 3D,
   su una strada dritta e piatta (curve e pendenze le fa il disegno); cartelli da townSignsAt. Un pezzo da 120 m si calcola una volta e resta finché
   non cambiano ambiente bloccato, percorso o strada del workout; dopo una riprevisione si rifanno i pezzi da lì in avanti (come world3d._syncWorld). */
const FLAT = { frame: () => ({ x: 0, y: 0, z: 0, yaw: 0 }) };
/** strade laterali (incroci, rotonde, immissioni) come le vede il 3D: niente case, chiese e cartelli lì sopra */
export const roads2D = (a, b) => sideRoads(a, b, { XING, TRACK, features, on: d => envD(d) !== 'mountains' });
const T2 = { sig: '', cutGen: 0, chunks: new Map() };
/** paese del pezzo c (distanza assoluta c·120 m): { items: case/chiesa/lampioni di townDecor, signs: cartelli } */
export function town2D(c) {
  const sig = [V.theme, ROUTE ? ROUTE.id || ROUTE.name || 'r' : '-', wkOn() ? WK.gen : 'no'].join('|');
  if (sig !== T2.sig) { T2.sig = sig; T2.chunks.clear(); T2.cutGen = WK.cutGen; }
  if (T2.cutGen !== WK.cutGen) { T2.cutGen = WK.cutGen; for (const k of [...T2.chunks.keys()]) if (k * CHUNK >= WK.cut - 1e-6) T2.chunks.delete(k); }
  let v = T2.chunks.get(c);
  if (!v) {
    v = { items: townDecor(c, { envOf: envD, townOf, path: FLAT, amp: 0, roadsAt: roads2D }), signs: townSignsAt(c * CHUNK, (c + 1) * CHUNK, roads2D) };
    T2.chunks.set(c, v); for (const k of T2.chunks.keys()) if (Math.abs(k - c) > 6) T2.chunks.delete(k);
  }
  return v;
}
const tk = k => TH[k] || TH.country;
function palette() {
  if (V.theme !== 'auto') { V.env = V.theme; return tk(V.theme); }
  if (ROUTE || wkOn()) {                          // sfumatura sui ±60 m attorno a te (percorso vero o strada del workout)
    const here = envOf(V.dist); let other = here, cnt = 0;
    for (let o = -60; o <= 60; o += 20) { const e = envOf(V.dist + o); if (e !== here) { other = e; cnt++; } }
    V.env = here; if (!cnt) return tk(here);
    const out = { obj: cnt > 3 ? tk(other).obj : tk(here).obj }; for (const key of COLKEYS) out[key] = mixc(tk(here)[key], tk(other)[key], cnt / 7);
    return out;
  }
  const idx = Math.floor(V.dist / ENV_LEN), a = ENV_ORDER[idx % 4], b = ENV_ORDER[(idx + 1) % 4];
  const f = (V.dist % ENV_LEN) / ENV_LEN, k = f > 0.88 ? (f - 0.88) / 0.12 : 0;
  V.env = k > 0.5 ? b : a;
  if (!k) return tk(a);
  const out = { obj: k > 0.5 ? tk(b).obj : tk(a).obj };
  for (const key of COLKEYS) out[key] = mixc(tk(a)[key], tk(b)[key], k);
  return out;
}
const themeAtZ = z => V.theme === 'auto' ? envAt(z) : V.theme;

/* ---------- mondo: oggetti e vita, generati una volta (deterministici) ---------- */
const statics = [], movers = [], crossers = [], junctions = [];
const JKIND = ['light', 'stop', 'yield', 'light', 'stop'];
/* mezzi a motore (patch «mondo», 5 dic 2026, scelta di Elia): mix italiano, nessun marchio né scritta. Quote sui 24 mezzi della strada;
   gli autobus a parte (solo in paese). Colori da strada vera: bianchi, grigi e scuri i più, qualche rosso e blu; furgoni quasi tutti bianchi. */
const BODY_MIX = [['utilitaria', 0.27], ['berlina', 0.19], ['sw', 0.18], ['furgone', 0.14], ['camion', 0.1], ['moto', 0.12]];
const VCOL = { auto: ['#ecebe6', '#ecebe6', '#b8bcc2', '#6a6e75', '#24272c', '#2d4473', '#a8282c', '#7b9cbc', '#3d5a40', '#d6ccb6'],
  furgone: ['#f1f0ec', '#f1f0ec', '#f1f0ec', '#c3c7cc', '#2d4473', '#a8282c'], camion: ['#f1f0ec', '#b0282a', '#24467e', '#e0e0dc', '#2f6b45'],
  bus: ['#e7772d'], corriera: ['#2c5d9e'], moto: ['#c4282c', '#1d1f24', '#2c55a0', '#e8e8e8', '#e2b23a'] };
export function bodyOf(k) { let r = hsh(k * 29 + 356); for (const [b, w] of BODY_MIX) if ((r -= w) < 0) return b; return 'berlina'; }
export function vColOf(body, k) { const l = VCOL[body] || VCOL.auto; return l[Math.floor(hsh(k * 11 + 3) * l.length)]; }
/** auto di incroci, rotonde e immissioni: corte (la loro scatola è quella di una berlina, 4,2 × 2,1 m) */
export const shortBodyOf = k => (hsh(k * 31 + 5) < 0.5 ? 'utilitaria' : 'berlina');
function buildWorld() {
  for (let i = 0; i < 640; i++) {
    const z = hsh(i * 3 + 1) * TRACK, th = envAt(z), r = hsh(i * 7 + 5);
    let type = 'tree';
    if (th === 'country') type = r < .32 ? 'tree' : r < .42 ? 'house' : r < .52 ? 'cow' : r < .6 ? 'sheep' : r < .66 ? 'hay' : r < .8 ? 'bush' : r < .92 ? 'flower' : 'fence';
    else if (th === 'hills') type = r < .34 ? 'cyp' : r < .42 ? 'house' : r < .56 ? 'vine' : r < .64 ? 'sheep' : r < .78 ? 'bush' : r < .88 ? 'tree' : 'flower';
    else if (th === 'mountains') type = r < .4 ? 'pine' : r < .62 ? 'rock' : r < .72 ? 'goat' : r < .88 ? 'bush' : 'pine';
    else type = 'none';                           // in paese niente a caso: case, chiesa e lampioni li mette town2D (come nel 3D)
    statics.push({ z, side: hsh(i + 99) < 0.5 ? -1 : 1, off: hsh(i + 7) * 60 + (['cow', 'sheep', 'goat', 'hay', 'vine', 'flower'].includes(type) ? 14 : 0), k: i, type, th });
  }
  const colors = ['#d93a3a', '#3a6fd9', '#e8e8e8', '#2c2c34', '#e8b83a', '#3aa05a', '#8a3ad9'];
  const shirts = ['#e8e8e8', '#3a6fd9', '#d93a3a', '#3aa05a', '#e8b83a', '#8a3ad9', '#ff7a1a'];
  // Mezzi sulla strada (patch «movimento», 4 dic 2026, scelte di Elia): ognuno ha posizione, velocità e riga sue e guida da solo (js/traffic.js).
  // Auto al centro della loro corsia (1,9 m dalla mezzeria), ciclisti a circa 1 m dal bordo (2,8 m), trattori stretti a destra; contromano è speculare.
  // pos(i, n): posto i di n lungo il giro, con un po' di caso ma almeno il 40% dello spazio tra uno e l'altro.
  const pos = (i, n, seed) => (i + 0.6 * hsh(seed + i * 5)) / n * TRACK;
  const agent = (type, dir, s, k, o = {}) => {
    const B = o.body && BODY[o.body], [hl, hw] = B ? [B.hl, B.hw] : TSIZE[type], a = { type, dir, s: ((s % TRACK) + TRACK) % TRACK, v: 0, x: 0, xT: 0, xv: 0, hd: 0, hl, hw, k, st: 'line', chain: null, active: true, xo: 0,
      pers: 0.9 + 0.2 * hsh(k * 17 + 3), col: colors[Math.floor(hsh(k * 11) * colors.length)], sh: shirts[Math.floor(hsh(k * 13) * shirts.length)], front: dir < 0, phase: hsh(k) * 6.28, ...(B ? { idm: B.idm, latv: B.latv, vf: B.v0 } : {}), ...o };
    a.x = a.xT = dir * (HOME[type] + a.xo); a.th = envAt(a.s); a.vel = 0; a.lane = a.x / RH; movers.push(a); return a;
  };
  // mezzi a motore (patch «mondo», scelta di Elia): mix italiano senza marchi; autobus solo in paese (TCTX.active), trattori solo in campagna
  const vehicle = (dir, s, k, body, o = {}) => { const b = body || bodyOf(k); return agent('car', dir, s, k, { body: b, col: vColOf(o.coach ? 'corriera' : b, k), active: b !== 'bus', ...o }); }      // l'autobus parte spento: compare dove non si vede
  for (let i = 0; i < 12; i++) vehicle(1, pos(i, 12, 1000), 1000 + i);
  for (let i = 0; i < 12; i++) vehicle(-1, pos(i, 12, 2000), 2000 + i);
  for (let i = 0; i < 2; i++) { vehicle(1, pos(i, 2, 5200), 5200 + i, 'bus'); vehicle(-1, pos(i, 2, 5300), 5300 + i, 'bus'); }
  vehicle(1, pos(0, 1, 5400), 5400, 'bus', { coach: true }); vehicle(-1, pos(0, 1, 5500), 5500, 'bus', { coach: true });      // corriere blu (5 dic 2026, scelta di Elia): poche, anche fuori dai paesi
  // ciclisti: watt diversi (110-240 W, 26-35 km/h in piano), alcuni in gruppetto: stessi watt, in fila a ruota (si danno la scia)
  const bikes = (dir, n, seed, groupsAt) => { for (let i = 0; i < n; i++) { const s0 = pos(i, n, seed), size = groupsAt[i] || 1, grp = size > 1 ? seed + i : 0, P = grp ? 175 + 50 * hsh(seed + i) : 110 + 130 * hsh(seed + i * 7);
    for (let j = 0; j < size; j++) { const k = seed + i * 10 + j; agent('bike', dir, s0 - dir * j * 2.4, k, { P, grp, xo: (hsh(k + 1) - 0.5) * 0.2, standG: 5 + 3 * hsh(k + 2), cad0: 82 + 12 * hsh(k + 3) }); } } };
  bikes(1, 11, 3000, { 2: 4, 7: 3 });
  bikes(-1, 6, 4000, { 3: 2 });
  for (let i = 0; i < 3; i++) agent('tractor', 1, (i * 1200 + 250) % TRACK, 5000 + i);
  for (const c of autos) if (c.kind === 'ramp') c.ag = agent('car', 1, c.f.zc, c.k, { ramp: c, col: c.col, active: false, body: shortBodyOf(c.k) });      // l'auto dell'immissione, una volta sulla strada, guida come le altre
  for (let i = 0; i < 70; i++) {
    const z = hsh(6000 + i * 3) * TRACK, th = envAt(z);
    const dens = th === 'city' ? 1 : th === 'country' ? 0.45 : 0.3; if (hsh(6100 + i) > dens + 0.25) continue;
    movers.push({ type: 'ped', s: z, k: 6000 + i, th, vel: (hsh(6200 + i) < 0.5 ? -1 : 1) * (1.1 + hsh(6300 + i) * 0.6), side: hsh(6400 + i) < 0.5 ? -1 : 1, off: 6 + hsh(6500 + i) * 14, sh: shirts[Math.floor(hsh(6600 + i) * shirts.length)], dog: hsh(6700 + i) < 0.3 });
  }
  for (let j = 0; j < TRACK / XING; j++) {
    const jn = { j, zc: 360 + XING * j, kind: JKIND[j % JKIND.length], lo: j * 13, prev: 999, armed: false, rel: 999 }; junctions.push(jn);
    for (let n = 0; n < 4; n++) {                 // due auto per lato: la seconda segue la prima in coda
      const d = n % 2 ? -1 : 1, sp = 1.1 + hsh(7000 + j * 4 + n) * 0.5;
      // zc: ogni senso nella sua corsia della strada laterale (2 m prima o dopo il centro): le due file non si attraversano più
      const c = { zc: jn.zc - d * 2, k: j * 4 + n, jn, d, vx: d * sp, u: -d * (3 + hsh(7100 + j * 7 + n) * 6 + (n >= 2 ? 2.5 : 0)), wait: hsh(7300 + j * 5 + n) * 6, stopped: false, sw: 0, lead: n >= 2 ? crossers[crossers.length - 2] : null, col: colors[Math.floor(hsh(7200 + j + n * 9) * colors.length)] };
      crossers.push(c); if (c.lead) c.lead.follower = c;
    }
  }
}
/* ---------- rotonde e immissioni ---------- */
const RH = 3.8, RING_R = 7.2, RING_X = -0.95;       // mezza strada (m); raggio della corsia di circolazione e posizione del centro della rotonda (m, + a destra)
const FEATS = [['round', 720], ['merge', 1440], ['round', 2160], ['merge', 2880], ['merge', 3420]], AC = ['#d94a4a', '#3f78d6', '#e8c24a', '#4aa86a', '#f4f1ff', '#8a8a99', '#c96ad8'];
export const features = FEATS.map(([type, zc], k) => ({ type, zc, k, rel: 999 }));
/** auto delle rotonde (girano attorno all'isola) e delle immissioni (partono dalla strada laterale, accelerano sulla corsia e si immettono): z lungo il percorso, m laterale (+ a destra), h svolta (+ a sinistra) */
export const autos = [];
for (const f of features) for (let n = 0; n < 2; n++) {
  const c = { f, kind: f.type === 'round' ? 'ring' : 'ramp', col: AC[(f.k * 3 + n) % AC.length], k: 9300 + f.k * 2 + n, z: 0, m: 0, h: 0, vis: true };
  if (c.kind === 'ring') Object.assign(c, { phi: n * Math.PI + hsh(9100 + f.k) * 2, w: 0.68 + hsh(9200 + f.k * 2 + n) * 0.12 });
  else Object.assign(c, { st: 'wait', t: n * 11 + hsh(9400 + f.k) * 8, s: 0, v: 0, mt: 0, vis: false });
  autos.push(c);
}
const hazards = [];
for (let i = 0; i < TRACK / 150; i++) {
  let z = i * 150 + 40 + hsh(8000 + i) * 70;
  const x = (((z - 360) % XING) + XING) % XING; if (x < 14 || x > XING - 14) z += 30;
  for (const f of features) { const dd = (((z - f.zc + TRACK / 2) % TRACK) + TRACK) % TRACK - TRACK / 2; if (Math.abs(dd) < 70) z += 90; }      // niente buche e cantieri dentro rotonde e immissioni
  // cantieri (dic 2026) sul bordo destro, nella mia metà: prima stavano anche in mezzo alle corsie delle auto, che ci passavano attraverso
  const works = hsh(8100 + i) < 0.3, lanePos = works ? 0.84 : 0.05 + hsh(8300 + i) * 0.8;      // buche nella mia corsia (0,2-3,2 m), dove passano le ruote e i ciclisti (dic 2026: prima anche contromano, mai sulla riga del ciclista)
  hazards.push({ type: works ? 'works' : 'pothole', z, lane: lanePos, w: works ? 0.32 : 0.22, k: i, prev: 999, done: false });      // cantiere (dic 2026): restringimento sul bordo, 2,6-3,8 m; prima prendeva quasi tutta la corsia e le auto dovevano aspettare un buco contromano
}
for (const f of features) if (f.type === 'round') hazards.push({ type: 'island', z: f.zc, lane: -0.25, w: 0.8, k: 800 + f.k, prev: 999, done: false });      // l'isola centrale: in allenamento ci si passa a destra, nel gioco urtarla costa una vita
buildWorld();

/* ---------- uccelli e nuvole (nello schermo) ---------- */
const flocks = []; for (let i = 0; i < 4; i++) flocks.push({ x: hsh(i + 400) * 320, y: 12 + hsh(i + 410) * 34, vx: (hsh(i + 420) < 0.5 ? -1 : 1) * (6 + hsh(i + 430) * 10), n: 2 + Math.floor(hsh(i + 440) * 4), ph: hsh(i + 450) * 6 });
let lastTime = 0;
function stepFlocks(dt) { for (const f of flocks) { f.x += f.vx * dt; if (f.x > 360) f.x = -40; if (f.x < -40) f.x = 360; f.y += Math.sin(V.time * 0.7 + f.ph) * 0.05; } }
function drawBirds(H, th) {
  for (const f of flocks) for (let i = 0; i < f.n; i++) {
    const x = f.x - i * 7 * Math.sign(f.vx) + Math.sin(i * 2 + f.ph) * 2, y = f.y + i * 2 + Math.sin(i) * 2;
    if (y > H - 4) continue;
    const up = Math.sin(V.time * 9 + f.ph + i) > 0, col = '#2a2a3a';
    R(x - 2, y + (up ? -1 : 1), 2, 1, col); R(x, y, 1, 1, col); R(x + 1, y + (up ? -1 : 1), 2, 1, col);
  }
}

/* ---------- sprite (S = pixel per metro alla distanza p) ---------- */
function drawObj(o, p, x, yb, th) {
  const h = (6 + p * 70) * ZM, w = (3 + p * 26) * ZM, S = 36 * p * ZM, t = o.type, sw = Math.sin(V.time * 1.3 + o.k) * w * .03;
  if (t === 'tree') { R(x - w * .08, yb - h * .4, Math.max(1, w * .16), h * .4, '#6b4a2b'); R(x - w * .5 + sw, yb - h, w, h * .65, '#2e8b2e'); R(x - w * .32 + sw * 1.4, yb - h * 1.12, w * .64, h * .2, '#3aa43a'); R(x - w * .5 + sw, yb - h * .7, w * .18, h * .3, '#237023'); }
  else if (t === 'cyp') { R(x - w * .22, yb - h * 1.25, w * .44, h * 1.25, '#3d5a2a'); R(x - w * .14, yb - h * 1.4, w * .28, h * .2, '#4d6e34'); R(x - w * .22, yb - h * 1.25, w * .1, h * 1.25, '#2f4720'); }
  else if (t === 'pine') { R(x - w * .06, yb - h * .25, Math.max(1, w * .12), h * .25, '#4a3320'); for (let i = 0; i < 3; i++) { const ww = w * (1 - i * .3); R(x - ww / 2, yb - h * (.3 + i * .32), ww, h * .34, i % 2 ? '#26603f' : '#1f4d36'); } if (V.env === 'mountains') R(x - w * .15, yb - h * 1.0, w * .3, h * .06, '#f4f8ff'); }
  else if (t === 'house') { const ww = 4.5 * S, hh = 2.6 * S; R(x - ww / 2, yb - hh, ww, hh, '#e8d8b8'); R(x - ww / 2 - S * .3, yb - hh - S * 1.1, ww + S * .6, S * 1.1, '#b8553a'); R(x - ww * .1, yb - hh * .6, ww * .2, hh * .6, '#6b4a2b'); R(x + ww * .22, yb - hh * .75, ww * .2, hh * .25, '#7ab0d8'); }
  else if (t === 'cow') { const ww = 2.4 * S, hh = 1.3 * S, sw = Math.sin(V.time * 0.8 + o.k) * S * .05; R(x - ww / 2, yb - hh, ww, hh * .7, '#f4f1ff'); R(x - ww * .2, yb - hh, ww * .3, hh * .35, '#2a2a3a'); R(x + ww * .1 + sw, yb - hh * 1.1, ww * .28, hh * .5, '#f4f1ff'); R(x + ww * .3 + sw, yb - hh * .75, ww * .1, hh * .2, '#e8a0a0'); for (const lx of [-.4, -.2, .2, .4]) R(x + ww * lx, yb - hh * .32, Math.max(1, S * .14), hh * .32, '#f4f1ff'); }
  else if (t === 'sheep') { const ww = 1.4 * S, hh = .9 * S; R(x - ww / 2, yb - hh, ww, hh * .75, '#f0ece0'); R(x + ww * .38, yb - hh * .85, ww * .28, hh * .4, '#3a3a44'); R(x - ww * .3, yb - hh * .25, Math.max(1, S * .1), hh * .25, '#3a3a44'); R(x + ww * .2, yb - hh * .25, Math.max(1, S * .1), hh * .25, '#3a3a44'); }
  else if (t === 'goat') { const ww = 1.2 * S, hh = 1 * S; R(x - ww / 2, yb - hh * .8, ww, hh * .5, '#d8d0c0'); R(x + ww * .3, yb - hh, ww * .3, hh * .4, '#d8d0c0'); R(x + ww * .45, yb - hh * 1.15, Math.max(1, S * .06), hh * .25, '#6b4a2b'); R(x - ww * .35, yb - hh * .3, Math.max(1, S * .1), hh * .3, '#d8d0c0'); R(x + ww * .25, yb - hh * .3, Math.max(1, S * .1), hh * .3, '#d8d0c0'); }
  else if (t === 'bush') { R(x - .9 * S, yb - .7 * S, 1.8 * S, .7 * S, '#2f7a30'); R(x - .6 * S + sw, yb - 1.0 * S, 1.2 * S, .5 * S, '#3e9a3c'); }
  else if (t === 'flower') { for (let i = 0; i < 5; i++) { const fx = x + (i - 2) * .45 * S, fh = (.35 + hsh(o.k + i) * .3) * S; R(fx, yb - fh, Math.max(1, S * .05), fh, '#2f7a30'); R(fx - S * .08 + sw * .5, yb - fh - S * .12, S * .2, S * .16, ['#ff5a5f', '#ffd24a', '#f4f1ff', '#c06aff', '#ff9ad0'][(o.k + i) % 5]); } }
  else if (t === 'fence') { for (let i = 0; i < 5; i++) R(x + (i - 2) * 1.1 * S, yb - .9 * S, Math.max(1, S * .12), .9 * S, '#8a6a42'); R(x - 2.4 * S, yb - .75 * S, 4.8 * S, Math.max(1, S * .08), '#a8884e'); R(x - 2.4 * S, yb - .4 * S, 4.8 * S, Math.max(1, S * .08), '#a8884e'); }
  else if (t === 'rock') { R(x - 1.2 * S, yb - .9 * S, 2.4 * S, .9 * S, '#7a7a88'); R(x - .8 * S, yb - 1.4 * S, 1.6 * S, .6 * S, '#8c8c9a'); }
  else if (t === 'hay') { R(x - .9 * S, yb - 1.2 * S, 1.8 * S, 1.2 * S, '#d8b84a'); R(x - .9 * S, yb - .7 * S, 1.8 * S, Math.max(1, S * .08), '#a8882a'); }
  else if (t === 'vine') { for (let i = 0; i < 4; i++) R(x - 2 * S + i * 1.1 * S, yb - .9 * S, .5 * S, .9 * S, i % 2 ? '#4f7a2a' : '#5d8a32'); }
}
function drawHazard(h, p, x, yb, rw) {
  const S = 36 * p * ZM;
  if (h.type === 'pothole') {                     // buca vera: bordo di asfalto sbriciolato, parete lontana più chiara, fondo scuro, a volte una pozzanghera
    const k = hsh(h.z * 0.37 + 5), w = (.6 + k * .35) * S + rw * .05, hh = .26 * S;
    const ell = (cx, yTop, ww, hgt, col) => { const n = 5; for (let i = 0; i < n; i++) { const t = (2 * i + 1) / n - 1, half = ww * Math.sqrt(Math.max(0, 1 - t * t)); R(cx - half, yTop + hgt * i / n, half * 2, hgt / n + .5, col); } };
    ell(x, yb - hh * 1.05, w * 1.12, hh * 1.05, '#4b4b57');
    ell(x, yb - hh * 1.0, w * .95, hh * .95, '#22202b');
    R(x - w * .62, yb - hh * 1.0, w * 1.24, Math.max(1, hh * .16), '#6b6052');
    ell(x + w * .04, yb - hh * .78, w * .7, hh * .6, '#0b0a10');
    if (k > .45) R(x - w * .25, yb - hh * .5, w * .4, Math.max(1, hh * .12), '#3b4b60');
    R(x - w * 1.25, yb - .05 * S, w * .28, Math.max(1, S * .05), '#6f6f7c'); R(x + w * 1.0, yb - .09 * S, w * .22, Math.max(1, S * .06), '#6f6f7c'); R(x + w * .6, yb - hh * 1.25, w * .2, Math.max(1, S * .04), '#6f6f7c');
  }
  else {
    const w = h.w / 2 * rw;      // h.w è la larghezza intera del cantiere (in corsie): prima era disegnato largo il doppio e il ciclista che lo evita ci passava dentro
    R(x - w, yb - .9 * S, w * 2, .22 * S, '#f4f1ff'); for (let i = 0; i < 8; i++) if (i % 2) R(x - w + i * w / 4, yb - .9 * S, w / 4, .22 * S, '#e8433a');
    R(x - w, yb - .68 * S, Math.max(1, S * .1), .68 * S, '#555'); R(x + w - S * .1, yb - .68 * S, Math.max(1, S * .1), .68 * S, '#555');
    for (let i = 0; i < 4; i++) { const cx = x - w * .8 + i * w * .53; R(cx - S * .22, yb - .1 * S, S * .44, .1 * S, '#222'); R(cx - S * .16, yb - .5 * S, S * .32, .4 * S, '#ff7a1a'); R(cx - S * .12, yb - .35 * S, S * .24, .1 * S, '#f4f1ff'); R(cx - S * .08, yb - .62 * S, S * .16, .14 * S, '#ff7a1a'); }
    const lamp = Math.floor(V.time * 2) % 2 ? '#ffd24a' : '#7a5a10'; R(x - w - S * .2, yb - 1.2 * S, S * .3, S * .3, lamp);
  }
}
/** linea di stop sulla corsia di chi pedala */
function drawStopLine(p, cx, yb, rw) { const S = 36 * p * ZM; R(cx + rw * 0.05, yb - Math.max(1, S * 0.2), rw * 0.9, Math.max(1, S * 0.2), '#f4f4f4'); }
/** semaforo, stop o precedenza a bordo strada */
function drawJunction(jn, p, x, yb) {
  const S = 36 * p * ZM; R(x, yb - 3.2 * S, Math.max(1, S * 0.1), 3.2 * S, '#555');
  if (jn.kind === 'light') {
    const L = lightOf(jn), c = { green: '#35d36b', yellow: '#ffcf33', red: '#ff3b3b' };
    R(x - 0.35 * S, yb - 4.7 * S, 0.8 * S, 1.6 * S, '#1b1b22');
    [['red', 4.5], ['yellow', 4.05], ['green', 3.6]].forEach(([k, y]) => R(x - 0.2 * S, yb - y * S, 0.5 * S, 0.35 * S, L.main === k ? c[k] : '#3a3a44'));
  } else if (jn.kind === 'stop') { R(x - 0.55 * S, yb - 4.2 * S, 1.2 * S, 1.2 * S, '#d6232c'); R(x - 0.4 * S, yb - 3.75 * S, 0.9 * S, 0.28 * S, '#fff'); }
  else { R(x - 0.65 * S, yb - 4.2 * S, 1.4 * S, 0.35 * S, '#d6232c'); R(x - 0.5 * S, yb - 3.85 * S, 1.1 * S, 0.3 * S, '#d6232c'); R(x - 0.3 * S, yb - 3.55 * S, 0.7 * S, 0.3 * S, '#d6232c'); R(x - 0.12 * S, yb - 3.25 * S, 0.35 * S, 0.25 * S, '#d6232c'); }
}
function drawSign(p, x, yb) { const S = 36 * p * ZM; R(x, yb - 2.2 * S, Math.max(1, S * .08), 2.2 * S, '#666'); R(x - .5 * S, yb - 2.8 * S, 1.1 * S, .8 * S, '#ffd24a'); R(x - .3 * S, yb - 2.65 * S, .7 * S, .5 * S, '#222'); }
/** mezzo a motore visto da dietro (o di fronte, chi viene incontro): ogni carrozzeria (traffic.js BODY) larga e alta quanto la sua scatola */
function drawCar(p, x, yb, o, front) {
  const S = 36 * p * ZM, b = BODY[o.body] ? o.body : 'berlina', B = BODY[b], col = o.col, w = 2 * B.hw * S * 0.94, H = B.h * S, L = x - w / 2;
  const gl = front ? '#6f93b3' : '#27313b', lc = front ? '#fff4d6' : '#d42a22', T = '#2b2c30', K = '#141416';
  R(L - S * .1, yb - .25 * S, w + S * .2, .25 * S, 'rgba(0,0,0,.3)');                              // ombra
  if (b === 'moto') {
    R(x - .07 * S, yb - .62 * S, .14 * S, .62 * S, K); R(x - .34 * S, yb - 1.04 * S, .68 * S, .05 * S, T);
    R(x - .21 * S, yb - .95 * S, .12 * S, .45 * S, '#22242a'); R(x + .09 * S, yb - .95 * S, .12 * S, .45 * S, '#22242a');
    R(x - .21 * S, yb - 1.36 * S, .42 * S, .55 * S, '#2a2d33'); R(x - .14 * S, yb - 1.68 * S, .28 * S, .3 * S, col); R(x - .07 * S, yb - .82 * S, .14 * S, .08 * S, lc);
  } else if (b === 'furgone' || b === 'camion' || b === 'bus') {
    const top = yb - H, cab = b === 'camion' && front ? .45 * S : 0;
    if (b === 'camion' && !front) { R(L, top, w, H - .55 * S, '#dedfdc'); R(x - .02 * S, top + .1 * S, .04 * S, H - .8 * S, '#9a9a96'); }
    else { if (cab) R(L + .1 * S, top, w - .2 * S, cab, '#dedfdc'); R(L, top + cab, w, H - .3 * S - cab, col); }
    if (b === 'bus') { if (front) { R(L + .1 * S, top + .1 * S, w - .2 * S, .3 * S, '#111'); R(L + .3 * S, top + .2 * S, w - .6 * S, .1 * S, '#ffb020'); R(L + .1 * S, top + .5 * S, w - .2 * S, 1.4 * S, gl); }
      else { R(L + .3 * S, top + .5 * S, w - .6 * S, .8 * S, gl); R(L + .5 * S, yb - 1 * S, w - S, .4 * S, T); } }
    if (b === 'furgone') { if (front) R(L + .1 * S, top + .45 * S, w - .2 * S, .7 * S, gl); else { R(L + .15 * S, top + .4 * S, w * .38, .4 * S, gl); R(x + w * .12 - .15 * S, top + .4 * S, w * .38, .4 * S, gl); R(x - .02 * S, top + .3 * S, .04 * S, H - .8 * S, '#9a9a96'); } }
    if (b === 'camion' && front) R(L + .15 * S, top + cab + .3 * S, w - .3 * S, .85 * S, gl);
    R(L, yb - .5 * S, w, .2 * S, T); R(L + .1 * S, yb - .8 * S, .3 * S, .18 * S, lc); R(L + w - .4 * S, yb - .8 * S, .3 * S, .18 * S, lc);
    R(L + .05 * S, yb - .3 * S, .38 * S, .3 * S, K); R(L + w - .43 * S, yb - .3 * S, .38 * S, .3 * S, K);
  } else {
    const low = .6 * S, y0 = yb - .24 * S - low, gh = H - .24 * S - low;
    R(L + .1 * S, y0 - gh, w - .2 * S, gh, col); R(L + .17 * S, y0 - gh + .08 * S, w - .34 * S, gh - .12 * S, gl);      // tetto, montanti e vetro
    R(L, y0, w, low, col); R(L + .08 * S, y0 + .14 * S, .3 * S, .14 * S, lc); R(L + w - .38 * S, y0 + .14 * S, .3 * S, .14 * S, lc);
    R(x - .24 * S, y0 + .38 * S, .48 * S, .11 * S, '#f2f2ee'); R(L, yb - .32 * S, w, .1 * S, T);
    R(L + .02 * S, yb - .24 * S, .28 * S, .24 * S, K); R(L + w - .3 * S, yb - .24 * S, .28 * S, .24 * S, K);
  }
  if (o.honkUntil > V.time) { c.font = (6 + Math.min(6, p * 5)) + 'px "Press Start 2P", monospace'; c.fillStyle = '#ffd24a'; c.textAlign = 'center'; c.fillText('BEEP!', x + Math.sin(V.time * 40) * 1, yb - H - .4 * S); c.textAlign = 'left'; }
}
function drawCarSide(p, x, yb, col, dirRight) {
  const S = 36 * p * ZM, w = 4 * S;
  R(x - w / 2, yb - .3 * S, w, .3 * S, 'rgba(0,0,0,.25)');
  R(x - w / 2, yb - .95 * S, w, .65 * S, col); R(x - w * .3, yb - 1.45 * S, w * .5, .55 * S, col); R(x - w * .27, yb - 1.4 * S, w * .44, .42 * S, '#9fd4ff');
  R(x - w * .38, yb - .3 * S, .5 * S, .3 * S, '#111'); R(x + w * .22, yb - .3 * S, .5 * S, .3 * S, '#111');
  R(x + (dirRight ? w / 2 - .2 * S : -w / 2), yb - .8 * S, .2 * S, .2 * S, '#fff6b0');
}
function drawCyclistNpc(p, x, yb, o, front) {
  const S = 36 * p * ZM, ph = V.time * 7 + o.k, lg = Math.sin(ph) * .12 * S;
  R(x - .3 * S, yb - .1 * S, .6 * S, .1 * S, 'rgba(0,0,0,.3)');
  R(x - .04 * S, yb - .85 * S, .08 * S, .85 * S, '#15131f');                                       // ruota
  R(x - .18 * S, yb - .75 * S + lg, .14 * S, .6 * S, '#1a1a28'); R(x + .04 * S, yb - .75 * S - lg, .14 * S, .6 * S, '#1a1a28');
  const bk = BIKES[o.k % BIKES.length]; R(x - .06 * S, yb - 1.1 * S, .12 * S, .5 * S, bk.frame); R(x - .08 * S, yb - .85 * S, .16 * S, Math.max(1, S * .06), bk.accent);
  R(x - .25 * S, yb - 1.45 * S, .5 * S, .75 * S, o.sh); R(x - .16 * S, yb - 1.75 * S, .32 * S, .3 * S, '#f0b890'); R(x - .18 * S, yb - 1.82 * S, .36 * S, .16 * S, o.col);
  if (front) R(x - .04 * S, yb - 1.0 * S, .1 * S, .1 * S, '#fff6b0'); else R(x - .04 * S, yb - 1.0 * S, .1 * S, .1 * S, (Math.floor(V.time * 3) % 2) ? '#ff3030' : '#601010');
}
function drawPed(p, x, yb, o) {
  const S = 36 * p * ZM, ph = V.time * 6 + o.k, mv = o.still ? 0 : 1, lg = Math.sin(ph) * .14 * S * mv, ar = Math.sin(ph + 1.6) * .1 * S * mv;      // chi sta fermo non muove le gambe
  R(x - .3 * S, yb - .06 * S, .6 * S, .08 * S, 'rgba(0,0,0,.3)');
  R(x - .16 * S, yb - .8 * S + Math.max(0, lg), .12 * S, .8 * S - Math.max(0, lg), '#2a3050'); R(x + .04 * S, yb - .8 * S + Math.max(0, -lg), .12 * S, .8 * S - Math.max(0, -lg), '#2a3050');
  R(x - .22 * S, yb - 1.4 * S, .44 * S, .62 * S, o.sh); R(x - .3 * S, yb - 1.35 * S + ar, .09 * S, .5 * S, o.sh); R(x + .21 * S, yb - 1.35 * S - ar, .09 * S, .5 * S, o.sh);
  R(x - .13 * S, yb - 1.65 * S, .26 * S, .26 * S, '#f0b890'); R(x - .14 * S, yb - 1.68 * S, .28 * S, .12 * S, hsh(o.k) < .5 ? '#3a2a1a' : '#c8a860');
  if (o.dog) { const dx = x + o.side * .9 * S; R(dx - .35 * S, yb - .5 * S, .7 * S, .3 * S, '#8a5a2a'); R(dx + o.vel / Math.abs(o.vel) * .3 * S, yb - .6 * S, .25 * S, .22 * S, '#8a5a2a'); R(dx - .3 * S, yb - .22 * S + Math.max(0, lg * .5), .08 * S, .22 * S, '#6a4018'); R(dx + .2 * S, yb - .22 * S, .08 * S, .22 * S, '#6a4018'); }
}
function drawTractor(p, x, yb) {
  const S = 36 * p * ZM;
  R(x - 1.2 * S, yb - 1.3 * S, 2.4 * S, 1.1 * S, '#c8301e'); R(x - .6 * S, yb - 2.2 * S, 1.2 * S, .95 * S, '#8ab4c8'); R(x - 1.5 * S, yb - 1.0 * S, .8 * S, 1.0 * S, '#1a1a22'); R(x + .7 * S, yb - 1.0 * S, .8 * S, 1.0 * S, '#1a1a22');
  R(x - .1 * S, yb - 2.5 * S, .2 * S, .4 * S, '#444');
}

/* ---------- entità: posizione, ordinamento, disegno ---------- */
const lane = (p, cx, rw, l) => cx + l * rw;
function collect(cxAt, rh, H) {
  const list = [];
  const pOf = dz => 10 / dz - 0.03;
  const push = (dz, fn) => list.push({ dz, fn });
  for (const o of statics) {
    const dz = (((o.z - V.dist) % TRACK) + TRACK) % TRACK; if (dz < 6 || dz > 230) continue;
    const p = pOf(dz); if (p <= 0.01 || p >= 1.7) continue;
    if (envD(V.dist + dz) === 'city') continue;      // in paese: town2D
    let type = o.type; if (V.theme !== 'auto') type = remap(o, V.theme); else if (ROUTE || wkOn()) type = remap(o, envOf(V.dist + dz));
    push(dz, () => { const yb = H + p * (180 - H), w = (3 + p * 26) * ZM, x = cxAt(p) + o.side * (rh(p) + 1 + p * 8 + 8 + o.off * p * ZM + w * .6); if (x < -60 || x > 380) return; drawObj({ ...o, type }, p, x, yb, null); });
  }
  for (const m of movers) {
    if (!V.traffic) break;
    const zabs = m.s; if (!moverOn(m)) continue;
    const dz = (((zabs - V.dist) % TRACK) + TRACK) % TRACK;
    if (m.type === 'car' && !m.front) {
      if (dz > 120) { m.passed = false; }
      if (dz < 32 && dz > 8 && !(m.hk > V.time - 40) && hsh(m.k * 7 + Math.floor(V.time / 40)) < 0.55) { m.hk = V.time; m.honkUntil = V.time + 1.3; V.events.push({ type: 'honk', pan: -0.3, variant: m.k }); }
      if (dz < 9 && !m.passed) { m.passed = true; V.events.push({ type: 'pass', pan: -0.3 }); }
    } else if (m.type === 'car' && m.front && dz < 40 && dz > 12 && !(m.hk > V.time - 90) && hsh(m.k * 5 + Math.floor(V.time / 90)) < 0.2) { m.hk = V.time; m.honkUntil = V.time + 1.2; V.events.push({ type: 'honk', pan: -0.5, variant: m.k + 1 }); }
    if (dz < 5 || dz > 230) continue;
    const p = pOf(dz); if (p <= 0.01 || p >= 2) continue;
    const th = envD(V.dist + dz);
    if (m.type === 'tractor' && th !== 'country') continue;
    if (m.type === 'ped' && th === 'mountains' && m.k % 3) continue;
    if (m.type === 'ped' && pedHiddenAt(m.s, m.side)) continue;          // come nel 3D: niente pedoni sulla rotonda e sull'asfalto allargato
    push(dz, () => {
      const yb = H + p * (180 - H), cx = cxAt(p), rwid = rh(p);
      if (m.type === 'ped') { const x = cx + m.side * (rwid + 1 + p * 8 + (th === 'city' ? 4 : 10) + m.off * p * ZM); if (x > -40 && x < 360) drawPed(p, x, yb, m); }
      else if (m.type === 'car') drawCar(p, lane(p, cx, rwid, moverLane(m, dz)), yb, m, m.front);
      else if (m.type === 'bike') drawCyclistNpc(p, lane(p, cx, rwid, moverLane(m, dz)), yb, m, m.front);
      else if (m.type === 'tractor') drawTractor(p, lane(p, cx, rwid, moverLane(m, dz)), yb);
    });
  }
  // persone sulle strisce e persone ferme sul bordo (patch «movimento», dic 2026)
  for (const q of V.traffic ? crossPeds : []) {
    if (q.st === 'gone' || hiddenAt(q.zc) || !junctionOn(q.jn)) continue;
    const dz = (((q.zc - V.dist) % TRACK) + TRACK) % TRACK; if (dz < 5 || dz > 200) continue; const p = pOf(dz); if (p <= 0.01 || p >= 2) continue;
    push(dz, () => { const yb = H + p * (180 - H), x = cxAt(p) + q.x / RH * rh(p); if (x > -40 && x < 360) drawPed(p, x, yb, { k: q.k, sh: q.sh, side: 1, vel: 1, still: q.st !== 'cross' }); });
  }
  for (const q of V.traffic ? idlers : []) {
    if (hiddenAt(q.z)) continue;
    const dz = (((q.z - V.dist) % TRACK) + TRACK) % TRACK; if (dz < 5 || dz > 200) continue; const p = pOf(dz); if (p <= 0.01 || p >= 2) continue;
    push(dz, () => { const yb = H + p * (180 - H); for (let i = 0; i < q.n; i++) { const x = cxAt(p) + q.side * (rh(p) + 1 + p * 8 + 6 + i * 16 * p * ZM); if (x > -40 && x < 360) drawPed(p, x, yb, { k: q.k + i, sh: q.sh[i], side: q.side, vel: 1, still: true, dog: q.kind === 'dog' && i === 0 }); } });
  }
  for (const h of hazards) {
    if (!V.hazards) break;
    if (h.type === 'island' || hiddenAt(h.z)) continue;
    const dz = (((h.z - V.dist) % TRACK) + TRACK) % TRACK; if (dz < 3 || dz > 200) continue;
    const p = pOf(dz); if (p <= 0.01) continue;
    push(dz, () => { const yb = H + p * (180 - H), rwid = rh(p); drawHazard(h, p, lane(p, cxAt(p), rwid, h.lane), yb, rwid); });
    if (h.type === 'works') { const d2 = dz + 40; if (d2 < 200) { const p2 = pOf(d2); push(d2, () => { const yb = H + p2 * (180 - H); drawSign(p2, cxAt(p2) + (rh(p2) + 6 + p2 * 10), yb); }); } }
  }
  for (const x of crossers) {
    if (hiddenAt(x.zc)) continue;
    const dz = (((x.zc - V.dist) % TRACK) + TRACK) % TRACK; if (dz < 8 || dz > 200) continue;
    const th = envD(V.dist + dz); if (th === 'mountains') continue;
    const p = pOf(dz); if (p <= 0.01) continue;
    const u = crosserU(x);
    push(dz - 0.5, () => { const yb = H + p * (180 - H), px = cxAt(p) + u * rh(p) * 1.2; if (px > -80 && px < 400) drawCarSide(p, px, yb, '#' + (hex(x.col).map(v => v.toString(16).padStart(2, '0')).join('')), x.vx > 0); });
  }
  for (const jn of junctions) {                    // semafori, stop e precedenze a bordo strada
    const dz = (((jn.zc - 8 - V.dist) % TRACK) + TRACK) % TRACK; if (dz < 3 || dz > 200) continue;
    const th = envD(V.dist + dz); if (th === 'mountains') continue;
    const p = pOf(dz); if (p <= 0.01) continue;
    push(dz, () => { const yb = H + p * (180 - H), rwid = rh(p), cx = cxAt(p); drawStopLine(p, cx, yb, rwid); drawJunction(jn, p, cx + rwid * 1.18, yb); });
  }
  /* rotonde e immissioni: asfalto, isola, corsia di accelerazione e le auto */
  const gs = (z1, z2, mL, mR, col) => {            // rettangolo di terreno tra due distanze lungo il percorso e due posizioni laterali (m, + a destra)
    let a = (((z1 - V.dist) % TRACK) + TRACK) % TRACK, b = a + (z2 - z1); if (a > TRACK - 40) { a -= TRACK; b -= TRACK; }
    const n = Math.max(3.2, Math.min(a, b)), fr = Math.min(215, Math.max(a, b)); if (fr <= n + 0.01) return;
    const pn = pOf(n), pf = pOf(fr), pm = (pn + pf) / 2;
    push(fr + 0.01, () => { const yn = H + pn * (180 - H), yf = H + pf * (180 - H), xl = cxAt(pm) + mL / RH * rh(pm), xr = cxAt(pm) + mR / RH * rh(pm); R(xl, yf, xr - xl, yn - yf + 0.7, col); });
  };
  const disc = (zc, mc, rad, col, n) => { for (let i = 0; i < n; i++) { const a = -rad + 2 * rad * i / n, b = -rad + 2 * rad * (i + 1) / n, mid = (a + b) / 2, hw = Math.sqrt(Math.max(0, rad * rad - mid * mid)); gs(zc + a, zc + b, mc - hw, mc + hw, col); } };
  const asph = palette().road1, fp = FLARE.pts;
  for (const f of features) {                      // allargamento sul lato contromano delle rotonde (layout3d FLARE): comincia 50 m prima del centro
    const rel = wrapD(f.zc - V.dist); if (f.type !== 'round' || rel < -40 || rel > 215 - fp[0][0] || envD(V.dist + rel) === 'mountains') continue;
    for (let u = fp[0][0]; u < fp[fp.length - 1][0]; u += 2) { const e = Math.max(flareW(u), flareW(u + 2), ...fp.filter(([q]) => q > u && q < u + 2).map(([, q]) => q)); if (e > 0.05) gs(f.zc + u, f.zc + u + 2, FLARE.side < 0 ? -RH - e : RH - 0.05, FLARE.side < 0 ? -RH + 0.05 : RH + e, asph); }
  }
  for (const f of features) {
    const rel = wrapD(f.zc - V.dist); if (rel < -30 || rel > 215) continue;
    const th = envD(V.dist + rel); if (th === 'mountains') continue;
    if (f.type === 'round') {
      disc(f.zc, RING_X, 9.8, asph, 14); gs(f.zc - 4, f.zc + 4, 9, 45, asph); gs(f.zc - 4, f.zc + 4, -45, -9, asph);
      disc(f.zc, RING_X, 1.9, '#d2d2da', 6); disc(f.zc, RING_X, 1.55, '#4f9a45', 6);
      if (rel > 4) { const p = pOf(rel); push(rel - 0.3, () => { const S = 36 * p * ZM, yb = H + p * (180 - H), x = cxAt(p) + RING_X / RH * rh(p); R(x - .12 * S, yb - 1.6 * S, .25 * S, 1.6 * S, '#6b4a2b'); R(x - .95 * S, yb - 3.2 * S, 1.9 * S, 1.8 * S, '#2f7a30'); R(x - .6 * S, yb - 4.1 * S, 1.2 * S, 1.0 * S, '#3f8f3a'); }); }
    } else {
      const zs = f.zc - 98; gs(zs - 8, zs, 6, 46, asph);
      for (let z = zs - 4; z < f.zc + 12; z += 6) { gs(z, z + 6, 3.9, 7.7, asph); if ((((z - zs + 4) / 6) | 0) % 2 === 0) gs(z, z + 3, 3.75, 3.95, '#f4f4f4'); }
    }
  }
  for (const c of autos) {
    if (!c.vis || hiddenAt(c.z)) continue;
    const dz = (((c.z - V.dist) % TRACK) + TRACK) % TRACK; if (dz < 5 || dz > 215) continue;
    const th = envD(V.dist + dz); if (th === 'mountains') continue;
    const p = pOf(dz); if (p <= 0.01) continue;
    push(dz - 0.4, () => {
      const yb = H + p * (180 - H), x = cxAt(p) + c.m / RH * rh(p); if (x < -80 || x > 400) return; const ch = Math.cos(c.h);
      if (ch > 0.55) drawCar(p, x, yb, { col: c.col, k: c.k, body: shortBodyOf(c.k) }, false); else if (ch < -0.55) drawCar(p, x, yb, { col: c.col, k: c.k, body: shortBodyOf(c.k) }, true); else drawCarSide(p, x, yb, c.col, Math.sin(c.h) < 0);
    });
  }
  return list;
}
/** logica del mondo: ostacoli, salto, sterzo automatico. dt in secondi reali. */
/* Regole del traffico.
   ALLENAMENTO (V.auto = true): il ciclista ha sempre la precedenza e sta a destra. Nessuno lo urta mai: le auto che lo superano gli
   passano larghe, quelle agli incroci aspettano sul bordo finché non è passato, buche e lavori li evita da solo.
   GIOCO (V.auto = false, tastiera): tutto vale. Auto, ciclisti, trattori, auto agli incroci, buche e lavori possono colpirlo. */
const HALF_W = { car: 0.28, bike: 0.12, tractor: 0.25 };      // mezza larghezza dei mezzi in unità di corsia (3,8 m), con un po' di margine: auto 2,1 m, bici col ciclista 0,7 m, trattore 1,9 m
const wrapD = d => ((d + TRACK / 2) % TRACK + TRACK) % TRACK - TRACK / 2;
/** distanza (m) di un mezzo dal ciclista: positiva = davanti */
export function moverRel(m) { return wrapD(m.s - V.dist); }
/** posizione laterale di un mezzo in unità di corsia (x / 3,8 m): dal 4 dic 2026 la decide il mezzo stesso (js/traffic.js), comprese le manovre */
export function moverLane(m) { return m.x / RH; }
/** il mezzo c'è adesso (i trattori solo in campagna, niente nella zona libera della partenza…) */
export const moverOn = m => m.type === 'ped' ? !hiddenAt(m.s) : !!m.active;
/** pedoni vicino alle rotonde (3D e Pixel 2D): entro 30 m non ci sono (le auto che girano tagliano il marciapiede, ~25 m per tornare nella riga);
 *  sul lato contromano (lat con lo stesso segno di FLARE.side) neanche dove il marciapiede è sotto l'asfalto allargato (layout3d FLARE) */
export function pedHiddenAt(d, lat = 0) {
  const p = FLARE.pts;
  return features.some(f => { if (f.type !== 'round') return false; const u = wrapD(d - f.zc); return Math.abs(u) < 30 || FLARE.side * lat > 0 && u > p[0][0] - 2 && u < p[p.length - 1][0] + 2; });
}
/** muso girato (rad) come lo disegna il 3D, solo disegno (5 dic 2026, scelta di Elia): al più yawMax (un mezzo lungo si gira meno) e mai tanto
 *  da far uscire uno spigolo dall'asfalto. Il mezzo gira attorno al suo centro, quindi in un cambio di riga muso e coda sporgono di hl·sin:
 *  un autobus che parte in sorpasso dal bordo destro allargava la coda fuori strada fino a 0,3 m. Alle rotonde (entro 60 m) basta yawMax:
 *  lì ci sono la piazza e l'allargamento (layout3d FLARE), controllati da test/mezzi.test.js. */
export function drawYaw(m) {
  const ym = m.body ? Math.min(0.5, 1 / m.hl) : 0.5, h = Math.max(-ym, Math.min(ym, m.hd || 0));
  if (!m.hl || !h) return h;
  const room = (RH - Math.abs(m.x) - m.hw) / m.hl;
  if (room >= Math.abs(Math.sin(h)) || features.some(f => f.type === 'round' && Math.abs(wrapD(m.s - f.zc)) < 60)) return h;
  const lim = room <= 0 ? 0 : Math.asin(room);
  return Math.max(-lim, Math.min(lim, h));
}
/** posizione laterale (−3…+3) di un'auto che attraversa; in allenamento le auto in attesa restano ferme sul bordo */
/** posizione laterale (unità di 1,2 corsie; ±1 circa = bordo strada) di un'auto che attraversa: ognuna guida da sola */
export function crosserU(x) { return x.u; }
/* ---------- incroci: semafori, stop, precedenze. In allenamento il ciclista ha sempre la precedenza (il semaforo gli si fa trovare verde, le auto aspettano); nel gioco valgono le regole ---------- */
const LINE = -1.55, LIGHT_P = 40;
/** quando il ciclista è in un tratto di montagna gli incroci non si vedono e non contano */
export function junctionOn(jn) { const th = envD(V.dist + jn.rel); return th !== 'mountains'; }
/** stato del semaforo: {main: per chi pedala, cross: per le auto che attraversano}; null se l'incrocio non ha semaforo */
export function lightOf(jn) {
  if (jn.kind !== 'light') return null;
  if (V.auto && jn.rel > -12 && (jn.rel < 45 || (jn.rel < 160 && V.capV < 0.9 * (V.vSolo || V.speed || 1)))) return { main: 'green', cross: 'red' };      // anche se il ciclista è in coda dietro a chi aspetta il verde
  const t = (((V.time + jn.lo) % LIGHT_P) + LIGHT_P) % LIGHT_P;
  return { main: t < 22 ? 'green' : t < 25 ? 'yellow' : 'red', cross: t >= 27 && t < 36 ? 'green' : t >= 36 && t < 39 ? 'yellow' : 'red' };
}
function crosserBlocked(x) {
  const jn = x.jn, L = lightOf(jn);
  if (L) return L.cross !== 'green';
  return V.auto && jn.rel > -4 && jn.rel < 120 && jn.rel / Math.max(V.speed, 1) < 8;
}
/** prima di entrare sulla strada principale l'auto dell'incrocio guarda il traffico: se un mezzo passa sull'incrocio entro ~3 s aspetta (prima ci finiva dentro) */
function mainTraffic(x) {
  for (const m of movers) {
    if (m.type === 'ped' || !m.active) continue;
    const rel = wrapD(m.s - x.zc) * m.dir, eta = (-rel - m.hl) / Math.max(0.5, m.v);      // rel < 0: sta arrivando all'incrocio
    if (Math.abs(rel) < 6 + m.hl || (rel < 0 && eta < 3.2)) return true;
  }
  for (const c of autos) if (c.vis && c.st === 'merge' && Math.abs(wrapD(c.z - x.zc)) < 45) return true;
  return false;
}
function stepCrosser(x, dt) {
  const d = x.d, jn = x.jn; let p = x.u * d;
  if (p > 9.5) { p = -9.5; for (const o of [x.lead, x.follower]) if (o && Math.abs(o.u * d - p) < 1.3) p = Math.min(o.u * d, p) - 1.3; x.u = d * p; x.wait = 3 + hsh(x.k * 13 + Math.floor(V.time)) * 7; x.stopped = false; x.sw = 0; }      // è uscita dal lato opposto: dopo una pausa ricompare da lontano
  if (x.wait > 0) { x.wait -= dt; return; }
  const hurry = V.auto && Math.abs(p * 1.2) < 1.1 && jn.rel > -6 && jn.rel < 80, np = p + Math.abs(x.vx) * (hurry ? 1.8 : 1) * dt;
  let lim = Infinity;
  if (p < LINE + 0.02) {
    if (!x.stopped && jn.kind !== 'light' && np >= LINE) { x.stopped = true; x.sw = jn.kind === 'stop' ? 2.2 : 0.7; }
    if (x.sw > 0) { x.sw -= dt; lim = LINE; } else if (crosserBlocked(x) || mainTraffic(x)) lim = LINE;
  }
  for (const o of [x.lead, x.follower]) if (o) { const q = o.u * d; if (q > p) lim = Math.min(lim, q - 1.2); }      // due auto dello stesso lato non si sovrappongono: chi sta dietro si accoda
  x.u = d * Math.max(p, Math.min(np, lim));
}
/* ---------- rotonde e immissioni: come girano e si fermano le auto ---------- */
function featureOn(f) { const th = envD(V.dist + f.rel); return th !== 'mountains'; }
const normA = a => { a %= 2 * Math.PI; return a > Math.PI ? a - 2 * Math.PI : a <= -Math.PI ? a + 2 * Math.PI : a; };
/** bordi dell'isola della rotonda (m, + a destra): centro -0,95, raggio 1,52. Chi va nel mio senso passa a destra, chi viene contromano a sinistra */
const ISLE = { l: -2.47, r: 0.57 };
/** riga di chi passa accanto all'isola: largo hw (m), di solito sulla riga home (m dalla mezzeria) */
const isleX = (dir, hw, home) => dir > 0 ? Math.max(home, ISLE.r + 0.25 + hw + 0.05) : -Math.max(home, -ISLE.l + 0.25 + hw + 0.05);
/** mezza larghezza (m, di lato) dell'auto della rotonda all'angolo phi: è lunga 4,2 m lungo la circonferenza (prima seno e coseno erano scambiati) */
const ringHW = phi => 2.1 * Math.abs(Math.sin(phi)) + 1.05 * Math.abs(Math.cos(phi));
/** l'auto della rotonda all'angolo phi occupa la striscia di chi va dritto sulla riga x (mezza larghezza hw, più 15 cm)? */
const ringTouches = (phi, x, hw) => Math.abs(RING_X + RING_R * Math.cos(phi) - x) < ringHW(phi) + hw + 0.15;
/** tratti dell'anello (angoli) che occupano la striscia della riga x: calcolati una volta per riga */
const RING_SPANS = new Map();
function ringSpans(x, hw) {
  const key = Math.round(x * 10) + ':' + Math.round(hw * 20); let out = RING_SPANS.get(key); if (out) return out;
  const N = 720, on = i => ringTouches(-Math.PI + (i + 0.5) * 2 * Math.PI / N, x, hw); out = [];
  let st = -1; const first = on(0);
  for (let i = 0; i < N; i++) { const t = on(i); if (t && st < 0) st = i; if (!t && st >= 0) { out.push([st, i]); st = -1; } }
  if (st >= 0) { if (first && out.length) out[0][0] = st - N; else out.push([st, N]); }      // il tratto che passa da -π a π è uno solo
  out = out.map(([i0, i1]) => [-Math.PI + i0 * 2 * Math.PI / N, -Math.PI + i1 * 2 * Math.PI / N]);
  RING_SPANS.set(key, out); return out;
}
/** righe (m) e mezze larghezze di chi passa accanto all'isola: dove l'anello le incrocia, chi gira non si ferma */
const RING_LANES = [...new Map([...Object.values(BODY).flatMap(b => [[1, b.hw, HOME.car], [-1, b.hw, HOME.car]]), [1, TSIZE.bike[1], HOME.bike], [1, TSIZE.tractor[1], HOME.tractor], [-1, TSIZE.bike[1], HOME.bike]]
  .map(([d, hw, h]) => { const x = isleX(d, hw, h); return [x + ':' + hw, { x, hw }]; })).values()];      // ogni carrozzeria (dall'utilitaria all'autobus) con la sua larghezza
/** l'auto della rotonda all'angolo phi è sopra una delle corsie della strada (o su quella del ciclista)? */
function ringOnBand(phi) {
  for (const l of [...RING_LANES, { x: V.lat * 0.7 * RH, hw: 0.35 }]) if (ringTouches(phi, l.x, l.hw)) return true;
  return false;
}
/** chi va dritto sulla strada (mezzi e, in allenamento, il ciclista) passerà sulla sua striscia mentre l'auto all'angolo phi (velocità w rad/s)
 *  la occuperebbe? Allora l'auto della rotonda aspetta prima di entrarci, fuori dalla strada. Se è già sopra, prosegue e la libera. */
function moverCrossing(f, phi, w) {
  const goers = [];
  for (const m of movers) {
    if (m.type === 'ped' || !m.active) continue;
    const rel = wrapD(m.s - f.zc); if (Math.abs(rel) > 70) continue;
    goers.push({ x: m.x, hw: m.hw, rel, v: m.v * m.dir, hl: m.hl + 1.05 });
  }
  const rr = wrapD(V.dist - f.zc);
  if (V.auto) goers.push({ x: V.lat * 0.7 * RH, hw: 0.35, rel: rr, v: Math.max(V.speed, 1), hl: 0.9 + 1.05, rider: rr > -110 && rr < 16 && -rr / Math.max(V.speed, 1) < 9 });
  if (ringOnBand(phi)) return false;      // se l'auto della rotonda è già sopra una corsia della strada non si ferma lì in mezzo: prosegue e la libera
  for (const g of goers) {
    for (const [p0, p1] of ringSpans(g.x, g.hw)) {
      const ahead = ((p0 - phi) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); if (ahead > 2.4) continue;
      const t0 = ahead / w, t1 = (ahead + p1 - p0) / w;                                      // quando l'auto della rotonda occuperebbe la striscia
      if (g.rider) return true;                                                              // in allenamento il ciclista in arrivo (entro ~9 s) ha sempre la precedenza
      const zp = RING_R * Math.sin((p0 + p1) / 2), eta = (zp - g.rel) / (g.v || 1), half = g.hl / Math.max(0.3, Math.abs(g.v || 1));
      if (eta + half > t0 - 0.3 && eta - half < t1 + 0.3) return true;
      if (Math.abs(g.v) < 0.3 && Math.abs(zp - g.rel) < g.hl + 1) return true;              // fermo proprio lì sopra
    }
  }
  return false;
}
function stepAuto(c, dt) {
  const f = c.f;
  if (c.kind === 'ring') {
    // chi gira lascia passare chi va dritto: i mezzi della strada e, in allenamento, il ciclista (prima aspettava il ciclista fermo sulla corsia di ciclisti e trattori)
    // aspettare vuol dire non entrare sulla strada: fuori dalle corsie l'auto avanza fino al bordo (così chi la segue non resta in mezzo alla strada)
    const np = normA(c.phi + c.w * dt), onBand = ringOnBand(c.phi); let wait = moverCrossing(f, c.phi, c.w), stop = false;
    for (const o of autos) if (o !== c && o.f === f && o.kind === 'ring') {
      const d = normA(o.phi - np);
      if (d > 0 && d < 0.8) stop = true;                                       // non tampona chi lo precede
      else if (!onBand && o.held && d > 0 && d < 2.8) wait = true;             // e se chi lo precede è fermo poco più avanti non entra nelle corsie per restarci in mezzo
    }
    c.held = stop || wait;
    if (!stop && !(wait && !onBand && ringOnBand(np))) c.phi = np;
    c.z = f.zc + RING_R * Math.sin(c.phi); c.m = RING_X + RING_R * Math.cos(c.phi); c.h = c.phi; return;
  }
  const zs = f.zc - 94, ze = f.zc + 12;
  // una alla volta: la seconda auto della stessa immissione parte solo quando la prima è già sulla strada (prima facevano la stessa curva una dentro l'altra)
  if (c.st === 'wait') { c.vis = false; c.t -= dt; const r = wrapD(zs - V.dist), busy = autos.some(o => o !== c && o.f === f && (o.st === 'in' || o.st === 'ramp' || o.st === 'merge')); if (c.t <= 0 && !busy && (r > 180 || r < -100)) { c.st = 'in'; c.s = 0; c.vis = true; c.m = 40; c.z = zs - 4; c.h = Math.PI / 2; } return; }      // parte dall'inizio della curva (prima per un fotogramma restava dov'era sulla strada)
  if (c.st === 'in') {                                                           // dalla strada laterale alla corsia di accelerazione, in curva
    c.s = Math.min(1, c.s + 5.5 * dt / 55); const t = c.s, q = 1 - t;
    c.m = q * q * 40 + 2 * q * t * 5.8 + t * t * 5.8; c.z = q * q * (zs - 4) + 2 * q * t * (zs - 4) + t * t * (zs + 10); c.h = Math.atan2(68.4 * q, 28 * t);
    if (t >= 1) { c.st = 'ramp'; c.v = 5.5; c.h = 0; } return;
  }
  // in allenamento chi si immette lascia passare il ciclista; e sempre chi arriva sulla strada nel mio senso: auto, ciclisti e trattori (prima ci entrava dentro)
  const laneBusy = movers.some(m => m.type !== 'ped' && m.active && m.dir > 0 && m !== c.ag && (() => { const dz = wrapD(m.s - c.z); return dz > -45 && dz < 22; })());
  const r2 = wrapD(ze - V.dist), blocked = (V.auto && r2 > -12 && r2 / Math.max(V.speed, 1) < 12) || (c.st === 'ramp' && laneBusy);
  if (c.st === 'ramp') {
    const vmax = blocked ? Math.sqrt(2 * 3.5 * Math.max(0, ze - c.z)) : 12;
    c.v = Math.min(c.v + 1.6 * dt, vmax); c.z = Math.min(c.z + c.v * dt, blocked ? ze : 1e9); c.m = 5.8; c.h = 0;
    if (!blocked && c.z >= ze - 18) { c.st = 'merge'; c.mt = 0; } return;
  }
  if (c.st === 'merge') {
    const shift = 5.8 - HOME.car;                                                  // dalla corsia di accelerazione al centro della corsia nel mio senso
    c.mt += dt; const k = Math.min(1, c.mt / 3.5), dm = -shift * 6 * k * (1 - k) / 3.5;
    c.v = Math.min(c.v + 1.6 * dt, 13); c.z += c.v * dt; c.m = 5.8 - shift * k * k * (3 - 2 * k); c.h = Math.atan2(-dm, c.v);
    if (k >= 1) { c.st = 'free'; c.h = 0; c.vis = false; Object.assign(c.ag, { s: ((c.z % TRACK) + TRACK) % TRACK, x: c.m, xT: HOME.car, xv: 0, v: c.v, st: 'line', chain: null }); }
    return;
  }
  // sulla strada guida come gli altri mezzi (js/traffic.js, la sua c.ag): qui la si segue soltanto e la si rimette in attesa quando è lontana
  c.z = c.ag.s; c.m = c.ag.x; c.vis = false;
  const d = wrapD(c.z - V.dist); if (d > 260 || d < -80) { c.st = 'wait'; c.t = 6 + hsh(c.k + Math.floor(V.time)) * 10; }
}
/* Partenza libera: dopo ogni partenza o ripartenza (salto di posizione) la strada intorno al ciclista resta senza ostacoli, auto e incroci con auto,
   così non si parte mai dentro un cantiere o davanti a un camion che copre tutto lo schermo. La zona sparisce da sola quando il ciclista l'ha lasciata. */
const CLEAR_BACK = 20, CLEAR_AHEAD = 50;
export function clearStart(dist = V.dist) { V.clearAt = dist; V._ld = dist; V.clearGen = (V.clearGen || 0) + 1; }      // clearGen: numero di partenze, così il 3D sa quando rifare i pezzi di mondo anche se la distanza è la stessa di prima
/** true se la posizione z (m lungo il percorso, anche oltre un giro) cade nella zona libera della partenza */
export function hiddenAt(z) { if (V.clearAt == null) return false; const rel = wrapD(z - V.clearAt); return rel >= -CLEAR_BACK && rel <= CLEAR_AHEAD; }
/** true se un pezzo di mondo centrato in mid (mezza lunghezza half) tocca la zona libera */
export function zoneTouches(mid, half, at = V.clearAt) { if (at == null) return false; const rel = wrapD(mid - at); return rel >= -CLEAR_BACK - half && rel <= CLEAR_AHEAD + half; }
/* ---------- traffico con stato (js/traffic.js): cosa vuole ogni mezzo in questo mondo ---------- */
const AGENTS = movers.filter(m => m.type !== 'ped');
const RIDER = { s: 0, v: 0, vSolo: 0, x: 2.8, st: 'line', chain: null };
const RBOX = { ref: RIDER, type: 'rider', hl: 0.9, hw: 0.35, dir: 1, s: 0, x: 2.8, v: 0 };
const AGENT0 = AGENTS.map(a => ({ ...a })), AUTO0 = autos.map(c => ({ ...c })), CROSS0 = crossers.map(c => ({ ...c })), JN0 = junctions.map(j => ({ ...j })), RIDER0 = { ...RIDER };
/** traffico come all'avvio (seduta nuova, test): mezzi al loro posto, nessun sorpasso a metà, auto di rotonde e immissioni ferme dove partono */
export function resetTraffic() {
  const back = (o, o0) => { for (const k of Object.keys(o)) if (!(k in o0)) delete o[k]; Object.assign(o, o0); };
  AGENTS.forEach((a, i) => back(a, AGENT0[i])); autos.forEach((c, i) => back(c, AUTO0[i])); crossers.forEach((c, i) => back(c, CROSS0[i])); junctions.forEach((j, i) => back(j, JN0[i])); back(RIDER, RIDER0);
}
/** ambiente e pendenza (nel verso di marcia di chi è lì) alla distanza rel dal ciclista */
const envRel = rel => envD(V.dist + rel);      // distanza assoluta: il giro dei 4 ambienti ha lo stesso periodo del giro del traffico (3600 m), il workout no
const gradeRel = rel => ROUTE && ROUTE.gradeAt ? ROUTE.gradeAt(V.dist + rel) : V.slope;
const CAR_V0 = { city: 13.5, country: 19, hills: 16.5, mountains: 14.5 };      // m/s: 49, 68, 59, 52 km/h (strada di paese, provinciale, collina, montagna)
const TCTX = {
  active(a) {
    if (a.ramp) return a.ramp.st === 'free' && !hiddenAt(a.s);
    if (hiddenAt(a.s)) return false;
    if (a.type === 'tractor' && envRel(wrapD(a.s - V.dist)) !== 'country') return false;
    if (a.body === 'bus') {                           // autobus di città solo in paese, corriera ovunque tranne in montagna: compaiono e spariscono sempre dove non si vede
      const rel = wrapD(a.s - V.dist), seen = rel > -40 && rel < 260, env = envRel(rel), ok = a.coach ? env !== 'mountains' : env === 'city';
      if (a.active ? !ok && !seen : !ok || seen) return false;
    }
    if (!a.active) {                                   // ricompare solo dove c'è posto (mai dentro un altro o addosso al ciclista)
      const hx = a.dir * (HOME[a.type] + (a.xo || 0));
      for (const b of AGENTS) if (b !== a && b.active && Math.abs(wrapD(b.s - a.s)) < a.hl + b.hl + 6 && Math.abs(b.x - hx) < a.hw + b.hw + 1) return false;
      if (Math.abs(wrapD(RBOX.s - a.s)) < a.hl + 8 && Math.abs(RBOX.x - hx) < a.hw + 2) return false;
      a.x = a.xT = hx; a.xv = 0; a.v = this.desired(a); a.st = 'line'; a.chain = null;
    }
    return true;
  },
  desired(a) {
    const rel = wrapD(a.s - V.dist), th = envRel(rel), g = gradeRel(rel) * a.dir;
    let v = a.type === 'car' ? CAR_V0[th] * a.pers * (a.vf || 1) : a.type === 'tractor' ? Math.max(3, 7.2 * a.pers - 0.3 * Math.max(0, g)) : Math.min(15, Math.max(2.5, speedFor(a.P || 160, g, 1 - (a.draft || 0))));
    for (const f of features) if (f.type === 'round' && featureOn(f) && Math.abs(wrapD(a.s - f.zc)) < 45) v = Math.min(v, a.type === 'car' ? 8.5 : 7.5);      // in rotonda si rallenta
    return v;
  },
  home(a) {
    let x = a.dir * (HOME[a.type] + (a.xo || 0));
    for (const f of features) if (f.type === 'round' && featureOn(f)) { const d = Math.abs(wrapD(a.s - f.zc)); if (d < 24) x += (isleX(a.dir, a.hw, HOME[a.type]) - x) * clamp((24 - d) / 12, 0, 1); }
    return x;
  },
  /** dove non si sorpassa: invadendo la corsia opposta mai vicino a incroci, rotonde e immissioni; restando nella propria (ciclisti) solo non in rotonda */
  noPass(a, xp) {
    const cross = a.dir * xp - a.hw < (a.type === 'car' || a.type === 'tractor' ? 0.15 : -0.3);      // una bici può stare sulla mezzeria senza invadere l'altra corsia
    for (const f of features) { if (!featureOn(f)) continue; const d = wrapD(f.zc - a.s) * a.dir; if (f.type === 'round' ? d > -20 && d < (cross ? 110 : 40) : cross && d > -25 && d < 120) return true; }
    if (cross) for (const jn of junctions) { if (!junctionOn(jn)) continue; const d = wrapD(jn.zc - a.s) * a.dir; if (d > -20 && d < 90) return true; }
    return false;
  },
  /** vicino a una rotonda (lì il ciclista vero non sorpassa mai contromano, neanche dopo una lunga coda) */
  ring(a) { for (const f of features) if (f.type === 'round' && featureOn(f)) { const d = wrapD(f.zc - a.s) * a.dir; if (d > -20 && d < 110) return true; } return false; },
  /** i ciclisti scansano le buche spostandosi un po' a sinistra (le auto ci passano sopra) */
  dodge(a) {
    if (a.type !== 'bike' || !V.hazards) return null;
    const home = this.home(a);
    for (const h of hazards) {
      if (h.type !== 'pothole' || hiddenAt(h.z)) continue; const d = wrapD(h.z - a.s) * a.dir; if (d < -1.5 || d > 12) continue;
      const hx = h.lane * RH, hw = h.w / 2 * RH; if (Math.abs(home - hx) >= hw + a.hw + 0.15) continue;
      const left = hx - a.dir * (hw + a.hw + 0.25); if (Math.abs(left - home) < 1.0) return left;
    }
    return null;
  }
};
/** tutto ciò che sta fermo o è mosso da altri sulla strada: il ciclista, cantieri, isole, auto degli incroci, delle rotonde e delle immissioni, semafori rossi */
function roadBoxes() {
  const out = [RBOX];
  if (V.hazards) for (const h of hazards) { if (h.type !== 'works' || hiddenAt(h.z)) continue; out.push({ s: h.z, x: h.lane * RH, hl: 0.6, hw: h.w / 2 * RH, v: 0, dir: 0, type: 'box', obst: true, ref: h }); }
  for (const f of features) if (f.type === 'round' && featureOn(f)) out.push({ s: f.zc, x: (ISLE.l + ISLE.r) / 2, hl: 1.55, hw: (ISLE.r - ISLE.l) / 2, v: 0, dir: 0, type: 'island', ref: f });
  if (!V.traffic) return out;
  for (const x of crossers) { if (hiddenAt(x.zc) || !junctionOn(x.jn)) continue; const lat = x.u * RH * 1.2; if (Math.abs(lat) < RH + 3) out.push({ s: x.zc, x: lat, hl: 1.0, hw: 2.1, v: 0, dir: 0, type: 'box', ref: x }); }
  for (const c of autos) {
    if (!c.vis || hiddenAt(c.z) || !featureOn(c.f)) continue;
    if (c.kind === 'ring') { if (Math.abs(c.m) < RH + 3) { const ch = Math.abs(Math.cos(c.h)), sh = Math.abs(Math.sin(c.h)); out.push({ s: c.z, x: c.m, hl: 2.1 * ch + 1.05 * sh, hw: ringHW(c.h), v: 0, dir: 0, type: 'ring', ref: c }); } }
    else if (c.st === 'merge' || c.st === 'ramp') out.push({ s: c.z, x: c.m, hl: 2.1, hw: 1.05, v: c.v || 0, dir: 1, type: 'car', ref: c });
  }
  // semaforo rosso o giallo: chi arriva nel suo verso si ferma alla linea, 8 m prima del centro dell'incrocio (chi è già troppo vicino per fermarsi passa: soft)
  for (const jn of junctions) {
    if (jn.kind !== 'light' || !junctionOn(jn)) continue; const L = lightOf(jn); if (L.main === 'green') continue;
    const key = jn.zc + ':' + Math.floor((V.time + jn.lo) / LIGHT_P);      // un giallo/rosso alla volta: chi ha deciso di passare non cambia idea
    out.push({ s: jn.zc - 8.3, x: RH / 2, hl: 0.3, hw: RH / 2, v: 0, dir: 0, type: 'box', only: 1, soft: true, key: key + '+', ref: jn.lineF || (jn.lineF = { jn }) });
    out.push({ s: jn.zc + 8.3, x: -RH / 2, hl: 0.3, hw: RH / 2, v: 0, dir: 0, type: 'box', only: -1, soft: true, key: key + '-', ref: jn.lineB || (jn.lineB = { jn }) });
  }
  for (const p of crossPeds) if (p.st === 'cross') out.push({ s: p.zc, x: 0, hl: 1.2, hw: RH, v: 0, dir: 0, type: 'ped', ref: p });      // pedone sulle strisce: si fermano tutti
  return out;
}
/** scia dei ciclisti del gioco: dietro a un altro ciclista (o al ciclista vero) entro 8 m, quasi sulla stessa riga */
function npcDraft() {
  for (const a of AGENTS) {
    if (a.type !== 'bike' || !a.active) continue; let d = 0;
    for (const b of AGENTS) { if (b === a || b.type !== 'bike' || !b.active || b.dir !== a.dir) continue; const gap = wrapD(b.s - a.s) * a.dir - a.hl - b.hl; if (gap > -0.2 && gap < 8 && Math.abs(b.x - a.x) < 0.55) d = Math.max(d, 0.3 * clamp((8 - gap) / 7, 0, 1)); }
    if (a.dir > 0) { const gr = wrapD(RBOX.s - a.s) - a.hl - RBOX.hl; if (gr > -0.2 && gr < 8 && Math.abs(RBOX.x - a.x) < 0.55) d = Math.max(d, 0.3 * clamp((8 - gr) / 7, 0, 1)); }
    a.draft = d;
  }
}
/** ciclisti del gioco: cadenza vera, in piedi in salita (ognuno dalla sua pendenza), fermi sui pedali e raccolti in discesa */
function npcAnim(a, dt) {
  if (a.type !== 'bike') return;
  const g = gradeRel(wrapD(a.s - V.dist)) * a.dir;
  a.stand = a.v > 1 && g > a.standG; a.tuck = g < -3 && a.v > 9;
  a.cad = a.tuck ? 0 : clamp(a.cad0 - Math.max(0, g) * 2.2 - (a.stand ? 12 : 0), 55, 105);
  a.phase += a.cad / 60 * 2 * Math.PI * dt;
}
/* ---------- pedoni: camminano sul marciapiede, attraversano sulle strisce, alcuni stanno fermi ---------- */
/** sulle strisce (8 m prima e dopo ogni incrocio): una persona per incrocio aspetta sul bordo e attraversa quando le auto possono fermarsi
 *  con calma; il ciclista vero non si ferma mai (attraversano solo se è ad almeno 9 s e 60 m, o già passato). Ai semafori: col rosso della strada. */
export const crossPeds = [];
const PED_CURB = RH + 0.95;                     // dove aspetta (m dalla mezzeria), fuori dal passo di chi cammina sul marciapiede
for (const jn of junctions) { const k = 6800 + jn.j, side = hsh(k) < 0.5 ? -1 : 1, from = hsh(k + 1) < 0.5 ? -1 : 1; crossPeds.push({ jn, k, zc: jn.zc + side * 6.2, from, x: from * PED_CURB, st: 'gone', t: 3 + hsh(k + 2) * 12, sp: 1.15 + hsh(k + 3) * 0.35, sh: ['#e8e8e8', '#3a6fd9', '#d93a3a', '#3aa05a', '#e8b83a', '#8a3ad9'][Math.floor(hsh(k + 4) * 6)] }); }
function stepCrossPeds(dt) {
  for (const p of crossPeds) {
    if (p.st === 'gone') { p.t -= dt; if (p.t <= 0) { p.st = 'wait'; p.from = hsh(p.k + Math.floor(V.time)) < 0.5 ? -1 : 1; p.x = p.from * PED_CURB; } continue; }
    if (p.st === 'wait') {
      if (!junctionOn(p.jn) || hiddenAt(p.zc)) continue;
      const L = lightOf(p.jn); if (L && L.main !== 'red') continue;
      const rr = wrapD(p.zc - V.dist); if (!(rr < -8 || (rr > 60 && rr / Math.max(V.speed, 1) > 9))) continue;
      let ok = true;
      for (const a of AGENTS) { if (!a.active) continue; const d = wrapD(p.zc - a.s) * a.dir; if (d > -(a.hl + 2) && d < a.v * a.v / 5 + a.hl + 8) { ok = false; break; } }
      if (ok) for (const c of autos) if (c.vis && Math.abs(wrapD(c.z - p.zc)) < 25) { ok = false; break; }
      if (ok) p.st = 'cross';
      continue;
    }
    p.x -= p.from * p.sp * dt;                                     // attraversa verso l'altro lato
    if (p.x * -p.from > PED_CURB) { p.st = 'gone'; p.t = 10 + hsh(p.k + Math.floor(V.time) * 3) * 25; }
  }
}
/** persone ferme sul bordo (dic 2026, Elia): alla fermata dell'autobus, al tavolino del bar (in città), chi chiacchiera, chi aspetta il cane */
export const idlers = [];
for (let i = 0; i < 28; i++) {
  const k = 7600 + i, z = (i + 0.5 * hsh(k)) / 28 * TRACK, th = envAt(z), r = hsh(k + 1), side = hsh(k + 2) < 0.5 ? -1 : 1;
  if (th === 'mountains' && r < 0.6) continue;
  let kind = r < 0.3 ? 'bus' : r < 0.55 ? 'chat' : r < 0.8 ? 'dog' : 'bar'; if (kind === 'bar' && th !== 'city') kind = 'chat';
  let skip = false; for (const jn of junctions) if (Math.abs(wrapD(z - jn.zc)) < 16) skip = true; for (const f of features) { const u = wrapD(z - f.zc); if (f.type === 'round' ? Math.abs(u) < 30 || side === FLARE.side && u > FLARE.pts[0][0] - 4 && u < FLARE.pts[FLARE.pts.length - 1][0] + 4 : Math.abs(u) < 110) skip = true; } if (skip) continue;      // sul lato contromano delle rotonde c'è l'asfalto allargato
  const n = kind === 'bus' ? 1 + Math.floor(hsh(k + 3) * 3) : kind === 'bar' ? 2 + Math.floor(hsh(k + 3) * 2) : kind === 'chat' ? 2 : 1;
  idlers.push({ k, z, th, side, kind, n, sh: [0, 1, 2, 3].map(j => ['#e8e8e8', '#3a6fd9', '#d93a3a', '#3aa05a', '#e8b83a', '#8a3ad9', '#ff7a1a', '#2c2c34'][Math.floor(hsh(k + 10 + j) * 8)]) });
}
function stepPeds(dt) {
  for (const m of movers) if (m.type !== 'ped') continue; else {
    m.s = ((m.s + m.vel * dt) % TRACK + TRACK) % TRACK;
    // chi cammina sul marciapiede gira attorno a chi sta fermo (persone ferme e chi aspetta sulle strisce): un passo verso la strada
    let near = false; for (const q of idlers) if (q.side === m.side && Math.abs(wrapD(q.z - m.s)) < 2.2) near = true;
    for (const p of crossPeds) if (p.st === 'wait' && Math.sign(p.x) === m.side && Math.abs(wrapD(p.zc - m.s)) < 1.6) near = true;
    m.dodge = (m.dodge || 0) + ((near ? -0.32 : 0) - (m.dodge || 0)) * Math.min(1, dt * 3);
  }
  stepCrossPeds(dt);
}
/** stato del traffico per i test e la revisione (js/traffic.js lo usa per decidere) */
/** postura (patch «movimento», scelte di Elia): in piedi sopra il 4,5% di salita; spingendo sopra il 105% dell'FTP sotto 75 rpm per 2 s (seduti di nuovo sopra 80 rpm
 *  o sotto il 95%); in volata sopra il 150%; in discesa sopra il 2,5% a uovo. V.ftp lo mette main.js (A.ftp). */
function updatePose(dt) {
  const ftp = V.ftp || 250, p = V.power || 0, run = V.running;
  V.grindT = run && p > 1.05 * ftp && V.cad > 0 && V.cad < 75 ? (V.grindT || 0) + dt : 0;
  if (V.grindT >= 2) V.push = true; else if (!run || V.cad > 80 || p < 0.95 * ftp) V.push = false;
  V.sprint = run && p > 1.5 * ftp;
  V.stand = run && (V.slope > 4.5 || V.push || V.sprint);
  V.tuck = run && !V.stand && V.slope < -2.5;
}
export function trafficState() { return { boxes: roadBoxes(), agents: AGENTS, rider: RIDER, ctx: TCTX, L: TRACK }; }
export const HOP_T = 0.42, HOP_H = 0.2;      // salto vero (dic 2026, Elia): 20 cm, 0,42 s in aria (prima quasi 1 m)
export function updateWorld(dt) {
  wkSync();
  if (V._ld == null || Math.abs(V.dist - V._ld) > 15) clearStart(V.dist);        // primo fotogramma o salto di posizione (partenza, ripartenza dal checkpoint, nuovo percorso)
  V._ld = V.dist; if (V.clearAt != null && V.dist - V.clearAt > CLEAR_AHEAD + 15) V.clearAt = null;
  for (const jn of junctions) jn.rel = wrapD(jn.zc - V.dist);
  for (const f of features) f.rel = wrapD(f.zc - V.dist);
  if (V.auto) for (const jn of junctions) if (jn.kind === 'light') {       // allenamento: il semaforo si fa trovare verde quando arrivi
    if (jn.rel > 0 && jn.rel < 215 && !jn.armed) { jn.armed = true; jn.lo = 8 - V.time - jn.rel / Math.max(V.speed, 3); } else if (jn.rel < -20 || jn.rel > 300) jn.armed = false;
  }
  updatePose(dt);
  if (V.jumpT >= 0) { V.jumpT += dt; const k = V.jumpT / HOP_T; if (k >= 1) { V.jumpT = -1; V.hop = 0; V.events.push({ type: 'land' }); } else V.hop = 4 * HOP_H * k * (1 - k); }
  V.jump = V.hop * 40;                                                          // in pixel per il disegno 2D (il ciclista è alto circa 72 px)
  if (V.hitT > 0) V.hitT -= dt;
  if (V.inv > 0) V.inv -= dt;
  const R = V.lat * 0.7, hit = what => { if (V.inv > 0) return; V.events.push({ type: 'hit', what }); V.hitT = 0.5; V.shake = 0.4; V.inv = 1.2; };
  for (const h of hazards) {
    if (!V.hazards || hiddenAt(h.z)) { h.prev = 999; continue; }
    const dz = (((h.z - V.dist) % TRACK) + TRACK) % TRACK, sd = dz > TRACK / 2 ? dz - TRACK : dz;
    if (V.auto) {                                  // allenamento: salta le buche sulla sua riga (l'apice sopra la buca); cantieri e isole li evita sterzando (js/traffic.js)
      if (V.running && h.type === 'pothole' && Math.abs(R - h.lane) < h.w / 2 + 0.1 && V.jumpT < 0 && sd > 0 && sd < Math.max(0.6, V.speed * HOP_T * 0.5 + 0.3)) jump();
      h.prev = dz; continue;
    }
    const overlap = Math.abs(R - h.lane) < h.w / 2 + 0.1, at = h.type === 'pothole' ? 0.2 : 2.2;      // la buca si prende quando è sotto la bici; cantiere e isola davanti
    if (h.prev > at && dz <= at && h.prev - dz < 30) {
      const rises = V.hop > 0.06;
      if (overlap && !(h.type === 'pothole' && rises)) hit(h.type);
      else if (overlap && h.type === 'pothole' && rises) V.events.push({ type: 'jump' });
    }
    h.prev = dz;
  }
  if (V.traffic) stepPeds(dt);
  // il ciclista: riga, sorpasso, scia e frenata virtuale (in allenamento); nel gioco solo la scia
  const boxes = roadBoxes(), T = { L: TRACK, agents: V.traffic ? AGENTS : [], boxes, ctx: TCTX };
  Object.assign(RIDER, { s: ((V.dist % TRACK) + TRACK) % TRACK, v: V.running ? V.speed : 0, vSolo: V.running ? (V.vSolo || V.speed) : 0, x: V.lat * 0.7 * RH });
  Object.assign(RBOX, { s: RIDER.s, x: RIDER.x, v: RIDER.v });
  const r = riderStep(RIDER, T, dt, V.auto && V.running);
  V.draft = V.traffic ? r.draft : 0; V.capV = V.auto && V.running ? r.capV : Infinity;
  if (V.auto) V.latT = V.running && r.xT != null ? r.xT / (0.7 * RH) : V.rest;
  if (V.traffic) {
    npcDraft(); stepTraffic(T, dt);
    for (const a of AGENTS) { a.vel = a.dir * a.v; a.lane = a.x / RH; npcAnim(a, dt); }
    for (const x of crossers) {                    // auto agli incroci: ognuna guida da sola (si ferma alla linea, aspetta, riparte)
      stepCrosser(x, dt);
      if (!V.auto && V.running && !hiddenAt(x.zc) && Math.abs(wrapD(x.zc - V.dist)) < 1.6 && Math.abs(x.u * 1.2 - R) < 0.33) hit('car');
    }
    for (const jn of junctions) {                  // gioco: semaforo rosso o stop ignorati = investito
      if (!V.auto && V.running && jn.prev > 6 && jn.rel <= 6 && jn.rel > -20 && !hiddenAt(jn.zc) && junctionOn(jn)) {
        if (jn.kind === 'light' && lightOf(jn).main === 'red') hit('semaforo'); else if (jn.kind === 'stop' && V.speed > 2.2) hit('stop');
      }
      jn.prev = jn.rel;
    }
    for (const c of autos) {                       // rotonde e immissioni: auto che girano, aspettano e si immettono
      stepAuto(c, dt);
      if (!V.auto && V.running && c.vis && !hiddenAt(c.z) && featureOn(c.f) && Math.abs(wrapD(c.z - V.dist)) < 1.6 && Math.abs(c.m / RH - R) < 0.33) hit('car');
    }
    if (!V.auto && V.running) for (const m of AGENTS) {            // gioco: auto, ciclisti e trattori sulla strada
      const hw = m.body ? (m.hw + 0.02) / RH : HALF_W[m.type]; if (!hw || !m.active) continue;      // ogni carrozzeria con la sua larghezza
      if (Math.abs(moverRel(m)) < m.hl + 0.8 && Math.abs(moverLane(m) - R) < hw + 0.07) hit(m.type === 'car' ? 'car' : m.type === 'bike' ? 'bike' : 'tractor');
    }
  }
  // di lato il ciclista si sposta come una bici vera: curva a S dolce (in allenamento al massimo 0,8 m/s, col gioco più svelto)
  const w = V.auto ? 1.8 : 4.5, vmax = (V.auto ? 0.8 : 2.6) / (0.7 * RH);
  V.latV = clamp((V.latV || 0) + ((V.latT - V.lat) * w * w - 2 * w * (V.latV || 0)) * dt, -vmax, vmax);
  V.lat = clamp(V.lat + V.latV * dt, -1.15, 1.15);
  if (V.shake > 0) V.shake -= dt;
}
export function jump() { if (V.jumpT < 0) { V.jumpT = 0; V.events.push({ type: 'hop' }); } }
export function drainEvents() { const e = V.events; V.events = []; return e; }
function remap(o, th) {
  const r = hsh(o.k * 7 + 5);
  if (th === 'country') return r < .6 ? 'tree' : r < .75 ? 'house' : r < .9 ? 'cow' : 'sheep';
  if (th === 'hills') return r < .6 ? 'cyp' : r < .75 ? 'house' : r < .9 ? 'vine' : 'sheep';
  if (th === 'mountains') return r < .65 ? 'pine' : r < .85 ? 'rock' : 'goat';
  return 'none';
}

/* ---------- sfondo lontano ---------- */
function drawFar(th, H) {
  const fx = -V.curve * .8;
  if (th.obj === 'bld') {                          // paese: muri e coppi lontani nella foschia, ogni tanto un campanile (di giorno, scelta di Elia)
    for (let j = Math.floor((-20 - fx) / 15); j <= Math.ceil((340 - fx) / 15); j++) {
      const x = j * 15 + fx, h = 7 + hsh(j * 3 + 1) * 8, wd = 13 + hsh(j * 3 + 2) * 4;
      R(x, H - h, wd, h, j % 2 ? th.far : mixc(th.far, th.far2, .25)); R(x - 1, H - h - 2, wd + 2, 2.5, th.far2);
      if (((j % 12) + 12) % 12 === Math.floor(hsh(Math.floor(j / 12) * 7 + 5) * 12)) { const tx = x + wd * .4, tH = 26 + hsh(j) * 8; R(tx, H - tH, 4, tH, mixc(th.far2, th.far, .2)); R(tx - .5, H - tH + 5, 5, 1, th.far); for (let i = 0; i < 4; i++) R(tx + i * .5, H - tH - 1.5 * (i + 1), 4 - i, 1.6, th.far2); }
    }
  } else {
    for (let x = 0; x < 320; x += 2) { const u = x - fx;
      const h = 14 + 10 * Math.sin(u * .03) + 6 * Math.sin(u * .07 + 1.3) + (th.obj === 'pine' ? 10 * Math.max(0, Math.sin(u * .015 + .5)) : 0);
      R(x, H - h, 2, h, th.far2);
      const u2 = x - fx * 1.4, h2 = 8 + 7 * Math.sin(u2 * .05 + 2) + 4 * Math.sin(u2 * .11);
      R(x, H - h2, 2, h2, th.far);
      if (th.obj === 'pine' && h > 26) R(x, H - h, 2, 3, '#f4f8ff'); }
  }
}

/* ---------- paese lombardo nel Pixel 2D (strato 3): case in fila col fronte sul marciapiede (6,6 m), chiesa col sagrato e il campanile, lampioni, cartelli.
   Ogni muro è un quadrilatero in prospettiva: P2(distanza davanti, metri dal centro strada, altezza) → punto sullo schermo, così le case seguono curve e
   spostamenti del ciclista. Più vicino di 6 m non si disegna niente (come lo scenario). Misure e colori come nel 3D (layout3d.casaDims, CHURCH, models3d). */
const WALLS2 = ['#e6c98e', '#dcae7f', '#e8d9bd', '#d8a18c', '#c9876a', '#e9e2d2', '#d9b96a', '#cdbfa0'], ROOFS2 = ['#b5583c', '#a94f36', '#bf6646', '#9c4a34'], AWN2 = ['#2f6b3e', '#a8352c', '#2d4f8a', '#7a5236'];
const NEAR2 = 6;
function poly(pts, col) { c.fillStyle = col; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); c.fill(); }
/** rettangolo sul piano L (metri dal centro strada) fra le distanze dA e dB, alto da hA a hB */
const wq = (P2, dA, dB, L, hA, hB, col) => { if (dB <= NEAR2) return; dA = Math.max(dA, NEAR2); poly([P2(dA, L, hA), P2(dB, L, hA), P2(dB, L, hB), P2(dA, L, hB)], col); };
/** rettangolo di testa (a distanza fissa dd) fra i piani LA e LB */
const hq = (P2, dd, LA, LB, hA, hB, col) => { if (dd < NEAR2) return; poly([P2(dd, LA, hA), P2(dd, LB, hA), P2(dd, LB, hB), P2(dd, LA, hB)], col); };
function drawCasa(it, P2) {
  const { w, dp, fl, pal, h } = casaDims(it.k), s = it.side, k = it.k, m = it.d - V.dist, a0 = m - w / 2, a1 = m + w / 2; if (a1 <= NEAR2) return;
  const n0 = Math.max(a0, NEAR2), Lf = s * TOWN.facade, Lb = s * (TOWN.facade + dp), Lm = (Lf + Lb) / 2, rH = 1.7 + dp * 0.05, Le = Lf - s * 0.45;
  const wall = WALLS2[Math.floor(hsh(k + 1) * WALLS2.length)], roofC = ROOFS2[Math.floor(hsh(k + 2) * ROOFS2.length)];
  poly([P2(n0, Lm, h + rH), P2(a1, Lm, h + rH), P2(a1, Lb + s * 0.45, h), P2(n0, Lb + s * 0.45, h)], shade(roofC, 0.78));       // falda dietro
  if (a0 >= NEAR2) poly([P2(a0, Lf, 0), P2(a0, Lb, 0), P2(a0, Lb, h), P2(a0, Lm, h + rH), P2(a0, Lf, h)], shade(wall, 0.8));   // muro di testa col frontone
  wq(P2, n0, a1, Lf, 0, h, wall);                                                                                            // facciata
  const pm = 10 / Math.max(NEAR2, (n0 + a1) / 2) - 0.03;
  if (36 * pm * ZM * 1.35 >= 1.6) {                                                                                          // finestre solo se si vedono
    const n = Math.max(2, Math.floor(w / 2.7)), A = i => m + (i - (n - 1) / 2) * (w / n), door = Math.floor(hsh(k + 9) * n), shop = !pal && hsh(k + 11) < 0.3;
    const glass = '#2c3136', shut = hsh(k + 5) < 0.6 ? '#4d7a4a' : '#7a5236', q = (dA, dB, hA, hB, col) => wq(P2, dA, dB, Lf, hA, hB, col);
    if (pal) { q(a0, a1, 0, 3.4, shade(wall, 0.55)); for (let i = 0; i <= n; i++) { const x = a0 + 0.3 + i * (w - 0.6) / n; q(x - 0.28, x + 0.28, 0, 3.4, shade(wall, 0.95)); } }   // portico
    else q(a0, a1, 0, 0.9, shade(wall, 0.78));                                                                               // zoccolo
    for (let f = 0; f < fl; f++) {
      const yy = f * 3.1 + 0.95; if (f) q(a0, a1, f * 3.1 + 0.1, f * 3.1 + 0.26, shade(wall, 1.08));                        // marcapiano
      for (let i = 0; i < n; i++) {
        const a = A(i);
        if (f === 0) {
          if (pal) continue; if (i === door) { q(a - 0.6, a + 0.6, 0, 2.3, '#5a3e2a'); continue; }
          if (shop) { const hw = (w / n - 0.6) / 2; q(a - hw, a + hw, 0.25, 2.35, glass); q(a - hw - 0.15, a + hw + 0.15, 2.45, 2.85, AWN2[Math.floor(hsh(k + 13) * 4)]); continue; }
        }
        q(a - 0.77, a - 0.43, yy - 0.03, yy + 1.39, shut); q(a - 0.425, a + 0.425, yy, yy + 1.35, glass); q(a + 0.43, a + 0.77, yy - 0.03, yy + 1.39, shut);
      }
    }
  }
  poly([P2(n0, Le, h), P2(a1, Le, h), P2(a1, Lm, h + rH), P2(n0, Lm, h + rH)], roofC);                                       // falda verso la strada
  poly([P2(n0, Lf, h - 0.05), P2(a1, Lf, h - 0.05), P2(a1, Le, h + 0.12), P2(n0, Le, h + 0.12)], shade(roofC, 0.6));          // gronda
}
function drawChiesa(it, P2) {
  const C = CHURCH, s = it.side, d = it.d - V.dist, Lf = s * (TOWN.facade + TOWN.churchFront), Lb = Lf + s * C.dp;
  const wall = '#e4d9c2', front = '#eee5d0', stone = '#d6ccb8', brick = '#b26b4b', roofC = '#a94f36', dark = '#2c3136';
  const ta = d + C.towerA, t0 = ta - C.tower / 2, t1 = ta + C.tower / 2, Lt0 = Lf + s * (3 - C.tower / 2), Lt1 = Lf + s * (3 + C.tower / 2), Ltm = Lf + s * 3, T = C.towerH;
  if (t1 > NEAR2) {                                                                                                          // campanile di mattoni, più avanti della facciata
    hq(P2, t0, Lt0, Lt1, 0, T, shade(brick, 0.8)); wq(P2, t0, t1, Lt0, 0, T, brick);
    for (const yy of [T * 0.45, T - 6.4, T - 0.4]) { hq(P2, t0 - 0.25, Lt0 - s * 0.25, Lt1 + s * 0.25, yy, yy + 0.45, stone); wq(P2, t0 - 0.25, t1 + 0.25, Lt0 - s * 0.25, yy, yy + 0.45, stone); }   // cornici
    wq(P2, ta - 0.75, ta + 0.75, Lt0, T - 4.6, T - 1.8, '#241e1a'); hq(P2, t0, Ltm - s * 0.75, Ltm + s * 0.75, T - 4.6, T - 1.8, '#241e1a');   // cella campanaria
    wq(P2, ta - 0.9, ta + 0.9, Lt0, T - 9.9, T - 8.1, '#f2efe6');                                                            // orologio
    const tm = Math.max(ta, NEAR2), ap = P2(tm, Ltm, T + 5.2);                                                               // cuspide
    if (t0 >= NEAR2) poly([P2(t0 - 0.2, Lt0 - s * 0.2, T), P2(t0 - 0.2, Lt1 + s * 0.2, T), ap], shade(roofC, 0.8));
    poly([P2(Math.max(t0 - 0.2, NEAR2), Lt0 - s * 0.2, T), P2(t1 + 0.2, Lt0 - s * 0.2, T), ap], roofC);
    const top = P2(tm, Ltm, T + 6.8), bar = P2(tm, Ltm, T + 6.0), pw = Math.max(0.35, (ap[1] - top[1]) * 0.08);
    R(top[0] - pw / 2, top[1], pw, ap[1] - top[1], '#3a3a3a'); R(bar[0] - pw * 3, bar[1] - pw / 2, pw * 6, pw, '#3a3a3a');    // croce
  }
  const n0 = d - C.w / 2, n1 = d + C.w / 2; if (n1 <= NEAR2) return;
  hq(P2, n0, Lf, Lb, 0, C.h, wall);                                                                                          // fianco della navata
  if (n0 >= NEAR2) for (const b of [-5.5, 0, 5.5]) { const L = Lf + s * (C.dp / 2 + b); hq(P2, n0, L - s * 0.55, L + s * 0.55, 6.2, 9.6, dark); }
  if (d > NEAR2) { const e = Math.max(n0 - 0.3, NEAR2); poly([P2(e, Lf, C.h), P2(e, Lb, C.h), P2(d, Lb, C.h + 4.2), P2(d, Lf, C.h + 4.2)], roofC); }   // falda col colmo verso la strada
  wq(P2, n0 - 0.25, n1 + 0.25, Lf, 0, C.h + 1.1, front);                                                                     // facciata a capanna
  poly([P2(Math.max(n0 - 0.25, NEAR2), Lf, C.h + 1.1), P2(n1 + 0.25, Lf, C.h + 1.1), P2(Math.max(d, NEAR2), Lf, C.h + 5.9)], front);   // timpano
  for (const a of [-C.w / 2 + 0.2, -2.2, 2.2, C.w / 2 - 0.2]) wq(P2, d + a - 0.3, d + a + 0.3, Lf, 0, C.h - 0.5, stone);    // lesene
  wq(P2, d - 1.6, d + 1.6, Lf, 4.4, 4.9, stone); wq(P2, d - 1.2, d + 1.2, Lf, 0, 4.4, '#4f3524');                            // portale
  if (d - 1.45 > NEAR2) { const ro = (r, col) => poly([...Array(10)].map((_, i) => { const t = i / 10 * Math.PI * 2; return P2(d + Math.cos(t) * r, Lf, C.h - 2.6 + Math.sin(t) * r); }), col); ro(1.45, stone); ro(1.05, dark); }   // rosone
}
/** lampione del paese: palo di 5 m, braccio e lanterna verso la strada (s = lato) */
function drawLamp2(p, x, yb, s) { const S = 36 * p * ZM, t = Math.max(1 / SCALE, S * 0.1); R(x - t / 2, yb - 5 * S, t, 5 * S, '#4a4a50'); R(s > 0 ? x - 1.1 * S : x, yb - 5 * S, 1.1 * S, t, '#4a4a50'); R(x - s * 1.0 * S - S * 0.25, yb - 4.95 * S, S * 0.5, S * 0.3, '#ffe9a0'); }
/** cartello d'inizio o fine paese: bianco col bordo nero e il nome; quello di fine ha la barra rossa. Il nome va su due righe se è lungo */
const SIGN_TXT = new Map();
function signLines(name) {
  let v = SIGN_TXT.get(name); if (v) return v;
  c.save(); c.font = 'bold 10px "Arial Narrow", Arial, sans-serif'; const one = c.measureText(name).width; let best = null;
  for (let i = 1; i < name.length - 1; i++) if (name[i] === ' ' || name[i] === '-') { const l1 = name.slice(0, name[i] === '-' ? i + 1 : i), l2 = name.slice(i + 1), mw = Math.max(c.measureText(l1).width, c.measureText(l2).width); if (!best || mw < best.mw) best = { l: [l1, l2], mw }; }
  c.restore(); v = { one, two: best }; SIGN_TXT.set(name, v); return v;
}
function drawTownSign(p, x, yb, sg) {
  const S = 36 * p * ZM, w = SIGN.w * S, h = SIGN.h * S, top = yb - (SIGN.y + SIGN.h) * S, b = Math.max(0.35, h * 0.07), t = Math.max(1 / SCALE, S * 0.07);
  R(x - t / 2, yb - SIGN.y * S, t, SIGN.y * S, '#6a6a70'); R(x - w / 2, top, w, h, '#1d1d22'); R(x - w / 2 + b, top + b, w - 2 * b, h - 2 * b, '#f4f2ea');
  if (h * SCALE < 9) R(x - w * 0.3, top + h * 0.42, w * 0.6, Math.max(1 / SCALE, h * 0.16), '#3a3a40');      // troppo lontano per leggere: una riga
  else {
    const L = signLines(sg.name), room = w - 4 * b; let lines = [sg.name], size = Math.min(h * 0.55, 10 * room / L.one);      // misure fatte a 10 px
    if (L.two && size < h * 0.36) { const s2 = Math.min(h * 0.4, 10 * room / L.two.mw); if (s2 > size) { size = s2; lines = L.two.l; } }
    c.save(); c.font = `bold ${size}px "Arial Narrow", Arial, sans-serif`; c.fillStyle = '#18181c'; c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, i) => c.fillText(l, x, top + h / 2 + (i - (lines.length - 1) / 2) * size * 1.02)); c.restore();
  }
  if (sg.kind === 'out') { c.save(); c.strokeStyle = '#c8262c'; c.lineWidth = Math.max(1 / SCALE, h * 0.1); c.beginPath(); c.moveTo(x - w / 2 + 2 * b, top + h - 2 * b); c.lineTo(x + w / 2 - 2 * b, top + 2 * b); c.stroke(); c.restore(); }
}
/** quello che del paese si vede da qui: case, chiesa e lampioni dei pezzi davanti, cartelli, sagrati */
function townView() {
  const out = { items: [], signs: [], sag: [] }, c0 = Math.max(0, Math.floor((V.dist - 30) / CHUNK)), c1 = Math.floor((V.dist + 236) / CHUNK);
  for (let k = c0; k <= c1; k++) { const t = town2D(k); for (const it of t.items) out.items.push(it); for (const sg of t.signs) out.signs.push(sg); }
  for (const it of out.items) if (it.type === 'chiesa') { const [a, b] = sagratoOf(it); out.sag.push({ a, b, side: it.side }); }
  return out;
}
function pushTown(list, town, cxAt, rh, H) {
  const P2 = (dz, lat, hgt) => { const p = 10 / dz - 0.03; return [cxAt(p) + lat / RH * rh(p), H + p * (180 - H) - hgt * 36 * p * ZM]; };
  const at = (dz, lat) => { const p = 10 / dz - 0.03; return [p, cxAt(p) + lat / RH * rh(p), H + p * (180 - H)]; };
  for (const it of town.items) {
    if (it.type === 'casa') { const { w } = casaDims(it.k), far = it.d + w / 2 - V.dist; if (far > NEAR2 && far - w < 232) list.push({ dz: far, fn: () => drawCasa(it, P2) }); }
    else if (it.type === 'chiesa') { const far = it.d + CHURCH.towerA + CHURCH.tower / 2 - V.dist; if (far > NEAR2 && it.d - CHURCH.w / 2 - V.dist < 232) list.push({ dz: far, fn: () => drawChiesa(it, P2) }); }
    else { const dz = it.d - V.dist; if (dz >= NEAR2 && dz < 230) list.push({ dz, fn: () => { const [p, x, yb] = at(dz, it.lat); drawLamp2(p, x, yb, it.side); } }); }
  }
  for (const sg of town.signs) { const dz = sg.d - V.dist; if (dz >= NEAR2 && dz < 230) list.push({ dz, fn: () => { const [p, x, yb] = at(dz, SIGN.lat); drawTownSign(p, x, yb, sg); } }); }
}

/* ---------- scena ---------- */
let R3 = null;
/** renderer 3D opzionale (js/world3d.js): se attivo, disegna lui la scena al posto di questo motore 2D */
export function setRenderer3D(r) { R3 = r; }
export function drawScene() {
  if (R3 && R3.active()) { try { R3.draw(); return; } catch (e) { R3.fail(e); } }
  const dt = clamp(V.time - lastTime, 0, 0.2); lastTime = V.time; stepFlocks(dt);
  c.setTransform(SCALE, 0, 0, SCALE, 0, 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  ZM = V.cam === 'first' ? 1.45 : 1;
  const k = V.shake > 0 ? V.shake * 7 : 0;
  c.translate((Math.random() - .5) * k, (Math.random() - .5) * k);
  const th = palette(), H = Math.round(V.Hc) + (V.cam === 'first' ? -8 : 0);
  const bands = 14; for (let i = 0; i < bands; i++) R(-4, Math.floor(i * H / bands) - 2, 328, Math.ceil(H / bands) + 3, mixc(th.sky0, th.sky1, i / (bands - 1)));
  for (let y = -10; y <= 10; y++) { const w = Math.round(Math.sqrt(100 - y * y)); R(250 - w, 28 + y, w * 2, 1, th.sun); }
  for (let q = 0; q < 5; q++) { const x = ((hsh(q + 50) * 400 - V.dist * .03 - V.time * 1.5 * (1 + q * .1)) % 400 + 400) % 400 - 40, y = 8 + hsh(q + 60) * 34; R(x, y, 26, 5, th.cloud); R(x + 5, y - 3, 14, 4, th.cloud); R(x + 14, y - 5, 8, 3, th.cloud); }
  if (V.env === 'mountains') { const px = ((V.time * 4) % 440) - 60, py = 26 + Math.sin(V.time * .5) * 5; R(px - 7, py, 14, 2, '#ff5a5f'); R(px - 1, py + 2, 2, 5, '#222'); R(px - 1, py + 7, 2, 3, '#f4f1ff'); }
  drawBirds(H, th); drawFar(th, H);

  const rh = p => (4 + p * 105) * ZM, cxAt = p => 160 + V.curve * (1 - p) * (1 - p) - V.lat * 0.7 * rh(p);
  const town = townView(), PAV = ['#b2ab9d', '#b8b1a3'], SAG = ['#cdc3ae', '#d3c9b4'];
  for (let y = H; y < 182; y++) {
    const p = (y - H) / (180 - H); if (p <= 0) continue;
    const ph = 1 / (p + .03), st = Math.floor(ph * 1.5 + V.dist * .25) & 1;
    R(-4, y, 328, 1.2, st ? th.g1 : th.g2);
    const cx = cxAt(p), w = rh(p), rw = (1 + p * 8) * ZM;
    R(cx - w - rw, y, rw, 1.2, st ? th.edge1 : th.edge2); R(cx + w, y, rw, 1.2, st ? th.edge1 : th.edge2);
    R(cx - w, y, w * 2, 1.2, st ? th.road1 : th.road2);
    if (st) R(cx - (1 + p * 2) * ZM, y, (1 + p * 4) * ZM, 1.2, '#f1e9b0');
    const zabs = V.dist + 10 / (p + .03), rr = (((zabs - 360) % XING) + XING) % XING, d = rr < XING / 2 ? rr : rr - XING;
    if (envD(zabs) === 'city') {                    // paese: marciapiede fino alle facciate e cordolo di pietra; davanti alla chiesa il sagrato
      const fw = (TOWN.facade + 0.8) / RH * w, kb = Math.max(0.6, rw * 0.55);      // 0,8 m sotto le case: il bordo a righe del marciapiede non lascia denti verdi
      R(cx - fw, y, fw - w, 1.2, PAV[st]); R(cx + w, y, fw - w, 1.2, PAV[st]); R(cx - w - kb, y, kb, 1.2, '#dcd7cb'); R(cx + w, y, kb, 1.2, '#dcd7cb');
      for (const s of town.sag) if (zabs > s.a && zabs < s.b) { const sw = (TOWN.facade + TOWN.churchFront + 0.5) / RH * w; R(s.side > 0 ? cx + fw : cx - sw, y, sw - fw, 1.2, SAG[st]); }
    }
    if (V.theme === 'auto' ? envOf(zabs) !== 'mountains' : V.theme !== 'mountains') {
      if (Math.abs(d) < 5) { R(-4, y, 328, 1.2, st ? th.road1 : th.road2); if (Math.abs(d) < .35) R(-4, y, 328, 1.2, '#c8c8d0'); }
      else if (Math.abs(d) < 8 && Math.abs(d) > 5.6) { for (let i = 0; i < 9; i += 2) R(cx - w + i * (w * 2 / 9), y, w * 2 / 9, 1.2, '#f4f4f4'); }
    }
  }
  const list = collect(cxAt, rh, H); pushTown(list, town, cxAt, rh, H);
  list.push({ dz: 9.6, fn: V.cam === 'third' ? drawRider : () => {} });
  list.sort((a, b) => b.dz - a.dz);
  for (const e of list) e.fn();
  if (V.cam === 'first') drawCockpit();
  c.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  const g = c.createRadialGradient(160, 90, 60, 160, 90, 220); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,8,28,.28)'); c.fillStyle = g; c.fillRect(0, 0, 320, 180);
  if (V.hitT > 0) { c.fillStyle = 'rgba(255,60,60,' + (V.hitT * .35) + ')'; c.fillRect(0, 0, 320, 180); }
  if (V.reduced) { c.fillStyle = 'rgba(255,77,109,.12)'; c.fillRect(0, 0, 320, 180); }
}

/* ---------- gesti ---------- */
const GEST = { wave: { dur: 2.2, say: 'CIAO!' }, drink: { dur: 2.6, say: null }, shake: { dur: 1.6, say: 'UFF!' }, stretch: { dur: 2.2, say: 'AAH' }, thumbs: { dur: 1.8, say: 'TOP!' }, cheer: { dur: 2.0, say: 'WOOO!' }, bell: { dur: 1.2, say: 'DRIN' }, shout: { dur: 1.6, say: 'FORZA!' } };
export function gesture(name) { if (!V.gesture && GEST[name]) V.gesture = { name, t: 0, dur: GEST[name].dur, say: GEST[name].say }; }
let nextG = 25;
export function updateGestures(dt, ctx) {
  if (!V.gestures) { V.gesture = null; return; }
  const g = V.gesture;
  if (g) { g.t += dt; if (g.t >= g.dur) V.gesture = null; return; }
  if (!V.running) return;
  nextG -= dt;
  if (nextG <= 0) {
    nextG = 28 + Math.random() * 30;
    const calm = !ctx.hard;
    const pool = calm ? ['drink', 'wave', 'stretch', 'thumbs', 'bell', 'shake'] : ['shout', 'shake'];
    gesture(pool[Math.floor(Math.random() * pool.length)]);
  }
}

/* ---------- emblemi, scritte e motivi della maglia ---------- */
export const EMBLEMS = {
  bolt: ['....##.', '...##..', '..##...', '.#####.', '...##..', '..##...', '.##....'],
  star: ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'],
  heart: ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'],
  mountain: ['.......', '...#...', '..###..', '.#####.', '.#.###.', '#######', '#######'],
  flame: ['...#...', '..##...', '..###..', '.#####.', '.#####.', '.#####.', '..###..'],
  wheel: ['..###..', '.#.#.#.', '#..#..#', '#######', '#..#..#', '.#.#.#.', '..###..'],
  sun: ['#..#..#', '.#####.', '..###..', '#######', '..###..', '.#####.', '#..#..#'],
  crown: ['#.#.#.#', '#######', '#######', '.#####.', '.......', '.......', '.......']
};
export const PATTERNS = { zip: 'Cerniera', solid: 'Tinta unita', hstripes: 'Righe orizzontali', vstripes: 'Righe verticali', diag: 'Diagonale', chevron: 'Chevron', blocks: 'Blocchi' };
const FONT35 = { A: [7, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [7, 4, 4, 4, 7], D: [6, 5, 5, 5, 6], E: [7, 4, 6, 4, 7], F: [7, 4, 6, 4, 4], G: [7, 4, 5, 5, 7], H: [5, 5, 7, 5, 5], I: [7, 2, 2, 2, 7], J: [1, 1, 1, 5, 7], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7], M: [5, 7, 7, 5, 5], N: [7, 5, 5, 5, 5], O: [7, 5, 5, 5, 7], P: [7, 5, 7, 4, 4], Q: [7, 5, 5, 7, 1], R: [7, 5, 6, 5, 5], S: [7, 4, 7, 1, 7], T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], W: [5, 5, 7, 7, 5], X: [5, 5, 2, 5, 5], Y: [5, 5, 2, 2, 2], Z: [7, 1, 2, 4, 7], 0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 7, 1, 7], 4: [5, 5, 7, 1, 1], 5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7], 7: [7, 1, 1, 2, 2], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7], '-': [0, 0, 7, 0, 0], '.': [0, 0, 0, 0, 2] };
const shade = (hex, k) => { const c = new THREE_Color(hex); return '#' + [c.r, c.g, c.b].map(v => Math.round(clamp(v * k, 0, 255)).toString(16).padStart(2, '0')).join(''); };
function THREE_Color(hex) { const h = String(hex).replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map(x => x + x).join('') : h, 16) || 0; this.r = (n >> 16) & 255; this.g = (n >> 8) & 255; this.b = n & 255; }
const imgCache = {};
function kitImage(dataUrl) {            // immagine propria 10x10 → matrice di colori (cache)
  if (typeof dataUrl !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+\/=]{1,8000}$/.test(dataUrl)) return null; if (imgCache[dataUrl]) return imgCache[dataUrl].px || null;
  const im = new Image(); imgCache[dataUrl] = { px: null };
  im.onload = () => { const t = document.createElement('canvas'); t.width = t.height = 10; const g = t.getContext('2d'); g.drawImage(im, 0, 0, 10, 10); const d = g.getImageData(0, 0, 10, 10).data, px = []; for (let i = 0; i < 100; i++) px.push(d[i * 4 + 3] > 80 ? `rgb(${d[i * 4]},${d[i * 4 + 1]},${d[i * 4 + 2]})` : null); imgCache[dataUrl].px = px; };
  im.src = dataUrl; return null;
}
function paintPattern(r, cx, sw, top, h, pat, c2) {
  const x0 = cx - 6 + sw;
  switch (pat) {
    case 'solid': break;
    case 'hstripes': for (let y = 2; y < h; y += 5) r(x0, top + y, 12, 2, c2); break;
    case 'vstripes': r(x0 + 2, top, 2, h, c2); r(x0 + 8, top, 2, h, c2); break;
    case 'diag': for (let i = 0; i < 12; i++) r(x0 + i, top + 3 + i, 2, 2, c2); break;
    case 'chevron': for (let i = 0; i < 6; i++) { r(x0 + i, top + 3 + i, 2, 2, c2); r(x0 + 11 - i, top + 3 + i, 2, 2, c2); } break;
    case 'blocks': r(x0, top, 12, 6, c2); break;
    default: r(cx - 1 + sw, top, 2, h, c2);
  }
}
function paintEmblem(r, cx, sw, top, K) {
  const px = kitImage(K.img);
  if (px) { for (let i = 0; i < 100; i++) if (px[i]) r(cx - 5 + sw + (i % 10), top + 2 + Math.floor(i / 10), 1, 1, px[i]); return; }
  const em = Object.prototype.hasOwnProperty.call(EMBLEMS, K.emblem) ? EMBLEMS[K.emblem] : null, txt = String(K.text || '').toUpperCase().slice(0, 3);
  if (em) em.forEach((row, y) => { for (let xx = 0; xx < 7; xx++) if (row[xx] === '#') r(cx - 3 + sw + xx, top + 2 + y, 1, 1, K.emblemColor); });
  if (txt) { const w = txt.length * 4 - 1, ox = cx - Math.floor(w / 2) + sw, oy = top + (em ? 11 : 6); [...txt].forEach((ch, i) => { const g = FONT35[ch]; if (g) g.forEach((bits, y) => { for (let xx = 0; xx < 3; xx++) if (bits & (4 >> xx)) r(ox + i * 4 + xx, oy + y, 1, 1, K.emblemColor); }); }); }
}

/* ---------- ciclista (da dietro, con inclinazione a righe) ---------- */
function paintRider() {
  const g = V.gesture, gt = g ? g.t : 0, gp = g ? Math.sin(Math.min(1, gt / .35) * Math.PI / 2) * (gt > g.dur - .35 ? clamp((g.dur - gt) / .35, 0, 1) : 1) : 0;
  const air = V.jump > 1;
  const run = V.running, stand = run && (V.stand || (g && g.name === 'stretch')), tuck = run && V.tuck;
  const sw = stand ? Math.sin(V.phase) * (V.sprint ? 3 : 2) : 0, bob = run && stand ? Math.round(Math.sin(V.phase * 2) * 1.5) : 0;      // seduti non si rimbalza (prima tutto il ciclista saltellava a ogni pedalata)
  const o = run && !air ? Math.round(Math.sin(V.phase) * 3) : 0, lift = stand ? 5 : tuck ? -4 : 0;
  const bk = curBike();
  const x = rctx; x.clearRect(0, 0, 56, 72);
  const r = (px, py, w, h, col) => { x.fillStyle = col; x.fillRect(Math.round(px), Math.round(py), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
  const K = V.kit, cx = 28, b = 70, jersey = K.jersey, dark = shade(K.jersey, 0.78);
  // ruota posteriore + telaio + sella
  const rimW = bk.deep >= 2 ? 8 : bk.deep ? 6 : 4; r(cx - rimW / 2, b - 17, rimW, 17, '#15131f'); r(cx - rimW / 2, b - 17, 1, 17, bk.accent); r(cx - 1, b - 17, 1, 17, '#4a4a60');
  for (let i = 0; i < 4; i++) if ((Math.floor(V.phase * 3) + i) % 2) r(cx, b - 16 + i * 4, 1, 1, '#9a9ab0');
  r(cx - 1, b - 30, 2, 14, bk.frame); r(cx - 4, b - 17, 1, 8, bk.frame); r(cx + 3, b - 17, 1, 8, bk.frame); r(cx - 3, b - 18, 6, 1, bk.accent); r(cx - 4, b - 30 + bob - lift * .3, 8, 2, '#111');
  r(cx - 1, b - 22, 2, 2, (Math.floor(V.time * 3) % 2) ? '#ff3030' : '#701010');   // fanalino
  // gambe
  const ty = b - 31 + bob - lift;
  r(cx - 6 + sw * .3, ty + o, 4, 13, K.shorts); r(cx + 2 + sw * .3, ty - o, 4, 13, K.shorts);
  r(cx - 6 + sw * .3, ty + 12 + o, 4, 3, '#ddd'); r(cx + 2 + sw * .3, ty + 12 - o, 4, 3, '#ddd');
  r(cx - 6, ty + o + 2, 1, 8, shade(K.shorts, 1.35));
  // busto
  const ly = tuck ? 4 : 0, torsoTop = b - 48 + bob - lift + ly;
  r(cx - 6 + sw, torsoTop, 12, 19 - ly, jersey); r(cx + 2 + sw, torsoTop, 4, 19 - ly, dark); paintPattern(r, cx, sw, torsoTop, 19 - ly, K.pattern, K.jersey2);
  r(cx - 5 + sw, torsoTop + 12 - ly, 10, 2, dark);                         // tasche
  r(cx - 6 + sw, torsoTop + 18 - ly, 12, 2, shade(K.shorts, 0.8));          // pantaloncini
  paintEmblem(r, cx, sw, torsoTop, K);
  // braccia
  const armL = () => { r(cx - 9 + sw, torsoTop + 3, 3, 12, jersey); r(cx - 9 + sw, torsoTop + 12, 3, 3, '#1a1a1a'); };
  const armR = () => { r(cx + 6 + sw, torsoTop + 3, 3, 12, jersey); r(cx + 6 + sw, torsoTop + 12, 3, 3, '#1a1a1a'); };
  r(cx - 9 + sw, torsoTop + 13 - lift * .0, 18, 2, '#222');                // manubrio
  const gn = g && g.name;
  if (gn === 'wave' || gn === 'cheer' || gn === 'thumbs' || gn === 'stretch') {
    const up = gn === 'stretch' ? .8 : 1, wv = Math.round(Math.sin(gt * 14) * 2 * (gn === 'wave' || gn === 'cheer' ? 1 : 0));
    if (gn !== 'thumbs') armL(); else armL();
    r(cx + 6 + sw, torsoTop - 9 * up * gp + 3, 3, 12 + 9 * up * gp, jersey); r(cx + 5 + sw + wv, torsoTop - 12 * up * gp + 2, 4, 3, '#f0b890');
    if (gn === 'thumbs') r(cx + 8 + sw, torsoTop - 14 * gp, 1, 2, '#f0b890');
    if (gn === 'cheer' || gn === 'stretch') { r(cx - 9 + sw, torsoTop - 9 * up * gp + 3, 3, 12 + 9 * up * gp, jersey); r(cx - 9 + sw - wv, torsoTop - 12 * up * gp + 2, 4, 3, '#f0b890'); }
  } else if (gn === 'drink') {
    armL(); r(cx + 6 + sw - 2 * gp, torsoTop + 3 - 8 * gp, 3, 12, jersey); r(cx + 3 + sw, torsoTop - 8 * gp - 1, 3, 6, '#4bc4ff'); r(cx + 3 + sw, torsoTop - 9 * gp - 2, 3, 2, '#ddd');
  } else if (gn === 'bell') { armL(); armR(); r(cx + 5 + sw, torsoTop + 9, 2, 2, '#ffd070'); }
  else { armL(); armR(); }
  // testa e casco (si gira con gesti)
  const hx = gn === 'shake' ? Math.round(Math.sin(gt * 18) * 2) : gn === 'wave' ? Math.round(gp * 2) : 0;
  r(cx - 3 + hx + sw, torsoTop - 7 + (tuck ? 2 : 0), 6, 6, K.skin); r(cx - 4 + hx + sw, torsoTop - 10 + (tuck ? 2 : 0), 8, 5, K.helmet); r(cx - 4 + hx + sw, torsoTop - 8 + (tuck ? 2 : 0), 8, 1, K.jersey2);
  if (gn === 'drink') r(cx - 3 + hx + sw, torsoTop - 3, 6, 1, '#3a2a1a');
}
/** anteprima del ciclista in impostazioni (canvas qualsiasi): posa ferma, vista da dietro */
export function previewRider(canvas) {
  const sv = { running: V.running, jump: V.jump, slope: V.slope, gesture: V.gesture, phase: V.phase, time: V.time };
  V.running = false; V.jump = 0; V.slope = 0; V.gesture = null; V.phase = 0.5; V.time = 0;
  if (!rctx) { rc = document.createElement('canvas'); rc.width = 56; rc.height = 72; rctx = rc.getContext('2d'); }
  paintRider(); Object.assign(V, sv);
  const g = canvas.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(rc, 0, 0, 56, 72, 0, 0, canvas.width, canvas.height);
}
function drawRider() {
  const g = V.gesture, gt = g ? g.t : 0, air = V.jump > 1;
  paintRider();
  // blit con inclinazione (taglio a righe → pixel nitidi)
  const base = 176, left = 160 - 28, k = V.lean * 0.34;
  c.imageSmoothingEnabled = true;
  R(160 - 14 + (air ? 0 : 0), base - 1, 28 - V.jump * .15, 3, 'rgba(0,0,0,.2)');
  for (let row = 0; row < 72; row++) { const hgt = 70 - row; c.drawImage(rc, 0, row, 56, 1, left + k * hgt - V.lean * 1.5, base - 70 + row - V.jump, 56, 1.06); }
  // fumetto
  if (g && g.say && gt > .2 && gt < g.dur - .2) bubble(g.say, 160 + k * 50, base - 92 - V.jump);
  else if (V.hitT > 0) bubble('AHI!', 160, base - 92);
}
function bubble(text, x, y) {
  c.font = '8px "Press Start 2P", monospace'; const w = Math.ceil(c.measureText(text).width) + 8;
  R(x - w / 2, y - 6, w, 14, '#f4f1ff'); R(x - w / 2 - 1, y - 5, w + 2, 12, '#f4f1ff'); R(x - 2, y + 8, 4, 3, '#f4f1ff'); R(x - 1, y + 11, 2, 2, '#f4f1ff');
  c.fillStyle = '#14102c'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText(text, x, y + 1); c.textAlign = 'left';
}

/* ---------- prima persona ---------- */
function drawCockpit() {
  const g = V.gesture, gn = g && g.name, gt = g ? g.t : 0;
  const bob = V.running ? Math.sin(V.phase * 2) * 1.2 : 0, sway = V.running ? Math.sin(V.phase) * 2 : 0;
  const tilt = V.lean * 8;
  // ruota anteriore e manubrio (a righe, inclinati)
  const by = 138 + bob - V.jump * 0.6;
  for (let row = 0; row < 20; row++) { const off = Math.round((row - 10) * V.lean * .3); R(120 + off + tilt * .2, by + row, 80, 1, row < 3 ? '#3a3a50' : '#22222e'); }
  const bk = curBike();
  R(150 + sway * .3, by + 10, 20, 16, '#15131f'); R(158 + sway * .3, by - 8, 4, 20, bk.frame); R(156 + sway * .3, by - 8, 8, 3, bk.accent); R(154, by + 4, 12, 2, bk.accent);
  c.font = '5px "Press Start 2P", monospace'; c.fillStyle = bk.accent; c.textAlign = 'center'; c.fillText(bk.name.split(' ')[1].toUpperCase().slice(0, 9), 160, by + 20); c.textAlign = 'left';       // attacco + ruota
  R(140 - sway + tilt * .3, by + 2, 10, 5, '#1a1a1a'); R(170 - sway + tilt * .3, by + 2, 10, 5, '#1a1a1a'); // comandi
  // avambracci e mani
  const jersey = V.kit.jersey;
  R(104 + sway, by + 4, 36, 4, jersey); R(104 + sway, by + 8, 36, 16, jersey); R(138 + sway, by - 1, 10, 9, '#1a1a1a');
  if (gn === 'drink') {
    const gp = Math.sin(clamp(gt / .4, 0, 1) * Math.PI / 2) * (gt > g.dur - .4 ? clamp((g.dur - gt) / .4, 0, 1) : 1);
    R(180, by + 4 - 60 * gp, 36, 4, jersey); R(180, by + 8 - 60 * gp, 36, 20, jersey); R(176, by - 20 - 60 * gp + 10, 8, 18, '#4bc4ff'); R(176, by - 24 - 60 * gp + 10, 8, 4, '#ddd');
  } else if (gn === 'wave' || gn === 'thumbs' || gn === 'cheer') {
    const gp = Math.sin(clamp(gt / .4, 0, 1) * Math.PI / 2) * (gt > g.dur - .4 ? clamp((g.dur - gt) / .4, 0, 1) : 1), wv = Math.sin(gt * 14) * 4;
    R(190 + wv, by - 50 * gp + 10, 14, 30, jersey); R(188 + wv, by - 60 * gp + 4, 18, 14, '#f0b890');
  } else { R(172 - sway, by + 4, 36, 4, jersey); R(172 - sway, by + 8, 36, 16, jersey); R(172 - sway, by - 1, 10, 9, '#1a1a1a'); }
  if (g && g.say && gt > .2 && gt < g.dur - .2) bubble(g.say, 160, 96);
}

/* ---------- profilo / mappa ---------- */
function mapPt(u) { return [80 + 56 * Math.cos(u * 6.2832) + 13 * Math.cos(u * 18.85), 40 + 28 * Math.sin(u * 6.2832) + 8 * Math.sin(u * 12.57)]; }
let mc = null;
const rect = (g, x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
/** altimetria (sempre visibile) e mappa 2D (sempre visibile), una accanto all'altra */
let mapCache = null, mapKey = '';
export function drawSide() {
  const prog = clamp(V.prog, 0, 1);
  if (!mc) mc = $('map').getContext('2d');
  const W = 240; rect(sc, 0, 0, W, 80, '#0d0a22');
  let pRoute = 0;
  if (ROUTE) pRoute = ((V.dist % ROUTE.len) + ROUTE.len) % ROUTE.len / ROUTE.len;
  if (ROUTE && ROUTE.hasEle) {
    // profilo del percorso reale: colore per pendenza, la parte già percorsa è piena
    let mn = 1e9, mx = -1e9; for (const e of ROUTE.ele) { mn = Math.min(mn, e); mx = Math.max(mx, e); } const span = Math.max(30, mx - mn);
    for (let x = 0; x < W; x++) {
      const d = x / W * ROUTE.len, e = ROUTE.eleAt(d), g = ROUTE.gradeAt(d), y = 62 - (e - mn) / span * 46;
      const col = g > 6 ? '#ff4d6d' : g > 3 ? '#ff9a3a' : g > 1 ? '#ffd24a' : g < -3 ? '#4bc4ff' : '#4be37a';
      sc.globalAlpha = x / W <= pRoute ? 1 : .5; rect(sc, x, y, 1, 66 - y, col); sc.globalAlpha = 1;
    }
    rect(sc, pRoute * W - 1, 0, 2, 70, '#fff');
    for (let x = 0; x < W; x++) { const t = Math.floor(x / W * TOTAL), s = steps.find(q => t >= q.start && t < q.start + q.dEst) || steps[steps.length - 1]; if (s) { sc.globalAlpha = x / W <= prog ? 1 : .45; rect(sc, x, 71, 1, 7, typeCol[s.t]); sc.globalAlpha = 1; } }
    sc.fillStyle = 'rgba(244,241,255,.85)'; sc.font = '7px "Press Start 2P", monospace'; sc.fillText(Math.round(mx) + ' m', 2, 9); sc.fillText(Math.round(mn) + ' m', 2, 69);
  } else {
    for (let x = 0; x < W; x++) {
      const t = Math.floor(x / W * TOTAL), s = steps.find(q => t >= q.start && t < q.start + q.dEst) || steps[steps.length - 1];
      if (!s) continue;
      const e = (el[t] - elMin) / (elMax - elMin || 1), y = 60 - e * 44, past = x / W <= prog;
      sc.globalAlpha = past ? 1 : .45; rect(sc, x, y, 1, 64 - y, typeCol[s.t]); sc.globalAlpha = 1; rect(sc, x, 68, 1, 8, typeCol[s.t]);
    }
    rect(sc, prog * W - 1, 0, 2, 80, '#fff');
  }
  // mappa 2D
  rect(mc, 0, 0, 160, 80, '#0d0a22');
  if (ROUTE) {
    if (mapKey !== ROUTE.id + ROUTE.len) { mapCache = ROUTE.mapPts(160, 80, 10); mapKey = ROUTE.id + ROUTE.len; }
    const { proj, pts } = mapCache;
    mc.lineJoin = 'round'; mc.lineCap = 'round'; mc.strokeStyle = '#3d3590'; mc.lineWidth = 2.2; mc.beginPath(); pts.forEach((q, i) => i ? mc.lineTo(q[0], q[1]) : mc.moveTo(q[0], q[1])); mc.stroke();
    mc.strokeStyle = '#ffcc33'; mc.beginPath(); const upto = Math.floor(pRoute * (pts.length - 1)); for (let i = 0; i <= upto; i++) i ? mc.lineTo(pts[i][0], pts[i][1]) : mc.moveTo(pts[i][0], pts[i][1]); mc.stroke();
    mc.font = '5px "Press Start 2P", monospace'; const placed = [];
    for (const p of ROUTE.places) {
      const ll = ROUTE.posAt(p.d), q = proj(ll); mc.fillStyle = p.c ? '#f4f1ff' : '#9a93c9'; mc.fillRect(Math.round(q[0]) - 1, Math.round(q[1]) - 1, 3, 3);
      if (p.c && !placed.some(o => Math.abs(o[0] - q[0]) < 36 && Math.abs(o[1] - q[1]) < 7)) { placed.push(q); const tx = q[0] > 100 ? q[0] - mc.measureText(p.n).width - 3 : q[0] + 4; mc.fillStyle = 'rgba(13,10,34,.8)'; mc.fillRect(tx - 1, q[1] - 7, mc.measureText(p.n).width + 2, 7); mc.fillStyle = '#d8d2ff'; mc.fillText(p.n, tx, q[1] - 1); }
    }
    const here = proj(ROUTE.posAt(V.dist)); rect(mc, here[0] - 3, here[1] - 3, 7, 7, '#fff'); rect(mc, here[0] - 2, here[1] - 2, 5, 5, '#ff5a5f');
  } else {
    mc.strokeStyle = '#3d3590'; mc.lineWidth = 3; mc.beginPath();
    for (let i = 0; i <= 120; i++) { const [x, y] = mapPt(i / 120); i ? mc.lineTo(x, y) : mc.moveTo(x, y); } mc.closePath(); mc.stroke();
    mc.strokeStyle = '#ffcc33'; mc.beginPath();
    for (let i = 0; i <= Math.floor(prog * 120); i++) { const [x, y] = mapPt(i / 120); i ? mc.lineTo(x, y) : mc.moveTo(x, y); } mc.stroke();
    const [mx, my] = mapPt(prog); rect(mc, mx - 3, my - 3, 7, 7, '#fff'); rect(mc, mx - 2, my - 2, 5, 5, '#ff5a5f');
    const [sx, sy] = mapPt(0); rect(mc, sx - 2, sy - 6, 2, 6, '#4be37a');
  }
}
export { gradeOf };

/* ---------- esportazioni per il renderer 3D ---------- */
export { hazards, movers, crossers, junctions, TRACK, XING, envAt, CLEAR_BACK, CLEAR_AHEAD };
/** il pezzo di rete del traffico che non disegna: clacson e sorpassi (stessa logica del motore 2D) */
export function trafficTick() {
  if (!V.traffic) return;
  for (const m of movers) {
    if (m.type !== 'car') continue;
    const zabs = m.s; if (!moverOn(m)) continue;
    const dz = (((zabs - V.dist) % TRACK) + TRACK) % TRACK;
    if (!m.front) {
      if (dz > 120) m.passed = false;
      if (dz < 32 && dz > 8 && !(m.hk > V.time - 40) && hsh(m.k * 7 + Math.floor(V.time / 40)) < 0.55) { m.hk = V.time; m.honkUntil = V.time + 1.3; V.events.push({ type: 'honk', pan: -0.3, variant: m.k }); }
      if (dz < 9 && !m.passed) { m.passed = true; V.events.push({ type: 'pass', pan: -0.3 }); }
    } else if (dz < 40 && dz > 12 && !(m.hk > V.time - 90) && hsh(m.k * 5 + Math.floor(V.time / 90)) < 0.2) { m.hk = V.time; m.honkUntil = V.time + 1.2; V.events.push({ type: 'honk', pan: -0.5, variant: m.k + 1 }); }
  }
}
/** schiena della maglia (12×19 px) con motivo, emblema e scritta, per la texture del ciclista 3D */
export function drawKitBack(cv, K) {
  const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.fillStyle = K.jersey; g.fillRect(0, 0, 12, 19);
  const r = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
  paintPattern(r, 6, 0, 0, 19, K.pattern, K.jersey2); r(1, 12, 10, 2, shade(K.jersey, 0.78)); paintEmblem(r, 6, 0, 0, K);
}
/** il ciclista pixel (con gesti e divisa) come canvas 56×72: per lo stile HD-2D */
export function riderCanvas() { if (!rctx) return null; paintRider(); return rc; }
