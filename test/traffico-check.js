// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Misura del traffico (non è un test da solo: lo usano traffico.test.js e la revisione): fa girare il modello del mondo in allenamento
// e conta i fotogrammi in cui due veicoli, o un veicolo e il ciclista, si sovrappongono nella parte di strada che si vede.
import * as G from '../js/scene.js';

const RH = 3.8;                                                    // mezza strada in metri (come ROAD_HALF del 3D)
const KINDS = new Set(['car', 'tractor', 'bike']);                // ogni mezzo con la sua scatola (m.hl, m.hw: dall'utilitaria all'autobus), grande quanto il modello 3D
const wrap = d => ((d + 1800) % 3600 + 3600) % 3600 - 1800;
// rettangolo orientato: centro (z, x), mezza lunghezza hl lungo la direzione h (0 = lungo la strada), mezza larghezza hw
const box = (z, x, hl, hw, h = 0) => ({ z, x, hl, hw, h });
/** sovrapposizione di due rettangoli orientati (assi separatori), con una tolleranza di 10 cm */
function hit(a, b, tol = 0.1) {
  const dz = wrap(b.z - a.z), dx = b.x - a.x;
  if (Math.hypot(dz, dx) > Math.hypot(a.hl, a.hw) + Math.hypot(b.hl, b.hw)) return false;
  const axes = [a.h, a.h + Math.PI / 2, b.h, b.h + Math.PI / 2];
  for (const t of axes) {
    const ux = Math.cos(t), uy = Math.sin(t);                                     // asse nel piano (z, x)
    const ext = r => r.hl * Math.abs(Math.cos(r.h) * ux + Math.sin(r.h) * uy) + r.hw * Math.abs(-Math.sin(r.h) * ux + Math.cos(r.h) * uy);
    if (Math.abs(dz * ux + dx * uy) > ext(a) + ext(b) - tol) return false;
  }
  return true;
}

/** entità visibili adesso: { cat, id, b } */
export function snapshot() {
  const V = G.V, out = [];
  for (const m of G.movers) {
    if (!KINDS.has(m.type) || !G.moverOn(m)) continue;                              // chi non c'è (trattori fuori dalla campagna, zona libera della partenza) non si disegna
    const rel = G.moverRel(m); if (rel < -20 || rel > 150) continue;
    const hl = m.hl, hw = m.hw;
    out.push({ cat: (m.body || m.type) + (m.dir < 0 ? '↓' : '↑'), id: 'm' + m.k, b: box(V.dist + rel, G.moverLane(m, rel) * RH, hl, hw) });
  }
  for (const x of G.crossers) {
    const rel = wrap(x.zc - V.dist); if (rel < -20 || rel > 150 || x.jn.kind === undefined) continue;
    const lat = G.crosserU(x) * RH * 1.2; if (Math.abs(lat) > 40) continue;
    out.push({ cat: 'incrocio', id: 'x' + x.k, b: box(x.zc + (x.dz || 0), lat, 2.1, 1.05, Math.PI / 2) });
  }
  for (const c of G.autos) {
    if (!c.vis) continue; const rel = wrap(c.z - V.dist); if (rel < -20 || rel > 150) continue;
    out.push({ cat: c.kind === 'ring' ? 'rotonda' : 'immissione', id: 'a' + c.k, b: box(c.z, c.m, 2.1, 1.05, c.h) });
  }
  return out;
}

/** giro di `seconds` a `speed` m/s in allenamento: conta sovrapposizioni per coppia di categorie */
export function measure(seconds = 1800, speed = 8, dt = 1 / 30) {
  const V = G.V;
  Object.assign(V, { dist: 0, lat: V.rest, latT: V.rest, latV: 0, jump: 0, jumpT: -1, hitT: 0, shake: 0, inv: 0, running: true, auto: true, traffic: true, hazards: true, time: 0, speed, vSolo: speed, events: [], theme: 'auto' });
  for (const x of G.crossers) x.hold = 0;
  const pairs = {}, rider = {}, hits = []; let frames = 0, braked = 0, stopped = 0, run = 0, maxRun = 0, ghostFrames = 0, ghostHits = 0;
  // movimento: il traffico non deve «risolvere» le sovrapposizioni restando fermo
  const side = x => Math.sign(x.u * x.d), prevSide = new Map(G.crossers.map(x => [x, side(x)])), ring = G.autos.filter(c => c.kind === 'ring'), ramp = G.autos.filter(c => c.kind === 'ramp');
  const prevPhi = new Map(ring.map(c => [c, c.phi])), prevSt = new Map(ramp.map(c => [c, c.st])); let crossings = 0, ringHeld = 0, ringFrames = 0, merged = 0;
  for (let t = 0; t < seconds; t += dt) {
    // dal 4 dic 2026 il ciclista frena davanti a ciò che non può superare (frenata virtuale)
    V.time += dt; V.speed = Math.min(speed, V.capV); V.dist += V.speed * dt; G.updateWorld(dt); hits.push(...G.drainEvents().filter(e => e.type === 'hit')); frames++;
    if (V.speed < speed * 0.9) { braked += dt; run += dt; maxRun = Math.max(maxRun, run); } else run = 0; if (V.speed < 1) stopped += dt;
    // dopo 8 s di frenata il ciclista passa attraverso chi lo blocca (scelta di Elia, come in Zwift): quelle sovrapposizioni sono volute e si contano a parte
    const ghost = (G.trafficState().rider.ghost || 0) > 0; if (ghost) ghostFrames++;
    for (const x of G.crossers) { const s = side(x); if (prevSide.get(x) < 0 && s > 0) crossings++; prevSide.set(x, s); }
    for (const c of ring) { ringFrames++; if (Math.abs(c.phi - prevPhi.get(c)) < 1e-9) ringHeld++; prevPhi.set(c, c.phi); }
    for (const c of ramp) { if (c.st === 'free' && prevSt.get(c) !== 'free') merged++; prevSt.set(c, c.st); }
    const s = snapshot(), me = box(V.dist, V.lat * 0.7 * RH, 0.9, 0.35);
    for (let i = 0; i < s.length; i++) {
      if (hit(s[i].b, me)) { if (ghost) ghostHits++; else rider[s[i].cat] = (rider[s[i].cat] || 0) + 1; }
      for (let j = i + 1; j < s.length; j++) if (hit(s[i].b, s[j].b)) { const k = [s[i].cat, s[j].cat].sort().join(' + '); pairs[k] = (pairs[k] || 0) + 1; }
    }
  }
  const total = Object.values(pairs).reduce((a, b) => a + b, 0);
  return { frames, total, pairs, rider, hits: hits.length, crossings, ringHeldPct: ringHeld / ringFrames * 100, merged, braked: +braked.toFixed(1), stopped: +stopped.toFixed(1), maxBrake: +maxRun.toFixed(1), ghostFrames, ghostHits };
}

if (process.argv[1] && /traffico-check\.js$/.test(process.argv[1])) {
  for (const sp of [6, 9, 12]) console.log(sp + ' m/s', JSON.stringify(measure(1800, sp)));
}
