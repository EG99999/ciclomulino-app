// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { sync, cyclingZones } from '../tools/coach-plan-sync.mjs';

const zones = { powerZones: [{ sport: 'CYCLING', functionalThresholdPower: 289, zone1Floor: 0, zone2Floor: 162, zone3Floor: 216, zone4Floor: 261, zone5Floor: 302, zone6Floor: 348, zone7Floor: 438 }], heartRateZones: [{ sport: 'CYCLING', zone1Floor: 96, zone2Floor: 115, zone3Floor: 134, zone4Floor: 154, zone5Floor: 173 }] };
const seduta = (data, tipo, extra = {}) => ({ id: data + '-x', data, orario: '06:00', tipo, titolo: "Ciclomulino Z2 30'", durataMin: 30, struttura: { sport: 'cycling', steps: [{ kind: 'interval', end: 'time', value: 1800, target: 'power_zone', low: 2 }] }, ...extra });
const setup = plan => { const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cps-')), repo = path.join(root, 'repo'); fs.mkdirSync(path.join(repo, 'plan'), { recursive: true }); fs.mkdirSync(path.join(repo, 'data')); fs.writeFileSync(path.join(repo, 'plan', 'plan.json'), JSON.stringify(plan)); fs.writeFileSync(path.join(repo, 'data', 'zones.json'), JSON.stringify(zones)); return { root, repo, out: path.join(root, 'app', 'piano-app.json') }; };

test('cyclingZones: FTP e floor della bici, non quelli degli altri sport', () => {
  const z = cyclingZones({ ...zones, powerZones: [{ sport: 'RUNNING', functionalThresholdPower: 999 }, ...zones.powerZones] });
  assert.equal(z.ftp, 289); assert.deepEqual(z.zones, [0, 162, 216, 261, 302, 348, 438]); assert.deepEqual(z.hrZones, [96, 115, 134, 154, 173]);
  assert.deepEqual(cyclingZones(null), { ftp: undefined, zones: undefined, hrZones: undefined });
});

test('sync: scrive solo le sedute bici future, crea la cartella; seconda passata = invariato', () => {
  const { root, repo, out } = setup([seduta('2026-11-25', 'bici'), seduta('2026-11-26', 'corsa'), seduta('2026-11-10', 'bici')]);
  const r = sync({ repo, out, today: '2026-11-22', pull: false });
  assert.equal(r.esito, 'scrivi'); assert.equal(r.sedute, 1);
  const p = JSON.parse(fs.readFileSync(out, 'utf8')); assert.equal(p.source, 'coach-sync'); assert.equal(p.ftp, 289); assert.equal(p.sessions[0].date, '2026-11-25');
  assert.equal(sync({ repo, out, today: '2026-11-22', pull: false }).esito, 'invariato');
  fs.rmSync(root, { recursive: true, force: true });
});

test('sync: un piano scritto a mano dall\'utente (blocchi, senza source) non viene sovrascritto; senza sedute bici non scrive', () => {
  const { root, repo, out } = setup([seduta('2026-11-25', 'bici')]);
  fs.mkdirSync(path.dirname(out), { recursive: true }); const suo = JSON.stringify({ version: 1, sessions: [{ date: '2026-11-25', title: 'mio', blocks: [{ t: 'work', sec: 60, w: 100 }] }] }); fs.writeFileSync(out, suo);
  assert.equal(sync({ repo, out, today: '2026-11-22', pull: false }).esito, 'non-mio'); assert.equal(fs.readFileSync(out, 'utf8'), suo);
  fs.writeFileSync(path.join(repo, 'plan', 'plan.json'), JSON.stringify([seduta('2026-11-26', 'corsa')]));
  assert.equal(sync({ repo, out: path.join(root, 'altro.json'), today: '2026-11-22', pull: false }).esito, 'vuoto');
  assert.equal(sync({ repo: path.join(root, 'nonc'), out, pull: false }).esito, 'errore');
  fs.rmSync(root, { recursive: true, force: true });
});
