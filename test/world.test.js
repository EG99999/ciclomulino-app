// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
import test from 'node:test'; import assert from 'node:assert/strict';
import * as G from '../js/scene.js';

function drive(seconds, speed, { auto = true, jumpAt = null, lat = 0 } = {}) {
  const V = G.V; Object.assign(V, { dist: 0, lat, latT: lat, jump: 0, jumpT: -1, hitT: 0, shake: 0, running: true, auto, events: [] });
  const ev = []; const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) { V.dist += speed * dt; G.updateWorld(dt); ev.push(...G.drainEvents()); }
  return ev;
}
const count = (ev, type) => ev.filter(e => e.type === type).length;

test('modalità automatica: nessuna caduta su 3 giri di strada (≈ 8 m/s e 14 m/s)', () => {
  for (const sp of [5, 8, 14]) { const ev = drive(3600 * 1.5 / sp, sp); assert.equal(count(ev, 'hit'), 0, 'colpi a ' + sp + ' m/s'); assert.ok(count(ev, 'hop') > 3, 'salti a ' + sp); }
});
test('modalità tastiera: se non fai nulla colpisci buche e lavori', () => {
  // dic 2026: sulla riga di chi pedala (a un metro dal bordo), dove ci sono le buche e il cantiere stretto sul bordo
  const ev = drive(400, 8, { auto: false, lat: G.V.rest }), lav = ev.filter(e => e.type === 'hit' && (e.what === 'works' || e.what === 'pothole')).length;
  assert.ok(lav >= 3, 'colpi a buche e lavori: ' + lav);
});

/* ---- traffico: precedenza al ciclista in allenamento, tutto vale nel gioco ---- */
const wrap = d => ((d + 1800) % 3600 + 3600) % 3600 - 1800;
/** strada libera attorno a z: i mezzi (che guidano da soli) si spostano dall'altra parte del giro */
function clearRoad(z) { G.movers.filter(m => m.type !== 'ped').forEach((m, i) => Object.assign(m, { s: ((z + 1200 + i * 40) % 3600 + 3600) % 3600, active: false, st: 'line', chain: null })); }
function driveTraffic(seconds, speed, auto, input = null, free = false) {
  G.resetTraffic(); if (free) clearRoad(0);
  const V = G.V; Object.assign(V, { dist: 0, lat: V.rest, latT: V.rest, latV: 0, jump: 0, jumpT: -1, hitT: 0, shake: 0, inv: 0, running: true, auto, traffic: true, hazards: true, time: 0, speed, vSolo: speed, capV: Infinity, events: [] });
  for (const x of G.crossers) x.hold = 0;
  const out = { overlaps: 0, hits: [] }, dt = 1 / 60, HW = { car: 0.3, bike: 0.12, tractor: 0.36 };
  for (let t = 0; t < seconds; t += dt) {
    // dic 2026: in allenamento il ciclista frena davanti a chi non si può superare (frenata virtuale, V.capV) come fa la seduta
    V.time += dt; V.speed = Math.min(speed, V.capV ?? Infinity); V.dist += V.speed * dt; if (input != null) V.latT = input; G.updateWorld(dt); out.hits.push(...G.drainEvents().filter(e => e.type === 'hit'));
    const R = V.lat * 0.7;
    if (auto && (G.trafficState().rider.ghost || 0) > 0) continue;       // dopo 8 s di frenata si passa attraverso chi blocca (scelta di Elia, come in Zwift): lì il contatto è voluto
    for (const x of G.crossers) if (Math.abs(wrap(x.zc - V.dist)) < 1.6 && Math.abs(G.crosserU(x) * 1.2 - R) < 0.33) out.overlaps++;
    for (const c of G.autos) if (c.vis && Math.abs(wrap(c.z - V.dist)) < 1.8 && Math.abs(c.m / 3.8 - R) < 0.35) out.overlaps++;
    for (const h of G.hazards) if (h.type === 'island' && Math.abs(wrap(h.z - V.dist)) < 2.2 && Math.abs(R - h.lane) < h.w / 2 + 0.08) out.overlaps++;
    for (const m of G.movers) { const hw = HW[m.type]; if (!hw || !G.moverOn(m)) continue; const rel = G.moverRel(m); if (Math.abs(rel) < 1.8 && Math.abs(G.moverLane(m, rel) - R) < hw + 0.05) out.overlaps++; }
  }
  return out;
}
test('allenamento: auto, ciclisti, trattori e auto agli incroci non toccano mai il ciclista, a nessuna velocità', () => {
  for (const sp of [3, 6, 9, 14]) { const r = driveTraffic(3600 * 1.3 / sp, sp, true); assert.equal(r.hits.length, 0, 'colpi a ' + sp + ' m/s'); assert.equal(r.overlaps, 0, 'sovrapposizioni a ' + sp + ' m/s'); }
});
test('allenamento: il ciclista sta a destra (corsia positiva) quando la strada è libera', () => {
  driveTraffic(20, 8, true, null, true); const x = G.V.lat * 0.7 * 3.8;      // dic 2026: come un ciclista vero, a circa un metro dal bordo destro (prima a metà corsia)
  assert.ok(Math.abs(G.V.lat - G.V.rest) < 0.05 && x > 2.5 && x < 3.1, 'lat ' + G.V.lat + ' (' + x.toFixed(2) + ' m)');
});

