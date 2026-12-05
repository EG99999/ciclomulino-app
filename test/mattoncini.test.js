// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Stile «Mattoncini» (v31, scelte di Elia del 5 dic 2026): pezzi fatti di mattoncini impilati coi bottoncini in cima, omino coi colori esatti
// della sua divisa, mezzi coi colori della scatola, bici a travi forate coi perni, riquadri a mattoncini solo in pedalata.
// Misurato sul three.js vero (js/vendor) caricato in Node.
import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const mod = { exports: {} };
new Function('module', 'exports', readFileSync(new URL('../js/vendor/three.min.js', import.meta.url), 'utf8'))(mod, mod.exports);
globalThis.THREE = mod.exports;
const M = await import('../js/models3d.js'); const { buildBike } = await import('../js/bike3d.js'); const { resolveBike } = await import('../js/bikes.js');

const hexes = geo => { const c = geo.attributes.color.array, out = new Set(); for (let i = 0; i < c.length; i += 3) out.add((Math.round(c[i] * 255) << 16) + (Math.round(c[i + 1] * 255) << 8) + Math.round(c[i + 2] * 255)); return out; };
const near = (a, b) => Math.abs((a >> 16 & 255) - (b >> 16 & 255)) <= 1 && Math.abs((a >> 8 & 255) - (b >> 8 & 255)) <= 1 && Math.abs((a & 255) - (b & 255)) <= 1;

test('pezzo a mattoncini: corsi impilati con la fuga, bottoncini in cima ogni 0,5 m, dentro le sue misure', () => {
  const g = M.brickGeo(1, 0.72, 2, 0xd01e1e); g.computeBoundingBox(); const b = g.boundingBox, P = g.attributes.position.array, N = g.attributes.normal.array;
  const studH = 0.21 * 0.5;
  assert.ok(Math.abs(b.min.x + 0.5) < 1e-6 && Math.abs(b.max.x - 0.5) < 1e-6 && Math.abs(b.min.z + 1) < 1e-6 && Math.abs(b.max.z - 1) < 1e-6, 'largo e lungo quanto il pezzo');
  assert.ok(Math.abs(b.min.y) < 1e-6 && Math.abs(b.max.y - (0.72 + studH)) < 1e-6, 'alto quanto il pezzo più i bottoncini: ' + b.max.y);
  const tops = new Set(); for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 1] - 0.72 - studH) < 1e-6 && N[i + 1] > 0.99) tops.add(P[i].toFixed(3) + ',' + P[i + 2].toFixed(3));
  assert.equal(tops.size, 2 * 4 * 9, '1 x 2 m: 2 x 4 bottoncini (centro + 8 punti del bordo ciascuno)');
  const C = hexes(g); assert.ok(C.has(0xd01e1e), 'colore del pezzo'); assert.ok([...C].some(h => near(h, (Math.round(0xd0 * 0.45) << 16) + (Math.round(0x1e * 0.45) << 8) + Math.round(0x1e * 0.45))), 'fuga scura fra i corsi');
  const s = M.brickGeo(0.12, 0.6, 0.12, 0x1f5bb5); s.computeBoundingBox(); assert.ok(Math.abs(s.boundingBox.max.y - 0.6) < 1e-6, 'pezzo sottile (braccio): niente bottoncini');
  assert.equal(M.brickGeo(1, 0.72, 2, 0xd01e1e), g, 'stessa misura e colore: la stessa geometria (una sola in memoria)');
});

