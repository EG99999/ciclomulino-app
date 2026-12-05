// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// v27 (patch «mondo»): il Realistico diventa lo stile di partenza UNA volta sola per PC; chi poi sceglie un altro stile lo tiene,
// e la sincronizzazione con OneDrive non si riprende dal cloud lo stile vecchio.
import test from 'node:test'; import assert from 'node:assert/strict';
import { DEFAULTS, loadSettings, saveSettings, sanitizeSettings, settingsPayload, migrateSettings } from '../js/settings.js';
import { StateSync } from '../js/sync.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
const KEY = 'ciclomulino.settings';
/** come main.js all'avvio: carica, passa al Realistico se serve e salva (il salvataggio conta come modifica solo se cambia ciò che si sincronizza) */
function boot(storage, sy) {
  const S = loadSettings(storage), sig = JSON.stringify(settingsPayload(S));
  if (migrateSettings(S)) { if (JSON.stringify(settingsPayload(S)) !== sig && sy) sy.touch(); saveSettings(storage, S); }
  return S;
}

test('impostazioni v26 (voxel): al primo avvio della v27 diventano Realistico, una volta sola', () => {
  const st = mem(); st.setItem(KEY, JSON.stringify({ ...DEFAULTS, style: 'voxel', styleReal: undefined, weight: 72 }));
  const S = boot(st);
  assert.equal(S.style, 'real'); assert.equal(S.styleReal, true); assert.equal(S.weight, 72, 'il resto resta com\'era');
  S.style = 'ps1'; saveSettings(st, S);                      // poi Elia sceglie il PS1
  const S2 = boot(st);
  assert.equal(S2.style, 'ps1', 'dopo il passaggio lo stile scelto a mano resta'); assert.equal(migrateSettings(S2), false);
});

test('installazione nuova: Realistico di serie, senza contare come modifica da caricare', () => {
  const st = mem(); let touched = 0;
  const S = boot(st, { touch: () => touched++ });
  assert.equal(S.style, 'real'); assert.equal(S.styleReal, true); assert.equal(touched, 0, 'un PC nuovo adotta ancora ciò che c\'è sul cloud');
});

test('il segno «già passato» resta del PC: non va su OneDrive e il cloud non lo cancella', () => {
  const S = { ...DEFAULTS, styleReal: true, style: 'real' };
  assert.ok(!('styleReal' in settingsPayload(S)));
  const next = sanitizeSettings(settingsPayload({ ...DEFAULTS, style: 'hd2d', styleReal: false }), S);
  assert.equal(next.style, 'hd2d', 'lo stile si sincronizza come prima'); assert.equal(next.styleReal, true);
});

test('OneDrive con lo stile vecchio (v26, voxel): il PC passato al Realistico carica il suo, non scarica il voxel', async () => {
  const st = mem(); st.setItem(KEY, JSON.stringify({ ...DEFAULTS, style: 'voxel', weight: 72 }));
  let written = null, applied = 0, t = 1_800_000_000_000; const S0 = loadSettings(st);
  const cloud = { readJson: async p => (p === 'impostazioni.json' ? { v: 1, mod: t - 3_600_000, settings: settingsPayload({ ...S0, style: 'voxel' }) } : null),
    writeJson: async (p, o) => { if (p === 'impostazioni.json') written = o; }, od: { list: async () => [] } };
  let S = null;
  const sy = new StateSync({ cloud, storage: st, getSettings: () => S, applyRemote: () => { applied++; }, getRoutes: () => [], addRoutes() { }, validateRoute() { }, now: () => t });
  sy.setMeta({ settings: t - 3_600_000, joined: true });      // già collegato, l'ultima modifica era quella caricata sul cloud
  t += 60_000; S = boot(st, sy);
  await sy.settingsStep({});
  assert.equal(applied, 0); assert.ok(written && written.settings.style === 'real', 'sul cloud va il Realistico');
});