/* ---- incroci: semafori, stop, precedenze, auto che aspettano in coda ---- */
const J = k => G.junctions.find(j => j.kind === k), carsOf = jn => G.crossers.filter(c => c.jn === jn);
const saveCars = () => G.crossers.map(c => ({ c, u: c.u, wait: c.wait, stopped: c.stopped, sw: c.sw }));
const restoreCars = saved => { for (const q of saved) Object.assign(q.c, { u: q.u, wait: q.wait, stopped: q.stopped, sw: q.sw }); };
test('allenamento: l\'auto che deve attraversare lascia passare il ciclista (senza la regola ci sarebbe stato lo scontro)', () => {
  const jn = J('yield'), x = carsOf(jn).find(c => c.d === 1 && !c.lead), speed = 8, saved = saveCars();
  // sulla strada principale non passa nessuno vicino all'incrocio (l'auto laterale aspetta anche il traffico, non solo il ciclista): i mezzi si spostano dall'altra parte del giro
  const run = auto => {
    G.resetTraffic(); clearRoad(jn.zc);
    for (const c of G.crossers) Object.assign(c, { wait: 999, stopped: true, sw: 0 });
    Object.assign(x, { wait: 0, vx: 1.3, u: 0.25 - 1.3 * (30 + x.zc - jn.zc) / speed });       // senza regola arriverebbe in mezzo alla strada proprio quando passa il ciclista (sulla sua corsia della strada laterale, x.zc)
    const V = G.V; Object.assign(V, { dist: jn.zc - 30, lat: 0.5, latT: 0.5, jump: 0, jumpT: -1, inv: 0, running: true, auto, traffic: true, hazards: false, time: 0, speed, events: [] }); V._ld = null;
    let overlaps = 0; const dt = 1 / 60;
    for (let t = 0; t < 8; t += dt) { V.time += dt; V.dist += speed * dt; G.updateWorld(dt); G.drainEvents(); if (Math.abs(x.zc - V.dist) < 1.6 && Math.abs(x.u * 1.2 - V.lat * 0.7) < 0.33) overlaps++; }
    return overlaps;
  };
  const senza = run(false), con = run(true); restoreCars(saved); G.resetTraffic();
  assert.ok(senza > 0, 'controllo: senza la regola l\'auto è sulla traiettoria'); assert.equal(con, 0, 'con la regola l\'auto aspetta alla linea e il ciclista passa');
});
test('allenamento: il semaforo si fa trovare verde e nessuna auto laterale è in mezzo alla strada quando passi', () => {
  const jn = J('light'), saved = saveCars(), V = G.V, speed = 8;
  for (const c of carsOf(jn)) Object.assign(c, { wait: 0, stopped: false, sw: 0 });
  Object.assign(V, { dist: jn.zc - 215, lat: 0.5, latT: 0.5, jump: 0, jumpT: -1, inv: 0, running: true, auto: true, traffic: true, hazards: false, time: 0, speed, events: [] }); V._ld = null;
  let redAtArrival = 0, onRoadWhileRider = 0; const dt = 1 / 60;
  while (jn.zc - V.dist > -3) {
    V.time += dt; V.dist += speed * dt; G.updateWorld(dt); G.drainEvents(); const rel = jn.zc - V.dist;
    if (rel < 40 && rel > -3) { if (G.lightOf(jn).main !== 'green') redAtArrival++; if (carsOf(jn).some(c => Math.abs(c.u * 1.2) < 1.1)) onRoadWhileRider++; }
  }
  restoreCars(saved);
  assert.equal(redAtArrival, 0, 'verde per tutto l\'arrivo'); assert.equal(onRoadWhileRider, 0, 'nessuna auto in mezzo alla strada mentre passi');
});
test('semaforo rosso per le auto laterali: si accodano ferme alla linea, al verde ripartono', () => {
  const jn = J('light'), saved = saveCars(), V = G.V, LINE = -1.55, dt = 1 / 30;
  clearRoad(jn.zc);                                      // strada principale libera: qui il verde arriva di colpo (senza giallo) e un camion che non riesce a fermarsi
                                                         // passerebbe col rosso tenendo occupato l'incrocio (5 dic 2026: con i mezzi pesanti il test dipendeva da chi passava)
  for (const c of G.crossers) Object.assign(c, { wait: 999 });
  for (const c of carsOf(jn)) Object.assign(c, { wait: 0, stopped: false, sw: 0, u: -c.d * (c.lead ? 8 : 5.5) });
  Object.assign(V, { dist: jn.zc - 400, lat: 0.5, latT: 0.5, jump: 0, jumpT: -1, inv: 0, running: false, auto: false, traffic: true, hazards: false, time: 0, speed: 0, events: [] }); V._ld = null;
  jn.lo = 3;                                             // tra 3 e 22 s la strada principale ha verde e le auto laterali rosso
  for (let t = 0; t < 12; t += dt) { V.time += dt; G.updateWorld(dt); }
  const lead = carsOf(jn).filter(c => !c.lead), fol = carsOf(jn).filter(c => c.lead);
  for (const c of lead) assert.ok(Math.abs(c.u * c.d - LINE) < 0.02, 'prima auto ferma alla linea: ' + c.u * c.d);
  for (const c of fol) assert.ok(Math.abs(c.u * c.d - (LINE - 1.2)) < 0.05, 'seconda auto in coda dietro la prima: ' + c.u * c.d);
  jn.lo = 27 - V.time;                                   // ora il verde è delle auto laterali
  for (let t = 0; t < 3; t += dt) { V.time += dt; G.updateWorld(dt); }
  for (const c of lead) assert.ok(c.u * c.d > LINE + 1, 'la prima auto è ripartita: ' + c.u * c.d);
  restoreCars(saved);
});
test('gioco: semaforo rosso ignorato = investito; verde no', () => {
  const jn = J('light'), saved = saveCars();
  for (const [lo, atteso] of [[22, true], [2, false]]) {           // rosso / verde all'arrivo (≈ 8 s dopo la partenza)
    for (const c of G.crossers) Object.assign(c, { wait: 999 });
    startAt(jn.zc - 70, { lat: 0 }); jn.lo = lo; jn.prev = 999;
    const n = runFrames(10).filter(e => e.type === 'hit' && e.what === 'semaforo').length;
    assert.equal(n > 0, atteso, (atteso ? 'rosso: penalità' : 'verde: nessuna penalità') + ' (' + n + ')');
  }
  restoreCars(saved);
});
test('gioco: lo stop va rispettato: a velocità si viene investiti, rallentando a meno di 2 m/s no', () => {
  const jn = J('stop'), saved = saveCars();
  for (const [sp, atteso] of [[8, true], [1.5, false]]) {
    for (const c of G.crossers) Object.assign(c, { wait: 999 });
    startAt(jn.zc - 70, { lat: 0 }); G.V.speed = sp; jn.prev = 999;
    const n = runFrames(70 / sp + 4, sp).filter(e => e.type === 'hit' && e.what === 'stop').length;
    assert.equal(n > 0, atteso, 'a ' + sp + ' m/s (' + n + ')');
  }
  restoreCars(saved);
});
test('incroci: due auto della stessa strada non si sovrappongono mai e nessuna sparisce a metà strada', () => {
  const V = G.V; Object.assign(V, { dist: 0, lat: 0.5, latT: 0.5, jump: 0, jumpT: -1, inv: 0, running: true, auto: false, traffic: true, hazards: false, time: 0, speed: 0, events: [] }); V._ld = null;
  let minGap = 99, vanish = 0; const prev = new Map(); const dt = 1 / 30;
  for (let t = 0; t < 300; t += dt) {
    V.time += dt; G.updateWorld(dt); G.drainEvents();
    for (const c of G.crossers) { const p = c.u * c.d; if (c.lead) minGap = Math.min(minGap, Math.abs(c.lead.u * c.d - p)); const q = prev.get(c); if (q != null && Math.abs(p - q) > 1 && !(q > 9 && p < -9)) vanish++; prev.set(c, p); }
  }
  assert.ok(minGap > 1.15, 'distanza minima rispettata (' + minGap + ')'); assert.equal(vanish, 0, 'nessun salto di posizione');
});
test('gioco: andando sulla corsia opposta o contro i mezzi si viene colpiti (e c\'è un periodo senza colpi dopo ogni urto)', () => {
  const r = driveTraffic(600, 9, false, -1);
  assert.ok(r.hits.length >= 3, 'colpi: ' + r.hits.length); assert.ok(r.hits.some(h => h.what === 'car'), 'almeno un\'auto');
  const times = r.hits.length; assert.ok(times < 600 / 1.2, 'non uno per fotogramma');
});

