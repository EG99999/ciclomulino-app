// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Pannello del cambio gomma (v30): sopra la strada ferma, coi comandi da seguire in fila (tasto grande del passo, i 2 passi dopo),
// il tempo, l'avanzamento e un disegnino a pixel del passo; alla fine il risultato (tempo, errori, medaglia, record).
import { KEY_GLYPH, TYPE_NAME, WHEEL_NAME, total, medalTimes } from './flat.js';

/** col dito (v33) i tasti si chiamano come quelli a schermo: ▲ ▼ ◀ ▶ e SALTA */
const TOUCH_GLYPH = { ArrowUp: '▲', ArrowDown: '▼', ArrowLeft: '◀', ArrowRight: '▶', Space: 'SALTA' };
const glyph = k => (typeof document !== 'undefined' && document.body && document.body.classList.contains('touch') ? TOUCH_GLYPH : KEY_GLYPH)[k];
const fmtS = s => (Math.round(s * 10) / 10).toFixed(1).replace('.', ',') + ' s';
const MEDAL = { oro: ['ORO', '#ffcc33'], argento: ['ARGENTO', '#d8d8e8'], bronzo: ['BRONZO', '#d08a4a'] };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** disegnino a pixel del passo (40×28, poi ingrandito a blocchi dal CSS) */
export function drawIcon(g, ico) {
  const W = 40, H = 28, px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  g.clearRect(0, 0, W, H);
  const ring = (cx, cy, r, w, c) => { for (let a = 0; a < 64; a++) { const t = a / 64 * Math.PI * 2; for (let k = 0; k < w; k++) px(Math.round(cx + Math.cos(t) * (r - k)), Math.round(cy + Math.sin(t) * (r - k)), 1, 1, c); } };
  const wheel = (cx, cy, r) => { ring(cx, cy, r, 2, '#16161a'); ring(cx, cy, r - 2, 1, '#8a8d94'); for (let i = 0; i < 8; i++) { const t = i / 8 * Math.PI * 2; for (let k = 2; k < r - 2; k++) px(Math.round(cx + Math.cos(t) * k), Math.round(cy + Math.sin(t) * k), 1, 1, '#9a93c9'); } px(cx - 1, cy - 1, 3, 3, '#f4f1ff'); };
  switch (ico) {
    case 'axle': wheel(14, 14, 11); px(14, 13, 20, 3, '#f4f1ff'); px(32, 9, 4, 11, '#ffcc33'); break;                                   // perno con la leva
    case 'wheel': wheel(20, 14, 12); px(2, 13, 4, 2, '#ffcc33'); px(34, 13, 4, 2, '#ffcc33'); break;
    case 'lever': ring(20, 22, 18, 3, '#16161a'); px(8, 6, 4, 14, '#4bc4ff'); px(6, 4, 4, 3, '#4bc4ff'); px(26, 6, 4, 14, '#4bc4ff'); px(28, 4, 4, 3, '#4bc4ff'); break;   // leve sul bordo del copertone
    case 'tube': ring(20, 14, 11, 3, '#16161a'); px(19, 0, 3, 5, '#c8c8d0'); break;                                                      // camera d'aria con la valvola
    case 'thorn': ring(20, 26, 22, 4, '#16161a'); px(19, 2, 2, 3, '#4be37a'); px(18, 5, 4, 2, '#4be37a'); px(19, 7, 2, 2, '#ff4d6d'); break;   // spina sul copertone
    case 'tyre': ring(20, 14, 12, 4, '#16161a'); ring(20, 14, 8, 1, '#8a8d94'); break;
    case 'co2': px(6, 10, 22, 8, '#c8c8d0'); px(8, 11, 18, 2, '#f4f1ff'); px(28, 11, 6, 6, '#16161a'); px(34, 13, 4, 2, '#16161a'); px(36, 5, 2, 4, '#4bc4ff'); px(36, 19, 2, 4, '#4bc4ff'); break;   // bomboletta
    case 'tape': ring(20, 14, 9, 4, '#ffcc33'); px(20, 20, 14, 3, '#ffcc33'); break;
    case 'plug': px(6, 12, 20, 3, '#a0522d'); px(26, 6, 3, 15, '#c8c8d0'); px(29, 11, 8, 5, '#16161a'); break;                          // vermicello sull'attrezzo
    case 'cut': px(6, 12, 14, 3, '#a0522d'); px(20, 6, 3, 6, '#c8c8d0'); px(20, 15, 3, 6, '#c8c8d0'); px(23, 4, 10, 4, '#ff4d6d'); px(23, 19, 10, 4, '#ff4d6d'); break;   // forbici sul vermicello
    case 'cassette': for (let i = 0; i < 5; i++) px(8 + i * 6, 14 - (11 - i * 2), 4, (11 - i * 2) * 2, i === 4 ? '#ffcc33' : '#8a8d94'); break;   // pignoni, il piccolo evidenziato
    case 'chain': for (let i = 0; i < 6; i++) { px(3 + i * 6, 11, 5, 6, '#8a8d94'); px(4 + i * 6, 12, 3, 4, '#16161a'); } break;
    case 'crank': ring(14, 14, 8, 2, '#8a8d94'); px(14, 13, 18, 3, '#16161a'); px(30, 10, 7, 9, '#16161a'); px(31, 11, 5, 2, '#ffcc33'); break;
    default: wheel(20, 14, 12);
  }
}

