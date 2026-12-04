// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Scia e frenata virtuale (patch «movimento», 4 dic 2026, scelte di Elia): in scia a un ciclista l'aria frena fino al 30% in meno (come Zwift);
// dietro a ciò che non si può superare si rallenta. In tutti e due i casi i watt restano quelli: cambiano solo km/h e distanza (anche nel FIT).
import test from 'node:test'; import assert from 'node:assert/strict';
import { plan } from './helpers.js';
import { Session } from '../js/session.js';
import { speedFor } from '../js/physics.js';
import * as G from '../js/scene.js';

const mk = () => { const s = new Session(plan.sessions[0], plan.ftp, { noErg: true }); s.start(1_800_000_000_000); return s; };
const run = (s, secs, input) => { for (let i = 0; i < secs * 20; i++) s.update(0.05, { connected: true, ...input }); };

test('fisica: in scia (−30% di aria) a parità di watt si va più forte, in salita il vantaggio è piccolo', () => {
  const solo = speedFor(250, 0), scia = speedFor(250, 0, 0.7);
  assert.ok(scia > solo * 1.08 && scia < solo * 1.16, `piano: ${(solo * 3.6).toFixed(1)} → ${(scia * 3.6).toFixed(1)} km/h`);
  const su = speedFor(250, 8), suScia = speedFor(250, 8, 0.7);
  assert.ok(suScia / su < 1.04, 'salita all\'8%: quasi niente');
  assert.equal(speedFor(250, 0, 1), solo, 'senza scia come prima');
});
test('seduta: la scia alza la velocità e la distanza, i watt no', () => {
  const a = mk(), b = mk();
  run(a, 30, { power: 220, cad: 88 }); run(b, 30, { power: 220, cad: 88, draft: 0.3 });
  assert.ok(b.speed > a.speed * 1.05 && Math.abs(b.speed - speedFor(220, b.grade, 0.7)) < 0.05, `velocità ${a.speed.toFixed(2)} → ${b.speed.toFixed(2)}`);
  assert.ok(b.dist > a.dist, 'più strada'); assert.equal(b.vSolo, speedFor(220, b.grade), 'vSolo è la velocità da solo, senza scia (decide i sorpassi)');
});
test('seduta: dietro a chi non si può superare (capV) si rallenta in fretta fino a quella velocità, e si riparte quando è libero', () => {
  const s = mk(); run(s, 30, { power: 250, cad: 90 }); const v0 = s.speed; assert.ok(v0 > 8, 'va: ' + v0);
  run(s, (v0 - 3) / 5 + 0.2, { power: 250, cad: 90, capV: 3 }); assert.ok(s.speed <= 3 + 1e-9, 'frenando a 5 m/s² è sceso a 3 m/s: ' + s.speed.toFixed(2));
  run(s, 5, { power: 250, cad: 90, capV: 3 }); assert.ok(Math.abs(s.speed - 3) < 1e-9, 'resta a 3 m/s finché è frenato');
  assert.ok(s.vSolo > 8, 'la velocità «da solo» resta quella dei watt (per decidere i sorpassi): ' + s.vSolo.toFixed(2));
  run(s, 6, { power: 250, cad: 90 }); assert.ok(s.speed > v0 * 0.95, 'libero: torna alla velocità di prima ' + s.speed.toFixed(2));
});
test('traffico: dietro a un ciclista vicino e sulla stessa riga c\'è scia, fino al 30%, e svanisce a 8 m', () => {
  const T = G.trafficState(), R = { s: 100, v: 8, vSolo: 8, x: 2.8, st: 'line', chain: null };
  const at = (gap, dx = 0) => { const T2 = { ...T, boxes: [{ ref: {}, type: 'bike', dir: 1, s: 100 + 0.9 + 0.9 + gap, x: 2.8 + dx, hl: 0.9, hw: 0.35, v: 8 }], agents: [] }; return riderDraft(R, T2); };
  assert.ok(Math.abs(at(1) - 0.3) < 1e-9, 'a 1 m: 30%'); assert.ok(at(4.5) > 0.1 && at(4.5) < 0.2, 'a 4,5 m: metà circa ' + at(4.5));
  assert.equal(at(8.5), 0, 'oltre 8 m: niente'); assert.equal(at(1, 0.8), 0, 'di lato: niente');
});
import { riderStep } from '../js/traffic.js';
function riderDraft(R, T) { return riderStep({ ...R }, T, 1 / 60, false).draft; }