/* ---- partenza libera: mai dentro un cantiere, una buca o davanti a un'auto ---- */
function startAt(dist, { auto = false, lat = 0, time = 0, zone = true } = {}) {
  const V = G.V; Object.assign(V, { dist, lat, latT: lat, jump: 0, jumpT: -1, hitT: 0, shake: 0, inv: 0, running: true, auto, traffic: true, hazards: true, time, speed: 8, events: [] });
  for (const h of G.hazards) h.prev = 999;
  for (const c of G.crossers) c.hold = 0;
  if (zone) { V._ld = null; V.clearAt = null; } else { V._ld = dist; V.clearAt = null; }     // senza zona libera = il comportamento di prima (controllo)
}
function runFrames(seconds, speed = 8) { const V = G.V, dt = 1 / 60, ev = []; for (let t = 0; t < seconds; t += dt) { V.time += dt; V.dist += speed * dt; G.updateWorld(dt); ev.push(...G.drainEvents()); } return ev; }

test('partenza libera: da 20 m dietro a 50 m davanti al punto di partenza non c\'è nulla, anche al giro dopo; poi la zona sparisce da sola', () => {
  startAt(1234); G.updateWorld(1 / 60);
  assert.equal(G.V.clearAt, 1234, 'la prima posizione apre la zona');
  for (const z of [1234, 1234 - 20, 1234 + 50, 1234 + 3600, 1234 - 3600 + 10]) assert.ok(G.hiddenAt(z), 'nascosto a ' + z);
  for (const z of [1234 - 21, 1234 + 51, 1234 + 1800]) assert.ok(!G.hiddenAt(z), 'visibile a ' + z);
  runFrames(3, 8); assert.equal(G.V.clearAt, 1234, 'ancora dentro la zona (24 m dopo)');
  runFrames(6, 8); assert.equal(G.V.clearAt, null, 'il ciclista l\'ha lasciata: tutto torna normale');
  assert.ok(!G.hiddenAt(1234 + 10));
});
test('partenza libera: un salto di posizione (ripartenza, nuovo percorso) apre una zona nuova, la pedalata normale no', () => {
  startAt(500); G.updateWorld(1 / 60); const first = G.V.clearAt;
  runFrames(2, 14); assert.equal(G.V.clearAt, first, 'andando avanti la zona resta quella');
  G.V.dist = 2000; G.updateWorld(1 / 60); assert.equal(G.V.clearAt, 2000, 'salto: nuova zona');
  G.V.dist = 40; G.updateWorld(1 / 60); assert.equal(G.V.clearAt, 40, 'salto indietro (checkpoint): nuova zona');
});
test('partenza libera, gioco: partendo SOPRA una buca o un cantiere non si viene colpiti (prima sì)', () => {
  for (const h of G.hazards) {
    startAt(h.z - 5, { lat: h.lane / 0.7, zone: false }); const prima = runFrames(1.5).filter(e => e.type === 'hit').length;
    startAt(h.z - 5, { lat: h.lane / 0.7 }); const dopo = runFrames(1.5).filter(e => e.type === 'hit').length;
    assert.ok(prima >= 1, 'controllo: senza la zona libera ' + h.type + ' a ' + h.z + ' colpisce'); assert.equal(dopo, 0, 'con la zona libera niente colpo a ' + h.z);
  }
});
test('partenza libera, allenamento: partendo davanti a una buca la bici non salta e non sterza per un ostacolo che non si vede', () => {
  const h = G.hazards.find(q => q.type === 'pothole');
  startAt(h.z - 4, { auto: true, lat: h.lane / 0.7, zone: false }); const prima = runFrames(1).filter(e => e.type === 'hop').length;
  startAt(h.z - 4, { auto: true, lat: h.lane / 0.7 }); const dopo = runFrames(1).filter(e => e.type === 'hop').length;
  assert.ok(prima >= 1, 'controllo: senza zona libera salta'); assert.equal(dopo, 0);
});
test('partenza libera, gioco: partendo in mezzo a un incrocio o addosso a un\'auto non si viene investiti', () => {
  const saved = saveCars();
  for (const jn of G.junctions) {
    const x = carsOf(jn).find(c => c.d === 1 && !c.lead);
    for (const zone of [false, true]) {
      G.resetTraffic(); clearRoad(jn.zc);                                          // sulla strada nessuno per cui l'auto laterale debba aspettare
      for (const c of G.crossers) Object.assign(c, { wait: 999, stopped: true, sw: 0 });
      startAt(jn.zc - 5, { lat: 0, zone }); Object.assign(x, { wait: 0, vx: 1.3, u: -1.3 * 0.625 }); jn.prev = 0;      // l'auto arriva in mezzo alla strada proprio mentre si passa
      const n = runFrames(1.5).filter(e => e.type === 'hit').length;
      if (!zone) assert.ok(n >= 1, 'controllo: senza zona libera l\'auto a ' + jn.zc + ' investe'); else assert.equal(n, 0, 'con la zona libera nessuno scontro a ' + jn.zc);
    }
  }
  restoreCars(saved); G.resetTraffic();
  for (const m of G.movers) {
    if (m.type === 'ped' || !m.active) continue;                    // dic 2026: i mezzi si muovono da soli (js/traffic.js); conta chi è sulla strada adesso
    for (const zone of [false, true]) {
      startAt(m.s - 0.5, { lat: 0, zone }); G.V.time = 0.001; G.V.lat = G.V.latT = G.moverLane(m) / 0.7;
      const n = runFrames(0.3, 0).filter(e => e.type === 'hit').length;
      if (!zone) assert.ok(n >= 1, 'controllo: senza zona libera ' + m.type + ' a ' + m.s.toFixed(0) + ' colpisce'); else assert.equal(n, 0, m.type + ' a ' + m.s.toFixed(0) + ' non colpisce se si parte lì');
    }
  }
});

