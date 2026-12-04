// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Quando il ciclista si alza sui pedali (patch «movimento», 4 dic 2026, regole di Elia): sopra il 105% FTP sotto 75 rpm per 2 s,
// si risiede sopra 80 rpm; in volata sopra il 150% FTP; in salita sopra il 4,5%; in discesa ripida si rannicchia.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as G from '../js/scene.js';
const V = G.V;
const ride = (secs, o) => { Object.assign(V, { running: true, auto: true, traffic: false, hazards: false, ftp: 271, slope: 0, speed: 7, ...o }); for (let i = 0; i < secs / 0.05; i++) { V.time += 0.05; V.dist += V.speed * 0.05; G.updateWorld(0.05); G.drainEvents(); } };

test('in piedi a bassa cadenza: sopra il 105% FTP sotto 75 rpm solo dopo 2 s, si risiede sopra 80 rpm', () => {
  ride(1, { power: 200, cad: 90 }); assert.equal(V.stand, false, 'seduto a 200 W');
  ride(1.5, { power: 300, cad: 65 }); assert.equal(V.stand, false, 'prima dei 2 s resta seduto');
  ride(1, { power: 300, cad: 65 }); assert.equal(V.stand, true, 'dopo 2 s a 300 W e 65 rpm si alza');
  ride(1, { power: 300, cad: 78 }); assert.equal(V.stand, true, 'fra 75 e 80 rpm resta in piedi');
  ride(0.5, { power: 300, cad: 85 }); assert.equal(V.stand, false, 'sopra 80 rpm si siede');
  ride(3, { power: 280, cad: 65 }); assert.equal(V.stand, false, '280 W (103% FTP) non bastano');
  ride(3, { power: 300, cad: 65 }); ride(0.5, { power: 250, cad: 65 }); assert.equal(V.stand, false, 'sotto il 95% FTP si siede');
});
test('in piedi in volata (sopra il 150% FTP) e in salita (sopra il 4,5%); rannicchiato in discesa ripida', () => {
  ride(0.2, { power: 420, cad: 100 }); assert.ok(V.stand && V.sprint, 'volata a 420 W');
  ride(0.2, { power: 200, cad: 90 }); assert.ok(!V.stand && !V.sprint, 'finita la volata si siede');
  ride(0.2, { power: 200, cad: 80, slope: 5 }); assert.equal(V.stand, true, 'salita al 5%');
  ride(0.2, { power: 200, cad: 80, slope: 4 }); assert.equal(V.stand, false, 'al 4% seduto');
  ride(0.2, { power: 50, cad: 0, slope: -4 }); assert.ok(V.tuck && !V.stand, 'discesa al −4%: rannicchiato');
  ride(0.2, { power: 420, cad: 100, running: false }); assert.ok(!V.stand && !V.tuck, 'in pausa niente pose');
});