test('omino a mattoncini: divisa coi suoi colori esatti, casco con un bottoncino, busto a tre corsi; i mezzi prendono i colori della scatola', () => {
  M.setBrick(true);
  try {
    const shirt = 0x123456, kit = { shirt: new THREE.Color(shirt), jersey2: new THREE.Color(0xabcdef), shorts: new THREE.Color(0x101820), helmet: new THREE.Color(0xfedcba), skin: new THREE.Color(0xe0b090), bike: resolveBike('tarmac'), scale: 1 };
    const g = M.bikerMesh(kit), cols = new Set(); let brickParts = 0;
    g.traverse(o => { if (o.isMesh && o.geometry.attributes.color && o.material.vertexColors && !o.userData.blob) { for (const h of hexes(o.geometry)) cols.add(h); if (o.geometry.userData.keep && o.geometry.index) brickParts++; } });
    for (const h of [shirt, 0xabcdef, 0xfedcba, 0xe0b090]) assert.ok([...cols].some(c => near(c, h)), 'colore della divisa esatto: #' + h.toString(16));
    assert.notEqual(M.brickHex(shirt), shirt, 'il colore di prova non è della scatola (la prova vale)');
    assert.equal(g.userData.armL.children.find(o => o.isMesh).geometry.type, 'BufferGeometry', 'braccio a mattoncini');
    const helmet = M.brickGeo(0.3, 0.14, 0.3, 0xfedcba); helmet.computeBoundingBox(); assert.ok(helmet.boundingBox.max.y > 0.14 + 0.05, 'casco a piastra con il bottoncino');
    assert.ok(brickParts > 10, 'omino fatto di pezzi a mattoncini: ' + brickParts);
    const v = M.vehicleMesh('berlina', new THREE.Color(0x123456), 0), vc = new Set();
    v.traverse(o => { if (o.isMesh && o.geometry.attributes.color && !o.userData.blob) for (const h of hexes(o.geometry)) vc.add(h); });
    assert.ok(vc.has(M.brickHex(0x123456)) && !vc.has(0x123456), 'carrozzeria col colore della scatola più vicino');
  } finally { M.setBrick(false); }
  const g0 = M.bikerMesh({ shirt: new THREE.Color(0x123456), jersey2: 0xffffff, shorts: 0x101820, helmet: 0xffffff, skin: 0xe0b090, bike: resolveBike('tarmac') });
  assert.equal(g0.userData.armL.children.find(o => o.isMesh).geometry.type, 'BoxGeometry', 'negli altri stili l\'omino resta quello di prima');
});

test('bici a Mattoncini: telaio a travi coi fori scuri sui fianchi e perni grigi nei giunti; ruote tonde; stessi punti di mani e ruote', () => {
  for (const id of ['tarmac', 'madone', 'roubaix']) {
    const spec = resolveBike(id), a = buildBike(spec, false), b = buildBike(spec, false, true);
    assert.deepEqual([b.hoods, b.drops, b.fa, b.ra, b.wheelR], [a.hoods, a.drops, a.fa, a.ra, a.wheelR], id + ': mani e ruote dove erano');
    assert.ok(b.frame.p.length > a.frame.p.length * 1.3, id + ': fori e perni in più (' + a.frame.p.length / 3 + ' → ' + b.frame.p.length / 3 + ' vertici)');
    const fr = parseInt(spec.frame.slice(1), 16), dark = [fr >> 16 & 255, fr >> 8 & 255, fr & 255].map(v => Math.round(v * 0.3)), c = b.frame.c, n = b.frame.n;
    let holes = 0, pins = 0;
    for (let i = 0; i < c.length; i += 3) {
      const h = [0, 1, 2].map(k => Math.round(c[i + k] * 255));
      if (h.every((v, k) => Math.abs(v - dark[k]) <= 1) && Math.abs(Math.abs(n[i]) - 1) < 1e-6) holes++;
      if (h[0] === 0xa3 && h[1] === 0xa8 && h[2] === 0xad) pins++;
    }
    assert.ok(holes > 100, id + ': fori sui fianchi delle travi (' + holes + ' vertici)'); assert.ok(pins > 40, id + ': perni (' + pins + ' vertici)');
    assert.ok(b.wheels[0].p.length > a.wheels[0].p.length, id + ': ruote tonde come nel Realistico');
  }
});

test('riquadri a mattoncini: solo con lo stile Mattoncini e solo in pedalata', () => {
  const css = readFileSync(new URL('../css/game.css', import.meta.url), 'utf8'), main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  assert.match(main, /document\.body\.classList\.toggle\('brick', use3d && want === 'brick'\)/);
  const rules = css.split(/\r?\n/).filter(l => /body\.brick/.test(l));
  assert.ok(rules.length >= 8, 'regole dei riquadri a mattoncini');
  for (const l of rules) for (const sel of l.split('}').map(x => x.split('{')[0]).filter(x => /body\.brick/.test(x))) for (const one of sel.split(/,(?![^(]*\))/)) assert.match(one.trim(), /^body\.brick\[data-screen=ride\] /, 'solo in pedalata: ' + one.trim());
  for (const k of ['.hudl .tile', '.wkp', '.side', '.cluster', '.flat', '.done .box']) assert.ok(css.includes(k) && rules.some(l => l.includes(k)), 'riquadro a mattoncini: ' + k);
  assert.match(css, /body\.brick\[data-screen=ride\] \.flat\.ok\{border-color:var\(--ok\)\}/, 'il pannello del cambio gomma resta verde quando va bene');
  assert.match(css, /body\.brick\[data-screen=ride\] \.flat\.err\{border-color:var\(--bad\)\}/, 'e rosso quando sbagli');
});
