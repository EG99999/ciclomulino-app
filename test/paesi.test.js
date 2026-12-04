// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Paesi lombardi (patch «mondo», strato 3, scelte di Elia): nomi veri attorno a Chiari sulle strade del workout, paesi veri sui percorsi veri,
// una chiesa per paese, case in fila con la facciata sul marciapiede che non si sovrappongono mai (nemmeno nelle curve).
import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plan } from './helpers.js';
import { Session } from '../js/session.js';
import { speedFor } from '../js/physics.js';
import { Path } from '../js/path3d.js';
import { Route } from '../js/route.js';
import { CH, TOWN, CHURCH, casaDims, townDecor, chunkDecor, sideRoads, onSideRoad, churchOf, sagratoOf, townSigns, SIGN } from '../js/layout3d.js';
import * as G from '../js/scene.js';
const V = G.V;

function workout(idx) {
  const p = plan.sessions[idx]; new Session(p, plan.ftp, {});
  G.setRoute(null); V.theme = 'auto'; V.dist = 0; V.prog = 0; V.running = false; V.speed = 0; G.setWorkoutTerrain(true); G.setProfile(p, plan.ftp, speedFor);
  G.wkEnv(14000); return G.wkState().segs.map((s, i, a) => ({ ...s, d1: a[i + 1] ? a[i + 1].d0 : Infinity }));
}

test('strada del workout: ogni tratto PAESE è un paese col nome vero, la chiesa a 200 m dall\'inizio; due paesi di fila non si chiamano uguale', () => {
  const towns = workout(2).filter(s => s.env === 'city'); assert.ok(towns.length >= 4, 'paesi: ' + towns.length);
  let prev = null;
  for (const s of towns) {
    for (const d of [s.d0 + 1, s.d0 + 300, Math.min(s.d1, s.d0 + 640) - 1]) {
      const t = G.townOf(d); assert.ok(t, 'paese a ' + d); assert.equal(t.start, s.d0); assert.equal(t.church, s.d0 + G.CHURCH_AT); assert.ok(G.TOWN_NAMES.includes(t.name), t.name);
    }
    const name = G.townOf(s.d0 + 1).name; assert.notEqual(name, prev, 'due paesi di fila: ' + name); prev = name;
  }
  const country = workout(2).find(s => s.env === 'country'); assert.equal(G.townOf(country.d0 + 50), null, 'in pianura nessun paese');
  G.setWorkoutTerrain(false);
});

test('percorso vero: Rovato, Ospitaletto e Brescia dove sono davvero (chiesa al centro, nome del file); fuori dai paesi nessun paese', () => {
  const r = new Route(JSON.parse(readFileSync(new URL('../routes/chiari-brescia.json', import.meta.url), 'utf8'))); G.setRoute(r); V.theme = 'auto';
  const rov = r.places.find(p => p.n === 'Rovato'), t = G.townOf(rov.d + 250); assert.equal(t.name, 'Rovato'); assert.equal(t.church, rov.d);
  assert.equal(G.townOf(rov.d + 2500), null, 'in campagna');
  const osp = r.places.find(p => p.n === 'Ospitaletto'); assert.equal(G.townOf(osp.d), null, 'Ospitaletto è un paese piccolo (c = 0): nel file non è PAESE');
  const iseo = new Route(JSON.parse(readFileSync(new URL('../routes/giro-iseo.json', import.meta.url), 'utf8'))); G.setRoute(iseo);
  const t2 = G.townOf(iseo.len + 100); assert.equal(t2.name, 'Chiari', 'al secondo giro Chiari è ancora Chiari'); assert.ok(Math.abs(t2.church - iseo.len) < 1e-6);
  G.setRoute(null);
});

test('PAESE bloccato a mano: paese continuo, una chiesa ogni 1,3 km; un altro ambiente bloccato: nessun paese; senza piano: un paese ogni 3,6 km', () => {
  G.setRoute(null); G.setWorkoutTerrain(false);
  V.theme = 'city'; assert.equal(G.townOf(100).church, 650); assert.equal(G.townOf(1400).church, 1950); assert.notEqual(G.townOf(100).name, G.townOf(1400).name);
  V.theme = 'country'; assert.equal(G.townOf(100), null);
  V.theme = 'auto'; assert.equal(G.townOf(100), null); assert.equal(G.townOf(2800).start, 2700); assert.equal(G.townOf(2800).church, 3150); assert.equal(G.townOf(2800 + 3600).start, 6300);
});

/* ---------- cartelli col nome (in tutti gli stili; con PAESE bloccato niente cartelli) ---------- */
test('cartelli: inizio paese 6 m prima e fine paese 4 m dopo, col nome del paese; pezzi vicini trovano gli stessi cartelli; niente cartelli col tema bloccato', () => {
  const segs = workout(2), towns = segs.filter(s => s.env === 'city' && s.d1 < 13000);
  const all = G.townSignsAt(0, 13000).filter(x => x.d < 12900);
  for (const s of towns) {
    const name = G.townOf(s.d0 + 1).name, ins = all.filter(x => x.kind === 'in' && Math.abs(x.d - (s.d0 - SIGN.before)) < 2.5), outs = all.filter(x => x.kind === 'out' && Math.abs(x.d - (s.d1 + SIGN.after)) < 2.5);
    if (s.d0 > 10) assert.deepEqual(ins.map(x => x.name), [name], 'inizio di ' + name + ' a ' + s.d0);
    assert.deepEqual(outs.map(x => x.name), [name], 'fine di ' + name + ' a ' + s.d1);
  }
  for (const x of all) assert.ok(towns.some(s => x.kind === 'in' ? Math.abs(x.d - (s.d0 - SIGN.before)) < 2.5 : Math.abs(x.d - (s.d1 + SIGN.after)) < 2.5), 'cartello fuori posto: ' + x.kind + ' ' + x.name + ' a ' + x.d);
  assert.ok(all.length >= 2 * towns.length - 1, 'cartelli ' + all.length + ' per ' + towns.length + ' paesi');
  const byChunk = []; for (let c = 0; c < 100; c++) byChunk.push(...G.townSignsAt(c * CH, (c + 1) * CH));
  assert.deepEqual(byChunk.filter(x => x.d < 12000), all.filter(x => x.d < 12000), 'pezzo per pezzo come tutto insieme');
  for (const th of ['city', 'country', 'hills', 'mountains']) { V.theme = th; assert.deepEqual(G.townSignsAt(0, 6000), [], 'tema bloccato: ' + th); }
  V.theme = 'auto'; G.setWorkoutTerrain(false);
});

test('cartelli sul percorso vero: Rovato all\'ingresso e all\'uscita, solo paesi grandi del file; mai su incroci, rotonde e immissioni', () => {
  const r = new Route(JSON.parse(readFileSync(new URL('../routes/chiari-brescia.json', import.meta.url), 'utf8'))); G.setRoute(r); V.theme = 'auto';
  const all = G.townSignsAt(0, r.len), big = r.places.filter(p => p.c).map(p => p.n);
  assert.ok(all.some(x => x.kind === 'in' && x.name === 'Rovato') && all.some(x => x.kind === 'out' && x.name === 'Rovato'), all.map(x => x.kind + ' ' + x.name).join(', '));
  for (const x of all) assert.ok(big.includes(x.name), x.name);
  G.setRoute(null);
  const opts0 = { XING: G.XING, TRACK: G.TRACK, features: G.features, W: 110 }, roadsAt = (a, b) => sideRoads(a, b, opts0);
  const envOf = d => Math.floor(d / 170) % 2 ? 'city' : 'country', townOf = d => ({ name: 'P' + Math.floor(d / 340) });      // un paese ogni 340 m: molti cartelli vicino alle strade laterali
  const signs = townSigns(0, 2 * G.TRACK, { envOf, townOf, roadsAt }); assert.ok(signs.length > 30, 'cartelli ' + signs.length);
  for (const x of signs) assert.ok(!onSideRoad(roadsAt(x.d - 12, x.d + 12), x.d, SIGN.lat, SIGN.w / 2), 'cartello su una strada laterale a ' + x.d);
});

/* ---------- case in fila ---------- */
const P = new Path(null);
/** pianta di un elemento (rettangolo orientato col suo yaw): angoli [x, z] */
function foot(it) {
  const [w, dp] = it.type === 'chiesa' ? [CHURCH.w + 2 * CHURCH.tower, CHURCH.dp] : [casaDims(it.k).w, casaDims(it.k).dp];
  const a0 = it.type === 'chiesa' ? -CHURCH.w / 2 : -w / 2, a1 = it.type === 'chiesa' ? CHURCH.towerA + CHURCH.tower / 2 : w / 2;
  const fx = Math.sin(it.yaw), fz = Math.cos(it.yaw), rx = -Math.cos(it.yaw) * it.side, rz = Math.sin(it.yaw) * it.side;
  return [[a0, -dp / 2], [a1, -dp / 2], [a1, dp / 2], [a0, dp / 2]].map(([a, b]) => [it.x + fx * a + rx * b, it.z + fz * a + rz * b]);
}
/** due poligoni convessi si sovrappongono (più di 5 cm)? separating axis */
function overlap(A, B) {
  for (const Q of [A, B]) for (let i = 0; i < Q.length; i++) {
    const [x0, z0] = Q[i], [x1, z1] = Q[(i + 1) % Q.length], nx = z1 - z0, nz = x0 - x1, L = Math.hypot(nx, nz), pr = R => R.map(([x, z]) => (x * nx + z * nz) / L);
    const a = pr(A), b = pr(B); if (Math.max(...a) < Math.min(...b) + 0.05 || Math.max(...b) < Math.min(...a) + 0.05) return false;
  }
  return true;
}
test('paese: case che non si toccano nemmeno nelle curve strette, facciata a 6,6 m, una sola chiesa per paese e nessuna casa sulla chiesa', () => {
  const townOf = d => { const i = Math.floor(d / 1300), s = i * 1300; return { i, start: s, church: s + 650, side: i % 2 ? 1 : -1, name: 'X' }; };
  const opts = { envOf: () => 'city', townOf, path: P, amp: 9, W: 110 }, all = [];
  for (let c = 0; c < 60; c++) all.push(...townDecor(c, opts));
  const houses = all.filter(i => i.type !== 'lamp'), churches = all.filter(i => i.type === 'chiesa');
  assert.equal(churches.length, Math.ceil((60 * CH - 650) / 1300), 'una chiesa per paese: ' + churches.map(c => c.d).join(', '));
  let bad = [];
  for (let i = 0; i < houses.length; i++) for (let j = i + 1; j < houses.length && houses[j].d - houses[i].d < 40; j++) if (houses[i].side === houses[j].side && overlap(foot(houses[i]), foot(houses[j]))) bad.push(houses[i].type + '@' + houses[i].d.toFixed(0) + '/' + houses[j].type + '@' + houses[j].d.toFixed(0));
  assert.deepEqual(bad.slice(0, 5), [], 'case sovrapposte');
  for (const h of houses.filter(i => i.type === 'casa')) assert.ok(Math.abs(Math.abs(h.lat) - casaDims(h.k).dp / 2 - TOWN.facade) < 1e-9);
  for (const ch of churches) {                                                       // il sagrato va da una casa all'altra: niente prato davanti alla chiesa (4 dic)
    const [a, b] = sagratoOf(ch); assert.ok(a < ch.d - CHURCH.w / 2 && b > ch.d + CHURCH.towerA + CHURCH.tower / 2, 'sagrato ' + a + '–' + b);
    for (const h of houses) if (h.type === 'casa' && h.side === ch.side && h.d > a - 4 + 1e-6 && h.d < b + 4 - 1e-6) assert.fail('casa nel sagrato @' + h.d);
    for (const e of [a - 4, b + 4]) { const n = houses.find(h => h.side === ch.side && Math.abs(h.d - e) < 1e-6); if (n) assert.ok(casaDims(n.k).w / 2 >= 4, 'la casa vicina copre il bordo del sagrato'); }
  }
  assert.ok(houses.length > 1000, 'case: ' + houses.length);
  assert.deepEqual(townDecor(7, opts), townDecor(7, opts), 'deterministico');
  assert.deepEqual(chunkDecor(7, { envOf: () => 'city', path: P, amp: 9 }), [], 'in paese niente sparso a caso');
});

test('paese: nessuna casa, chiesa o lampione sugli incroci, sulle rotonde e sulle immissioni', () => {
  const opts0 = { XING: G.XING, TRACK: G.TRACK, features: G.features, W: 110 }, roadsAt = (a, b) => sideRoads(a, b, opts0);
  const townOf = d => ({ i: Math.floor(d / 1300), start: Math.floor(d / 1300) * 1300, church: Math.floor(d / 1300) * 1300 + 650, side: 1, name: 'X' });
  let n = 0; const bad = [];
  for (let c = 0; c < Math.ceil(G.TRACK / CH); c++) for (const it of townDecor(c, { envOf: () => 'city', townOf, path: P, amp: 9, W: 110, roadsAt })) {
    n++; const roads = roadsAt(it.d - 40, it.d + 40);
    const pts = [[it.d, it.lat]];                                                    // la pianta (d, lat): punti ogni sesto di lato
    if (it.type !== 'lamp') { const [w, dp] = it.type === 'chiesa' ? [CHURCH.w, CHURCH.dp] : [casaDims(it.k).w, casaDims(it.k).dp];
      for (let a = -w / 2; a <= w / 2 + 1e-9; a += w / 6) for (let b = -dp / 2; b <= dp / 2 + 1e-9; b += dp / 6) pts.push([it.d + a, it.lat + Math.sign(it.lat) * b]); }
    if (pts.some(([d, l]) => onSideRoad(roads, d, l, 0.3))) bad.push(it.type + '@' + it.d.toFixed(0));
  }
  assert.ok(n > 500, 'controllati ' + n); assert.deepEqual(bad, []);
  const miss = [];                                                                   // la chiesa c'è sempre: se il posto è su un'immissione lunga si sposta (4 dic: a Travagliato mancava)
  for (let d = 0; d < G.TRACK; d += 10) for (const side of [-1, 1]) { const c = churchOf({ i: 0, start: d - 650, church: d, side, name: 'X' }, () => 'city', roadsAt); if (!c || Math.abs(c.d - d) > 160) miss.push(d + '/' + side); }
  assert.deepEqual(miss, [], 'paesi senza chiesa');
});

/* ---------- Pixel 2D (scelta di Elia «anche il 2D»): stessi paesi del 3D, ricordati per pezzo e rifatti quando cambia la strada ---------- */
const key = it => [it.type, Math.round(it.d * 1000) / 1000, it.side, it.k].join('/');
/** paese del pezzo c come lo fa il 3D (world3d._buildChunk: townDecor e cartelli con le strade laterali dello stile Realistico) */
function town3D(c) {
  const roadsAt = (a, b) => sideRoads(a, b, { XING: G.XING, TRACK: G.TRACK, features: G.features, on: d => G.envD(d) !== 'mountains', W: 110 });
  return { items: townDecor(c, { envOf: G.envD, townOf: G.townOf, path: new Path(null), amp: 9, W: 110, roadsAt }).map(key), signs: G.townSignsAt(c * CH, (c + 1) * CH, roadsAt) };
}
const same2D3D = (c0, c1, what) => { let n = 0; for (let c = c0; c < c1; c++) { const a = G.town2D(c), b = town3D(c); n += a.items.length; assert.deepEqual(a.items.map(key), b.items, what + ': pezzo ' + c); assert.deepEqual(a.signs, b.signs, what + ': cartelli del pezzo ' + c); } return n; };

test('Pixel 2D: case, chiese, lampioni e cartelli uguali al 3D (workout, percorso vero, giro dei 4 ambienti, PAESE bloccato)', () => {
  workout(2); assert.ok(same2D3D(0, 100, 'workout') > 100);
  G.setWorkoutTerrain(false);
  const r = new Route(JSON.parse(readFileSync(new URL('../routes/chiari-brescia.json', import.meta.url), 'utf8'))); G.setRoute(r); V.theme = 'auto';
  const rov = r.places.find(p => p.n === 'Rovato'); assert.ok(same2D3D(Math.floor((rov.d - 700) / CH), Math.ceil((rov.d + 700) / CH), 'percorso') > 50);
  assert.ok([-2, -1, 0, 1, 2].some(o => G.town2D(Math.floor(rov.d / CH) + o).items.some(it => it.type === 'chiesa' && Math.abs(it.d - rov.d) <= 160)), 'la chiesa di Rovato');
  G.setRoute(null);
  assert.ok(same2D3D(20, 32, 'giro') > 50);
  for (let c = 0; c < 30; c++) for (const it of G.town2D(c).items) assert.equal(G.envD(it.d), 'city', 'giro: solo in paese, ' + key(it));
  V.theme = 'city'; assert.ok(same2D3D(0, 33, 'PAESE bloccato') > 500);
  const ch = []; for (let c = 0; c < 33; c++) { assert.deepEqual(G.town2D(c).signs, [], 'PAESE bloccato: niente cartelli'); for (const it of G.town2D(c).items) if (it.type === 'chiesa') ch.push(Math.round(it.d)); }
  assert.equal(ch.length, 3, 'una chiesa ogni 1,3 km: ' + ch);
  V.theme = 'country'; for (let c = 0; c < 33; c++) assert.deepEqual(G.town2D(c).items, [], 'PIANURA bloccata: nessuna casa');
  V.theme = 'auto';
});

test('Pixel 2D: i pezzi di paese si ricordano; cambio di ambiente o di seduta li rifà; dopo una riprevisione si rifanno solo quelli da lì in avanti', () => {
  workout(2); const a = G.town2D(3), b = G.town2D(8); assert.equal(G.town2D(3), a, 'stesso pezzo, stessa risposta');
  const W = G.wkState(); W.cut = 8 * CH; W.cutGen++;                                // come wkTruncate: da 960 m in avanti
  assert.equal(G.town2D(3), a, 'prima della riprevisione resta'); assert.notEqual(G.town2D(8), b, 'da lì in avanti si rifà');
  const c = G.town2D(3); workout(2); assert.notEqual(G.town2D(3), c, 'seduta nuova: strada nuova');
  const d = G.town2D(3); V.theme = 'city'; assert.notEqual(G.town2D(3), d, 'ambiente bloccato a mano'); V.theme = 'auto';
  G.setWorkoutTerrain(false);
});
