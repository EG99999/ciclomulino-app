// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Bici (patch «personalizzazione bici», v29, scelte di Elia del 5 dic 2026): 4 famiglie di forme (aero, tuttofare, salita, endurance) con i
// dettagli che riconoscono ogni modello, componenti (gruppo, sella, nastro, copertoni, borracce, ciclocomputer) e prestazioni realistiche
// (famiglia + ruote) misurate sulla Propel di Elia: la sua bici di serie («La mia bici») dà esattamente la velocità di prima.
// Solo dati e conti, niente THREE: si prova in Node (test/bikes.test.js). Marche e modelli indicano solo la forma e i colori tipici: nessun logo.
import { speedFor } from './physics.js';

/** famiglie: forma di base e prestazioni (aria = fattore sul CdA, dm = kg in più o in meno rispetto alla Propel; i watt non cambiano mai).
 *  Valori «realistici» (scelta di Elia): una bici da salita va ~0,4 km/h più piano in pianura a 250 W e ~0,1 km/h più forte al 7% a 300 W.
 *  Forma: tw = larghezza dei tubi, dp = profondità (profilo aero), slope = quanto scende l'orizzontale verso la sella, stay = attacco dei
 *  foderi alti sul piantone (0 = in basso, 1 = in cima), ht = altezza del tubo sterzo, cockpit = manubrio integrato / semi / classico, tyre = sezione */
export const FAMILIES = {
  aero: { name: 'Aero', perf: { cda: 1, dm: 0 }, tw: 0.8, dp: 1.75, slope: 0.07, stay: 0.6, ht: 0.15, cockpit: 'int', fork: 'aero', tyre: 1, rim: 1 },
  tuttofare: { name: 'Tuttofare', perf: { cda: 1.02, dm: -0.5 }, tw: 0.95, dp: 1.3, slope: 0.08, stay: 0.72, ht: 0.15, cockpit: 'semi', fork: 'aero', tyre: 1, rim: 3 },
  salita: { name: 'Salita', perf: { cda: 1.04, dm: -1 }, tw: 0.85, dp: 1, slope: 0.1, stay: 0.95, ht: 0.14, cockpit: 'classic', fork: 'round', tyre: 1, rim: 0 },
  endurance: { name: 'Endurance', perf: { cda: 1.05, dm: 0.5 }, tw: 0.95, dp: 1.15, slope: 0.15, stay: 0.62, ht: 0.2, cockpit: 'classic', fork: 'round', tyre: 1.3, rim: 0 }
};
/** ruote: chiave = valore salvato in bikeColor.deep / myBike.wheels (0, 1, 2 c'erano già: non cambiano significato; 3 = medio, nuovo).
 *  h = altezza del cerchio (unità del modello 3D: la ruota ha raggio 0,43), disc = lenticolare dietro */
export const RIMS = {
  0: { name: 'Profilo basso (~25 mm)', cda: 1.02, dm: -0.3, h: 0.025 },
  3: { name: 'Profilo medio (~45 mm)', cda: 1, dm: 0, h: 0.048 },
  1: { name: 'Profilo alto (~65 mm)', cda: 0.99, dm: 0.2, h: 0.066 },
  2: { name: 'Lenticolare dietro', cda: 0.98, dm: 0.7, h: 0.066, disc: true }
};
export const RIM_ORDER = [0, 3, 1, 2];
export const GROUPS = { sram: 'SRAM', shimano: 'Shimano', campagnolo: 'Campagnolo' };
export const GROUP_COLORS = { nero: ['Nero', '#1a1a1e', '#3a3a40'], grigio: ['Grigio scuro', '#45474d', '#8a8d94'], argento: ['Argento', '#a9adb4', '#d9dce1'] };
export const TYRES = { nero: 'Fianco nero', marrone: 'Fianco marrone (para)' };
/** tipo di gomma (v30, scelte di Elia del 5 dic): rotolamento rispetto al tubeless della sua Propel (camera −0,2 km/h, tubolare −0,1 a 250 W in pianura)
 *  e forature nel gioco (js/flat.js) */
