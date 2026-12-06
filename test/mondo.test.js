// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Patch «mondo» (dic 2026, scelte di Elia): nei workout la strada 3D sale nei work e scende nei recuperi, e l'ambiente segue la pendenza
// (pianura con un paese ogni tanto, Franciacorta nelle salite leggere, Prealpi in quelle dure; in discesa resti dove sei); terreno piatto in pianura.
import test from 'node:test'; import assert from 'node:assert/strict';
import { plan } from './helpers.js';
import { Session } from '../js/session.js';
import { SimTrainer } from '../js/sim.js';
import { speedFor } from '../js/physics.js';
import { Path } from '../js/path3d.js';
import { terrainH, setTerrainK } from '../js/layout3d.js';
import * as G from '../js/scene.js';
const V = G.V;

/** seduta simulata come in main.js: la seduta muove V, il 3D chiede strada e ambiente fino a 420 m davanti */
function ride(idx, { skipAt = null, seed = 7 } = {}) {
  const rnd = Math.random; let sd = seed >>> 0; Math.random = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);   // il simulatore ha un filo di rumore: qui sempre lo stesso
  try { return rideIn(idx, skipAt); } finally { Math.random = rnd; }
}
function rideIn(idx, skipAt) {
  const p = plan.sessions[idx], s = new Session(p, plan.ftp, {});
  G.setRoute(null); V.theme = 'auto'; V.dist = 0; V.running = false; V.speed = 0; G.setWorkoutTerrain(true); G.setProfile(p, plan.ftp, speedFor);
  const tr = new SimTrainer(plan.ftp); tr.connected = true; let power = 0, cad = 0; tr.onData = d => { power = d.power; cad = d.cadence; };
  s.start(1_800_000_000_000); const out = [], cuts = [], g0 = G.wkCut().gen;
  for (let i = 0; i < 6000 * 4 && !s.done; i++) {
    tr.tick(0.25); tr.setTargetPower(s.update(0.25, { power, cad, hr: 120, connected: true }));
    V.running = s.active; V.prog = s.planPos / Math.max(1, s.totalEst); V.speed = s.speed; V.slope = s.grade; V.dist = s.dist;
    if (skipAt != null && Math.abs(s.t - skipAt) < 0.13) { s.skip(); out.skip = V.dist; }
    G.wkEnv(V.dist + 420); G.wkGrade(V.dist + 420); const before = G.wkCut().gen; G.wkSync(); if (G.wkCut().gen !== before) cuts.push({ at: G.wkCut().at, dist: V.dist });
    out.push({ t: s.t, d: V.dist, type: s.step.t, slope: s.grade, sinceStep: s.stepDist, env: G.wkEnv(V.dist), g: G.wkGrade(V.dist) });
  }
  out.cuts = cuts; out.gen0 = g0; return out;
}
const segsOf = () => G.wkState().segs.map((x, i, a) => ({ ...x, len: (a[i + 1] ? a[i + 1].d0 : Infinity) - x.d0 }));

test('tracciato: con la pendenza del workout la quota la segue; senza, colline di prima; dopo una riprevisione cambia solo più avanti', () => {
  let g = 5; const p = new Path(null, () => g), y = d => p.at(d).y;
  assert.ok(Math.abs(y(100) - y(0) - 5) < 0.05, 'al 5% in 100 m si salgono 5 m: ' + (y(100) - y(0)).toFixed(2));
  const q = new Path(null); assert.ok(Math.abs(q.at(300).y - Path.elevation(300)) < 0.05, 'senza workout: colline decorative come prima');
  const y200 = y(200); p.cutY(240); g = -3; assert.equal(y(200), y200, 'prima del taglio non cambia niente');
  assert.ok(Math.abs(y(340) - y(240) + 3) < 0.05, 'dopo il taglio scende al −3%: ' + (y(340) - y(240)).toFixed(2));
  const r = new Path(null, () => 4); assert.ok(Number.isFinite(r.at(-140).y) && Number.isFinite(r.at(-500).y), 'anche dietro la partenza');
});

test('VO2 5×3′: Prealpi dall\'inizio della prima ripetuta per tutto il blocco (recuperi in discesa compresi), strada al 6% nei work e al −3% nei recuperi', () => {
  const r = ride(0), blk = r.filter(x => x.type === 'interval' || x.type === 'recovery');
  const mtn = blk.filter(x => x.env === 'mountains').length / blk.length; assert.ok(mtn > 0.97, 'Prealpi nel blocco: ' + (mtn * 100).toFixed(1) + '%');
  const steady = r.filter(x => x.sinceStep > 120 && (x.type === 'interval' || x.type === 'recovery')), ok = steady.filter(x => Math.abs(x.g - x.slope) < 0.6).length / steady.length;
  assert.ok(ok > 0.95, 'la strada sotto le ruote ha la pendenza dello step: ' + (ok * 100).toFixed(1) + '%');
  assert.ok(r.filter(x => x.type === 'warmup').every(x => x.env === 'country' || x.env === 'city'), 'riscaldamento in pianura (si parte dal paese)');
  assert.equal(r[0].env, 'city', 'si parte dal paese');
  assert.equal(r.cuts.length, 0, 'seduta regolare: nessuna riprevisione ' + JSON.stringify(r.cuts));
  const S = segsOf(); assert.ok(S.length <= 8, 'pochi cambi di ambiente: ' + S.map(x => x.env).join(' → '));
  for (const s of S.slice(1, -1)) assert.ok(s.len >= 250, 'tratto troppo corto: ' + JSON.stringify(s));
});