/* ---- rotonde e immissioni ---- */
const F1 = t => G.features.find(f => f.type === t), autosOf = f => G.autos.filter(c => c.f === f);
const saveAutos = () => G.autos.map(c => ({ ...c })), restoreAutos = sv => sv.forEach((o, i) => Object.assign(G.autos[i], o));
test("rotonda: le auto girano in senso antiorario sulla corsia esterna attorno all isola", () => {
  const f = F1("round"), sv = saveAutos(), V = G.V;
  Object.assign(V, { dist: f.zc - 400, lat: 0.5, latT: 0.5, jump: 0, jumpT: -1, inv: 0, running: false, auto: false, traffic: true, hazards: false, time: 0, speed: 0, events: [] }); V._ld = null;
  const c = autosOf(f)[0], p0 = c.phi; let maxErr = 0;
  for (let t = 0; t < 6; t += 1 / 30) { V.time += 1 / 30; G.updateWorld(1 / 30); for (const a of autosOf(f)) maxErr = Math.max(maxErr, Math.abs(Math.hypot(a.z - f.zc, a.m + 0.95) - 7.2)); }
  const adv = ((c.phi - p0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); restoreAutos(sv);
  assert.ok(maxErr < 0.01, "sempre sul cerchio: " + maxErr); assert.ok(adv > 2.5 && adv < 6, "avanza in senso antiorario: " + adv);
});
test("rotonda, allenamento: chi gira aspetta il ciclista prima di entrare nelle corsie della strada (non in mezzo), poi riparte", () => {
  const f = F1("round"), sv = saveAutos(), V = G.V, c = autosOf(f)[0], other = autosOf(f)[1];
  c.phi = -2.75; other.phi = 1.6;      // prima delle corsie contromano: da lì in poi la rotonda attraversa tutta la strada fino a destra del ciclista
                                        // (dal 5 dic 2026 la corsia contromano è larga quanto l'autobus e comincia a -2,68: prima era -2,58 e si partiva da -2,6)
  Object.assign(V, { dist: f.zc - 60, lat: 0.5, latT: 0.5, jump: 0, jumpT: -1, inv: 0, running: true, auto: true, traffic: true, hazards: false, time: 0, speed: 8, events: [] }); V._ld = null;
  let held = 0, overlaps = 0; const dt = 1 / 60;
  for (let t = 0; t < 3; t += dt) { V.time += dt; V.dist += 8 * dt; G.updateWorld(dt); G.drainEvents(); if (c.phi < -2.38) held++; }
  for (let t = 0; t < 8; t += dt) { V.time += dt; V.dist += 8 * dt; G.updateWorld(dt); G.drainEvents(); for (const a of autosOf(f)) if (Math.abs(a.z - V.dist) < 1.8 && Math.abs(a.m / 3.8 - V.lat * 0.7) < 0.35) overlaps++; }
  const moved = c.phi > -2.3 || c.phi > 0; restoreAutos(sv);
  assert.ok(held > 150, "ferma mentre il ciclista arriva: " + held); assert.equal(overlaps, 0, "mai addosso al ciclista"); assert.ok(moved, "riparte dopo il passaggio");
});
test("rotonda: nel gioco l isola si urta e costa una vita, in allenamento ci si passa accanto senza toccarla", () => {
  const f = F1("round"), sv = saveAutos();
  for (const [auto, lat, atteso] of [[false, -0.36, true], [true, 0.5, false]]) {
    G.resetTraffic(); clearRoad(f.zc); for (const a of autosOf(f)) a.phi = 0;      // nessun mezzo che ti urti prima (poi si è invulnerabili per 1,2 s e l'isola non conterebbe)
    startAt(f.zc - 70, { auto, lat }); G.V.hazards = true;
    const n = runFrames(10).filter(e => e.type === "hit" && e.what === "island").length;
    assert.equal(n > 0, atteso, (auto ? "allenamento" : "gioco") + ": colpi all isola " + n);
  }
  restoreAutos(sv);
});
test("immissione, allenamento: chi arriva dalla corsia di accelerazione aspetta in fondo che tu sia passato, poi si immette", () => {
  const f = F1("merge"), sv = saveAutos(), V = G.V, c = autosOf(f)[0], ze = f.zc + 12; let stopped = false, overlaps = 0;
  for (const a of autosOf(f)) Object.assign(a, { st: "wait", t: 999, vis: false });
  Object.assign(c, { st: "ramp", vis: true, v: 8, z: f.zc - 40, m: 5.8, h: 0, t: 0 });
  Object.assign(V, { dist: f.zc - 70, lat: 0.5, latT: 0.5, jump: 0, jumpT: -1, inv: 0, running: true, auto: true, traffic: true, hazards: false, time: 0, speed: 8, events: [] }); V._ld = null;
  const dt = 1 / 60;
  for (let t = 0; t < 15; t += dt) {
    V.time += dt; V.dist += 8 * dt; G.updateWorld(dt); G.drainEvents();
    if (c.st === "ramp" && c.v < 0.5 && c.z > ze - 3 && V.dist < ze - 20) stopped = true;
    if (c.vis && Math.abs(c.z - V.dist) < 1.8 && Math.abs(c.m / 3.8 - V.lat * 0.7) < 0.35) overlaps++;
  }
  const st = c.st; restoreAutos(sv);
  assert.ok(stopped, "si ferma in fondo alla corsia mentre il ciclista arriva"); assert.equal(overlaps, 0, "mai addosso al ciclista"); assert.ok(st === "merge" || st === "free", "dopo il passaggio si immette: " + st);
});
