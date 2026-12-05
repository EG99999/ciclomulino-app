// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Mezzi a motore (patch «mondo», 5 dic 2026, scelta di Elia: mix italiano senza marchi). Ogni carrozzeria ha una scatola nel traffico
// (traffic.js BODY) e il suo disegno non ne esce mai: due mezzi che nel traffico non si toccano non si compenetrano neanche a schermo.
// Misurato sul three.js vero (js/vendor) caricato in Node.
import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const mod = { exports: {} };
new Function('module', 'exports', readFileSync(new URL('../js/vendor/three.min.js', import.meta.url), 'utf8'))(mod, mod.exports);
globalThis.THREE = mod.exports;
// tela finta: registra i rettangoli degli sprite (tutto il resto non fa niente)
let rects = [];
globalThis.document = { createElement: () => { const cv = { width: 0, height: 0 }; cv.getContext = () => new Proxy({}, { get: (_, k) => (k === 'fillRect' ? (x, y, w, h) => rects.push({ W: cv.width, H: cv.height, x, y, w, h }) : () => ({})), set: () => true }); return cv; } };
const M = await import('../js/models3d.js'); const { BODY } = await import('../js/traffic.js'); const G = await import('../js/scene.js'); const L3 = await import('../js/layout3d.js');

test('ogni carrozzeria del traffico ha modello 3D, sprite e misure uguali alla sua scatola', () => {
  assert.deepEqual(Object.keys(BODY).sort(), ['berlina', 'bus', 'camion', 'furgone', 'moto', 'sw', 'utilitaria']);
  for (const [b, B] of Object.entries(BODY)) {
    assert.deepEqual(M.VEHICLE_DIM[b], [B.hl, B.hw, B.h], b + ': misure del modello = scatola del traffico');
    const [w, h] = M.VEH_PX[b];
    assert.ok(w / 10 <= 2 * B.hw + 1e-9 && h / 10 <= B.h + 1e-9 && w >= 8 && h >= 12, b + ': sprite ' + w + '×' + h + ' px');
  }
});

test('modelli 3D dentro la scatola del traffico (specchietti e paraurti compresi), a blocchi, nel Realistico e a Mattoncini', () => {
  for (const mode of ['blocchi', 'Realistico', 'Mattoncini']) {
    const smooth = mode === 'Realistico', brick = mode === 'Mattoncini', top = brick ? 0.11 : 0;      // Mattoncini: i bottoncini sul tetto sporgono di 10,5 cm (di lato e in lunghezza restano dentro)
    M.setSmooth(smooth); M.setBrick(brick);
    for (const [b, B] of Object.entries(BODY)) for (const k of [0, 1, 2]) {
      const g = M.vehicleMesh(b, new THREE.Color('#a8282c'), k), box = new THREE.Box3(), one = new THREE.Box3(); let blobs = 0;
      g.updateMatrixWorld(true);
      g.traverse(o => { if (!o.isMesh) return; if (o.userData.blob) { blobs++; return; } o.geometry.computeBoundingBox(); one.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); box.union(one); });
      const tag = `${b} (${mode})`, L = box.max.z - box.min.z, W = box.max.x - box.min.x;
      assert.ok(box.max.x <= B.hw + 1e-6 && box.min.x >= -B.hw - 1e-6, `${tag}: largo ${W.toFixed(2)} m, la scatola ${(2 * B.hw).toFixed(2)}`);
      assert.ok(box.max.z <= B.hl + 1e-6 && box.min.z >= -B.hl - 1e-6, `${tag}: lungo ${L.toFixed(2)} m, la scatola ${(2 * B.hl).toFixed(2)}`);
      assert.ok(box.max.y <= B.h + top + 1e-6 && box.min.y >= -1e-6, `${tag}: alto ${box.max.y.toFixed(2)} m, la scatola ${B.h}`);
      assert.ok(W > 2 * B.hw * 0.8 && L > 2 * B.hl * 0.85 && box.max.y > B.h * 0.85, `${tag}: riempie la sua scatola (${L.toFixed(2)} × ${W.toFixed(2)} × ${box.max.y.toFixed(2)} m)`);
      assert.equal(blobs, 1, tag + ': una sola ombra finta');
    }
  }
  M.setSmooth(false); M.setBrick(false);
});

