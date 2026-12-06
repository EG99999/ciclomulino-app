// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// v33, telefono e tablet: riconoscimento di iPhone/iPad, tasti a schermo (più dita, scivolare), striscia a pagine, spostamento dei riquadri,
// qualità «Automatica», inquadratura in verticale.
import test from 'node:test'; import assert from 'node:assert/strict';
import { isIOS, bindPad, stripPage, mover, tallK, tallFov, COMPACT_MQ } from '../js/touch.js';
import { autoQ, autoQTick, autoQWarm, AUTO_START, AUTO_MIN, WARM_SEC, SLOW_SEC } from '../js/autoq.js';
import { DEFAULTS, migrateQuality, sanitizeSettings, SYNC_SKIP, settingsPayload } from '../js/settings.js';

test('iPhone e iPad senza Bluetooth: anche l’iPad che si presenta come Mac; Android e PC no', () => {
  assert.equal(isIOS({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 }), true);
  assert.equal(isIOS({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 }), true, 'iPad «desktop»');
  assert.equal(isIOS({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 }), false, 'Mac vero');
  assert.equal(isIOS({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)', platform: 'Linux armv8l', maxTouchPoints: 5 }), false);
  assert.equal(isIOS({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', platform: 'Win32', maxTouchPoints: 0 }), false);
  assert.equal(isIOS(null), false);
});

test('schermo piccolo: la stessa soglia del CSS (stretto 760 px o basso 500 px)', () => {
  assert.equal(COMPACT_MQ, '(max-width: 760px), (max-height: 500px)');
});

// finti elementi per i tasti a schermo (niente DOM in Node)
function fakePad(codes) {
  const h = {}, root = { addEventListener: (t, f) => { (h[t] = h[t] || []).push(f); }, contains: el => keys.includes(el) };
  const keys = codes.map(code => { const cls = new Set(); const el = { dataset: { code }, classList: { add: c => cls.add(c), remove: c => cls.delete(c), has: c => cls.has(c) }, setPointerCapture() {} }; el.closest = () => el; return el; });
  const fire = (t, el, pointerId, extra = {}) => { const e = { target: el, pointerId, preventDefault() { e.prevented = true; }, ...extra }; for (const f of h[t] || []) f(e); return e; };
  return { root, keys, fire };
}

test('tasti a schermo: due dita insieme (pedala + sterza), ognuna rilascia il suo tasto', () => {
  const { root, keys: [up, left], fire } = fakePad(['ArrowUp', 'ArrowLeft']), log = [];
  const pad = bindPad(root, { down: c => log.push('+' + c), up: c => log.push('-' + c) }, null);
  assert.ok(fire('pointerdown', up, 1).prevented, 'niente scorrimento o zoom del browser');
  fire('pointerdown', left, 2);
  assert.deepEqual(pad.held().sort(), ['ArrowLeft', 'ArrowUp']); assert.ok(up.classList.has('on') && left.classList.has('on'));
  fire('pointerup', left, 2); assert.deepEqual(log, ['+ArrowUp', '+ArrowLeft', '-ArrowLeft']); assert.ok(!left.classList.has('on'));
  fire('pointercancel', up, 1); assert.deepEqual(log.at(-1), '-ArrowUp'); assert.deepEqual(pad.held(), []);
});

test('tasti a schermo: lo stesso tasto con due dita si rilascia solo all’ultima; releaseAll libera tutto', () => {
  const { root, keys: [up], fire } = fakePad(['ArrowUp']), log = [];
  const pad = bindPad(root, { down: c => log.push('+' + c), up: c => log.push('-' + c) }, null);
  fire('pointerdown', up, 1); fire('pointerdown', up, 2); fire('pointerup', up, 1);
  assert.deepEqual(log, ['+ArrowUp']); assert.ok(up.classList.has('on'), 'un dito lo tiene ancora');
  pad.releaseAll(); assert.deepEqual(log, ['+ArrowUp', '-ArrowUp']); assert.ok(!up.classList.has('on'));
  fire('pointerup', up, 2); assert.equal(log.length, 2, 'alzata dopo releaseAll: niente doppio rilascio');
});

test('tasti a schermo: scivolando col dito da ◀ a ▶ si cambia tasto senza alzarlo; fuori dai tasti resta l’ultimo', () => {
  const { root, keys: [l, r], fire } = fakePad(['ArrowLeft', 'ArrowRight']), log = []; let under = r;
  const doc = { elementFromPoint: () => under };
  bindPad(root, { down: c => log.push('+' + c), up: c => log.push('-' + c) }, doc);
  fire('pointerdown', l, 7); fire('pointermove', l, 7, { clientX: 1, clientY: 1 });
  assert.deepEqual(log, ['+ArrowLeft', '-ArrowLeft', '+ArrowRight']);
  under = { closest: () => null }; fire('pointermove', l, 7, { clientX: 2, clientY: 2 });
  assert.equal(log.length, 3, 'fuori dai tasti: resta premuto ▶');
  fire('lostpointercapture', r, 7); assert.equal(log.at(-1), '-ArrowRight');
});

test('striscia dei numeri: la pagina è quella più vicina, sempre dentro l’elenco', () => {
  assert.equal(stripPage(0, 374, 4), 0); assert.equal(stripPage(374, 374, 4), 1); assert.equal(stripPage(200, 374, 4), 1); assert.equal(stripPage(150, 374, 4), 0);
  assert.equal(stripPage(5000, 374, 4), 3); assert.equal(stripPage(-20, 374, 4), 0); assert.equal(stripPage(100, 0, 3), 2, 'larghezza 0: niente divisione per zero');
});

test('riquadri spostati (telefono) e rimessi al loro posto (PC), fra gli stessi fratelli', () => {
  class N {
    constructor(n) { this.n = n; this.children = []; this.parentNode = null; }
    _out(c) { if (c.parentNode) { const a = c.parentNode.children; a.splice(a.indexOf(c), 1); } }
    appendChild(c) { this._out(c); this.children.push(c); c.parentNode = this; return c; }
    insertBefore(c, ref) { this._out(c); const i = ref ? this.children.indexOf(ref) : -1; if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); c.parentNode = this; return c; }
    get nextSibling() { const a = this.parentNode ? this.parentNode.children : []; return a[a.indexOf(this) + 1] || null; }
  }
  const home = new N('cluster'), a = new N('cad'), sp = new N('vel'), z = new N('fc'), strip = new N('striscia');
  home.appendChild(a); home.appendChild(sp); home.appendChild(z);
  const move = mover(sp);
  move(strip); assert.deepEqual(home.children.map(c => c.n), ['cad', 'fc']); assert.equal(strip.children[0], sp);
  move(strip); assert.equal(strip.children.length, 1, 'due volte: nessun doppione');
  move(null); assert.deepEqual(home.children.map(c => c.n), ['cad', 'vel', 'fc'], 'torna in mezzo, non in fondo');
  move(null); assert.deepEqual(home.children.map(c => c.n), ['cad', 'vel', 'fc']);
});

test('qualità Automatica: aspetta 8 s, scende di un gradino dopo 5 s lenti, mai sotto Veloce né su da sola', () => {
  const st = autoQ(); assert.equal(st.level, AUTO_START);
  for (let i = 0; i < WARM_SEC; i++) assert.equal(autoQTick(st, 10, true), AUTO_START, 'nei primi secondi non conta');
  for (let i = 0; i < SLOW_SEC - 1; i++) autoQTick(st, 30, true);
  autoQTick(st, 55, true); assert.equal(st.slow, 0, 'un secondo veloce azzera il conto');
  for (let i = 0; i < SLOW_SEC - 1; i++) autoQTick(st, 30, false);
  assert.equal(st.slow, 0, 'fuori dalla pedalata (o pagina nascosta) non si misura');
  for (let i = 0; i < SLOW_SEC; i++) autoQTick(st, 30, true);
  assert.equal(st.level, AUTO_MIN); assert.equal(st.warm, WARM_SEC, 'dopo il cambio si riaspetta');
  for (let i = 0; i < 60; i++) autoQTick(st, 5, true); assert.equal(st.level, AUTO_MIN, 'mai sotto Veloce');
  for (let i = 0; i < 60; i++) autoQTick(st, 120, true); assert.equal(st.level, AUTO_MIN, 'mai su da sola');
  st.slow = 3; autoQWarm(st); assert.equal(st.slow, 0); assert.equal(st.warm, WARM_SEC);
});

test('qualità Automatica: al primo avvio su telefono e tablet, sul PC resta la scelta di prima; una volta sola', () => {
  const phone = { ...DEFAULTS }, pc = { ...DEFAULTS, quality: 2 };
  assert.equal(migrateQuality(phone, true), true); assert.equal(phone.quality, 0); assert.equal(phone.qAuto, true);
  phone.quality = 3; assert.equal(migrateQuality(phone, true), false); assert.equal(phone.quality, 3, 'se poi la cambia lui, resta la sua');
  assert.equal(migrateQuality(pc, false), true); assert.equal(pc.quality, 2); assert.equal(pc.qAuto, true);
  assert.equal(sanitizeSettings({ quality: 0 }).quality, 0, '0 = Automatica è un valore valido');
  assert.equal(sanitizeSettings({ quality: 7 }).quality, DEFAULTS.quality);
  assert.ok(SYNC_SKIP.includes('quality') && SYNC_SKIP.includes('qAuto'), 'ogni dispositivo la sua qualità: non va negli altri con la sincronizzazione');
  const p = settingsPayload({ ...DEFAULTS, quality: 0, qAuto: true }); assert.ok(!('quality' in p) && !('qAuto' in p));
});

test('inquadratura: uguale su PC e in orizzontale, più alta sul telefono dritto (la bici resta dentro)', () => {
  for (const a of [16 / 9, 4 / 3, 1, 0.8]) { assert.equal(tallK(a), 1); assert.equal(tallFov(48, a), 48); }
  const a = 390 / 844, f = tallFov(48, a), hor = v => 2 * Math.atan(Math.tan(v * Math.PI / 360) * a) * 180 / Math.PI;
  assert.ok(f > 70 && f < 80, 'verticale ' + f);
  const ref = 2 * Math.atan(Math.tan(24 * Math.PI / 180) * 0.8) * 180 / Math.PI;      // larghezza vista come su uno schermo 4:5
  assert.ok(Math.abs(hor(f) - ref) < 0.01, 'larghezza ' + hor(f) + ' vs ' + ref);
  assert.ok(tallFov(58, 0.2) < 180 && tallK(0) === 1 && tallK(NaN) === 1, 'valori strani: niente angoli impossibili');
});
