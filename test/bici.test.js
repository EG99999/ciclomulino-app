// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Personalizzazione della bici (v29, scelte di Elia del 5 dic 2026): «La mia bici» = la sua Propel con le ruote medie = velocità di prima,
// identica al millesimo; le altre bici cambiano di poco (famiglia + ruote), i watt mai. Il catalogo di prima resta uguale e in ordine,
// le 5 endurance stanno in fondo. Ogni bici 3D è una geometria valida, le ruote toccano terra e le mani arrivano alle leve.
import test from 'node:test'; import assert from 'node:assert/strict';
import { BIKES, FAMILIES, RIMS, MINE, MY_DEFAULT, resolveBike, perfOf, perfDelta } from '../js/bikes.js';
import { speedFor, riderSpeed, setBikePerf, bikePerf, BIKE0 } from '../js/physics.js';
import { buildBike, BGEO } from '../js/bike3d.js';
import { POSE, ARM } from '../js/models3d.js';
import { sanitizeSettings, DEFAULTS, migrateSettings, remoteSettings, settingsPayload } from '../js/settings.js';

const V28 = ['propel', 'tarmac', 'madone', 'dogma', 'supersix', 'tcr', 'v4rs', 'aeroad', 'teammachine', 'oltre', 's5', 'addict', 'filante', 'venge', 'emonda', 'ultimate', 'r5', 'foil', 'prince'];
const ALL = [MINE, ...BIKES.map(b => b.id)];

test('catalogo: le 19 bici di prima restano uguali e in ordine, le 5 endurance in fondo', () => {
  assert.deepEqual(BIKES.slice(0, 19).map(b => b.id), V28);
  assert.deepEqual(BIKES.slice(19).map(b => b.id), ['defy', 'domane', 'roubaix', 'endurace', 'synapse']);
  for (const b of BIKES) assert.ok(FAMILIES[b.fam], b.id + ': famiglia nota');
  for (const b of BIKES.slice(19)) assert.equal(b.fam, 'endurance');
});

test('«La mia bici» di serie = la Propel rossa di Elia con le ruote medie: prestazioni esattamente quelle di prima', () => {
  const sp = resolveBike(MINE);
  assert.equal(sp.baseId, 'propel'); assert.equal(sp.frame, '#e80a08'); assert.equal(sp.fade, ''); assert.equal(sp.deep, 3); assert.equal(sp.group, 'sram');
  assert.equal(sp.bottles, 2); assert.equal(sp.bottleColor, '#141416'); assert.ok(sp.pump && sp.bag && sp.computer);
  assert.deepEqual(perfOf(sp), { cda: 1, dm: 0, crr: 1 });
  setBikePerf(perfOf(sp));
  for (const w of [0, 80, 150, 250, 400, 900]) for (const g of [-12, -4, 0, 2, 6, 12]) for (const k of [0.7, 1])
    assert.equal(riderSpeed(w, g, k), speedFor(w, g, k), `${w} W al ${g}% (scia ${k}): velocità identica`);
  setBikePerf(BIKE0);
});

test('prestazioni realistiche: pochi decimi di km/h, salita meglio in salita, aero meglio in pianura; valori assurdi rifiutati', () => {
  for (const id of ALL) {
    const d = perfDelta(resolveBike(id));
    assert.ok(Math.abs(d.flat) <= 1, `${id}: pianura ${d.flat.toFixed(2)} km/h`); assert.ok(Math.abs(d.climb) <= 0.4, `${id}: salita ${d.climb.toFixed(2)} km/h`);
  }
  const salita = perfDelta(resolveBike('emonda')), aero = perfDelta(resolveBike('madone')), endu = perfDelta(resolveBike('defy'));
  assert.ok(salita.climb > 0 && salita.flat < 0, 'bici da salita: più veloce al 7%, più lenta in pianura');
  assert.ok(aero.flat > salita.flat && aero.flat > endu.flat, 'aero la più veloce in pianura');
  const lo = perfOf(resolveBike(MINE, {}, { ...MY_DEFAULT, wheels: 0 })), hi = perfOf(resolveBike(MINE, {}, { ...MY_DEFAULT, wheels: 1 }));
  assert.ok(lo.cda > 1 && hi.cda < 1 && lo.dm < hi.dm, 'ruote basse: più aria e meno peso; alte: il contrario');
  assert.deepEqual(setBikePerf({ cda: 5, dm: 0 }), BIKE0); assert.deepEqual(setBikePerf({ cda: NaN, dm: 0 }), BIKE0); assert.deepEqual(setBikePerf(null), BIKE0);
  assert.deepEqual(bikePerf(), BIKE0);
});

