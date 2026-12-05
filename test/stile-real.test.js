// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// v27 (patch «mondo»): il Realistico diventa lo stile di partenza UNA volta sola per PC; chi poi sceglie un altro stile lo tiene.
// Con OneDrive: il passaggio non conta come modifica (un secondo PC rimasto indietro non deve caricare le sue impostazioni vecchie sopra
// quelle nuove dell'altro) e uno stile scritto da una versione di prima (senza styleReal) non annulla il passaggio.
import test from 'node:test'; import assert from 'node:assert/strict';
import { DEFAULTS, loadSettings, saveSettings, settingsPayload, migrateSettings, remoteSettings } from '../js/settings.js';
import { StateSync, MOD_KEY } from '../js/sync.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
const KEY = 'ciclomulino.settings';
/** come main.js all'avvio: carica e, se serve, passa al Realistico salvando solo sul PC */
function boot(st) { const S = loadSettings(st); if (migrateSettings(S)) saveSettings(st, S); return S; }
const v26 = o => ({ ...DEFAULTS, style: 'voxel', styleReal: undefined, ...o });            // impostazioni salvate da una versione di prima
/** un PC con OneDrive finto: cloud condiviso { file }, orologio comune */
function pc(cloud, clock, local, meta) {
  const st = mem(); if (local) st.setItem(KEY, JSON.stringify(local)); if (meta) st.setItem(MOD_KEY, JSON.stringify(meta));
  const me = { S: boot(st), st, written: 0 };
  me.sync = new StateSync({ storage: st, getSettings: () => me.S, applyRemote: n => { Object.assign(me.S, n); saveSettings(st, me.S); }, getRoutes: () => [], addRoutes() { }, validateRoute() { }, now: () => clock.t,
    cloud: { readJson: async p => (p === 'impostazioni.json' ? cloud.file : null), writeJson: async (p, o) => { if (p === 'impostazioni.json') { cloud.file = JSON.parse(JSON.stringify(o)); me.written++; } }, od: { list: async () => [] } } });
  return me;
}

test('impostazioni v26 (voxel): al primo avvio della v27 diventano Realistico, una volta sola', () => {
  const st = mem(); st.setItem(KEY, JSON.stringify(v26({ weight: 72 })));
  const S = boot(st);
  assert.equal(S.style, 'real'); assert.equal(S.styleReal, true); assert.equal(S.weight, 72, 'il resto resta com\'era');
  S.style = 'ps1'; saveSettings(st, S);                      // poi Elia sceglie il PS1
  const S2 = boot(st);
  assert.equal(S2.style, 'ps1', 'dopo il passaggio lo stile scelto a mano resta'); assert.equal(migrateSettings(S2), false);
  const S3 = boot(mem());
  assert.equal(S3.style, 'real', 'installazione nuova: Realistico di serie'); assert.equal(S3.styleReal, true);
});

test('dal cloud: lo stile scritto da una versione di prima non conta, quello di una v27 sì; il resto arriva sempre', () => {
  const S = { ...DEFAULTS, style: 'real', styleReal: true, weight: 70 };
  const a = remoteSettings(settingsPayload(v26({ weight: 80 })), S);
  assert.equal(a.style, 'real'); assert.equal(a.weight, 80); assert.equal(a.styleReal, true);
  const b = remoteSettings({ ...settingsPayload({ ...DEFAULTS, style: 'hd2d', weight: 81 }), styleReal: true }, S);
  assert.equal(b.style, 'hd2d', 'lo stile scelto su un altro PC con la v27 si sincronizza'); assert.equal(b.weight, 81);
  assert.equal(settingsPayload(S).styleReal, true, 'il segno va su OneDrive con le impostazioni');
});

test('due PC sullo stesso OneDrive: il secondo che passa alla v27 prende le impostazioni nuove del primo, non le sovrascrive', async () => {
  const clock = { t: 1_800_000_000_000 }, cloud = { file: { v: 1, mod: clock.t, settings: settingsPayload(v26({ weight: 70 })) } };
  const meta = { settings: clock.t, joined: true };
  // PC A: passa alla v27 e poi Elia cambia stile e peso (modifiche vere: caricate)
  clock.t += 60_000; const A = pc(cloud, clock, v26({ weight: 70 }), meta);
  await A.sync.settingsStep({}); assert.equal(A.written, 0, 'il solo passaggio al Realistico non si carica');
  assert.equal(A.S.style, 'real');
  A.S.style = 'ps1'; A.S.weight = 74; clock.t += 60_000; A.sync.touch(); await A.sync.settingsStep({});
  assert.equal(cloud.file.settings.style, 'ps1');
  // PC B: era rimasto alla v26 col peso vecchio; apre la v27 dopo
  clock.t += 60_000; const B = pc(cloud, clock, v26({ weight: 70 }), meta);
  assert.equal(B.S.style, 'real');
  await B.sync.settingsStep({});
  assert.equal(B.written, 0, 'B non carica le sue impostazioni vecchie'); assert.equal(cloud.file.settings.weight, 74);
  assert.equal(B.S.style, 'ps1', 'B prende lo stile scelto su A'); assert.equal(B.S.weight, 74); assert.equal(B.S.styleReal, true);
});

test('PC passato al Realistico e un altro PC ancora alla v26 che carica dopo: lo stile resta, il peso nuovo arriva', async () => {
  const clock = { t: 1_800_000_000_000 }, cloud = { file: null };
  const A = pc(cloud, clock, v26({ weight: 70 }), { settings: clock.t, joined: true });
  clock.t += 60_000; cloud.file = { v: 1, mod: clock.t, settings: settingsPayload(v26({ weight: 77 })) };   // la v26 dell'altro PC
  await A.sync.settingsStep({});
  assert.equal(A.S.style, 'real'); assert.equal(A.S.weight, 77); assert.equal(boot(A.st).style, 'real', 'anche dopo un riavvio');
});
