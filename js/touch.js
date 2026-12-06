// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Telefono e tablet (v33, scelte di Elia del 6 dic 2026): tasti a schermo del gioco, striscia dei numeri da scorrere coi puntini delle pagine,
// riconoscimento di iPhone/iPad senza Bluetooth. Solo comandi e posizioni: cosa fa ogni tasto lo decide main.js (gli stessi codici della tastiera).

/** schermo piccolo: telefono in verticale (stretto) o in orizzontale (basso). Deve restare uguale alle regole in fondo a css/game.css */
export const COMPACT_MQ = '(max-width: 760px), (max-height: 500px)';

/** iPhone e iPad (anche l'iPad che si presenta come Mac): lì nessun browser ha il Bluetooth del web */
export function isIOS(nav = globalThis.navigator) {
  if (!nav) return false;
  return /iPhone|iPad|iPod/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && (nav.maxTouchPoints || 0) > 1);
}

/** tasti a schermo: ogni dito (pointerId) tiene premuto il suo tasto finché si alza o il browser lo annulla; più dita insieme (pedala + sterza).
 *  Scivolando col dito da un tasto all'altro (◀ → ▶) si cambia tasto senza alzarlo. down/up ricevono il codice del tasto (ArrowUp, Space…);
 *  un codice tenuto da due dita si rilascia solo quando si alza l'ultima. */
export function bindPad(root, { down, up }, doc = globalThis.document) {
  const held = new Map();                                     // pointerId → { code, el }
  const holding = code => [...held.values()].some(h => h.code === code);
  const press = (id, el) => { const code = el.dataset.code, was = holding(code); held.set(id, { code, el }); el.classList.add('on'); if (!was) down(code); };
  const release = id => {
    const h = held.get(id); if (!h) return; held.delete(id);
    if (![...held.values()].some(x => x.el === h.el)) h.el.classList.remove('on');
    if (!holding(h.code)) up(h.code);
  };
  const keyAt = e => { const t = e.target && e.target.closest ? e.target.closest('[data-code]') : null; return t && root.contains(t) ? t : null; };
  root.addEventListener('pointerdown', e => {
    const el = keyAt(e); if (!el) return; e.preventDefault(); release(e.pointerId); press(e.pointerId, el);
    try { el.setPointerCapture(e.pointerId); } catch { /* col mouse fuori dalla finestra: pazienza */ }      // l'alzata arriva qui anche se il dito (o il mouse) è uscito
  });
  root.addEventListener('pointermove', e => {
    const h = held.get(e.pointerId); if (!h || !doc || !doc.elementFromPoint) return;
    const under = doc.elementFromPoint(e.clientX, e.clientY), el = under && under.closest ? under.closest('[data-code]') : null;
    if (el && el !== h.el && root.contains(el)) { release(e.pointerId); press(e.pointerId, el); }      // fuori dai tasti resta premuto l'ultimo
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(t, e => release(e.pointerId));
  root.addEventListener('contextmenu', e => e.preventDefault());      // pressione lunga: niente menu del browser
  return { releaseAll() { for (const id of [...held.keys()]) release(id); }, held: () => [...held.values()].map(h => h.code) };
}

/** pagina della striscia (0, 1, 2…) dallo scorrimento: la più vicina */
export const stripPage = (scrollLeft, width, n) => Math.max(0, Math.min(n - 1, Math.round(scrollLeft / Math.max(1, width))));

/** puntini sotto la striscia da scorrere: uno per pagina visibile, acceso quello della pagina in vista. Ritorna la funzione che li ridisegna */
export function bindStrip(strip, dots) {
  const draw = () => {
    const pages = [...strip.children].filter(c => c.getClientRects().length), n = pages.length;
    const on = stripPage(strip.scrollLeft, strip.clientWidth, n);
    const html = n > 1 ? pages.map((_, i) => `<i class="${i === on ? 'on' : ''}"></i>`).join('') : '';
    if (dots.innerHTML !== html) dots.innerHTML = html;
  };
  let raf = 0; strip.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }, { passive: true });
  return draw;
}

/** sposta un elemento in un altro contenitore e lo rimette dov'era (stessa posizione fra i fratelli). Gli id restano: main.js continua ad aggiornarli */
export function mover(el) {
  const home = el.parentNode, next = el.nextSibling;
  return to => {
    if (to) { if (el.parentNode !== to) to.appendChild(el); }
    else if (el.parentNode !== home) home.insertBefore(el, next && next.parentNode === home ? next : null);
  };
}

/** telefono in verticale (v33): l'inquadratura si allarga in altezza finché è larga come su uno schermo 4:5, così la bici e la strada restano dentro.
 *  1 in orizzontale e sui monitor (non cambia niente); 0,46 (telefono dritto) → 1,74 */
export const tallK = aspect => Math.max(1, 0.8 / Math.max(0.2, aspect || 1));
export const tallFov = (fov, aspect) => { const k = tallK(aspect); return k === 1 ? fov : 2 * Math.atan(Math.tan(fov * Math.PI / 360) * k) * 180 / Math.PI; };
