// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Forature e cambio gomma nel gioco (v30, scelte di Elia del 5 dic 2026): frequenze per gomma, lattice che tappa, passi davanti e dietro,
// tasti a caso, +10 s per errore, medaglie e record per tipo e ruota. Più le gomme nella fisica: tubeless = velocità di prima.
import test from 'node:test'; import assert from 'node:assert/strict';
import { FLAT, stepsFor, rollFlat, sealed, newChange, press, total, medal, recKey, cleanRecords, addRecord } from '../js/flat.js';
import { resolveBike, perfOf, perfDelta, MINE, MY_DEFAULT, TYRE_TYPES } from '../js/bikes.js';
import { sanitizeSettings } from '../js/settings.js';
import { Session } from '../js/session.js';
import { parsePlan } from '../js/plan.js';

const lcg = (s = 1) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };

test('passi: dietro più passi con camera e tubolare (pignone, catena); il vermicello uguale davanti e dietro', () => {
  for (const t of ['camera', 'tubolare']) {
    const f = stepsFor(t, 'front'), r = stepsFor(t, 'rear');
    assert.ok(r.length > f.length, t + ': dietro più passi');
    assert.equal(f[0].txt, 'Apri il perno della ruota'); assert.equal(f.at(-1).txt, 'Chiudi il perno');
    assert.ok(r.some(s => /pignone/.test(s.txt)) && r.some(s => /catena/.test(s.txt)), t + ': pignone e catena dietro');
    assert.ok(!f.some(s => /pignone|catena/.test(s.txt)), t + ': davanti niente catena');
  }
  assert.deepEqual(stepsFor('tubeless', 'front').map(s => s.txt), stepsFor('tubeless', 'rear').map(s => s.txt));
  assert.ok(stepsFor('tubeless', 'front').some(s => /vermicello/.test(s.txt)));
  assert.equal(stepsFor('boh', 'front').length, stepsFor('camera', 'front').length, 'gomma sconosciuta: camera');
});

test('forature a caso: in media una ogni 20/30/40 min pedalando, mai da fermo', () => {
  const rng = lcg(7), dt = 1 / 30, hours = 60;
  for (const [t, min] of Object.entries(FLAT.every)) {
    let n = 0; for (let i = 0; i < hours * 3600 / dt; i++) if (rollFlat(t, dt, 9, rng)) n++;
    const per = hours * 60 / n; assert.ok(Math.abs(per - min) / min < 0.15, `${t}: una ogni ${per.toFixed(1)} min (attesi ${min})`);
  }
  assert.equal(rollFlat('camera', 1e6, 1, () => 0), false, 'sotto 2 m/s niente');
  assert.equal(rollFlat('camera', 0, 9, () => 0), false);
});

test('lattice: col tubeless tappa metà delle forature a caso e una su tre nelle buche; camera e tubolare mai', () => {
  const rng = lcg(3), N = 30000; let c = 0, b = 0;
  for (let i = 0; i < N; i++) { if (sealed('tubeless', 'caso', rng)) c++; if (sealed('tubeless', 'buca', rng)) b++; }
  assert.ok(Math.abs(c / N - 0.5) < 0.02, 'a caso ' + c / N); assert.ok(Math.abs(b / N - 1 / 3) < 0.02, 'buca ' + b / N);
  assert.equal(sealed('camera', 'caso', () => 0), false); assert.equal(sealed('tubolare', 'buca', () => 0), false);
});

test('cambio: tasto giusto avanti, sbagliato +10 s e si resta sul passo; mai due tasti uguali di fila', () => {
  const c = newChange('camera', 'rear', lcg(11));
  assert.equal(c.steps.length, stepsFor('camera', 'rear').length);
  for (let i = 1; i < c.steps.length; i++) assert.notEqual(c.steps[i].key, c.steps[i - 1].key);
  assert.ok(c.steps.every(s => FLAT.keys.includes(s.key)));
  const wrong = FLAT.keys.find(k => k !== c.steps[0].key);
  assert.equal(press(c, wrong), 'err'); assert.equal(c.i, 0); assert.equal(c.err, 1);
  assert.equal(press(c, 'KeyQ'), '', 'tasti fuori gioco non contano'); assert.equal(c.err, 1);
  let r = ''; for (const s of c.steps) r = press(c, s.key);
  assert.equal(r, 'done'); assert.ok(c.done); assert.equal(press(c, c.steps[0].key), '');
  c.t = 12.34; assert.equal(total(c), 22.34, 'tempo vero + 10 s per errore');
});

