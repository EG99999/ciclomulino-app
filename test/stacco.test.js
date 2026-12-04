// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Richieste di Elia del 4 dic 2026 (in sella):
//  - stacco: sotto il 50% del carico per 5 s l'ERG va a 80 W e la seduta CONTINUA; torna al carico dello step con cadenza > 85 rpm per 3 s (o Invio)
//  - fermo del tutto: prima lo stacco, la pausa solo dopo 60 s (l'app passa autoPauseSec 60 con l'ERG)
//  - AVVIA senza pedalare: la seduta aspetta e parte solo tenendo 80 W per 3 s
//  - Shift+Tab: step precedente
import test from 'node:test'; import assert from 'node:assert/strict';
import { plan } from './helpers.js';
import { Session } from '../js/session.js';
import { Erg } from '../js/erg.js';

const mk = (cfg = {}) => { const s = new Session(plan.sessions[0], plan.ftp, { autoPauseSec: 60, ...cfg }); s.start(1_800_000_000_000); return s; };
const run = (s, secs, input, ev = null) => { for (let i = 0; i < Math.round(secs * 4); i++) { s.update(0.25, { connected: true, ...input }); if (ev) ev.push(...s.drain()); } };
const toHard = s => { s.idx = 2; s.fromW = s.step.mid; s.rampT = 0; s.stepT = 0; };      // step 298-325 W (mid 311.5)

test('stacco: sotto il 50% del carico per 5 s l\'ERG scende a 80 W e la seduta va avanti', () => {
  const s = mk(); run(s, 5, { power: 110, cad: 90 }); toHard(s); const ev = [];
  run(s, 12, { power: 300, cad: 90 }, ev); assert.ok(!ev.some(e => e.type === 'release'));
  run(s, 4.5, { power: 120, cad: 60 }, ev); assert.ok(!ev.some(e => e.type === 'release'), '4,5 s sotto soglia: non ancora');
  run(s, 1, { power: 120, cad: 60 }, ev); assert.ok(ev.some(e => e.type === 'release'), 'dopo 5 s scatta lo stacco');
  const t0 = s.t; run(s, 4, { power: 80, cad: 60 });
  assert.equal(s.targetW, 80, 'carico a 80 W'); assert.ok(s.t > t0 + 3.9 && !s.paused, 'la seduta continua, non è in pausa');
});

test('stacco: non scatta nei primi 10 s di uno step (il carico sta salendo) né quando il carico è già basso', () => {
  const s = mk(); run(s, 5, { power: 110, cad: 90 }); toHard(s); const ev = [];
  run(s, 9, { power: 100, cad: 80 }, ev); assert.ok(!ev.some(e => e.type === 'release'), 'inizio step: niente stacco');
  const r = mk(), ev2 = []; run(r, 30, { power: 40, cad: 60 }, ev2); assert.ok(!ev2.some(e => e.type === 'release'), 'riscaldamento a 100-120 W (carico ≤ 120 W): niente stacco');
});

test('stacco: subito dopo lo stacco le gambe che girano veloci da sole non riattivano l\'ERG (10 s di respiro)', () => {
  const s = mk(); run(s, 5, { power: 110, cad: 90 }); toHard(s); const ev = [];
  run(s, 12, { power: 300, cad: 90 }); run(s, 6, { power: 100, cad: 60 }, ev); assert.ok(ev.some(e => e.type === 'release'));
  run(s, 8, { power: 80, cad: 95 }, ev); assert.ok(!ev.some(e => e.type === 'unrelease'), '95 rpm nei primi secondi: resta staccato');
});

test('stacco: torna al carico dello step con più di 85 rpm per 3 s, risalendo in circa 10 s, e non si ristacca subito', () => {
  const s = mk(); run(s, 5, { power: 110, cad: 90 }); toHard(s); const ev = [];
  run(s, 12, { power: 300, cad: 90 }); run(s, 6, { power: 100, cad: 60 }, ev); assert.ok(ev.some(e => e.type === 'release'));
  run(s, 12, { power: 80, cad: 80 }, ev); assert.ok(!ev.some(e => e.type === 'unrelease'), '80 rpm non bastano');
  run(s, 2.75, { power: 80, cad: 90 }, ev); assert.ok(!ev.some(e => e.type === 'unrelease'));
  run(s, 0.5, { power: 80, cad: 90 }, ev); assert.ok(ev.some(e => e.type === 'unrelease'), '3 s sopra 85 rpm: torna');
  run(s, 5, { power: 150, cad: 90 }); assert.ok(s.targetW > 150 && s.targetW < 300, 'a metà rampa: ' + s.targetW);
  run(s, 6, { power: 150, cad: 90 }, ev); assert.ok(s.targetW >= 310, 'carico dello step: ' + s.targetW);
  assert.equal(ev.filter(e => e.type === 'release').length, 1, 'durante la risalita non si ristacca');
});