export const TYRE_TYPES = { tubeless: { name: 'Tubeless (con lattice)', crr: 1 }, camera: { name: 'Camera d’aria', crr: 1.1 }, tubolare: { name: 'Tubolare', crr: 1.05 } };
export const TYRE_ORDER = ['tubeless', 'camera', 'tubolare'];
const tyreOf = v => TYRE_TYPES[v] ? v : null;

/* Catalogo: STESSO ordine e stessi id di prima (V.bike è un indice, i ciclisti in strada scelgono con k % lunghezza); le 5 endurance in fondo.
   d = dettagli del modello che cambiano la famiglia (extra: isoHole = foro nel piantone, vstem = attacco a V, deflector = aletta davanti allo
   sterzo, ttExt = orizzontale che prosegue nei foderi, shock = ammortizzatore sotto l'attacco, nose = punta sul tubo sterzo, wavy = forcella ondulata). */
export const BIKES = [
  { id: 'propel', name: 'Giant Propel Advanced', frame: '#1b1b21', accent: '#e8433a', deep: 1, fam: 'aero', group: 'shimano', groupColor: 'grigio', d: { slope: 0.12 } },
  { id: 'tarmac', name: 'Specialized Tarmac SL8', frame: '#d6232a', accent: '#111111', deep: 0, fam: 'tuttofare', group: 'sram', d: { extra: ['nose'] } },
  { id: 'madone', name: 'Trek Madone SLR', frame: '#17171c', accent: '#e63c2f', deep: 1, fam: 'aero', group: 'shimano', groupColor: 'grigio', d: { extra: ['isoHole'] } },
  { id: 'dogma', name: 'Pinarello Dogma F', frame: '#1f4bd8', accent: '#e8e8f0', deep: 1, fam: 'tuttofare', group: 'shimano', groupColor: 'grigio', tape: '#f2f2f4', d: { fork: 'wavy', stay: 0.8 } },
  { id: 'supersix', name: 'Cannondale SuperSix EVO', frame: '#12a5a5', accent: '#111111', deep: 0, fam: 'tuttofare', group: 'shimano', d: { stay: 0.62 } },
  { id: 'tcr', name: 'Giant TCR Advanced', frame: '#15151a', accent: '#3ec46d', deep: 0, fam: 'salita', group: 'shimano', groupColor: 'grigio', d: { slope: 0.14, cockpit: 'semi' } },
  { id: 'v4rs', name: 'Colnago V4Rs', frame: '#c8102e', accent: '#f4f1ff', deep: 1, fam: 'tuttofare', group: 'shimano', groupColor: 'grigio', tape: '#f4f1ff', d: { cockpit: 'int' } },
  { id: 'aeroad', name: 'Canyon Aeroad', frame: '#ececf2', accent: '#16161c', deep: 1, fam: 'aero', group: 'sram' },
  { id: 'teammachine', name: 'BMC Teammachine', frame: '#b8322a', accent: '#16161c', deep: 0, fam: 'tuttofare', group: 'shimano', d: { extra: ['ttExt'], stay: 0.8 } },
  { id: 'oltre', name: 'Bianchi Oltre', frame: '#3cc9c1', accent: '#ffffff', deep: 1, fam: 'aero', group: 'campagnolo', groupColor: 'argento', d: { extra: ['deflector'] } },
  { id: 's5', name: 'Cervélo S5', frame: '#0e0e12', accent: '#e8b83a', deep: 1, fam: 'aero', group: 'sram', d: { extra: ['vstem'], slope: 0.04 } },
  { id: 'addict', name: 'Scott Addict RC', frame: '#e8e8ee', accent: '#f0c400', deep: 0, fam: 'salita', group: 'sram', d: { cockpit: 'int', stay: 0.8 } },
  { id: 'filante', name: 'Wilier Filante', frame: '#e8791c', accent: '#1a1a20', deep: 1, fam: 'aero', group: 'shimano', d: { tw: 0.7 } },
  { id: 'venge', name: 'Specialized Venge', frame: '#1c1c22', accent: '#e63c2f', deep: 1, fam: 'aero', group: 'sram', d: { dp: 1.9, slope: 0.05 } },
  { id: 'emonda', name: 'Trek Émonda', frame: '#e8e8ee', accent: '#d6232a', deep: 0, fam: 'salita', group: 'sram', d: { slope: 0.06 } },
  { id: 'ultimate', name: 'Canyon Ultimate', frame: '#2a3a8a', accent: '#f4f1ff', deep: 0, fam: 'salita', group: 'sram', bottleColor: '#16161a' },
  { id: 'r5', name: 'Cervélo R5', frame: '#c8102e', accent: '#16161c', deep: 0, fam: 'salita', group: 'sram', tyre: 'marrone', d: { slope: 0.04 } },
  { id: 'foil', name: 'Scott Foil', frame: '#16161c', accent: '#f0c400', deep: 1, fam: 'aero', group: 'shimano', d: { dp: 1.6, slope: 0.03 } },
  { id: 'prince', name: 'Pinarello Prince', frame: '#d8b04a', accent: '#16161c', deep: 0, fam: 'tuttofare', group: 'campagnolo', groupColor: 'argento', tyre: 'marrone', d: { fork: 'wavy' } },
  { id: 'defy', name: 'Giant Defy Advanced', frame: '#1f3b4d', accent: '#e6e6ea', deep: 0, fam: 'endurance', group: 'shimano', groupColor: 'grigio' },
  { id: 'domane', name: 'Trek Domane SLR', frame: '#3b1e2b', accent: '#d9d9df', deep: 0, fam: 'endurance', group: 'shimano', groupColor: 'grigio', d: { stay: 0.55 } },
  { id: 'roubaix', name: 'Specialized Roubaix SL8', frame: '#4a5a3f', accent: '#f0e6c8', deep: 0, fam: 'endurance', group: 'sram', tyre: 'marrone', d: { extra: ['shock'] } },
  { id: 'endurace', name: 'Canyon Endurace', frame: '#8a96a3', accent: '#16161c', deep: 0, fam: 'endurance', group: 'sram', bottleColor: '#16161a' },
  { id: 'synapse', name: 'Cannondale Synapse', frame: '#d4d0c0', accent: '#2a2a30', deep: 0, fam: 'endurance', group: 'shimano', d: { stay: 0.58 } }
];
/** componenti di catalogo quando la bici non dice altro */
const COMP = { groupColor: 'nero', saddle: '#16161a', tape: '#16161a', tyre: 'nero', tyreType: 'camera', bottles: 2, bottleColor: '#f2f2f4', computer: true, fade: '', pump: false, bag: false };
/** «La mia bici» di serie = la Propel 2023 di Elia (risposte e foto del 5 dic): rosso acceso uguale su tutto il telaio (niente sfumatura),
 *  attacco nero separato con la piega tonda, ruote a profilo medio nere con le scritte grigie, SRAM Rival AXS nero con guarnitura Quarq, sella e
 *  nastro neri, due borracce nere, ciclocomputer sull'attacco, mini pompa sotto l'orizzontale e borsetta sottosella */
