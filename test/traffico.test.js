// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Traffico realistico (revisione del 4 dic 2026, Elia: «auto che si compenetrano»): nel giro in allenamento i veicoli quasi non si sovrappongono più
// tra loro né col ciclista. Prima della correzione: 12-20% dei fotogrammi con almeno una sovrapposizione in vista; dopo: circa lo 0,1%.
import test from 'node:test'; import assert from 'node:assert/strict';
import { measure } from './traffico-check.js';

for (const sp of [9, 12]) {
  test(`traffico a ${sp} m/s: veicoli che si sovrappongono sotto lo 0,5% dei fotogrammi, sul ciclista sotto lo 0,15%`, () => {
    const r = measure(400, sp), rider = Object.values(r.rider).reduce((a, b) => a + b, 0);
    assert.ok(r.total < r.frames * 0.005, 'sovrapposizioni tra veicoli: ' + r.total + ' su ' + r.frames + ' ' + JSON.stringify(r.pairs));
    assert.ok(rider < r.frames * 0.0015, 'sovrapposizioni col ciclista: ' + rider + ' ' + JSON.stringify(r.rider));
    assert.equal(r.hits, 0, 'in allenamento nessuno colpisce il ciclista');
    // frenata virtuale di pochi secondi (Elia, 4 dic 2026: «passa dopo 8 s»)
    assert.ok(r.maxBrake <= 9, 'frenata più lunga di fila: ' + r.maxBrake + ' s');
    // e il traffico si muove (prima delle correzioni, in 30 min a 9 m/s: 1276 attraversamenti, rotonda ferma 4%, 314 immissioni; dopo: 1197, 23%, 228)
    assert.ok(r.crossings > 120, 'auto che attraversano gli incroci: ' + r.crossings);
    assert.ok(r.ringHeldPct < 45, 'auto della rotonda ferme: ' + r.ringHeldPct.toFixed(1) + '%');
    assert.ok(r.merged > 15, "auto che completano l'immissione: " + r.merged);
  });
}
