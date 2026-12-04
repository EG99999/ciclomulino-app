// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Logica ERG adattiva (decisa con Elia):
//  STACCO (dal 4 dic 2026): se la potenza resta sotto releasePct (50%) del carico comandato per releaseSec (5 s), l'ERG scende a releaseW (80 W)
//    e la seduta CONTINUA (si tira il fiato senza perdere tempo). Non scatta nei primi releaseGraceSec di uno step o di una ripartenza (il carico sta salendo)
//    né quando il carico comandato è già basso (≤ releaseMinW, 120 W: riscaldamento e recuperi). Il carico dello step torna con cadenza > restoreRpm (85) per restoreSec (3 s), in rampSec (10 s).
//  Vecchia riduzione sui giri (cadenza < lowRpm per 5" → 50%): DISATTIVATA di serie (lowRpm = 0), resta disponibile passando lowRpm: 40.
export const ERG_CFG = {
  lowRpm: 0, lowSec: 5,         // 0 = nessuna soglia sui giri
  highRpm: 75, highSec: 3,
  reduced: 0.5,
  rampSec: 10,        // durata della rampa 100% <-> 50% e del ritorno dallo stacco
  stepRampSec: 8,     // rampa a ogni cambio step
  minLoadW: 50,       // carico minimo in pausa (come "rest" del coach)
  releasePct: 0.5, releaseSec: 5, releaseW: 80, releaseMinW: 120, releaseGraceSec: 10, releaseInSec: 3,
  restoreRpm: 85, restoreSec: 3,
  restoreDelaySec: 10     // dopo lo stacco la cadenza non conta per 10 s: scendendo da 300 a 80 W le gambe girano veloci da sole e l'ERG tornerebbe subito
};

export class Erg {
  constructor(cfg = {}) {
    this.cfg = { ...ERG_CFG, ...cfg };
    this.reset();
  }
  reset() {
    this.L = 1; this.Lt = 1; this.reduced = false; this.lowT = 0; this.highT = 0;
    this.released = false; this.R = 0; this.relT = 0; this.resT = 0; this.sinceRestore = 1e9; this.sinceRelease = 0;
  }
  /** ripartenza dopo una pausa: lo stacco non vale più */
  clearRelease() { this.released = false; this.R = 0; this.relT = 0; this.resT = 0; this.sinceRelease = 0; }
  /**
   * Avanza di dt secondi. `active` = seduta in corso (non in pausa, trainer connesso).
   * p (facoltativo) = { power, cmdW (carico comandato senza stacco), sinceChange (s dall'ultimo cambio step o ripartenza) } per lo stacco.
   * Restituisce eventuali eventi: 'reduce' | 'restore' | 'release' | 'unrelease'.
   */
  update(dt, cadence, active, p = null) {
    const c = this.cfg, ev = [];
    if (active) {
      this.lowT = cadence < c.lowRpm ? this.lowT + dt : 0;
      this.highT = cadence > c.highRpm ? this.highT + dt : 0;
      if (!this.reduced && this.lowT >= c.lowSec) { this.reduced = true; this.Lt = c.reduced; this.lowT = 0; this.highT = 0; ev.push('reduce'); }
      else if (this.reduced && this.highT >= c.highSec) { this.reduced = false; this.Lt = 1; this.highT = 0; this.lowT = 0; ev.push('restore'); }
      if (p) {
        this.sinceRestore += dt;
        if (!this.released) {
          const low = p.cmdW > c.releaseMinW && p.sinceChange >= c.releaseGraceSec && this.sinceRestore >= c.rampSec && p.power < c.releasePct * p.cmdW;
          this.relT = low ? this.relT + dt : 0;
          if (this.relT >= c.releaseSec) { this.released = true; this.relT = 0; this.resT = 0; this.sinceRelease = 0; ev.push('release'); }
        } else {
          this.sinceRelease += dt;
          this.resT = cadence > c.restoreRpm && this.sinceRelease >= c.restoreDelaySec ? this.resT + dt : 0;        // con la cadenza assente (NaN) non torna da solo: resta il tasto Invio
          if (this.resT >= c.restoreSec) this.unrelease(ev);
        }
      }
    } else { this.lowT = 0; this.highT = 0; this.relT = 0; this.resT = 0; }
    const rate = (1 - c.reduced) / c.rampSec * dt;
    this.L += Math.max(-rate, Math.min(rate, this.Lt - this.L));
    // R: 0 = carico dello step, 1 = stacco pieno (releaseW). Si stacca in releaseInSec, si torna in rampSec.
    this.R = this.released ? Math.min(1, this.R + dt / c.releaseInSec) : Math.max(0, this.R - dt / c.rampSec);
    return ev;
  }
  /** torna al carico dello step (cadenza alta, o tasto Invio) */
  unrelease(ev = null) {
    if (!this.released) return false;
    this.released = false; this.resT = 0; this.relT = 0; this.sinceRestore = 0;
    if (ev) ev.push('unrelease');
    return true;
  }
  /** carico da mandare al trainer: durante lo stacco scende verso releaseW (mai sopra il carico dello step) */
  cap(w) { return this.R > 0 ? w + (Math.min(w, this.cfg.releaseW) - w) * this.R : w; }
}

/** Setpoint di base con rampa lineare di `rampSec` dal valore `from` a `to`. */
export function ramp(from, to, elapsed, rampSec = ERG_CFG.stepRampSec) {
  const k = Math.max(0, Math.min(1, elapsed / rampSec));
  return from + (to - from) * k;
}
