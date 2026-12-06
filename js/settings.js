// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Preferenze dell'utente salvate nel browser (nessun dato esce dal PC, tranne la sincronizzazione OneDrive se la attivi).
import { DEFAULT_PAGES, cleanPages } from './computer.js';
import { MY_DEFAULT } from './bikes.js';
const KEY = 'ciclomulino.settings';
export const DEFAULTS = {
  name: '', setupDone: false, tutorialDone: false, wizStep: 0,
  planMode: 'local',          // 'local' (file dal computer) | 'onedrive' | 'own' (workout costruiti da te)
  bike: 'mine', wheelMm: 2136, sound: true, vol: 0.7,            // circonferenza esterna della ruota in mm (700x28C = 2136)
  ccCorner: true, ccBar: true, ccPages: DEFAULT_PAGES,                // ciclocomputer: riquadro a schermo, sul manubrio (1ª persona), pagine di campi
  cloud: false, clientId: '', autoSync: true, autoFit: true,
  weight: 0, height: 0, ftp: 0, ftpMode: 'plan', hrMax: 0,             // peso (kg) per i W/kg; FTP personale (usata solo se ftpMode = 'personal')
  bikeColor: { frame: '', accent: '', deep: -1, tyreType: '' },        // bici del catalogo: vuoto = colori originali della bici scelta; gomme vuoto = di serie (camera d'aria, v30)
  myBike: { ...MY_DEFAULT }, myBikeOn: false,                          // «La mia bici» (v29): modello di base, colori, ruote e componenti; myBikeOn = passaggio fatto una volta
  kit: { jersey: '#ff7a1a', jersey2: '#ffd070', pattern: 'zip', shorts: '#1a1a28', helmet: '#f4f1ff', skin: '#f0b890', emblem: '', emblemColor: '#ffffff', text: '', img: null },
  style: 'real', styleReal: false, traffic: true, hazards: true, gestures: true, coachMsgs: true, autoPause: true, ambient: true, showFps: false, quality: 3, qAuto: false,      // quality 0 = Automatica (v33); qAuto = passaggio fatto una volta su questo dispositivo
  debug: false, debugFolder: false,      // scatola nera (file .jsonl): spenta di serie, la accende l'utente; la scrittura nella cartella dati è un secondo consenso
  lastPick: { kind: 'plan', sessId: '', route: '', start: 0 }, folder: false
};
/** v27 (patch «mondo», scelta di Elia): il Realistico diventa lo stile di partenza, UNA volta sola per PC; chi poi sceglie un altro stile lo tiene.
 *  Ritorna true se ha cambiato qualcosa: main.js salva sul PC ma NON lo conta come modifica da sincronizzare (un secondo PC rimasto indietro
 *  caricherebbe su OneDrive le sue impostazioni vecchie sopra quelle nuove dell'altro). styleReal va su OneDrive: dice che quelle impostazioni
 *  le ha scritte una versione che conosce il Realistico (vedi remoteSettings). */
export function migrateSettings(s) {
  let ch = false;
  if (!s.styleReal) { s.style = 'real'; s.styleReal = true; ch = true; }
  if (!s.myBikeOn) { s.bike = 'mine'; s.myBikeOn = true; ch = true; }      // v29 (scelta di Elia): «La mia bici» diventa la bici in uso, una volta sola
  return ch;
}
/** v33 (scelta di Elia): su telefono e tablet (dito al posto del mouse) la qualità grafica parte «Automatica», una volta sola per dispositivo;
 *  sul PC non cambia niente. Chi poi sceglie un'altra qualità la tiene. Qualità e qAuto non vanno su OneDrive (SYNC_SKIP). true = cambiato */
export function migrateQuality(s, touch) {
  if (s.qAuto) return false;
  s.qAuto = true; if (touch) s.quality = 0; return true;
}
/** impostazioni arrivate da OneDrive: controllate come un file importato; se le ha scritte una versione di prima del Realistico (senza styleReal)
 *  il loro stile non conta e resta quello di questo PC (il passaggio al Realistico non si annulla dal cloud); il resto (FTP, peso, kit…) arriva. */
export function remoteSettings(r, s) {
  const next = sanitizeSettings(settingsPayload(r), s);
  if (!(r && r.styleReal === true)) next.style = s.style;
  if (!(r && r.myBikeOn === true)) next.bike = s.bike;                    // scritte da una versione di prima della v29: la bici scelta resta quella di questo PC
  next.styleReal = !!(s.styleReal || next.styleReal); next.myBikeOn = !!(s.myBikeOn || next.myBikeOn); return next;
}
/* Validazione a whitelist: ogni valore (da localStorage o da un file importato) è controllato per tipo e intervallo.
   Chiavi sconosciute vengono scartate; stringhe e colori non conformi tornano al valore precedente. */
