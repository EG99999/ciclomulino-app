// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Piano del coach → piano-app.json di Open Trainer, in automatico (lo lancia l'Utilità di pianificazione, subito dopo fit-al-coach).
// Legge dal clone del coach: plan/plan.json (le sedute) e data/zones.json (FTP e zone di potenza e FC della bici),
// tiene solo le sedute `bici` dei prossimi giorni, le converte con js/coachplan.js (la stessa conversione dell'app) e scrive
// piano-app.json nella cartella dell'app. OneDrive lo sincronizza e Open Trainer lo legge da solo all'avvio.
//
// Uso:  node tools/coach-plan-sync.mjs --repo "C:\Dev\open-trainer-fit\coach-fit" --out "C:\...\Open Trainer\piano-app.json" [--days 45] [--today 2026-11-22] [--dry-run] [--no-pull]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { convertPlan, decideWrite } from '../js/coachplan.js';

const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };
const isNum = v => typeof v === 'number' && Number.isFinite(v);

/** FTP, floor delle 7 zone di potenza e delle 5 zone FC della bici, da data/zones.json del coach */
export function cyclingZones(z) {
  const pz = z && Array.isArray(z.powerZones) ? z.powerZones.find(x => x && x.sport === 'CYCLING') : null;
  const hz = z && Array.isArray(z.heartRateZones) ? z.heartRateZones.find(x => x && x.sport === 'CYCLING') : null;
  const zones = pz ? [1, 2, 3, 4, 5, 6, 7].map(i => pz['zone' + i + 'Floor']) : null;
  const hrZones = hz ? [1, 2, 3, 4, 5].map(i => hz['zone' + i + 'Floor']) : null;
  return {
    ftp: pz && isNum(pz.functionalThresholdPower) ? Math.round(pz.functionalThresholdPower) : undefined,
    zones: zones && zones.every(isNum) ? zones : undefined,
    hrZones: hrZones && hrZones.every(isNum) ? hrZones : undefined,
  };
}

/** una passata: restituisce { esito: 'scrivi'|'invariato'|'vuoto'|'non-mio'|'errore', ... } */
export function sync({ repo, out, days = 45, today, dryRun = false, pull = true, git = (r, a) => execFileSync('git', ['-C', r, ...a], { stdio: 'pipe', timeout: 120000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }) }) {
  if (pull) { try { git(repo, ['pull', '--rebase', '--autostash', '-q']); } catch (e) { /* senza rete si usa l'ultimo piano scaricato */ } }
  const coach = readJson(path.join(repo, 'plan', 'plan.json'));
  if (!coach) return { esito: 'errore', errore: 'plan/plan.json non leggibile nel clone del coach' };
  const z = cyclingZones(readJson(path.join(repo, 'data', 'zones.json')));
  const { plan, report } = convertPlan(coach, { ftp: z.ftp, zones: z.zones, hrZones: z.hrZones, hrFallback: true, days, today });
  let existing = null; try { existing = fs.readFileSync(out, 'utf8'); } catch { /* non c'è ancora */ }
  const esito = decideWrite(plan, existing);
  if (esito === 'scrivi' && !dryRun) { fs.mkdirSync(path.dirname(out), { recursive: true }); const tmp = out + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(plan, null, 1)); fs.renameSync(tmp, out); }
  return { esito, sedute: plan.sessions.length, ftp: plan.ftp, saltate: report.skipped.length, avvisi: report.warnings };
}

function cli(argv) {
  const a = {}; for (let i = 0; i < argv.length; i++) { const k = argv[i]; if (!k.startsWith('--')) continue; const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; a[k.slice(2)] = v; }
  if (!a.repo || !a.out) { console.error('Uso: node tools/coach-plan-sync.mjs --repo <clone del coach> --out <piano-app.json> [--days 45] [--dry-run] [--no-pull]'); return 2; }
  const r = sync({ repo: a.repo, out: a.out, days: a.days ? +a.days : 45, today: typeof a.today === 'string' ? a.today : undefined, dryRun: !!a['dry-run'], pull: !a['no-pull'] });
  console.log(new Date().toISOString() + ' piano: ' + JSON.stringify(r));
  return r.esito === 'errore' ? 1 : 0;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) process.exit(cli(process.argv.slice(2)));