test('medaglie dai passi e record per tipo e ruota (valori strani scartati)', () => {
  assert.equal(medal(10, 11), 'oro'); assert.equal(medal(10, 11.1), 'argento'); assert.equal(medal(10, 18), 'argento'); assert.equal(medal(10, 28), 'bronzo'); assert.equal(medal(10, 28.1), '');
  assert.equal(medal(6, 7), 'oro', 'il vermicello ha meno passi: tempi più corti');
  assert.equal(recKey('tubeless', 'rear'), 'tubeless-rear'); assert.equal(recKey('x', 'y'), 'camera-front');
  assert.deepEqual(cleanRecords({ 'camera-front': 12.345, 'camera-rear': -1, 'tubolare-rear': 'x', 'altro': 5, 'tubeless-front': 1e9 }), { 'camera-front': 12.3 });
  assert.deepEqual(cleanRecords(null), {}); assert.deepEqual(cleanRecords([1]), {});
  const c = newChange('camera', 'front', lcg(1)); c.t = 15; let a = addRecord({}, c);
  assert.ok(a.best); assert.equal(a.recs['camera-front'], 15);
  c.t = 16; a = addRecord(a.recs, c); assert.equal(a.best, false); assert.equal(a.recs['camera-front'], 15);
  c.t = 9; a = addRecord(a.recs, c); assert.ok(a.best); assert.equal(a.prev, 15); assert.equal(a.recs['camera-front'], 9);
});

test('cambio gomma: da fermi la seduta del gioco non va in pausa automatica (noAutoPause), dopo sì', () => {
  const r = parsePlan({ ftp: 271, sessions: [{ id: 'libero', title: 'Giro libero', blocks: [{ t: 'interval', n: 'Giro libero', d: 7200, lo: 100, hi: 400 }] }] });
  const s = new Session(r.sessions[0], 271, { noErg: true }); s.start();
  const run = (sec, inp) => { for (let i = 0; i < sec * 10; i++) s.update(0.1, { cad: 0, power: 0, ...inp }); };
  run(3, { power: 200, cad: 85 }); run(30, { noAutoPause: true, capV: 0 });
  assert.equal(s.paused, false, 'fermo a cambiare la gomma: niente pausa'); assert.ok(s.speed < 0.01, 'la frenata a capV 0 ferma la bici');
  run(6, {}); assert.equal(s.paused, true, 'senza foratura la pausa automatica torna'); assert.equal(s.pauseReason, 'auto');
});

test('gomme nella fisica: tubeless = velocità di prima, camera −0,2 e tubolare −0,1 km/h a 250 W in pianura; di serie tubeless su «La mia bici», camera sul catalogo', () => {
  assert.equal(resolveBike(MINE).tyreType, 'tubeless'); assert.equal(MY_DEFAULT.tyreType, 'tubeless');
  assert.equal(resolveBike('tarmac').tyreType, 'camera'); assert.equal(resolveBike('tarmac', { tyreType: 'tubolare' }).tyreType, 'tubolare');
  assert.equal(resolveBike('tarmac', { tyreType: 'x' }).tyreType, 'camera'); assert.equal(resolveBike(MINE, {}, { ...MY_DEFAULT, tyreType: 'x' }).tyreType, 'tubeless');
  assert.equal(perfOf(resolveBike(MINE)).crr, 1); assert.equal(TYRE_TYPES.tubeless.crr, 1);
  const d = t => perfDelta(resolveBike(MINE, {}, { ...MY_DEFAULT, tyreType: t }));
  assert.ok(Math.abs(d('camera').flat + 0.2) < 0.03, 'camera ' + d('camera').flat); assert.ok(Math.abs(d('tubolare').flat + 0.1) < 0.03, 'tubolare ' + d('tubolare').flat);
  assert.ok(d('camera').climb < 0 && d('camera').climb > -0.15, 'in salita quasi niente');
  const s = sanitizeSettings({ myBike: { tyreType: 'tubolare' }, bikeColor: { tyreType: 'tubeless' } }), z = sanitizeSettings({ myBike: { tyreType: '<b>' }, bikeColor: { tyreType: 'x' } });
  assert.equal(s.myBike.tyreType, 'tubolare'); assert.equal(s.bikeColor.tyreType, 'tubeless'); assert.equal(z.myBike.tyreType, 'tubeless'); assert.equal(z.bikeColor.tyreType, '');
});