test('sprite HD-2D dei mezzi: disegnati tutti dentro la loro tela, da dietro e di fronte', () => {
  const S = M.makeSprites();
  for (const b of Object.keys(BODY)) for (const f of [false, true]) {
    rects = []; S.veh(b, '#2d4473', f);
    const [w, h] = M.VEH_PX[b], out = rects.filter(r => r.x < 0 || r.y < 0 || r.w <= 0 || r.h <= 0 || r.x + r.w > w || r.y + r.h > h);
    assert.ok(rects.length >= 6, b + ': disegnato'); assert.ok(rects.every(r => r.W === w && r.H === h), b + ': tela ' + w + '×' + h);
    assert.equal(out.length, 0, `${b} ${f ? 'di fronte' : 'da dietro'}: rettangoli fuori dalla tela ${JSON.stringify(out.slice(0, 3))}`);
  }
});

test('mix italiano sulla strada; incroci, rotonde e immissioni con auto corte', () => {
  const road = G.movers.filter(m => m.type === 'car' && !m.ramp), by = {};
  for (const m of road) { by[m.body] = (by[m.body] || 0) + 1; assert.equal(m.hl, BODY[m.body].hl); assert.equal(m.hw, BODY[m.body].hw); }
  for (const b of Object.keys(BODY)) assert.ok(by[b] >= 2, b + ': ' + (by[b] || 0) + ' sulla strada ' + JSON.stringify(by));
  assert.equal(road.filter(m => m.body === 'bus' && !m.coach).length, 4, 'quattro autobus di città (due per senso)');
  const coach = road.filter(m => m.coach); assert.equal(coach.length, 2, 'due corriere (una per senso)'); assert.deepEqual(coach.map(m => m.dir).sort(), [-1, 1]);
  for (const m of coach) { assert.equal(m.body, 'bus'); assert.equal(m.col, '#2c5d9e', 'corriera blu, non arancione'); }
  for (let k = 0; k < 400; k++) { const B = BODY[G.shortBodyOf(k)]; assert.ok(B.hl <= 2.1 && B.hw <= 1.05, 'auto corta: ' + G.shortBodyOf(k)); }
  for (const m of G.movers.filter(m => m.ramp)) assert.ok(m.hl <= 2.1 && m.hw <= 1.05, 'auto dell\'immissione corta');
});

test('autobus solo in paese, corriere anche fuori (non in montagna): compaiono col tema giusto', () => {
  const V = G.V, buses = G.movers.filter(m => m.body === 'bus' && !m.coach), coaches = G.movers.filter(m => m.coach);
  const run = (theme, sec, list) => {
    Object.assign(V, { dist: 0, lat: V.rest, latT: V.rest, latV: 0, running: true, auto: true, traffic: true, hazards: true, time: 0, speed: 9, vSolo: 9, events: [], theme });
    let on = 0;
    for (let t = 0; t < sec; t += 1 / 30) { V.time += 1 / 30; V.speed = Math.min(9, V.capV); V.dist += V.speed / 30; G.updateWorld(1 / 30); G.drainEvents(); on = Math.max(on, list.filter(b => b.active).length); }
    return on;
  };
  assert.equal(run('country', 40, buses), 0, 'in campagna niente autobus di città');
  assert.ok(run('city', 40, buses) >= 2, 'in paese gli autobus ci sono');
  assert.ok(run('country', 40, coaches) >= 1, 'in campagna la corriera c\'è');
  assert.ok(run('hills', 40, coaches) >= 1, 'in collina la corriera c\'è');
  run('mountains', 60, coaches);
  assert.equal(coaches.filter(b => b.active).length, 0, 'in montagna niente corriere (spariscono fuori vista)');
});

