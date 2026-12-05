// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Forature e cambio gomma nel gioco (v30, scelte di Elia del 5 dic 2026). Solo logica, senza schermo: si prova con node --test.
// - Si fora a caso (in movimento) e nelle buche. Camera d'aria ≈ ogni 20 min, tubolare ≈ 30, tubeless ≈ 40; col tubeless il lattice
//   tappa il buco da solo metà delle volte a caso e una volta su tre nelle buche.
// - Il cambio: passi veri in fila, ognuno con un tasto a caso (frecce e SPAZIO). Tasto sbagliato = +10 s sul tempo e si rifà il passo.
// - Ruota a caso davanti o dietro: dietro, con camera e tubolare, anche pignone piccolo e catena. Il vermicello si mette a ruota montata.
// - Medaglie dai passi (oro, argento, bronzo); record per tipo di gomma e ruota.

export const FLAT = {
  every: { camera: 20, tubolare: 30, tubeless: 40 },                  // minuti medi fra due forature a caso, pedalando
  seal: { tubeless: { caso: 0.5, buca: 1 / 3 } },                      // il lattice tappa il buco da solo
  pen: 10,                                                             // secondi in più per un tasto sbagliato (solo sul tempo: il cambio continua)
  keys: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'],
  minSpeed: 2,                                                         // m/s: più piano di così non si fora a caso
  medal: [['oro', 1.0, 1], ['argento', 1.6, 2], ['bronzo', 2.5, 3]]    // tempo massimo = s per passo × passi + s fissi
};
export const KEY_GLYPH = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'SPAZIO' };
export const TYPE_NAME = { camera: 'camera d’aria', tubolare: 'tubolare', tubeless: 'tubeless' };
export const WHEEL_NAME = { front: 'davanti', rear: 'dietro' };

const S = (txt, ico) => ({ txt, ico });
const OFF = [S('Apri il perno della ruota', 'axle'), S('Sfila la ruota', 'wheel')];
const REAR_PRE = S('Metti la catena sul pignone piccolo', 'cassette'), REAR_ON = S('Rimetti la ruota nella catena', 'chain'), REAR_POST = S('Gira i pedali: catena a posto', 'crank');
const ON = S('Rimetti la ruota', 'wheel'), CLOSE = S('Chiudi il perno', 'axle');
/** passi centrali di ogni gomma (quelli di smontaggio e montaggio della ruota li aggiunge stepsFor) */
export const STEPS = {
  camera: [S('Stalla il copertone con le leve', 'lever'), S('Togli la camera bucata', 'tube'), S('Cerca la spina nel copertone', 'thorn'),
    S('Infila la camera nuova', 'tube'), S('Rimonta il copertone', 'tyre'), S('Gonfia con la bomboletta', 'co2')],
  tubolare: [S('Stacca il tubolare bucato', 'tyre'), S('Togli il nastro vecchio', 'tape'), S('Metti il tubolare di scorta', 'tyre'),
    S('Centra il tubolare sul cerchio', 'tyre'), S('Gonfia con la bomboletta', 'co2')],
  tubeless: [S('Trova il buco', 'thorn'), S('Infila il vermicello', 'plug'), S('Sfila l’attrezzo', 'plug'), S('Taglia il vermicello', 'cut'),
    S('Gonfia con la bomboletta', 'co2'), S('Gira la ruota: il lattice sigilla', 'wheel')]
};
const typeOf = t => STEPS[t] ? t : 'camera';
/** passi del cambio per gomma e ruota ('front' | 'rear') */
export function stepsFor(type, wheel) {
  const t = typeOf(type), mid = STEPS[t];
  if (t === 'tubeless') return mid.map(s => ({ ...s }));
  const rear = wheel === 'rear';
  return [...(rear ? [REAR_PRE] : []), ...OFF, ...mid, rear ? REAR_ON : ON, CLOSE, ...(rear ? [REAR_POST] : [])].map(s => ({ ...s }));
}
/** foratura a caso in questo pezzetto di tempo? (processo di Poisson: in media una ogni FLAT.every minuti, solo pedalando) */
export function rollFlat(type, dt, speed, rng = Math.random) {
  if (!(dt > 0) || !(speed >= FLAT.minSpeed)) return false;
  return rng() < Math.min(1, dt / (FLAT.every[typeOf(type)] * 60));
}
/** il lattice tappa il buco da solo? cause: 'caso' | 'buca' */
export function sealed(type, cause, rng = Math.random) { const s = FLAT.seal[typeOf(type)]; return !!s && rng() < (s[cause] || 0); }
export const pickWheel = (rng = Math.random) => rng() < 0.5 ? 'front' : 'rear';

/** nuovo cambio gomma: passi con un tasto a caso ciascuno (mai lo stesso del passo prima, così si vede che si è andati avanti) */
export function newChange(type, wheel, rng = Math.random) {
  const t = typeOf(type), w = wheel === 'rear' ? 'rear' : 'front', steps = stepsFor(t, w); let last = '';
  for (const s of steps) { const ks = FLAT.keys.filter(k => k !== last); s.key = ks[Math.min(ks.length - 1, Math.floor(rng() * ks.length))]; last = s.key; }
  return { type: t, wheel: w, steps, i: 0, t: 0, err: 0, done: false };
}
/** un tasto premuto: 'ok' (passo fatto), 'err' (+10 s, si rifà il passo), 'done' (cambio finito); tasti fuori gioco: '' */
export function press(c, code) {
  if (!c || c.done) return '';
  if (!FLAT.keys.includes(code)) return '';
  if (code !== c.steps[c.i].key) { c.err++; return 'err'; }
  c.i++; if (c.i >= c.steps.length) { c.done = true; return 'done'; }
  return 'ok';
}
/** tempo del cambio: tempo vero (da bici ferma all'ultimo tasto) + penalità */
export const total = c => c.t + c.err * FLAT.pen;
/** medaglia per un cambio di n passi fatto in t secondi (penalità comprese): 'oro' | 'argento' | 'bronzo' | '' */
export function medal(n, t) { for (const [m, k, b] of FLAT.medal) if (t <= k * n + b) return m; return ''; }
/** tempi limite delle medaglie per n passi */
export const medalTimes = n => FLAT.medal.map(([m, k, b]) => [m, k * n + b]);

/** record per tipo di gomma e ruota (6 in tutto): chiave «camera-rear» ecc. */
export const recKey = (type, wheel) => typeOf(type) + '-' + (wheel === 'rear' ? 'rear' : 'front');
/** record letti da fuori (non fidati): solo le 6 chiavi, secondi fra 0 e un'ora, al decimo */
export function cleanRecords(o) {
  const out = {}; if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  for (const t of Object.keys(STEPS)) for (const w of ['front', 'rear']) {
    const k = t + '-' + w, v = Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;
    if (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 3600) out[k] = Math.round(v * 10) / 10;
  }
  return out;
}
/** registra un cambio: restituisce { recs, best } (best = record battuto o primo tempo) */
export function addRecord(recs, c) {
  const r = cleanRecords(recs), k = recKey(c.type, c.wheel), t = Math.round(total(c) * 10) / 10, best = !(r[k] > 0) || t < r[k];
  if (best) r[k] = t; return { recs: r, best, prev: recs && recs[k] > 0 ? recs[k] : 0 };
}