test('catalogo: solo i colori si cambiano; «La mia bici» prende tutto da myBike, coi valori strani riportati a posto', () => {
  const t = resolveBike('tarmac', { frame: '#123456', deep: 2 });
  assert.equal(t.frame, '#123456'); assert.equal(t.deep, 2); assert.equal(t.id, 'tarmac');
  const t0 = resolveBike('tarmac', { deep: -1 }); assert.equal(t0.deep, BIKES.find(b => b.id === 'tarmac').deep, 'ruote originali');
  const m = resolveBike(MINE, {}, { base: 'defy', frame: '#00aa00', wheels: 9, bottles: 7, group: 'xx', tyre: 'marrone', cockpit: 'int', pump: false });
  assert.equal(m.baseId, 'defy'); assert.equal(m.shape.fam, 'endurance'); assert.equal(m.frame, '#00aa00'); assert.equal(m.deep, 3); assert.equal(m.bottles, 2);
  assert.equal(m.group, 'sram'); assert.equal(m.tyre, 'marrone'); assert.equal(m.shape.cockpit, 'int'); assert.equal(m.pump, false);
  assert.equal(resolveBike('nonesiste').id, BIKES[0].id, 'id sconosciuto: la prima del catalogo');
});

test('impostazioni: myBike pulito (numeri interi, colori validi), deep fino a 3, «La mia bici» scelta una volta sola', () => {
  const s = sanitizeSettings({ bike: 'tarmac', bikeColor: { deep: 99 }, myBike: { wheels: 2.6, bottles: 1.4, frame: 'red', group: 'shimano', base: '../x', pump: 'si', bag: false } });
  assert.equal(s.bikeColor.deep, 3); assert.equal(s.myBike.wheels, 3); assert.equal(s.myBike.bottles, 1); assert.equal(s.myBike.frame, DEFAULTS.myBike.frame);
  assert.equal(s.myBike.group, 'shimano'); assert.equal(s.myBike.bag, false); assert.notEqual(s.myBike.base, '../x');
  const old = { ...sanitizeSettings({ bike: 'tarmac' }), myBikeOn: false };
  assert.equal(migrateSettings(old), true); assert.equal(old.bike, MINE);
  old.bike = 'emonda'; assert.equal(migrateSettings(old), false); assert.equal(old.bike, 'emonda', 'dopo il passaggio la scelta resta');
});

test('OneDrive: impostazioni scritte da una v28 (senza myBike) non toccano «La mia bici» né la bici scelta; quelle di una v29 sì', () => {
  const local = sanitizeSettings({ bike: MINE, myBikeOn: true, myBike: { ...MY_DEFAULT, frame: '#00ff00', wheels: 1 } });
  const v28 = settingsPayload(sanitizeSettings({ bike: 'tarmac' })); delete v28.myBike; delete v28.myBikeOn;
  const a = remoteSettings(v28, local);
  assert.equal(a.bike, MINE); assert.equal(a.myBike.frame, '#00ff00'); assert.equal(a.myBike.wheels, 1); assert.equal(a.myBikeOn, true);
  const v29 = settingsPayload(sanitizeSettings({ bike: 'emonda', myBikeOn: true, myBike: { ...MY_DEFAULT, frame: '#0000ff' } }));
  const b = remoteSettings(v29, local);
  assert.equal(b.bike, 'emonda'); assert.equal(b.myBike.frame, '#0000ff'); assert.equal(b.myBikeOn, true);
});

test('bici 3D: geometria valida per ogni bici e stile, ruote a terra, mani sulle leve da seduto', () => {
  const sh = ([rx, y, z]) => [y + ARM.sh[0] * Math.cos(rx) - ARM.sh[1] * Math.sin(rx), z + ARM.sh[0] * Math.sin(rx) + ARM.sh[1] * Math.cos(rx)];
  for (const id of ALL) for (const smooth of [true, false]) {
    const b = buildBike(resolveBike(id), smooth);
    for (const part of [b.frame, b.bottle, ...b.wheels, ...b.cranks]) {
      if (!part) continue; const n = part.p.length / 3;
      assert.ok(n > 0 && part.p.every(Number.isFinite) && part.n.every(Number.isFinite) && part.c.every(v => v >= 0 && v <= 1), id + ': numeri validi');
      assert.ok(part.i.every(i => i >= 0 && i < n) && part.i.length % 3 === 0, id + ': triangoli validi');
    }
    let rmax = 0; const w = b.wheels[0]; for (let i = 0; i < w.p.length; i += 3) rmax = Math.max(rmax, Math.hypot(w.p[i + 1], w.p[i + 2]));
    assert.ok(Math.abs(rmax - BGEO.R) < 0.004, `${id}: la ruota tocca terra (raggio ${rmax.toFixed(3)})`);
    if (!smooth) continue;
    const s = sh(POSE.sit), d = Math.hypot(b.hoods[0] - s[0], b.hoods[1] - s[1]);
    assert.ok(d <= ARM.L1 + ARM.L2 + 0.01, `${id}: leve a ${d.toFixed(3)} m dalla spalla`);
  }
});