test('soglia 2×10′: Franciacorta nelle ripetute e nei recuperi; Z2 40′: solo pianura e paesi, un paese ogni ~3 km', () => {
  const a = ride(1), blk = a.filter(x => x.type === 'interval' || x.type === 'recovery');
  assert.ok(blk.filter(x => x.env === 'hills').length / blk.length > 0.97, 'Franciacorta nel blocco');
  const b = ride(2); assert.ok(b.every(x => x.env === 'country' || x.env === 'city'), 'Z2: niente salite');
  const S = segsOf(), towns = S.filter(x => x.env === 'city');
  assert.ok(towns.length >= 5, 'paesi: ' + towns.length);
  for (const s of S.slice(0, -1)) assert.ok(s.len >= (s.env === 'city' ? 600 : 1400), 'tratto troppo corto: ' + JSON.stringify(s));
});

test('Tab a metà ripetuta: si riprevede una volta sola, dal pezzo di mondo dopo (120 m), e da lì la strada scende col recupero', () => {
  const r = ride(0, { skipAt: 1020 });
  assert.equal(r.cuts.length, 1, 'una riprevisione: ' + JSON.stringify(r.cuts)); const c = r.cuts[0];
  assert.ok(c.at % 120 === 0 && c.at > c.dist && c.at <= c.dist + 120, 'taglio al prossimo pezzo di mondo: ' + JSON.stringify(c));
  const after = r.filter(x => x.d > c.at + 150 && x.type === 'recovery' && x.t < 1160);
  assert.ok(after.length && after.every(x => x.g < -2), 'dopo il taglio la strada scende');
  const blk = r.filter(x => x.type === 'interval' || x.type === 'recovery'), d0 = blk[0].d;
  assert.deepEqual(blk.filter(x => x.env !== 'mountains' && x.d > d0 + 1).map(x => Math.round(x.d)), [], 'ambiente invariato (al più il primo campione, sul confine)');
});

test('celle fissate: una volta chiesta, pendenza e ambiente non cambiano anche se la seduta va avanti', () => {
  ride(2); const W = G.wkState(), snap = W.g.slice(), segs = JSON.stringify(W.segs);
  V.prog = 0.1; V.dist = 500; V.speed = 3; for (let d = -100; d < W.d0 + snap.length * 4 - 8; d += 37) G.wkGrade(d);
  assert.deepEqual(W.g.slice(0, snap.length), snap); assert.equal(JSON.stringify(W.segs.slice(0, JSON.parse(segs).length)), segs);
});

test('terreno: quasi piatto in pianura e in paese, più mosso in Prealpi; senza il 3D come prima', () => {
  let maxP = 0, maxM = 0; setTerrainK(() => 0.12); for (let d = 0; d < 2000; d += 7) maxP = Math.max(maxP, Math.abs(terrainH(d, 40, 9)));
  setTerrainK(() => 1.5); for (let d = 0; d < 2000; d += 7) maxM = Math.max(maxM, Math.abs(terrainH(d, 40, 9)));
  setTerrainK(null); assert.ok(maxP < 1.3, 'pianura: ' + maxP.toFixed(2)); assert.ok(maxM > 12, 'Prealpi: ' + maxM.toFixed(2));
  assert.equal(terrainH(100, 0, 9, 1.5), 0);
});

test('senza piano (gioco con la tastiera) restano i 4 ambienti a giro ogni 900 m, anche dietro la partenza', () => {
  G.setWorkoutTerrain(false); V.theme = 'auto';
  assert.deepEqual([100, 1000, 1900, 2800, 3700, -100].map(G.envD), ['country', 'hills', 'mountains', 'city', 'country', 'city']);
  V.theme = 'hills'; assert.equal(G.envD(50), 'hills'); V.theme = 'auto';
  assert.deepEqual(Object.values(G.ENV_NAME), ['PIANURA', 'FRANCIACORTA', 'PREALPI', 'PAESE']);
});

test('strada del workout appena azzerata: ambiente e pendenza dietro la partenza (−400 m) senza errori, come la prima cella', () => {
  const p = plan.sessions[0]; G.setRoute(null); V.theme = 'auto'; V.dist = 0; V.prog = 0; V.running = false; V.speed = 0;
  G.setWorkoutTerrain(false); G.setWorkoutTerrain(true); G.setProfile(p, plan.ftp, speedFor);
  assert.equal(G.wkState().segs.length, 0, 'appena azzerata');
  const e = G.wkEnv(-400), g = G.wkGrade(-400);          // 6 dic 2026: prima qui «Cannot read properties of undefined (reading 'env')» e il disegno saltava per secondi
  assert.equal(e, G.wkEnv(0)); assert.equal(g, G.wkGrade(-160)); assert.ok(Number.isFinite(g));
  G.setWorkoutTerrain(false);
});
