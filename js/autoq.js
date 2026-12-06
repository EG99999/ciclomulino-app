// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Qualità grafica «Automatica» (v33, scelta di Elia del 6 dic 2026): su telefono e tablet si parte da Media e, se il gioco rallenta,
// si scende da sola a Veloce. Mai su da sola (niente avanti e indietro); si riparte da Media alla prossima apertura dell'app.
// Si misura solo in pedalata con la pagina in vista, e non nei primi secondi (mentre il mondo si costruisce o dopo un cambio).
export const AUTO_START = 2, AUTO_MIN = 1, SLOW_FPS = 40, SLOW_SEC = 5, WARM_SEC = 8;

export const autoQ = () => ({ level: AUTO_START, warm: WARM_SEC, slow: 0 });

/** ricomincia l'attesa (entrata in pedalata, cambio di stile): i secondi lenti di prima non contano */
export function autoQWarm(st) { st.warm = WARM_SEC; st.slow = 0; }

/** un secondo di misura: fps di quel secondo; on = in pedalata e pagina in vista. Ritorna il livello (scende al massimo di uno alla volta) */
export function autoQTick(st, fps, on) {
  if (!on) { st.slow = 0; return st.level; }
  if (st.warm > 0) { st.warm--; return st.level; }
  st.slow = fps < SLOW_FPS ? st.slow + 1 : 0;
  if (st.slow >= SLOW_SEC && st.level > AUTO_MIN) { st.level--; st.slow = 0; st.warm = WARM_SEC; }
  return st.level;
}