/** crea il pannello dentro `el` (vuoto, nascosto); restituisce i comandi per mostrarlo e aggiornarlo */
export function flatUi(el) {
  if (!el) return null;
  el.innerHTML = '<div class="fl-h"><b>FORATURA!</b><span class="fl-w"></span><span class="fl-t"></span></div>'
    + '<div class="fl-now"><canvas width="40" height="28" aria-hidden="true"></canvas><kbd></kbd><span class="fl-x"></span></div>'
    + '<ol class="fl-next"></ol><div class="fl-bar"><i></i></div><div class="fl-res" hidden></div>';
  const q = s => el.querySelector(s), what = q('.fl-w'), tm = q('.fl-t'), now = q('.fl-now'), ico = q('canvas'), key = q('kbd'), txt = q('.fl-x'), next = q('.fl-next'), bar = q('.fl-bar i'), res = q('.fl-res');
  const g = ico.getContext('2d'); let fl = 0;
  const parts = on => { now.hidden = !on; next.hidden = !on; q('.fl-bar').hidden = !on; };
  return {
    /** fase di frenata: il pannello dice cosa è successo, senza tasti */
    stop(type, wheel) {
      el.hidden = false; el.className = 'flat'; res.hidden = true; parts(true); next.innerHTML = ''; bar.style.width = '0%';
      what.textContent = 'ruota ' + WHEEL_NAME[wheel] + ' · ' + TYPE_NAME[type]; tm.textContent = '';
      drawIcon(g, 'wheel'); key.textContent = '…'; txt.textContent = 'Accosti sul bordo e ti fermi…';
    },
    /** passo attuale e i 2 dopo */
    step(c) {
      const s = c.steps[c.i]; if (!s) return;
      drawIcon(g, s.ico); key.textContent = glyph(s.key); key.className = s.key === 'Space' ? 'wide' : ''; txt.textContent = s.txt;
      next.innerHTML = c.steps.slice(c.i + 1, c.i + 3).map(x => `<li><kbd class="${x.key === 'Space' ? 'wide' : ''}">${glyph(x.key)}</kbd> ${esc(x.txt)}</li>`).join('');
      bar.style.width = (c.i / c.steps.length * 100).toFixed(1) + '%';
    },
    /** tempo sempre aggiornato (penalità comprese) */
    tick(c) { tm.textContent = fmtS(total(c)) + (c.err ? ' (' + c.err + (c.err === 1 ? ' errore' : ' errori') + ')' : ''); },
    /** lampo verde (giusto) o rosso (sbagliato: +10 s) */
    flash(ok) { clearTimeout(fl); el.classList.remove('ok', 'err'); void el.offsetWidth; el.classList.add(ok ? 'ok' : 'err'); fl = setTimeout(() => el.classList.remove('ok', 'err'), ok ? 160 : 420); },
    /** risultato a fine cambio: r = { c, medal, best, prev } */
    result(r) {
      const c = r.c, n = c.steps.length, t = total(c), m = MEDAL[r.medal], lim = medalTimes(n).map(([k, v]) => MEDAL[k][0].toLowerCase() + ' ' + fmtS(v).replace(' s', '')).join(' · ');
      parts(false); bar.style.width = '100%'; res.hidden = false; tm.textContent = '';
      res.innerHTML = `<div class="fl-big">CAMBIO FATTO IN <b>${fmtS(t)}</b></div>`
        + `<div>${c.err ? `${c.err} ${c.err === 1 ? 'errore' : 'errori'}: +${c.err * 10} s di penalità` : 'Nessun errore'} · ${n} passi</div>`
        + `<div>${m ? `<span class="medal" style="--m:${m[1]}">${m[0]}</span>` : '<span class="medal none">NESSUNA MEDAGLIA</span>'}${r.best ? ` <span class="rec">${r.prev ? 'NUOVO RECORD! (prima ' + fmtS(r.prev) + ')' : 'PRIMO RECORD'}</span>` : ''}</div>`
        + `<div class="fl-lim">Medaglie: ${lim} s</div>`;
    },
    /** in pausa niente tasti a schermo (si vedono di nuovo alla ripresa) */
    paused(on) { el.classList.toggle('paused', on); },
    hide() { el.hidden = true; clearTimeout(fl); el.classList.remove('ok', 'err', 'paused'); }
  };
}