export const MY_DEFAULT = { base: 'propel', frame: '#e80a08', fade: '', accent: '#8a8d94', wheels: 3, cockpit: 'semi', group: 'sram', groupColor: 'nero', saddle: '#141416', tape: '#141416', tyre: 'nero', tyreType: 'tubeless', bottles: 2, bottleColor: '#141416', computer: true, pump: true, bag: true };
export const COCKPITS = { auto: 'Come il modello', int: 'Integrato (un pezzo solo)', semi: 'Attacco e piega', classic: 'Classico tondo' };
export const MINE = 'mine', MINE_NAME = 'La mia bici';

const famOf = b => FAMILIES[b.fam] ? b.fam : 'tuttofare';
/** forma completa: famiglia + dettagli del modello */
export function shapeOf(b) { const F = FAMILIES[famOf(b)], d = b.d || {}; return { fam: famOf(b), tw: d.tw ?? F.tw, dp: d.dp ?? F.dp, slope: d.slope ?? F.slope, stay: d.stay ?? F.stay, ht: d.ht ?? F.ht, cockpit: d.cockpit || F.cockpit, fork: d.fork || F.fork, tyre: F.tyre, extra: d.extra || [] }; }
const rimOf = v => RIMS[v] ? +v : 3;
/** bici completa da disegnare e da far andare: id 'mine' (La mia bici, con `my`) o un modello del catalogo (con i colori cambiati in `bc`) */
export function resolveBike(id, bc = {}, my = MY_DEFAULT) {
  if (id === MINE) {
    const m = { ...MY_DEFAULT, ...(my || {}) }, base = BIKES.find(x => x.id === m.base) || BIKES[0];
    return { id: MINE, name: MINE_NAME, baseId: base.id, baseName: base.name, frame: m.frame || base.frame, fade: m.fade || '', accent: m.accent || base.accent, deep: rimOf(m.wheels),
      group: GROUPS[m.group] ? m.group : 'sram', groupColor: GROUP_COLORS[m.groupColor] ? m.groupColor : 'nero', saddle: m.saddle || COMP.saddle, tape: m.tape || COMP.tape,
      tyre: TYRES[m.tyre] ? m.tyre : 'nero', tyreType: tyreOf(m.tyreType) || MY_DEFAULT.tyreType, bottles: Math.max(0, Math.min(2, Math.round(+m.bottles || 0))), bottleColor: m.bottleColor || COMP.bottleColor, computer: m.computer !== false,
      pump: !!m.pump, bag: !!m.bag, shape: { ...shapeOf(base), ...(COCKPITS[m.cockpit] && m.cockpit !== 'auto' ? { cockpit: m.cockpit } : {}) } };
  }
  const b = BIKES.find(x => x.id === id) || BIKES[0], c = bc || {};
  return { ...COMP, ...b, baseId: b.id, baseName: b.name, groupColor: b.groupColor || COMP.groupColor, frame: c.frame || b.frame, fade: c.frame ? '' : (b.fade || ''), accent: c.accent || b.accent,
    deep: c.deep >= 0 && RIMS[c.deep] ? +c.deep : b.deep, tyreType: tyreOf(c.tyreType) || COMP.tyreType, shape: shapeOf(b) };
}
/** prestazioni della bici: fattore sul CdA (aria), kg in più e fattore sul rotolamento (gomme); la Propel di Elia con le ruote medie e i tubeless = { cda: 1, dm: 0, crr: 1 } esatti (velocità di prima) */
export function perfOf(spec) {
  const F = FAMILIES[spec && spec.shape ? spec.shape.fam : 'aero'] || FAMILIES.aero, R = RIMS[spec ? spec.deep : 3] || RIMS[3], T = TYRE_TYPES[spec && spec.tyreType] || TYRE_TYPES.tubeless;
  return { cda: F.perf.cda * R.cda, dm: F.perf.dm + R.dm, crr: T.crr };
}
/** differenza di velocità (km/h) rispetto alla Propel di Elia: in pianura a 250 W e al 7% a 300 W (per la scheda Bici) */
export function perfDelta(spec) {
  const p = perfOf(spec), k = v => v * 3.6;
  return { flat: k(speedFor(250, 0, 1, p)) - k(speedFor(250, 0)), climb: k(speedFor(300, 7, 1, p)) - k(speedFor(300, 7)), cda: p.cda, dm: p.dm };
}