test('stacco: il tasto Invio riattiva subito l\'ERG', () => {
  const s = mk(); run(s, 5, { power: 110, cad: 90 }); toHard(s); run(s, 12, { power: 300, cad: 90 }); run(s, 6, { power: 100, cad: 60 });
  assert.ok(s.erg.released); assert.equal(s.restoreErg(), true); assert.ok(!s.erg.released);
  assert.equal(s.drain().filter(e => e.type === 'unrelease').length, 1);
});

test('fermo del tutto: prima lo stacco a 80 W, la pausa solo dopo 60 s; poi si riparte con 80 W per 3 s e il carico dello step', () => {
  const s = mk(); run(s, 5, { power: 110, cad: 90 }); toHard(s); run(s, 12, { power: 300, cad: 90 }); const ev = [], t0 = s.t;
  run(s, 30, { power: 0, cad: 0 }, ev); assert.ok(ev.some(e => e.type === 'release') && !s.paused, 'dopo 30 s fermo: staccato ma non in pausa'); assert.ok(s.t > t0 + 29, 'il tempo corre');
  run(s, 31, { power: 0, cad: 0 }, ev); assert.ok(s.paused && s.pauseReason === 'auto', 'dopo 60 s: pausa'); assert.equal(s.needW, 80);
  run(s, 3.5, { power: 90, cad: 85 }); assert.ok(!s.paused, 'riparte con 90 W per 3 s'); assert.ok(!s.erg.released, 'ripartendo lo stacco è finito');
  run(s, 9, { power: 300, cad: 90 }); assert.ok(s.targetW >= 300, 'carico dello step: ' + s.targetW);
});

test('senza ERG (pedalata libera, test FTP) niente stacco', () => {
  const s = mk({ noErg: true, autoPauseSec: 5 }); run(s, 5, { power: 110, cad: 90 }); toHard(s); const ev = [];
  run(s, 30, { power: 60, cad: 60 }, ev); assert.ok(!ev.some(e => e.type === 'release')); assert.equal(s.erg.released, false);
});

test('AVVIA senza pedalare: la seduta aspetta ferma e parte solo tenendo 80 W per 3 s; il .FIT parte da lì', () => {
  const s = new Session(plan.sessions[0], plan.ftp, { autoPauseSec: 60, waitStart: true }); s.start(1_800_000_000_000);
  assert.ok(s.started && s.paused && s.pauseReason === 'attesa'); assert.equal(s.needW, 80);
  run(s, 20, { power: 0, cad: 0 }); assert.equal(s.t, 0, 'senza pedalare il tempo non parte'); assert.ok(s.paused);
  run(s, 2, { power: 85, cad: 80 }); assert.ok(s.paused, '2 s non bastano');
  run(s, 1.25, { power: 85, cad: 80 }); assert.ok(!s.paused, 'dopo 3 s parte'); assert.ok(s.drain().some(e => e.type === 'resume' && e.reason === 'attesa'));
  assert.ok(Math.abs(s.startedAt - (1_800_000_000_000 + 23_250)) < 300, 'inizio del .FIT spostato all\'avvio vero: ' + (s.startedAt - 1_800_000_000_000));
});

test('AVVIA senza ERG (pedalata libera): basta pedalare 1 s; il pulsante può far partire subito', () => {
  const s = new Session(plan.sessions[0], plan.ftp, { noErg: true, waitStart: true }); s.start(1);
  assert.equal(s.needW, 0); run(s, 5, { power: 0, cad: 0 }); assert.ok(s.paused);
  run(s, 1.25, { power: 40, cad: 60 }); assert.ok(!s.paused);
  const f = new Session(plan.sessions[0], plan.ftp, { waitStart: true }); f.start(1); f.togglePause(); assert.ok(!f.paused, 'premendo il pulsante parte subito');
});

test('Shift+Tab: torna all\'inizio dello step precedente; dal primo step ricomincia il primo; Tab va avanti', () => {
  const s = mk(); run(s, 5, { power: 110, cad: 90 }); s.skip(); s.skip(); assert.equal(s.idx, 2);
  run(s, 7, { power: 300, cad: 90 }); s.drain(); s.back(); assert.equal(s.idx, 1); assert.equal(s.stepT, 0);
  const ev = s.drain(); assert.ok(ev.some(e => e.type === 'step' && e.idx === 1 && e.back));
  s.back(); s.back(); assert.equal(s.idx, 0, 'non va sotto il primo step');
});

test('Erg.cap: durante lo stacco il carico scende a 80 W ma non sale mai sopra quello dello step', () => {
  const e = new Erg(); e.released = true; e.R = 1; assert.equal(e.cap(300), 80); assert.equal(e.cap(60), 60);
  e.R = 0.5; assert.equal(e.cap(300), 190); e.R = 0; assert.equal(e.cap(300), 300);
});