const HEX = /^#[0-9a-f]{6}$/i, GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, IMG = /^data:image\/png;base64,[A-Za-z0-9+/=]{1,8000}$/, SLUG = /^[\w.-]{0,60}$/, SESS = /^[\w .:+\-/]{0,80}$/;
const ENUM = { planMode: ['local', 'onedrive', 'own'], ftpMode: ['plan', 'personal'], style: ['voxel', 'ps1', 'iso', 'hd2d', 'real', 'ps2', 'brick'],
  'myBike.group': ['sram', 'shimano', 'campagnolo'], 'myBike.groupColor': ['nero', 'grigio', 'argento'], 'myBike.tyre': ['nero', 'marrone'], 'myBike.tyreType': ['tubeless', 'camera', 'tubolare'], 'bikeColor.tyreType': ['', 'tubeless', 'camera', 'tubolare'], 'myBike.cockpit': ['auto', 'int', 'semi', 'classic'] };
const NUM = { wheelMm: [1000, 2600], vol: [0, 1], weight: [0, 300], height: [0, 250], ftp: [0, 600], hrMax: [0, 250], quality: [0, 3], wizStep: [0, 50], 'bikeColor.deep': [-1, 3], 'myBike.wheels': [0, 3], 'myBike.bottles': [0, 2], 'lastPick.start': [0, 1e7] };
const COLORS = new Set(['kit.jersey', 'kit.jersey2', 'kit.shorts', 'kit.helmet', 'kit.skin', 'kit.emblemColor', 'bikeColor.frame', 'bikeColor.accent',
  'myBike.frame', 'myBike.fade', 'myBike.accent', 'myBike.saddle', 'myBike.tape', 'myBike.bottleColor']);
const INTS = new Set(['bikeColor.deep', 'myBike.wheels', 'myBike.bottles', 'quality']);      // scelte di un elenco: solo numeri interi
const SLUGS = new Set(['bike', 'myBike.base', 'kit.pattern', 'kit.emblem', 'lastPick.kind', 'lastPick.route']);
const has = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
function one(p, d, v, b) {
  if (p === 'kit.img') return v === null ? null : (typeof v === 'string' && IMG.test(v) ? v : b);
  if (ENUM[p]) return ENUM[p].includes(v) ? v : b;
  if (typeof d === 'boolean') return typeof v === 'boolean' ? v : b;
  if (typeof d === 'number') { if (typeof v !== 'number' || !Number.isFinite(v)) return b; const [lo, hi] = NUM[p] || [-1e7, 1e7], x = INTS.has(p) ? Math.round(Math.min(hi, Math.max(lo, v))) : Math.min(hi, Math.max(lo, v)); return p === 'ftp' && x > 0 && x < 50 ? 50 : x; }      // FTP: 0 (non indicata) oppure 50-600 W; un valore assurdo non deve diventare watt assurdi nei test e nei piani generati
  if (typeof v !== 'string') return b;
  if (p === 'ccPages') return v.length <= 400 ? cleanPages(v) : b;
  if (COLORS.has(p)) return v === '' || HEX.test(v) ? v : b;
  if (p === 'clientId') return v === '' || GUID.test(v) ? v : b;
  if (p === 'lastPick.sessId') return SESS.test(v) ? v : b;
  if (SLUGS.has(p)) return SLUG.test(v) ? v : b;
  return v.replace(/[\u0000-\u001f<>"'`&]/g, '').slice(0, p === 'kit.text' ? 30 : 80);   // testo libero: niente caratteri di controllo né simboli HTML
}
function walk(def, base, src, path) {
  const out = {};
  for (const k of Object.keys(def)) {
    const p = path + k, d = def[k], b = has(base, k) ? base[k] : d, v = has(src, k) ? src[k] : undefined;
    if (d && typeof d === 'object') out[k] = walk(d, b && typeof b === 'object' ? b : d, v, p + '.');
    else out[k] = v === undefined ? b : one(p, d, v, b);
  }
  return out;
}
/** `o` = oggetto letto da fuori (non fidato); `base` = valori da usare dove manca o non è valido */
export function sanitizeSettings(o, base = DEFAULTS) { return walk(DEFAULTS, base, o && typeof o === 'object' && !Array.isArray(o) ? o : {}, ''); }
/** impostazioni che restano proprie di ogni PC (collegamenti, grafica, volume, ultima scelta): non vengono sincronizzate */
export const SYNC_SKIP = ['cloud', 'clientId', 'folder', 'planMode', 'autoSync', 'autoFit', 'wizStep', 'lastPick', 'showFps', 'quality', 'qAuto', 'vol', 'sound', 'debug', 'debugFolder'];
/** ciò che va su OneDrive: tutte le impostazioni tranne quelle proprie del PC */
export function settingsPayload(s) { const o = {}; for (const k of Object.keys(s)) if (!SYNC_SKIP.includes(k)) o[k] = s[k]; return o; }
export function loadSettings(storage) {
  let o = {}; try { o = JSON.parse(storage.getItem(KEY) || '{}'); } catch { /* dati rovinati: uso i predefiniti */ }
  return sanitizeSettings(o);
}
export function saveSettings(storage, s) { try { storage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }
