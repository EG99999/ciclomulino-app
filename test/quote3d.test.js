// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Mondo 3D misurato sulla geometria vera dei pezzi di mondo (costruita in Node con un THREE minimo):
// le auto stanno sulla strada sotto di loro, lo scenario sta sul terreno e fuori dalle strade laterali,
// i pedoni non entrano negli edifici, la transenna dei lavori è larga quanto quella che il ciclista evita.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as G from '../js/scene.js';
import { World3D, STYLES, STUD, pedLat, SPRITE_SIZE, FAR_PICK, EXTRA_LAT } from '../js/world3d.js';
import { readFileSync } from 'node:fs';
import * as M from '../js/models3d.js';
import { Path } from '../js/path3d.js';
import { CH, ROAD_HALF, DECOR_R, chunkDecor, townDecor, decorType, casaDims, TOWN, CHURCH, SIGN, terrainLats, groundH, setTerrace, cellH, terrainStep, terrainH, TERRACE_BAND, DECOR_FOOT } from '../js/layout3d.js';

/* ---------- THREE minimo: quanto basta per costruire la geometria in Node ---------- */
class Color {
  constructor(r, g, b) { this.isColor = true; if (g === undefined) this.setHex(r && r.isColor ? r.getHex() : typeof r === 'string' ? parseInt(r.slice(1), 16) : (r || 0)); else Object.assign(this, { r, g, b }); }
  setHex(h) { this.r = (h >> 16 & 255) / 255; this.g = (h >> 8 & 255) / 255; this.b = (h & 255) / 255; return this; }
  getHex() { return (Math.round(this.r * 255) << 16) + (Math.round(this.g * 255) << 8) + Math.round(this.b * 255); }
  lerp(c, t) { this.r += (c.r - this.r) * t; this.g += (c.g - this.g) * t; this.b += (c.b - this.b) * t; return this; }
  set(v) { if (v && v.isColor) { this.r = v.r; this.g = v.g; this.b = v.b; return this; } return this.setHex(v); }
  setRGB(r, g, b) { Object.assign(this, { r, g, b }); return this; }
  clone() { return new Color(this.r, this.g, this.b); }
  multiplyScalar(k) { this.r *= k; this.g *= k; this.b *= k; return this; }
}
class Obj3 { constructor() { this.children = []; this.userData = {}; this.position = { set(x, y, z) { Object.assign(this, { x, y, z }); } }; this.scale = { set() {} }; this.center = { set() {} }; } add(...o) { this.children.push(...o); } remove() {} traverse(fn) { fn(this); for (const c of this.children) c.traverse(fn); } }
class Mesh extends Obj3 { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
class Geo { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } setIndex(i) { this.index = i; } computeVertexNormals() {} dispose() {} }
globalThis.THREE = { Color, Group: Obj3, Mesh, BufferGeometry: Geo, Float32BufferAttribute: class { constructor(a, n) { this.array = a; this.itemSize = n; } },
  MeshLambertMaterial: class {}, MeshBasicMaterial: class {}, MeshPhongMaterial: class {}, SpriteMaterial: class { constructor(o) { Object.assign(this, o); } }, Sprite: class extends Obj3 { constructor(m) { super(); this.material = m; } }, DoubleSide: 2 };

/* ---------- un World3D senza WebGL: solo la costruzione dei pezzi di mondo ---------- */
const V = G.V;
Object.assign(V, { theme: 'country', hazards: true, traffic: true, clearAt: null });       // ambiente fisso: incroci, rotonde e immissioni ci sono tutti
function world(key) {
  const w = Object.create(World3D.prototype);
  Object.assign(w, { style: STYLES[key], key, path: new Path(null), route: null, sprites: new Proxy({}, { get: () => ({}) }), matV: {}, matM: {}, world: { add() {}, remove() {} }, chunks: new Map() });
  w._tsc = new Map(); w.use = () => { M.setBrick(key === 'brick'); setTerrace(key === 'brick' ? (i, l0, l1) => w._terrSmooth(i, l0, l1) : null); };      // come setStyle: Mattoncini = modelli a blocchi e gradoni, solo nel suo stile
  w._buildChunk = c => { w.use(); return World3D.prototype._buildChunk.call(w, c); };
  const cache = new Map(), nc = new Map();
  w.chunk = c => { w.use(); if (!cache.has(c)) { const g = w._buildChunk(c), n = g.children.length; w.chunks.set(c, g); cache.set(c, { T: tris(g.children[n - 3]), R: tris(g.children[n - 2]) }); } return cache.get(c); };
  w.near = d => { w.use(); const c = Math.floor(d / CH); if (!nc.has(c)) { const a = w.chunk(c - 1), b = w.chunk(c), e = w.chunk(c + 1); nc.set(c, { T: [...a.T, ...b.T, ...e.T], R: [...a.R, ...b.R, ...e.R] }); } return nc.get(c); };   // un incrocio o un'immissione a cavallo di due pezzi sta in uno solo
  return w;
}
function tris(mesh) {
  const p = mesh.geometry.attributes.position.array, ix = mesh.geometry.index, out = [];
  for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3; out.push([p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2]]); }
  return out;
}
/** quote di tutte le superfici (triangoli non verticali) sopra/sotto il punto (x, z) */
function heightsAt(T, x, z) {
  const out = [];
  for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of T) {
    if (x < Math.min(ax, bx, cx) - 1e-6 || x > Math.max(ax, bx, cx) + 1e-6 || z < Math.min(az, bz, cz) - 1e-6 || z > Math.max(az, bz, cz) + 1e-6) continue;
    const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(det) < 1e-9) continue;
    const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det, l3 = 1 - l1 - l2;
    if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue; out.push(l1 * ay + l2 * by + l3 * cy);
  }
  return out;
}
const top = a => a.length ? Math.max(...a) : NaN;
/** Mattoncini, edifici sui gradoni (layout3d footY): sotto la pianta (rd m lungo la strada, rl di lato) il terreno non è mai più basso dell'edificio
 *  (niente case sospese sopra un salto) e l'edificio non scende sotto il gradone più basso. Ritorna di quanto sbaglia (0 = bene) */
function footErr(T, it, rd, rl) {
  const fx = Math.sin(it.yaw), fz = Math.cos(it.yaw), at = (a, b) => top(heightsAt(T, it.x + fx * a * rd - fz * b * rl, it.z + fz * a * rd + fx * b * rl));
  let lo = Infinity, inLo = Infinity;
  for (let a = -1.15; a <= 1.151; a += 0.115) for (let b = -1.15; b <= 1.151; b += 0.115) { const g = at(a, b); if (!Number.isFinite(g)) continue; lo = Math.min(lo, g); if (Math.abs(a) <= 0.85 && Math.abs(b) <= 0.85) inLo = Math.min(inLo, g); }      // qui la pianta è dritta, la strada no: dentro 0,85, fuori 1,15
  return Math.max(it.y - inLo, lo - it.y, 0);
}
const footOf = it => it.type === 'casa' ? [casaDims(it.k).w / 2, casaDims(it.k).dp / 2] : it.type === 'chiesa' ? [9, CHURCH.dp / 2] : it.type === 'house' ? [DECOR_R.house * 0.75, DECOR_R.house * 0.75] : null;

/* ---------- auto agli incroci, nelle rotonde e nelle immissioni: sulla strada sotto di loro ---------- */
// Per ogni posizione: c'è asfalto disegnato sotto l'auto, l'auto ci sta sopra, l'asfalto segue il terreno (niente terreno sopra, niente aria sotto).
function measure(w, d, lat, carY, side, tag = '') {
  const f = w.path.frame(d, lat), ch = w.near(d), road = top(heightsAt(ch.R, f.x, f.z)), ground = top(heightsAt(ch.T, f.x, f.z)), y = carY(f);
  const r = { miss: !Number.isFinite(road), car: Math.abs(y - road), tag: tag + ' a ' + d.toFixed(1) + ' m, ' + lat.toFixed(1) + ' m' };
  if (side && !r.miss) { const s = w.surfY(d, f.x, f.z); r.follow = Math.abs(s - (f.y + w.sideY(d, lat))); if (Number.isFinite(ground)) { r.buried = ground - s; r.air = s - ground; } }
  return r;
}
function check(t, key, rs, lim) {
  const worst = k => rs.reduce((b, r) => Number.isFinite(r[k]) && r[k] > (b ? b[k] : 0) ? r : b, null), v = k => worst(k) ? worst(k)[k] : 0, at = k => worst(k) ? ' (' + worst(k).tag + ')' : '';
  const miss = rs.filter(r => r.miss);
  t.diagnostic(`${key}: ${rs.length} posizioni; auto–asfalto ${v('car').toFixed(3)} m, strada–terreno disegnato ${v('follow').toFixed(3)} m, terreno sopra la strada ${v('buried').toFixed(3)} m, strada sopra il terreno ${v('air').toFixed(3)} m`);
  assert.equal(miss.length, 0, `${key}: ${miss.length} posizioni senza asfalto sotto l'auto, es. ${miss.slice(0, 3).map(r => r.tag).join('; ')}`);
  assert.ok(v('car') < lim.car, `${key}: auto staccata dall'asfalto di ${v('car').toFixed(3)} m${at('car')}`);
  assert.ok(v('follow') < lim.follow, `${key}: la strada laterale si stacca dal terreno di ${v('follow').toFixed(3)} m${at('follow')}`);
  assert.ok(v('buried') < lim.buried, `${key}: il terreno copre la strada laterale di ${v('buried').toFixed(3)} m${at('buried')}`);
  assert.ok(v('air') < lim.air, `${key}: la strada laterale sta ${v('air').toFixed(2)} m sopra il terreno${at('air')}`);
}
test('auto degli incroci: sempre sulla strada laterale, che segue il terreno anche dove scende (in ogni stile)', t => {
  const zs = [...new Set(G.crossers.map(x => x.zc))];                         // le corsie vere delle auto (una per senso)
  for (const key of ['voxel', 'ps1', 'iso', 'hd2d', 'real', 'ps2', 'brick']) {
    const w = world(key), W = STYLES[key].W, rs = [];
    for (const d of zs) for (let lat = -43.3; lat <= 43.3; lat += 0.7) if (Math.abs(lat) <= W - 2) rs.push(measure(w, d, lat, f => w._sideCarY(d, lat, f), true));   // in iso oltre il bordo l'auto non si disegna
    assert.ok(rs.length > 500, key + ': punti ' + rs.length);
    check(t, key, rs, { car: 0.005, follow: 0.03, buried: 0.01, air: 0.2 });
  }
});

/** percorsi veri delle auto di rotonde e immissioni (logica di scene.js) */
function autoSamples(seconds = 260) {
  Object.assign(V, { dist: 0, speed: 0, running: false, auto: false, time: 0, lat: 0.5, latT: 0.5, events: [] }); V._ld = null;
  const out = [], seen = new Set(), dt = 1 / 20;
  for (let i = 0; i < seconds / dt; i++) { V.time += dt; G.updateWorld(dt); G.drainEvents(); if (i % 4) continue;
    for (const c of G.autos) { const key = c.k + ':' + Math.round(c.z * 2) + ':' + Math.round(c.m * 2); if (c.vis && !G.hiddenAt(c.z) && !seen.has(key)) { seen.add(key); out.push({ z: c.z, m: c.m, kind: c.kind, st: c.st, c }); } } }
  return out;
}
test("auto delle rotonde e delle immissioni: sempre sull'asfalto sotto di loro (piazza, curva della strada laterale, corsia di accelerazione, strada)", t => {
  const S = autoSamples();
  assert.ok(S.some(s => s.st === 'in') && S.some(s => s.kind === 'ring') && S.some(s => s.st === 'ramp'), 'campioni di tutti i tipi');
  for (const key of ['voxel', 'ps1', 'hd2d', 'real', 'ps2', 'brick']) {
    const w = world(key), rs = S.map(s => { const c = { kind: s.kind, m: s.m }; return measure(w, s.z, s.m, f => w._autoY(c, s.z, f), s.kind === 'ring' || Math.abs(s.m) > ROAD_HALF, s.kind + '/' + s.st); });
    check(t, key, rs, { car: 0.06, follow: 0.1, buried: 0.02, air: 0.25 });        // 0,06: sulla strada la riga di mezzeria è 5 cm più alta dell'asfalto
  }
});

/* ---------- scenario ---------- */
const captured = [];
for (const D of [M.DECOR, M.DECOR_REAL]) for (const k of Object.keys(D)) { const fn = D[k]; D[k] = (m, x, y, z, yaw, kk, side, env) => { captured.push({ type: k, x, y, z, yaw, k: kk, side }); return fn(m, x, y, z, yaw, kk, side, env); }; }      // anche i modelli del Realistico
test('scenario: posato sul terreno come lo disegna la mesh (niente alberi sospesi o sepolti)', () => {
  for (const key of ['voxel', 'ps1', 'iso', 'real', 'brick']) {
    const w = world(key); let worst = 0, n = 0;
    const cap = new Map(), build = c => { if (!cap.has(c)) { captured.length = 0; w.chunk(c); cap.set(c, captured.slice()); } return w.chunk(c); };      // gli elementi di ogni pezzo, anche se l'ha costruito il vicino
    for (let c = 0; c < 30; c++) { const ch = build(c), T3 = key === 'brick' ? [...(c ? build(c - 1).T : []), ...ch.T, ...build(c + 1).T] : null; for (const it of cap.get(c)) { const fp = key === 'brick' && footOf(it); if (fp) { n++; worst = Math.max(worst, footErr(T3, it, ...fp)); continue; } const g = top(heightsAt(ch.T, it.x, it.z)); if (!Number.isFinite(g)) continue; n++; worst = Math.max(worst, Math.abs(it.y - g)); } }      // Mattoncini: le cascine sul gradone più basso sotto di loro
    assert.ok(n > 300, key + ': elementi ' + n); assert.ok(worst < 0.12, `${key}: scarto massimo ${worst.toFixed(3)} m`);
  }
});
test('scenario: niente alberi, case o animali sulle strade laterali, sulle rotonde e sulle corsie di immissione (dove passano le auto)', () => {
  const S = autoSamples(); for (const key of ['ps1', 'real']) {          // Realistico: la cascina è più lunga (ingombro 7 m)
  const w = world(key), P = w.path, segs = [], RR = key === 'real' ? { ...DECOR_R, house: 7.0 } : DECOR_R;
  for (const x of G.crossers) segs.push([P.frame(x.zc, -43.4), P.frame(x.zc, 43.4)]);                          // auto degli incroci: da un lato all'altro
  const byCar = new Map(); for (const s of S) { const a = byCar.get(s.c) || []; a.push(P.frame(s.z, s.m)); byCar.set(s.c, a); }
  for (const pts of byCar.values()) for (let i = 1; i < pts.length; i++) if (Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z) < 4) segs.push([pts[i - 1], pts[i]]);
  const segD = (p, [a, b]) => { const vx = b.x - a.x, vz = b.z - a.z, L2 = vx * vx + vz * vz || 1, t = Math.min(1, Math.max(0, ((p.x - a.x) * vx + (p.z - a.z) * vz) / L2)); return Math.hypot(p.x - a.x - vx * t, p.z - a.z - vz * t); };
  let bad = [], n = 0;
  for (let c = 0; c < 30; c++) { captured.length = 0; w.chunk(c); for (const it of captured) { n++; const r = RR[it.type] || 2; for (const sg of segs) if (segD(it, sg) < r + 1.05) { bad.push(it.type + ' a x ' + it.x.toFixed(0) + ' z ' + it.z.toFixed(0)); break; } } }
  assert.ok(n > 300, key + ': elementi ' + n); assert.deepEqual(bad, [], key + ': oggetti dove passano le auto');
  }
});

test('Realistico: cipressi, vigneti, abeti, sassi e capre restano nel loro ingombro (DECOR_R) e non affondano più di 1 m', () => {
  const bad = [];
  for (const type of ['cyp', 'vine', 'pine', 'rock', 'goat', 'bush', 'flower', 'sheep', 'fence']) {        // mucca e rotoballe sforano un po' (1,9 e 2,5 m): le controllano i test sulla geometria vera (pedoni, strade laterali)
    let r = 0, low = 0;
    for (let k = 1; k < 400; k += 7) for (const yaw of [0, 0.9, -2.1]) { const m = new M.Merger(); M.DECOR_REAL[type](m, 0, 0, 0, yaw, k * 977, 1, 'hills'); for (let i = 0; i < m.p.length; i += 3) { r = Math.max(r, Math.hypot(m.p[i], m.p[i + 2])); low = Math.min(low, m.p[i + 1]); } }
    if (r > DECOR_R[type] + 0.05 || low < -1) bad.push(`${type}: raggio ${r.toFixed(2)} (max ${DECOR_R[type]}), fondo ${low.toFixed(2)}`);
  }
  assert.deepEqual(bad, []);
});

/* ---------- pedoni ---------- */
test('pedoni sul marciapiede: fuori da case, palazzi, alberi e animali, dai mezzi della strada e dalle auto ferme agli incroci', t => {
  const peds = G.movers.filter(m => m.type === 'ped'); assert.ok(peds.length > 10);
  const half = 0.25;                                                   // models3d.pedMesh: busto largo 0,5 m, il cane va davanti (x 0,1 ± 0,15)
  // riga del marciapiede senza il passo per girare attorno a chi sta fermo (dic 2026): quel passo (0,32 m verso la strada) si controlla a parte, solo dove succede
  const STEP = 0.32, lat0 = m => Math.abs(pedLat({ ...m, dodge: 0 }));
  const lo = Math.min(...peds.map(lat0)) - half, hi = Math.max(...peds.map(lat0)) + half;
  // scenario: bordo interno (verso la strada) della geometria vera di ogni elemento, in ogni ambiente
  const p = new Path(null); let n = 0; const inside = [];
  for (const env of ['country', 'hills', 'mountains', 'city']) for (const lim of [20, 40, 42]) for (let c = 0; c < 30; c++) for (const it of chunkDecor(c, { envOf: () => env, path: p, amp: 9, lim })) {
    for (const D of [M.DECOR, M.DECOR_REAL]) {                                     // anche i modelli del Realistico (cipressi, vigneti, abeti, sassi, capre: 4 dic)
      const fn = D[it.type] || M.DECOR[it.type]; if (!fn) continue; const m = new M.Merger(); fn(m, it.x, it.y, it.z, it.yaw, it.k, Math.sign(it.lat), env);
      const rx = -Math.cos(it.yaw), rz = Math.sin(it.yaw); let inner = Infinity;
      for (let i = 0; i < m.p.length; i += 3) inner = Math.min(inner, Math.abs(it.lat + (m.p[i] - it.x) * rx + (m.p[i + 2] - it.z) * rz));
      n++; if (inner < hi) inside.push(it.type + ' (' + inner.toFixed(2) + ' m)');
    }
  }
  const townOf = d => ({ i: Math.floor(d / 1300), start: Math.floor(d / 1300) * 1300, church: Math.floor(d / 1300) * 1300 + 650, side: Math.floor(d / 1300) % 2 ? 1 : -1, name: 'X' });
  for (const D of [M.DECOR, M.DECOR_REAL]) for (let c = 0; c < 30; c++) for (const it of townDecor(c, { envOf: () => 'city', townOf, path: p, amp: 9 })) {      // paese: case, chiesa, lampioni
    const m = new M.Merger(); D[it.type](m, it.x, it.y, it.z, it.yaw, it.k, Math.sign(it.lat), 'city');
    const rx = -Math.cos(it.yaw), rz = Math.sin(it.yaw); let inner = Infinity;
    for (let i = 0; i < m.p.length; i += 3) inner = Math.min(inner, Math.abs(it.lat + (m.p[i] - it.x) * rx + (m.p[i + 2] - it.z) * rz));
    n++; if (inner < hi) inside.push(it.type + ' (' + inner.toFixed(2) + ' m)');
  }
  assert.ok(n > 3000, 'controllati ' + n); assert.deepEqual(inside.slice(0, 5), [], 'elementi nella fascia dei pedoni (' + hi.toFixed(2) + ' m)');
  assert.ok(SIGN.lat - SIGN.w / 2 > hi, `cartelli dei paesi: bordo a ${SIGN.lat - SIGN.w / 2} m, pedoni fino a ${hi.toFixed(2)} m`);       // 4 dic: cartelli, guardrail e fossi
  assert.ok(EXTRA_LAT.rail - EXTRA_LAT.railHalf > hi && EXTRA_LAT.ditch > hi, `guardrail (${EXTRA_LAT.rail} m) e fossi (${EXTRA_LAT.ditch} m) fuori dal marciapiede (${hi.toFixed(2)} m)`);
  // mezzi della strada (logica di scene.js, mezza larghezza dei modelli 3D) e auto degli incroci ferme alla linea
  const HW = { car: 1.05, bike: 0.37, tractor: 0.95 }, w = world('ps1');      // HW: tipi senza m.hw; i mezzi usano la loro mezza larghezza vera (dic 2026: autobus e camion sono più larghi di un'auto)
  Object.assign(V, { dist: 0, lat: 0.5, latT: 0.5, running: true, auto: true, traffic: true, hazards: true, time: 0, speed: 8, events: [] }); V._ld = null;
  let road = 0, roadWho = '', nose = Infinity, roadStep = 0; const last = new Map();
  const T = G.TRACK, wrap = x => ((x % T) + T * 1.5) % T - T / 2;
  const stepZone = (d, side) => G.idlers.some(q => q.side === side && Math.abs(wrap(q.z - d)) < 2.2 + 2.5) || G.crossPeds.some(p => p.st === 'wait' && Math.sign(p.x) === side && Math.abs(wrap(p.zc - d)) < 1.6 + 2.5);   // dove chi cammina fa il passo (più mezza auto)
  for (let i = 0; i < 300 * 20; i++) {
    V.time += 0.05; V.dist += 0.4; G.updateWorld(0.05); G.drainEvents();
    for (const m of G.movers) { const hw = HW[m.type] && (m.hw || HW[m.type]); if (!hw) continue; const rel = G.moverRel(m), d = V.dist + rel, l = G.moverLane(m, rel) * ROAD_HALF, e = Math.abs(l) + hw;
      if (w.pedHidden(d, l)) continue;
      if (e > road) { road = e; roadWho = m.type + (m.dir > 0 ? ' nel mio senso' : ' contromano'); }
      if (e > roadStep && stepZone(d, Math.sign(l))) roadStep = e; }
    for (const x of G.crossers) { const lat = Math.abs(x.u * 1.2 * ROAD_HALF), was = last.get(x); last.set(x, x.u); if (was === x.u && lat > ROAD_HALF + 2.1) nose = Math.min(nose, lat - 2.1); }   // ferma, fuori dalla strada
  }
  t.diagnostic(`marciapiede ${lo.toFixed(2)}…${hi.toFixed(2)} m; mezzi fino a ${road.toFixed(2)} m (${roadWho}), dove si gira attorno a chi sta fermo fino a ${roadStep.toFixed(2)} m; muso delle auto ferme da ${nose.toFixed(2)} m; scenario controllato ${n} elementi`);
  assert.ok(road < lo + 0.02, `${roadWho} arriva a ${road.toFixed(2)} m, il marciapiede comincia a ${lo.toFixed(2)} m`);
  assert.ok(roadStep < lo - STEP, `dove si gira attorno a chi sta fermo i mezzi arrivano a ${roadStep.toFixed(2)} m, chi cammina a ${(lo - STEP).toFixed(2)} m`);
  assert.ok(nose > hi, `muso delle auto ferme a ${nose.toFixed(2)} m, il marciapiede finisce a ${hi.toFixed(2)} m`);
});
test('pedoni: vicino alle rotonde non ci sono (le auto che girano tagliano il marciapiede, quelle dritte si spostano verso il bordo)', () => {
  const w = world('ps1'), r = G.features.find(f => f.type === 'round');
  for (const s of [-1, 1]) { assert.ok(w.pedHidden(r.zc + s * 20, 4.45)); assert.ok(w.pedHidden(r.zc + s * 20, -4.45)); assert.ok(!w.pedHidden(r.zc + s * 40, 4.45)); }
  // lato contromano (5 dic 2026): il marciapiede è sotto l'asfalto allargato (FLARE) da 50 m prima a 32 m dopo il centro
  assert.ok(w.pedHidden(r.zc - 45, -4.45)); assert.ok(w.pedHidden(r.zc + 31, -4.45)); assert.ok(!w.pedHidden(r.zc - 60, -4.45)); assert.ok(!w.pedHidden(r.zc + 40, -4.45));
  for (const q of G.idlers) for (const f of G.features) if (f.type === 'round' && q.side < 0) { const u = ((q.z - f.zc) % G.TRACK + G.TRACK * 1.5) % G.TRACK - G.TRACK / 2; assert.ok(u < -54 || u > 36, 'persone ferme sull\'asfalto allargato a ' + u.toFixed(0) + ' m'); }
});

/* ---------- partenza libera (scene.js clearStart): il 3D la rispetta anche col mondo già costruito ---------- */
test("partenza libera: la transenna dei lavori dove si parte sparisce dai pezzi già costruiti, anche dopo un'attesa da fermo", () => {
  for (const h of G.hazards.filter(q => q.type === 'works')) {
    const w = world('ps1'), f = w.path.frame(h.z, h.lane * ROAD_HALF);
    const bar = () => { const g = w.chunks.get(Math.floor(h.z / CH)), D = g.children[g.children.length - 1].geometry.attributes.position.array; let n = 0;
      for (let i = 0; i < D.length; i += 3) if (Math.hypot(D[i] - f.x, D[i + 2] - f.z) < 1.3 && D[i + 1] > f.y + 0.7 && D[i + 1] < f.y + 1.14) n++; return n; };   // la barra bianca e rossa
    Object.assign(V, { dist: h.z - 5, speed: 0, running: false, auto: true, time: 0, events: [], hazards: true, traffic: true }); V.clearAt = null; V._ld = V.dist;
    for (let i = 0; i < 8; i++) w._ensureChunks();                                    // mondo costruito senza zona libera (menu, attesa)
    assert.ok(bar() > 0, `controllo: senza zona libera la transenna a ${h.z.toFixed(0)} m c'è`);
    G.clearStart(V.dist);                                                             // partenza
    for (let i = 0; i < 300; i++) { V.time += 1 / 30; G.updateWorld(1 / 30); G.drainEvents(); w._ensureChunks(); }   // 10 s fermi
    assert.equal(bar(), 0, `alla partenza la transenna a ${h.z.toFixed(0)} m non c'è`);
  }
});

/* ---------- mesh del terreno: non troppo pesante ---------- */
test('terreno: campioni laterali al più il doppio di prima (12 → 24) e groundH uguale alla mesh sui campioni', () => {
  for (const W of [24, 90, 100]) assert.ok(terrainLats(W).length <= 24, W + ': ' + terrainLats(W).length);
  for (const l of terrainLats(90)) assert.ok(Math.abs(groundH(1234, l, 13, 0, 90) - groundH(1234, l + 1e-9, 13, 0, 90)) < 1e-6);
});

/* ---------- transenna dei lavori ---------- */
test('lavori: la transenna 3D è larga quanto quella che la logica fa evitare, e il ciclista in allenamento le passa accanto senza attraversarla', () => {
  const works = G.hazards.filter(h => h.type === 'works'); assert.ok(works.length >= 3);
  for (const h of works) {
    const m = new M.Merger(); M.addHazard(m, h, { x: 0, y: 0, z: 0, yaw: 0 });
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < m.p.length; i += 3) { const lat = h.lane * ROAD_HALF - m.p[i]; lo = Math.min(lo, lat); hi = Math.max(hi, lat); }   // yaw 0: destra = −x
    assert.ok(lo > (h.lane - h.w / 2) * ROAD_HALF - 0.1 && hi < (h.lane + h.w / 2) * ROAD_HALF + 0.5, `transenna ${lo.toFixed(2)}…${hi.toFixed(2)} m, logica ${((h.lane - h.w / 2) * ROAD_HALF).toFixed(2)}…${((h.lane + h.w / 2) * ROAD_HALF).toFixed(2)}`);
    Object.assign(V, { dist: h.z - 60, speed: 8, running: true, auto: true, traffic: false, hazards: true, time: 0, lat: 0.5, latT: 0.5, jump: 0, jumpT: -1, inv: 0, events: [] }); V._ld = V.dist; V.clearAt = null;
    let pass = null; const dt = 1 / 60;
    for (let t = 0; t < 9 && pass == null; t += dt) { V.time += dt; V.dist += 8 * dt; G.updateWorld(dt); G.drainEvents(); if (Math.abs(V.dist - h.z) < 0.15) pass = V.lat * 0.7 * ROAD_HALF; }
    assert.ok(pass != null);
    assert.ok(pass + 0.3 < lo || pass - 0.3 > hi, `a ${h.z.toFixed(0)} m il ciclista (${pass.toFixed(2)} m) attraversa la transenna (${lo.toFixed(2)}…${hi.toFixed(2)} m)`);
  }
  V.traffic = true;
});

/* ---------- rotazioni ---------- */
const boxes = m => { const out = []; for (let b = 0; b < m.p.length / 3; b += 20) { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let v = b; v < b + 20; v++) { const x = m.p[v * 3], z = m.p[v * 3 + 2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } out.push({ x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 }); } return out; };
test('animali: corpo lungo nella direzione di testa e zampe (prima era ruotato di 90°)', () => {
  for (const [type, f] of [['cow', 1], ['sheep', 0.7], ['goat', 1]]) {
    const k = 7, m = new M.Merger(); M.DECOR[type](m, 0, 0, 0, -k * f, k);                 // angolo finale 0: guarda verso +z
    const [body, head, ...rest] = boxes(m), legs = rest.slice(-4);
    assert.ok(body.z1 - body.z0 > body.x1 - body.x0, type + ': corpo lungo su z');
    assert.ok(head.cz > body.z1 - 0.6 && head.cz < body.z1 + 0.6, type + ': testa attaccata al muso');
    for (const l of legs) assert.ok(l.cx > body.x0 && l.cx < body.x1 && l.cz > body.z0 && l.cz < body.z1, type + ': zampe sotto il corpo');
  }
});
test('paese: case e chiesa con la facciata sul marciapiede, dal lato giusto, anche quando la strada gira; lampioni col braccio verso la strada', () => {
  for (const D of [M.DECOR, M.DECOR_REAL]) for (const side of [1, -1]) for (const yaw of [0, 0.7, -1.2]) for (const [type, k] of [['casa', 90003], ['casa', 90010], ['chiesa', 7]]) {
    const { w, dp } = type === 'casa' ? casaDims(k) : { w: CHURCH.w, dp: CHURCH.dp }, front = type === 'casa' ? TOWN.facade : TOWN.facade + TOWN.churchFront;
    const rx = -Math.cos(yaw), rz = Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw), lat = side * (front + dp / 2), m = new M.Merger();
    D[type](m, rx * lat, 0, rz * lat, yaw, k, side, 'city');
    let lo = Infinity, hi = -Infinity, a0 = Infinity, a1 = -Infinity;
    for (let i = 0; i < m.p.length; i += 3) { const l = (m.p[i] * rx + m.p[i + 2] * rz) * side, a = m.p[i] * fx + m.p[i + 2] * fz; lo = Math.min(lo, l); hi = Math.max(hi, l); a0 = Math.min(a0, a); a1 = Math.max(a1, a); }
    const tag = `${type} ${k} lato ${side} yaw ${yaw}`;
    assert.ok(lo > front - 1.0 && lo < front + 0.1, `${tag}: davanti a ${lo.toFixed(2)} m, facciata a ${front} m`);
    assert.ok(hi < front + dp + 0.6, `${tag}: dietro fino a ${hi.toFixed(2)} m`);
    const A0 = type === 'casa' ? -w / 2 : -w / 2, A1 = type === 'casa' ? w / 2 : CHURCH.towerA + CHURCH.tower / 2;
    assert.ok(a0 > A0 - 0.6 && a1 < A1 + 0.6, `${tag}: lungo la strada ${a0.toFixed(2)}…${a1.toFixed(2)}, pianta ${A0.toFixed(2)}…${A1.toFixed(2)}`);
  }
  for (const side of [1, -1]) for (const yaw of [0, 0.9]) {
    const m = new M.Merger(); M.DECOR.lamp(m, 0, 0, 0, yaw, 1, side); const [, , bulb] = boxes(m), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    const lat = bulb.cx * rx + bulb.cz * rz; assert.ok(side > 0 ? lat < -0.5 : lat > 0.5, `lampione a ${side > 0 ? 'destra' : 'sinistra'}: la luce sporge verso la strada (${lat.toFixed(2)})`);
  }
});

/* ---------- ogni tipo di scenario ha il suo modello, il suo ingombro e il suo sprite ---------- */
test('scenario: ogni tipo che il mondo mette ha modello a blocchi, ingombro (DECOR_R) e sprite HD-2D', () => {
  const types = new Set(), p = new Path(null), src = readFileSync(new URL('../js/models3d.js', import.meta.url), 'utf8');
  for (const env of ['country', 'hills', 'mountains', 'city']) for (let r = 0; r < 1; r += 0.005) { for (const f of [decorType, FAR_PICK]) { const t = f(env, r); if (t) types.add(t); } }
  for (let c = 0; c < 10; c++) for (const it of townDecor(c, { envOf: () => 'city', townOf: d => ({ i: 0, start: 0, church: 300, side: 1, name: 'X' }), path: p, amp: 9 })) types.add(it.type);
  for (const t of ['casa', 'chiesa', 'lamp']) assert.ok(types.has(t), 'il paese mette ' + t);
  for (const t of types) {
    assert.equal(typeof M.DECOR[t], 'function', t + ': modello a blocchi'); assert.ok(DECOR_R[t] > 0, t + ': ingombro'); assert.ok(SPRITE_SIZE[t], t + ': misura dello sprite');
    assert.ok(src.includes(' S.' + t + ' ='), t + ': sprite disegnato in makeSprites');
  }
});
test('paese nel mondo 3D (PAESE bloccato): case e chiesa posate sul terreno, fuori dalle strade delle auto, in ogni stile', () => {
  V.theme = 'city';
  try {
    for (const key of ['voxel', 'ps1', 'iso', 'real', 'brick']) {
      const w = world(key); let worst = 0, n = 0, types = new Set();
      const cap = new Map(), build = c => { if (!cap.has(c)) { captured.length = 0; w.chunk(c); cap.set(c, captured.slice()); } return w.chunk(c); };
      for (let c = 0; c < 24; c++) { const ch = build(c), T3 = key === 'brick' ? [...(c ? build(c - 1).T : []), ...ch.T, ...build(c + 1).T] : null; for (const it of cap.get(c)) { types.add(it.type); const fp = key === 'brick' && footOf(it); if (fp) { n++; worst = Math.max(worst, footErr(T3, it, ...fp)); continue; } const g = top(heightsAt(ch.T, it.x, it.z)); if (!Number.isFinite(g)) continue; n++; worst = Math.max(worst, Math.abs(it.y - g)); } }      // Mattoncini: case e chiesa sul gradone più basso sotto la pianta
      assert.ok(types.has('casa') && types.has('chiesa') && types.has('lamp'), key + ': ' + [...types].join(', '));
      assert.ok(n > 300, key + ': elementi ' + n); assert.ok(worst < 0.12, `${key}: scarto massimo ${worst.toFixed(3)} m`);
    }
  } finally { V.theme = 'country'; }
});
test('cartelli nel mondo 3D: inizio e fine del paese col suo nome, in ogni stile (senza piano il primo paese è a 2,7 km); col PAESE bloccato nessuno', () => {
  const th = V.theme; V.theme = 'auto';
  try {
    const t = G.townOf(2800); assert.ok(t && t.name);
    for (const key of ['voxel', 'ps1', 'iso', 'hd2d', 'real', 'ps2', 'brick']) {
      const w = world(key), signs = []; for (let c = 20; c < 33; c++) signs.push(...w._buildChunk(c).userData.signs);
      assert.deepEqual(signs.map(s => s.kind + ' ' + s.name), ['in ' + t.name, 'out ' + t.name], key);
      assert.ok(signs[0].d < t.start && signs[0].d > t.start - 12 && signs[1].d > t.start + 800, key + ': ' + signs.map(s => s.d).join(', '));
    }
    V.theme = 'city'; const w = world('real'); for (let c = 20; c < 33; c++) assert.deepEqual(w._buildChunk(c).userData.signs, []);
  } finally { V.theme = th; }
});

/* ---------- PS1: in paese è giorno (5 dic 2026, scelta di Elia), fuori resta il tramonto ---------- */
test('PS1: in paese è giorno, fuori tramonto; il passaggio sfuma con la strada (180 m) e da fermi non cambia', () => {
  const hex = c => c.getHex(), w = Object.create(World3D.prototype), C = h => new THREE.Color(h);
  Object.assign(w, { style: STYLES.ps1, key: 'ps1', _dayK: null, envOf: d => d >= 1000 && d < 2000 ? 'city' : 'country', matV: {}, matM: { color: C(0xffffff) },
    sky: { material: { uniforms: { top: { value: C(0) }, bottom: { value: C(0) } } } }, scene: { background: C(0), fog: { color: C(0) } },
    hemi: { color: C(0), groundColor: C(0), intensity: 0 }, sun: { color: C(0), intensity: 0 } });
  const st = STYLES.ps1, D = st.day;
  assert.ok(D && Object.entries(STYLES).every(([k, s]) => k === 'ps1' || !s.day), 'il giorno in paese serve solo al PS1 (gli altri stili sono già di giorno)');
  w._dayBlend(500);
  assert.equal(hex(w.sky.material.uniforms.top.value), st.top, 'fuori dal paese: il cielo del tramonto di sempre'); assert.equal(hex(w.scene.fog.color), st.fog[0]); assert.equal(w.sun.intensity, st.sun[1]);
  w._dayBlend(1300);
  assert.equal(hex(w.sky.material.uniforms.top.value), D.top, 'in paese: cielo di giorno'); assert.equal(hex(w.scene.fog.color), D.fog); assert.equal(hex(w.hemi.color), D.hemi[0]);
  assert.ok(Math.abs(w.matM.color.g - D.mtnK[1]) < 1e-9, 'montagne schiarite');
  let prev = -1; for (let d = 860; d <= 1080; d += 5) { const k = w.dayK(d); assert.ok(k >= prev, 'entrando in paese il giorno arriva piano, senza tornare indietro'); prev = k; }
  assert.equal(w.dayK(870), 0); assert.equal(w.dayK(1061), 1); assert.ok(w.dayK(1000) > 0 && w.dayK(1000) < 1, 'a metà passaggio');
  w._dayBlend(2200); assert.equal(hex(w.sky.material.uniforms.top.value), st.top, 'uscendo dal paese torna il tramonto');
});

// 5 dic 2026 (scelte di Elia): sesto stile «PS2 classico», di giorno, col tasto 6. Prende le forme del Realistico (rg) ma non la sua resa
// (pixel pieni, antialias, ombre vere): immagine larga 640 ingrandita morbida, nebbia lontana, colori un po' slavati, Prealpi a nord
test('stile PS2: stesse forme del Realistico, immagine a 640 morbida, niente ombre vere; tasto 6, menu e prima apertura', () => {
  const P = STYLES.ps2, R = STYLES.real;
  assert.ok(P.rg && R.rg && !P.hi && !P.shadows && P.vw === 640 && P.soft && P.smooth && P.alps && !P.mountains && !P.sprite, 'flag del PS2');
  assert.ok(P.grade < 0 && P.fog && P.fog[2] <= P.view && P.levels === 0 && P.dither === 0, 'colori slavati, nebbia lontana, niente pixel a gradini');
  for (const c of [20, 26, 40]) {
    const cnt = g => g.children.map(m => (m.geometry ? m.geometry.attributes.position.count : 0)).join(',');
    assert.equal(cnt(world('ps2')._buildChunk(c)), cnt(world('real')._buildChunk(c)), 'pezzo ' + c + ': stessa geometria del Realistico');
  }
  const src = f => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');
  assert.match(src('main.js'), /Digit6: 'ps2'/); assert.match(src('main.js'), /'real', 'ps2'(, '\w+')*\]\.includes\(S\.style\)/);
  assert.match(src('settings.js'), /style: \[[^\]]*'ps2'(, '\w+')*\]/); assert.match(src('screens.js'), /\['ps2', 'PS2/); assert.match(src('onboarding.js'), /\['ps2', 'PS2'\]/);
});

// 5 dic 2026 (scelte di Elia): settimo stile «Mattoncini», col tasto 7. Mondo a blocchi coi bottoncini (veri solo vicino al ciclista),
// plastica lucida con ombre vere, colori vivaci da scatola; nessun marchio
test('stile Mattoncini: flag, tasto 7, menu e prima apertura; colori della scatola', () => {
  const B = STYLES.brick;
  assert.ok(B.brick && B.hi && B.shadows && B.mountains && B.quant > 0 && !B.sprite && !B.rg, 'flag dei Mattoncini');
  assert.ok(STUD.far <= 60 && STUD.fade > 0 && STUD.max >= 8000, 'bottoncini veri solo vicino');
  for (const c of M.BRICK_PAL) assert.equal(M.brickHex(c), c, 'un colore della scatola resta lui');
  for (const c of [0x6b4a2b, 0x2f7a30, 0xe8d8b8, 0x7a7a88, 0x123456, 0xffffff, 0]) assert.ok(M.BRICK_PAL.includes(M.brickHex(c)), 'ogni colore diventa uno della scatola');
  const src = f => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');
  assert.match(src('main.js'), /Digit7: 'brick'/); assert.match(src('main.js'), /'ps2', 'brick'\]\.includes\(S\.style\)/);
  assert.match(src('settings.js'), /style: \[[^\]]*'brick'\]/); assert.match(src('screens.js'), /\['brick', 'Mattoncini/); assert.match(src('onboarding.js'), /\['brick', 'Mattoncini'\]/);
  assert.match(src('bikeview.js'), /SHARP = \{[^}]*brick: true/, 'anteprima della bici nitida come il Realistico');
});
test('Mattoncini: i bottoncini coperti da un altro blocco spariscono, quelli in cima restano', () => {
  M.setBrick(true);
  try {
    const live = m => { let n = 0; for (let j = 6; j < m.studs.length; j += 7) if (m.studs[j] > 0) n++; return n; };
    const m = new M.Merger(); m.studs = [];
    m.box(2, 1, 2, 0xd01e1e, 10, 0, 10); assert.equal(m.studs.length / 7, 16, '2 x 2 m: 4 x 4 bottoncini');
    m.box(1, 1, 1, 0xd01e1e, 10, 1, 10); assert.equal(live(m), 12 + 4, 'il blocco sopra copre i 4 in mezzo e ne mette 4 suoi');
    m.box(1, 1, 1, 0xd01e1e, 10, 2, 10, Math.PI / 2); assert.equal(live(m), 12 + 4, 'un blocco girato di 90 gradi appoggiato sopra copre i 4 di quello sotto');
    const r = new M.Merger(); r.studs = []; r.box(2, 1, 2, 0x2ea84a, 0, 0, 0); r.box(4, 0.3, 4, 0x2ea84a, 0, 3, 0); assert.equal(live(r), 16 + 64, 'un blocco sospeso più in alto non copre niente');
    const n = new M.Merger(); n.box(2, 1, 2, 0xd01e1e, 0, 0, 0); assert.equal(n.studs, undefined, 'fuori dal mondo (bici, omino) niente bottoncini');
  } finally { M.setBrick(false); }
  const v = new M.Merger(); v.studs = []; v.box(2, 1, 2, 0xd01e1e, 0, 0, 0); assert.equal(v.studs.length, 0, 'negli altri stili niente bottoncini');
});
test('Mattoncini: terreno a piastre di un colore solo, rivolte in su; bottoncini del terreno posati sulla piastra', () => {
  for (const th of ['country', 'hills', 'mountains', 'city']) {
    V.theme = th;
    try {
      const w = world('brick'), o = world('voxel');
      for (const c of [3, 20]) {
        const g = w._buildChunk(c), n = g.children.length, T = g.children[n - 3].geometry;
        assert.ok(Array.isArray(g.userData.studs) && g.userData.studs.length % 7 === 0, th + ': bottoncini dello scenario');
        assert.equal(o._buildChunk(c).userData.studs, null, th + ': negli altri stili no');
        const col = T.attributes.color.array; for (let i = 0; i < col.length; i += 9) assert.ok(col[i] === col[i + 3] && col[i + 3] === col[i + 6] && col[i + 1] === col[i + 4] && col[i + 2] === col[i + 5], th + ': piastra di un colore solo');
        const nr = T.attributes.normal.array; for (let i = 1; i < nr.length; i += 3) assert.ok(nr[i] > 0 || Math.abs(nr[i]) < 1e-6, th + ': le piastre guardano in su (i muretti dei gradoni sono verticali)');
      }
      let n = 0, worst = 0;
      for (let d = 2410.25; d < 2440; d += 0.5) { const ch = w.near(d), row = w._studRow(d); for (let j = 0; j < row.length; j += 6) { const g = top(heightsAt(ch.T, row[j], row[j + 2])); if (!Number.isFinite(g)) continue; n++; worst = Math.max(worst, Math.abs(row[j + 1] - g)); } }      // le file sono a metà passo (mai sul bordo di un gradone)
      assert.ok(n > 500, th + ': bottoncini ' + n); assert.ok(worst < 0.02, th + ': bottoncino staccato dalla piastra di ' + worst.toFixed(3) + ' m');
    } finally { V.theme = 'country'; }
  }
});

test('Mattoncini, gradoni (v32): fuori dalla fascia piastre piane a multipli di 1,2 m, mesh = groundH, muretto fra gradoni diversi; negli altri stili come prima', () => {
  for (const th of ['hills', 'mountains']) {
    V.theme = th;
    try {
      const w = world('brick'), st = STYLES.brick, s = terrainStep(st.quant), L = terrainLats(st.W);
      let cells = 0, raised = 0, walls = 0, worst = 0;
      for (const c of [3, 20]) {
        const T = w.chunk(c).T, vert = T.filter(([ax, , az, bx, , bz, cx, , cz]) => Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) < 1e-6);
        w.use();
        for (let i = Math.ceil(c * CH / s); i < (c + 1) * CH / s - 1; i++) for (let j = 0; j < L.length - 1; j++) {
          const H = cellH(i, j, st.amp, st.quant, st.W); if (H == null) continue; cells++; if (H !== 0) raised++;
          assert.ok(Math.abs(H / 1.2 - Math.round(H / 1.2)) < 1e-9, th + ': gradone a ' + H + ' m, non un multiplo di 1,2');
          assert.ok(Math.min(Math.abs(L[j]), Math.abs(L[j + 1])) >= TERRACE_BAND - 1e-9, th + ': gradone dentro la fascia a bordo strada');
          for (const [u, v] of [[0.3, 0.3], [0.7, 0.5], [0.5, 0.8]]) {          // dentro il riquadro: groundH costante e uguale alla mesh
            const d = (i + u) * s, lat = L[j] + v * (L[j + 1] - L[j]), f = w.path.frame(d, lat), g = groundH(d, lat, st.amp, st.quant, st.W), m = top(heightsAt(T, f.x, f.z));
            assert.equal(g, H, th + ': groundH nel riquadro'); worst = Math.max(worst, Math.abs(f.y + g - m));
          }
          const H2 = j + 2 < L.length ? cellH(i, j + 1, st.amp, st.quant, st.W) : null;      // muretto verso il riquadro a fianco
          if (H2 != null && H2 !== H) {
            const d = (i + 0.5) * s, f = w.path.frame(d, L[j + 1]), y = f.y + (H + H2) / 2;
            const ok = vert.some(([ax, ay, az, bx, by, bz, cx, cy, cz]) => {
              const xs = [ax, bx, cx], zs = [az, bz, cz], ys = [ay, by, cy];
              if (y < Math.min(...ys) - 1e-6 || y > Math.max(...ys) + 1e-6 || f.x < Math.min(...xs) - 1e-3 || f.x > Math.max(...xs) + 1e-3 || f.z < Math.min(...zs) - 1e-3 || f.z > Math.max(...zs) + 1e-3) return false;
              return true;
            });
            assert.ok(ok, th + ': manca il muretto fra i gradoni a ' + d.toFixed(1) + ' m, ' + L[j + 1] + ' m'); walls++;
          }
        }
      }
      assert.ok(cells > 200 && raised > 20, th + ': gradoni ' + cells + ' (sollevati ' + raised + ')'); assert.ok(walls > 10, th + ': muretti ' + walls);
      assert.ok(worst < 0.03, th + ': piastra staccata da groundH di ' + worst.toFixed(3) + ' m');
    } finally { V.theme = 'country'; }
  }
  const o = world('voxel'); o.use();
  assert.equal(cellH(5, 20, 9, 1.5, 90), null, 'Voxel (quant 1,5): niente gradoni, groundH interpola come prima');
  world('real').use(); assert.equal(cellH(5, 20, 9, 0, 110), null, 'Realistico: niente gradoni');
  setTerrace(null);
});
test('Mattoncini, gradoni: filari, recinti, rotoballe, sassi e animali mai a cavallo di uno scalino (sotto la pianta la mesh è piana); ne restano abbastanza', () => {
  for (const th of ['country', 'hills', 'mountains']) {
    V.theme = th;
    try {
      const w = world('brick'), cap = new Map(), build = c => { if (!cap.has(c)) { captured.length = 0; w.chunk(c); cap.set(c, captured.slice()); } return w.chunk(c); };
      let n = 0, worst = 0, at = '';
      for (let c = 0; c < 30; c++) { const ch = build(c), T3 = [...(c ? build(c - 1).T : []), ...ch.T, ...build(c + 1).T];
        for (const it of cap.get(c)) { const fp = DECOR_FOOT[it.type]; if (!fp) continue; n++;
          const fx = Math.sin(it.yaw), fz = Math.cos(it.yaw), hs = [];
          for (const a of [-0.85, 0, 0.85]) for (const b of [-0.85, 0, 0.85]) { const g = top(heightsAt(T3, it.x + fx * a * fp[0] - fz * b * fp[1], it.z + fz * a * fp[0] + fx * b * fp[1])); if (Number.isFinite(g)) hs.push(g); }
          const sp = Math.max(...hs) - Math.min(...hs); if (sp > worst) { worst = sp; at = it.type + ' nel pezzo ' + c; } } }
      assert.ok(n > 80, th + ': elementi ' + n); assert.ok(worst < 0.75, th + ': ' + at + ' a cavallo di ' + worst.toFixed(2) + ' m');      // 0,75: la pendenza della strada sotto 6 m di filare
    } finally { V.theme = 'country'; }
  }
});