// 5 dic 2026 (scelte di Elia): alle rotonde chi arriva contromano gira attorno all'isola e autobus e camion col muso girato uscivano dall'asfalto
// fino a 1,6 m: ora l'asfalto si allarga (layout3d FLARE). Poi il muso dei mezzi quasi fermi (girava al massimo) e la coda degli autobus che
// partono in sorpasso dal bordo: ora il muso cala da fermi (traffic.js) e non porta mai uno spigolo fuori strada (scene.js drawYaw).
// Ogni spigolo dei mezzi come li disegna il 3D (centro m.x, muso girato di drawYaw, world3d) sta sulla strada, sulla piazza, sull'allargamento
// o su una strada laterale, OVUNQUE (prima del 5 dic: 1305 fotogrammi-mezzo fuori in 40 minuti, fino a 0,86 m).
test('i mezzi disegnati restano sempre sull\'asfalto (strada, piazza e allargamento delle rotonde, strade laterali); da fermi non girano il muso', t => {
  const { sideRoads, onSideRoad, flareW, FLARE, ROAD_HALF } = L3, V = G.V, rounds = G.features.filter(f => f.type === 'round'), T = G.TRACK, wrapD = x => ((x % T) + T * 1.5) % T - T / 2;
  const cache = new Map(), shapesAt = d => { const k = Math.round(d / 50); if (!cache.has(k)) cache.set(k, sideRoads(k * 50 - 120, k * 50 + 120, { XING: G.XING, TRACK: G.TRACK, features: G.features })); return cache.get(k); };
  let n = 0, nr = 0, worst = Infinity, worstWho = '', bad = [], still = 0, spun = [];
  for (const theme of ['country', 'hills', 'city', 'mountains']) {
    Object.assign(V, { dist: 0, lat: V.rest, latT: V.rest, latV: 0, running: true, auto: true, traffic: true, hazards: true, time: 0, speed: 9, vSolo: 9, events: [], theme });
    for (let t = 0; t < 300; t += 1 / 30) {
      V.time += 1 / 30; V.speed = Math.min(9, V.capV); V.dist += V.speed / 30; G.updateWorld(1 / 30); G.drainEvents();
      for (const m of G.movers) {
        if (m.type === 'ped' || !m.active || m.ramp) continue;
        if (m.v < 0.05) { still++; if (Math.abs(m.hd || 0) > 0.02 && spun.length < 3) spun.push(`${m.body || m.type} fermo col muso girato di ${(m.hd || 0).toFixed(2)} rad`); }
        const h = G.drawYaw(m), c = Math.cos(h), s = Math.sin(h), dir = m.dir || 1, f = rounds.find(r => Math.abs(wrapD(m.s - r.zc)) < 60);
        for (const a of [-m.hl, m.hl]) for (const b of [-m.hw, m.hw]) {
          const pu = a * dir * c - b * s, pl = m.x + a * s + b * dir * c; n++; if (f) nr++;
          if (Math.abs(pl) <= ROAD_HALF + 0.02 || onSideRoad(shapesAt(m.s + pu), m.s + pu, pl, 0)) {
            if (f) { const u = wrapD(m.s - f.zc) + pu; if (FLARE.side * pl > ROAD_HALF && Math.hypot(u, pl - L3.ROUND.x) > L3.ROUND.r) { const mg = ROAD_HALF + flareW(u) - FLARE.side * pl; if (mg < worst) { worst = mg; worstWho = `${m.body || m.type} a ${u.toFixed(0)} m dal centro`; } } }
            continue;
          }
          if (bad.length < 5) bad.push(`${m.body || m.type}${m.coach ? ' (corriera)' : ''} ${theme}: spigolo a ${pl.toFixed(2)} m di lato (v ${m.v.toFixed(1)} m/s, muso ${h.toFixed(2)} rad)${f ? ', rotonda a ' + wrapD(m.s - f.zc).toFixed(0) + ' m' : ''}`);
        }
      }
    }
  }
  t.diagnostic(`spigoli controllati ${n} (${nr} alle rotonde); mezzi fermi ${still}; margine più stretto sull'allargamento ${worst.toFixed(2)} m (${worstWho})`);
  assert.ok(n > 1e6 && nr > 20000 && still > 100, `spigoli controllati ${n}, alle rotonde ${nr}, mezzi fermi ${still}`);
  assert.deepEqual(bad, [], 'spigoli fuori dall\'asfalto');
  assert.deepEqual(spun, [], 'mezzi fermi col muso girato');
  assert.ok(worst > 0.05, `margine più stretto sull'allargamento ${worst.toFixed(2)} m (${worstWho})`);
});
