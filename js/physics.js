// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Velocità virtuale da fisica (CLAUDE.md): massa 92 kg, CdA 0.32, Crr 0.004, rho 1.2, rendimento 0.97.
export const PHYS = { mass: 92, cda: 0.32, crr: 0.004, rho: 1.2, eta: 0.97, g: 9.81 };

/** bici della patch v29: fattore sul CdA e kg in più rispetto alla Propel di Elia (bikes.js perfOf); v30: fattore sul Crr dalle gomme (tubeless = 1).
    BIKE0 = la sua bici coi suoi tubeless = velocità di prima */
export const BIKE0 = Object.freeze({ cda: 1, dm: 0, crr: 1 });
let BIKE = BIKE0;
/** bici del ciclista (main.js, quando cambia nelle impostazioni): vale per la seduta, il piano e la strada del workout, NON per gli altri ciclisti né per il simulatore */
export function setBikePerf(p) {
  const crr = p && p.crr != null ? p.crr : 1;
  BIKE = p && Number.isFinite(p.cda) && p.cda > 0.5 && p.cda < 1.5 && Number.isFinite(p.dm) && Math.abs(p.dm) < 10 && Number.isFinite(crr) && crr > 0.7 && crr < 1.5 ? { cda: p.cda, dm: p.dm, crr } : BIKE0; return BIKE;
}
export const bikePerf = () => BIKE;
/** Velocità in m/s per una potenza (W) e pendenza (%). Bisezione sulla potenza richiesta. cdaK: aria (1 = da soli; 0,7 = in scia stretta a un ciclista, −30% come Zwift).
 *  bk: bici (aria × bk.cda, massa + bk.dm, rotolamento × bk.crr); di serie quella di base: con cda 1, dm 0 e crr 1 i conti sono identici a prima (×1 e +0 sono esatti) */
export function speedFor(power, gradePct = 0, cdaK = 1, bk = BIKE0) {
  if (!(power > 1)) return 0;
  const { rho, eta, g } = PHYS, mass = PHYS.mass + bk.dm, cda = PHYS.cda * cdaK * bk.cda, crr = PHYS.crr * (bk.crr != null ? bk.crr : 1);
  const slope = gradePct / 100;
  const need = v => (0.5 * rho * cda * v * v + mass * g * (crr * Math.cos(Math.atan(slope)) + Math.sin(Math.atan(slope)))) * v;
  const p = power * eta;
  let lo = 0, hi = 30;
  // in discesa ripida la potenza richiesta può essere negativa: v cresce fino al limite
  if (need(hi) < p) return hi;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (need(mid) < p) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
/** velocità del ciclista con la sua bici (setBikePerf) */
export const riderSpeed = (power, gradePct = 0, cdaK = 1) => speedFor(power, gradePct, cdaK, BIKE);
