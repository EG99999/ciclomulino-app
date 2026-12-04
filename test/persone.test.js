// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Persone ferme e alle strisce (patch «movimento», dic 2026, scelta di Elia «Strisce + persone ferme»):
// chi sta fermo non è mai dove girano o si immettono le auto; chi aspetta alle strisce passa solo a strada libera, va da un lato all'altro e tutti si fermano.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as G from '../js/scene.js';
const T = G.TRACK, wrap = d => ((d % T) + T * 1.5) % T - T / 2;

test('persone ferme: mai vicino a rotonde, incroci e immissioni', () => {
  assert.ok(G.idlers.length >= 10, 'gruppi di persone ferme: ' + G.idlers.length);
  for (const q of G.idlers) {
    for (const f of G.features) assert.ok(Math.abs(wrap(q.z - f.zc)) >= (f.type === 'round' ? 30 : 110), `${q.kind} a ${q.z.toFixed(0)} m vicino a ${f.type} a ${f.zc}`);
    for (const j of G.junctions) assert.ok(Math.abs(wrap(q.z - j.zc)) >= 16, `${q.kind} a ${q.z.toFixed(0)} m vicino all'incrocio a ${j.zc}`);
    assert.ok(q.n >= 1 && q.n <= 4 && (q.kind !== 'bar' || q.th === 'city'), q.kind + ' ' + q.n);
  }
});

test('strisce: si attraversa solo a strada libera, da un lato all\'altro, e intanto nessuno ci passa sopra', t => {
  G.resetTraffic();
  const V = G.V; Object.assign(V, { dist: 0, lat: V.rest, latT: V.rest, latV: 0, jump: 0, jumpT: -1, hitT: 0, shake: 0, inv: 0, running: true, auto: true, traffic: true, hazards: true, time: 0, speed: 8, vSolo: 8, capV: Infinity, events: [] });
  const dt = 1 / 20, prev = new Map(); let crossed = 0, nearStart = 0, onTop = [], back = 0;
  for (let k = 0; k < 1000 / dt; k++) {
    V.time += dt; V.speed = Math.min(8, V.capV ?? Infinity); V.dist += V.speed * dt; G.updateWorld(dt); G.drainEvents();
    const S = G.trafficState(), R = S.rider;
    for (const p of G.crossPeds) {
      const was = prev.get(p);
      if (was && was.st === 'wait' && p.st === 'cross') { const rr = wrap(p.zc - V.dist); if (rr > -8 && rr < 60) nearStart++; }
      if (was && was.st === 'cross' && p.st === 'cross' && p.from * (p.x - was.x) > 0) back++;            // torna indietro: non deve succedere
      if (was && was.st === 'cross' && p.st === 'gone') { crossed++; assert.ok(p.x * -p.from > 4.7, 'arriva dall\'altra parte: ' + p.x.toFixed(2)); }
      if (p.st === 'cross') {
        for (const a of S.agents) if (a.active && Math.abs(wrap(a.s - p.zc)) < a.hl + 0.3 && Math.abs(a.x - p.x) < a.hw + 0.3) onTop.push(a.type + ' a ' + p.zc.toFixed(0));
        if (!(R.ghost > 0) && Math.abs(wrap(V.dist - p.zc)) < 0.9 + 0.3 && Math.abs(R.x - p.x) < 0.35 + 0.3) onTop.push('ciclista a ' + p.zc.toFixed(0));
      }
      prev.set(p, { st: p.st, x: p.x });
    }
  }
  t.diagnostic('attraversamenti in 1000 s: ' + crossed); assert.ok(crossed >= 5, 'attraversamenti: ' + crossed);
  assert.equal(nearStart, 0, 'partiti col ciclista a meno di 60 m');
  assert.equal(back, 0, 'passi indietro');
  assert.deepEqual(onTop.slice(0, 5), [], 'mezzi sopra chi attraversa');
});
