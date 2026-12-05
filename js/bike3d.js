// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Forma 3D della bici (patch «personalizzazione bici», v29): telaio a tubi veri per le 4 famiglie con i dettagli dei modelli, ruote con
// copertone, cerchio, raggi e disco, gruppo (guarnitura, cambio, comandi), sella, nastro, borracce, ciclocomputer, pompa e borsa.
// Solo numeri (posizioni, normali, colori, indici): models3d.js ne fa le mesh. Si prova in Node (test/bike3d.test.js).
// Assi come il ciclista: x di lato (il lato della catena è -x, cioè a destra), y in alto, z avanti. Misure in metri (corpo in scala vera).
import { RIMS, GROUP_COLORS } from './bikes.js';

/** punti fissi: ruote (raggio R), movimento centrale (= LEG.bb del ciclista), mani sulle leve (le calcola buildBike: dipendono dall'attacco) */
export const BGEO = { R: 0.36, bb: [0.3, -0.2], ra: [0.36, -0.62], fa: [0.36, 0.4], hx: 0.205, crankX: 0.085 };
const AX = [0.951, -0.309];                 // asse dello sterzo (72°), verso l'alto e indietro
const SEAT = [0.9792, -0.2026];             // piantone (dal movimento alla sella)
const BLACK = '#1b1b1f', CARBON = '#1d1d21', TYRE = '#141416', TAN = '#b98a55', SILVER = '#c9ccd1', HOOD = '#18181b', CHAIN = '#56585e', PIN = '#a3a8ad';

const hexRGB = h => { const n = parseInt(String(h || '#000000').slice(1), 16) || 0; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const P = (x, yz) => [x, yz[0], yz[1]];                                   // punto 3D da (x, [y, z])
const yz = (a, k, d) => [a[0] + d[0] * k, a[1] + d[1] * k];             // punto nel piano della bici lungo una direzione
const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** geometria unita con i colori sui vertici: tubi a sezione ellittica (o quadrata negli stili a blocchi), solidi di rotazione attorno all'asse x */
export class BikeGeo {
  constructor(smooth, brick = false) { this.smooth = !!smooth; this.brick = !!brick; this.beam = null; this.p = []; this.n = []; this.c = []; this.i = []; }
  v(p, n, c) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); return this.p.length / 3 - 1; }
  /** tubo da A a B; ra, rb = mezze misure [di lato, nel piano]; col = '#hex' o funzione(punto) → '#hex'; o.sides, o.cap; o.round = tondo anche negli stili a blocchi (perni).
   *  Mattoncini: i tubi del telaio (colore this.beam) diventano travi quadre coi fori scuri sui fianchi, uno ogni ~2,2 volte l'altezza della trave */
  tube(A, B, ra, rb, col, o = {}) {
    const t = norm(sub(B, A)), ref = Math.abs(t[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0], L = norm(sub(ref, mul(t, dot(ref, t)))), M = cross(t, L);
    const cA = hexRGB(typeof col === 'function' ? col(A) : col), cB = hexRGB(typeof col === 'function' ? col(B) : col);
    const n = this.smooth || (this.brick && o.round) ? (o.sides || 10) : 4, sq = n === 4;
    const ring = (C, r) => { const out = []; for (let k = 0; k < n; k++) { const a = sq ? (k + 0.5) * Math.PI / 2 : k / n * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a), kx = sq ? Math.sign(ca) : ca, ky = sq ? Math.sign(sa) : sa; out.push([add(C, add(mul(L, r[0] * kx), mul(M, r[1] * ky))), norm(add(mul(L, ca / r[0]), mul(M, sa / r[1])))]); } return out; };
    const RA = ring(A, ra), RB = ring(B, rb);
    if (sq) for (let k = 0; k < 4; k++) {
      const k1 = (k + 1) % 4, a = (k + 1) * Math.PI / 2, nn = norm(add(mul(L, Math.cos(a)), mul(M, Math.sin(a))));
      const i0 = this.v(RA[k][0], nn, cA), i1 = this.v(RA[k1][0], nn, cA), i2 = this.v(RB[k1][0], nn, cB), i3 = this.v(RB[k][0], nn, cB); this.i.push(i0, i1, i2, i0, i2, i3);
    } else {
      const b = this.p.length / 3; RA.forEach(([q, nn]) => this.v(q, nn, cA)); RB.forEach(([q, nn]) => this.v(q, nn, cB));
      for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; this.i.push(b + k, b + k1, b + n + k1, b + k, b + n + k1, b + n + k); }
    }
    if (o.cap !== false) {
      const nA = mul(t, -1), a0 = this.v(A, nA, cA), ia = RA.map(([q]) => this.v(q, nA, cA)), b0 = this.v(B, t, cB), ib = RB.map(([q]) => this.v(q, t, cB));
      for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; this.i.push(a0, ia[k1], ia[k], b0, ib[k], ib[k1]); }
    }
    if (this.brick && sq && this.beam && col === this.beam && Math.abs(t[0]) < 0.5) this._holes(A, B, t, L, M, ra, rb, cA, cB);
    return this;
  }
  /** Mattoncini: fori della trave (dischi scuri appena fuori dai due fianchi ±L), al centro della trave e distanziati di 2,2 × l'altezza */
  _holes(A, B, t, L, M, ra, rb, cA, cB) {
    const len = Math.hypot(...sub(B, A)), h = (ra[1] + rb[1]) / 2, pitch = 2.2 * h, nh = Math.floor((len - h) / pitch), K = 10;
    for (let i = 0; i < nh; i++) {
      const d = (len - (nh - 1) * pitch) / 2 + i * pitch, f = d / len, rx = ra[0] + (rb[0] - ra[0]) * f, hr = 0.55 * (ra[1] + (rb[1] - ra[1]) * f);
      const dark = [0, 1, 2].map(k => (cA[k] + (cB[k] - cA[k]) * f) * 0.3);
      for (const sd of [-1, 1]) {
        const C = add(add(A, mul(t, d)), mul(L, sd * (rx + 0.0008))), nn = mul(L, sd), c0 = this.v(C, nn, dark), ring = [];
        for (let k = 0; k < K; k++) { const a = k / K * 2 * Math.PI; ring.push(this.v(add(C, add(mul(t, Math.cos(a) * hr), mul(M, Math.sin(a) * hr))), nn, dark)); }
        for (let k = 0; k < K; k++) { const a = ring[k], b = ring[(k + 1) % K]; if (sd < 0) this.i.push(c0, a, b); else this.i.push(c0, b, a); }      // in senso antiorario visto da fuori
      }
    }
  }
  /** spezzata di tubi (stessa sezione) */
  line(pts, r, col, o = {}) { for (let k = 0; k < pts.length - 1; k++) this.tube(pts[k], pts[k + 1], r, r, col, { ...o, cap: o.cap ?? true }); return this; }
  /** solido di rotazione attorno all'asse x: prof = punti [x, r] in senso antiorario (x a destra, r in alto), opzionale [x, r, nx, nr] = normale liscia;
   *  col = '#hex' o funzione(indice del lato del profilo, angolo, normale x) → '#hex'; seg = spicchi; x0 = spostamento sull'asse */
  lathe(prof, seg, col, x0 = 0) {
    const sm = prof.every(q => q.length >= 4), cf = typeof col === 'function' ? col : () => col;
    for (let i = 0; i < prof.length; i++) {
      const a = prof[i], b = prof[(i + 1) % prof.length];
      const dx = b[0] - a[0], dr = b[1] - a[1], l = Math.hypot(dx, dr) || 1, fn = [dr / l, -dx / l];   // normale piatta del lato
      const base = this.p.length / 3;
      for (let j = 0; j <= seg; j++) {
        const th = j / seg * 2 * Math.PI, cs = Math.cos(th), sn = Math.sin(th);
        for (const [q, k] of [[a, 0], [b, 1]]) {
          const nq = sm ? [q[2], q[3]] : fn, c = hexRGB(cf(i, th, sm ? nq[0] : fn[0], k));
          this.v([x0 + q[0], q[1] * cs, q[1] * sn], [nq[0], nq[1] * cs, nq[1] * sn], c);
        }
      }
      for (let j = 0; j < seg; j++) { const p0 = base + j * 2, p1 = p0 + 1, q0 = p0 + 2, q1 = p0 + 3; this.i.push(p0, p1, q1, p0, q1, q0); }
    }
    return this;
  }
  /** dati per la mesh */
  out() { return { p: this.p, n: this.n, c: this.c, i: this.i }; }
}

/** cerchio liscio di raggio rr centrato in (x, r): profilo per il copertone, con le normali */
const circleProf = (cx, cr, rr, ry, n) => { const out = []; for (let k = 0; k < n; k++) { const a = -Math.PI / 2 + k / n * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a); out.push([cx + rr * ca, cr + ry * sa, ca, sa]); } return out; };

/** una ruota (geometria centrata nel mozzo; gira attorno a x): copertone (fianco nero o marrone), cerchio con le scritte del colore dei dettagli,
 *  raggi (o lenticolare), mozzo, disco del freno (lato +x) e, dietro, pacco pignoni (lato catena, -x) */
function wheelGeo(spec, rear, smooth) {
  const g = new BikeGeo(smooth), R = BGEO.R, sh = spec.shape, rim = RIMS[spec.deep] || RIMS[3], rt = 0.016 * (sh.tyre || 1), seg = smooth ? 40 : 16;
  const tan = spec.tyre === 'marrone';
  g.lathe(circleProf(0, R - rt, rt * 0.85, rt, smooth ? 10 : 4), seg, (i, th, nx) => tan && Math.abs(nx) > 0.55 ? TAN : TYRE);
  const rOut = R - rt * 1.6, rIn = rOut - rim.h, acc = spec.accent || '#8a8d94';
  const decal = th => { const a = th % Math.PI; return a > 0.35 && a < 1.25; };            // due scritte per lato, una di fronte all'altra
  g.lathe([[-0.008, rIn], [0.008, rIn], [0.0125, rOut], [-0.0125, rOut]], seg, (i, th) => (i === 1 || i === 3) && decal(th) && rim.h > 0.03 ? acc : CARBON);
  if (rear && rim.disc) g.lathe([[-0.022, 0.03], [0.022, 0.03], [0.007, rIn + 0.002], [-0.007, rIn + 0.002]], seg, CARBON);
  else {
    const n = smooth ? (rear ? 24 : 20) : 8;
    for (let k = 0; k < n; k++) {
      const th = k / n * 2 * Math.PI, s = k % 2 ? 1 : -1, th2 = th + s * 0.18;
      g.tube([s * 0.028, 0.022 * Math.cos(th2), 0.022 * Math.sin(th2)], [s * 0.004, rIn * Math.cos(th), rIn * Math.sin(th)], [0.0018, 0.0018], [0.0018, 0.0018], '#26262b', { sides: 3, cap: false });
    }
  }
  g.lathe([[-0.05, 0.012], [0.05, 0.012], [0.035, 0.021], [-0.035, 0.021]], smooth ? 12 : 6, '#2c2c31');                // mozzo
  g.lathe([[0, 0.06], [0.002, 0.06], [0.002, 0.08], [0, 0.08]], smooth ? 28 : 10, SILVER, 0.047);                       // disco del freno
  g.lathe([[0, 0.02], [0.002, 0.02], [0.002, 0.06], [0, 0.06]], smooth ? 12 : 6, '#3a3a40', 0.047);
  if (rear) g.lathe([[-0.056, 0.024], [-0.03, 0.024], [-0.03, 0.028], [-0.056, 0.058]], smooth ? 20 : 8, '#8a8d93');      // pignoni
  return g.out();
}

/** pedivella (gruppo che gira attorno al movimento centrale): braccio, pedale e, dal lato catena, corona e ragno (SRAM: ragno tondo come il Quarq) */
function crankGeo(spec, drive, smooth) {
  const g = new BikeGeo(smooth), gc = GROUP_COLORS[spec.groupColor] || GROUP_COLORS.nero, side = drive ? -1 : 1, L = 0.17;
  g.tube([0, 0, 0], [0, L, 0], [0.008, 0.016], [0.007, 0.012], gc[1]);
  g.tube([side * 0.045, L, -0.03], [side * 0.045, L, 0.03], [0.04, 0.008], [0.04, 0.008], '#141416', { sides: 4 });
  if (drive) {
    const ring = spec.group === 'campagnolo' ? '#9a9da3' : spec.group === 'shimano' ? '#4a4c52' : '#2b2c31', seg = smooth ? 36 : 12;
    g.lathe([[0, 0.1], [0.004, 0.1], [0.004, 0.109], [0, 0.109]], seg, ring, 0.022);
    g.lathe([[0, 0.07], [0.004, 0.07], [0.004, 0.078], [0, 0.078]], seg, ring, 0.03);
    if (spec.group === 'sram') g.lathe([[0, 0.012], [0.008, 0.012], [0.008, 0.066], [0, 0.066]], seg, gc[1], 0.024);   // ragno tondo (misuratore di potenza)
    else for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; g.tube([0.026, 0, 0], [0.026, 0.1 * Math.cos(a), 0.1 * Math.sin(a)], [0.004, 0.009], [0.003, 0.006], gc[1]); }
  }
  return g.out();
}

/** la bici completa: { frame, wheels: [davanti, dietro], cranks: [sinistra, destra (catena)], bottle (borraccia dell'obliquo, a parte: si toglie
 *  quando il ciclista beve), hoods/drops = dove vanno le mani [y, z], hx = mani di lato, wheelR, crankX, fa, ra } */
export function buildBike(spec, smooth, brick = false) {
  const sh = spec.shape, g = new BikeGeo(smooth, brick), bb = BGEO.bb, ra = BGEO.ra, fa = BGEO.fa, ex = new Set(sh.extra || []);
  const fz = (spec.fade ? hexRGB(spec.frame) : null), fd = spec.fade ? hexRGB(spec.fade) : null;
  const FR = !spec.fade ? spec.frame : q => { const t = Math.max(0, Math.min(1, (0.15 - q[2]) / 0.6)), s = t * t * (3 - 2 * t), m = fz.map((v, k) => v + (fd[k] - v) * s); return '#' + m.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); };
  const tw = sh.tw, dp = sh.dp, aero = sh.fam === 'aero'; if (brick) g.beam = FR;            // Mattoncini: telaio a travi forate
  // sterzo e forcella: l'asse passa 5,5 cm dietro il mozzo davanti (avancorsa), la forcella è lunga 37 cm fino alla testa
  const axZ = fa[1] - 0.055, hbY = fa[0] + 0.37 * AX[0], HB = [hbY, axZ - (hbY - fa[0]) * 0.325];
  const HT = yz(HB, sh.ht, AX), SCy = HT[0] - 0.03 - sh.slope, SC = yz(bb, (SCy - bb[0]) / SEAT[0], SEAT), SP = yz(bb, (0.88 - bb[0]) / SEAT[0], SEAT);
  const DTa = [HB[0] + 0.012, HB[1] - 0.012];
  // tubi principali
  g.tube(P(0, yz(HB, -0.02, AX)), P(0, yz(HT, 0.004, AX)), [0.022 * tw, 0.024 * dp], [0.021 * tw, 0.022 * dp], FR);                           // tubo sterzo
  g.tube(P(0, DTa), P(0, [bb[0] + 0.012, bb[1] + 0.012]), [0.022 * tw, 0.03 * dp], [0.027 * tw, 0.024 * dp], FR);                             // obliquo
  const TTa = yz(HT, -0.028, AX), SCx = ex.has('ttExt') ? [SC[0] + 0.004, SC[1] - 0.055] : SC;
  g.tube(P(0, TTa), P(0, SCx), [0.018 * tw, 0.017 * Math.pow(dp, 0.6)], [0.016 * tw, 0.015 * Math.pow(dp, 0.6)], FR);                       // orizzontale
  if (ex.has('isoHole')) {                                   // foro nel piantone (Madone): la parte alta in due lame con l'aria in mezzo
    const S1 = yz(SC, -0.13, SEAT), pn = [-SEAT[1], SEAT[0]];
    g.tube(P(0, bb), P(0, S1), [0.019 * tw, 0.022 * dp], [0.019 * tw, 0.022 * dp], FR);
    for (const s of [-1, 1]) g.tube(P(0, yz(S1, s * 0.017, pn)), P(0, yz(SC, s * 0.014, pn)), [0.018 * tw, 0.007], [0.017 * tw, 0.007], FR);
  } else g.tube(P(0, bb), P(0, yz(SC, 0.01, SEAT)), [0.019 * tw, 0.022 * dp], [0.018 * tw, 0.02 * dp], FR);                                 // piantone
  g.tube([-0.036, bb[0], bb[1]], [0.036, bb[0], bb[1]], [0.024, 0.024], [0.024, 0.024], FR);                                                  // scatola del movimento
  const J = ex.has('ttExt') ? SCx : lerp2(bb, SC, sh.stay);
  for (const s of [-1, 1]) {
    g.tube([s * 0.03, bb[0] + 0.005, bb[1] - 0.012], [s * 0.062, ra[0], ra[1] + 0.015], [0.009, 0.016], [0.007, 0.01], FR, { sides: 8 });     // foderi bassi
    g.tube([s * 0.016, J[0], J[1]], [s * 0.06, ra[0] + 0.012, ra[1] + 0.012], [0.007, 0.011 * Math.sqrt(dp)], [0.006, 0.008], FR, { sides: 8 });   // foderi alti
    g.tube([s * 0.064, ra[0] + 0.02, ra[1] + 0.02], [s * 0.064, ra[0] - 0.012, ra[1] - 0.006], [0.005, 0.012], [0.005, 0.01], FR, { sides: 6 });   // forcellini
  }
  // forcella: testa larga, due steli fino al mozzo (aero: profilati; ondulata: Pinarello)
  const FC = yz(HB, -0.012, AX);
  g.tube([-0.045, FC[0] - 0.012, FC[1] + 0.004], [0.045, FC[0] - 0.012, FC[1] + 0.004], [0.017, 0.024 * Math.sqrt(dp)], [0.017, 0.024 * Math.sqrt(dp)], FR);
  const fr = sh.fork === 'aero' ? [0.009, 0.021] : [0.011, 0.012], mid = y => [y, axZ - (y - fa[0]) * 0.325 + 0.018 * (1 - (y - fa[0]) / (FC[0] - fa[0]))];
  for (const s of [-1, 1]) {
    const pts = sh.fork === 'wavy' ? [[FC[0] - 0.02, FC[1]], [0.62, mid(0.62)[1] + 0.014], [0.5, mid(0.5)[1] - 0.012], fa] : [[FC[0] - 0.02, FC[1]], mid(0.53), fa];
    for (let k = 0; k < pts.length - 1; k++) { const t0 = k / (pts.length - 1), t1 = (k + 1) / (pts.length - 1); g.tube(P(s * (0.03 + 0.028 * t0), pts[k]), P(s * (0.03 + 0.028 * t1), pts[k + 1]), fr, [fr[0] * (1 - 0.3 * t1), fr[1] * (1 - 0.35 * t1)], FR, { sides: 8 }); }
  }
  if (ex.has('deflector')) g.tube([-0.032, HB[0] + 0.03, HB[1] + 0.045], [0.032, HB[0] + 0.03, HB[1] + 0.045], [0.004, 0.02], [0.004, 0.02], FR);     // aletta (Oltre)
  if (ex.has('nose')) g.tube(P(0, [HB[0] + 0.02, HB[1] + 0.012]), P(0, [HB[0] - 0.035, HB[1] + 0.045]), [0.018 * tw, 0.02], [0.004, 0.005], FR);  // punta (Tarmac)
  // sella e reggisella (nero)
  g.tube(P(0, yz(SC, -0.03, SEAT)), P(0, SP), aero ? [0.011, 0.022] : [0.013, 0.013], aero ? [0.011, 0.022] : [0.013, 0.013], BLACK);
  g.tube([0, SP[0], SP[1] - 0.02], [0, 0.9, -0.28], [0.012, 0.008], [0.012, 0.008], '#2a2a2e');
  const sad = spec.saddle || '#16161a';
  g.tube([0, 0.915, -0.42], [0, 0.918, -0.3], [0.068, 0.02], [0.05, 0.02], sad).tube([0, 0.918, -0.3], [0, 0.912, -0.155], [0.05, 0.02], [0.016, 0.014], sad);
  // attacco, spessori e manubrio (mani sulle leve: il ciclista ci arriva con le braccia, models3d.reach)
  const ck = sh.cockpit, endu = sh.fam === 'endurance', spc = ck === 'int' ? 0.015 : endu ? 0.012 : 0.026;
  let ST = yz(HT, spc, AX);
  if (ex.has('shock')) { g.tube(P(0, HT), P(0, yz(HT, 0.045, AX)), [0.025, 0.027], [0.024, 0.026], '#202024'); ST = yz(HT, 0.05, AX); }        // ammortizzatore (Roubaix)
  else g.tube(P(0, HT), P(0, ST), ck === 'int' ? [0.021 * tw, 0.022 * dp] : [0.017, 0.018], ck === 'int' ? [0.02 * tw, 0.021 * dp] : [0.017, 0.018], BLACK);
  const sdir = endu ? [0.17, 0.985] : [0.06, 0.998], BC = yz(ST, 0.11, sdir), stemR = ck === 'int' ? [0.017, 0.024] : ck === 'semi' ? [0.016, 0.02] : [0.014, 0.016];
  if (ex.has('vstem')) for (const s of [-1, 1]) g.tube(P(s * 0.012, yz(ST, -0.01, sdir)), P(s * 0.036, BC), [0.008, 0.013], [0.008, 0.011], BLACK);   // attacco a V (S5)
  else g.tube(P(0, yz(ST, -0.016, sdir)), P(0, BC), stemR, [stemR[0] * 0.9, stemR[1] * 0.85], BLACK);
  const hx = BGEO.hx, tape = spec.tape || '#16161a', topR = ck === 'int' ? [0.008, 0.022] : [0.0125, 0.0125], topC = ck === 'int' ? BLACK : tape;
  g.tube([-0.035, BC[0], BC[1]], [0.035, BC[0], BC[1]], [0.016, 0.016], [0.016, 0.016], BLACK);
  for (const s of [-1, 1]) {
    g.tube([s * 0.03, BC[0], BC[1]], [s * hx, BC[0], BC[1]], topR, topR, topC, { cap: false });
    const y = BC[0], z = BC[1];
    g.line([[s * hx, y, z], [s * (hx + 0.003), y + 0.008, z + 0.05], [s * (hx + 0.004), y + 0.006, z + 0.085], [s * (hx + 0.005), y - 0.035, z + 0.112], [s * (hx + 0.007), y - 0.09, z + 0.098],
      [s * (hx + 0.008), y - 0.12, z + 0.05], [s * (hx + 0.008), y - 0.124, z - 0.03]], [0.0125, 0.0125], tape, { sides: 8 });
    g.tube([s * (hx + 0.008), y - 0.124, z - 0.03], [s * (hx + 0.008), y - 0.124, z - 0.036], [0.013, 0.013], [0.013, 0.013], '#111113');   // tappo
    // comandi: corpo della leva con la gomma (SRAM più alto davanti) e leva del freno/cambio del colore del gruppo
    const horn = spec.group === 'sram' ? 0.034 : spec.group === 'shimano' ? 0.028 : 0.024, gc = GROUP_COLORS[spec.groupColor] || GROUP_COLORS.nero;
    g.tube([s * (hx + 0.004), y + 0.012, z + 0.062], [s * (hx + 0.004), y + horn, z + 0.128], [0.016, 0.02], [0.014, 0.016], HOOD, { sides: 8 });
    g.line([[s * (hx + 0.005), y + horn - 0.01, z + 0.13], [s * (hx + 0.008), y - 0.06, z + 0.124], [s * (hx + 0.009), y - 0.095, z + 0.105]], [0.006, 0.011], spec.group === 'sram' && spec.groupColor === 'nero' ? '#2b2c31' : gc[1], { sides: 6 });
  }
  if (spec.computer !== false) {                              // ciclocomputer davanti all'attacco (supporto sporgente)
    g.tube([0, BC[0] + 0.004, BC[1] + 0.012], [0, BC[0] + 0.01, BC[1] + 0.06], [0.006, 0.006], [0.006, 0.006], BLACK);
    g.tube([0, BC[0] + 0.022, BC[1] + 0.035], [0, BC[0] + 0.03, BC[1] + 0.115], [0.027, 0.01], [0.027, 0.01], '#17171a');
    g.tube([0, BC[0] + 0.0315, BC[1] + 0.042], [0, BC[0] + 0.0385, BC[1] + 0.108], [0.022, 0.0015], [0.022, 0.0015], '#5d6c64', { cap: false });
  }
  // trasmissione e freni (lato catena -x): catena, cambio, deragliatore, pinze dei freni a disco (lato +x)
  const gcol = (GROUP_COLORS[spec.groupColor] || GROUP_COLORS.nero)[1];
  g.tube([-0.058, bb[0] + 0.106, bb[1]], [-0.058, ra[0] + 0.05, ra[1]], [0.003, 0.004], [0.003, 0.004], CHAIN, { sides: 4 });
  g.tube([-0.058, bb[0] - 0.106, bb[1]], [-0.062, ra[0] - 0.105, ra[1] + 0.03], [0.003, 0.004], [0.003, 0.004], CHAIN, { sides: 4 });
  g.tube([-0.07, ra[0] + 0.004, ra[1] - 0.008], [-0.074, ra[0] - 0.035, ra[1] + 0.018], [0.012, 0.017], [0.011, 0.015], gcol, { sides: 6 });          // corpo del cambio
  g.tube([-0.068, ra[0] - 0.03, ra[1] + 0.012], [-0.07, ra[0] - 0.115, ra[1] + 0.034], [0.006, 0.019], [0.006, 0.016], gcol, { sides: 6 });          // gabbia
  if (spec.group === 'sram') g.tube([-0.072, ra[0] + 0.006, ra[1] - 0.012], [-0.072, ra[0] + 0.022, ra[1] - 0.012], [0.01, 0.012], [0.01, 0.012], '#0f0f11', { sides: 4 });   // batteria AXS
  const FD = yz(bb, 0.135, SEAT);
  g.tube([-0.036, FD[0], FD[1] + 0.02], [-0.036, FD[0] + 0.012, FD[1] + 0.07], [0.006, 0.012], [0.006, 0.01], gcol, { sides: 6 });
  g.tube([0.062, fa[0] + 0.075, fa[1] - 0.05], [0.062, fa[0] + 0.03, fa[1] - 0.08], [0.012, 0.017], [0.012, 0.017], gcol, { sides: 6 });            // pinza davanti
  g.tube([0.062, ra[0] + 0.045, ra[1] + 0.07], [0.062, ra[0] + 0.012, ra[1] + 0.095], [0.012, 0.017], [0.012, 0.017], gcol, { sides: 6 });          // pinza dietro
  // borracce (con le gabbie): piantone sempre se ce ne sono 2; l'obliquo a parte (si toglie quando il ciclista beve)
  const dt = norm([0, DTa[0] - bb[0], DTa[1] - bb[1]]), dv = [dt[1], dt[2]], dPerp = [dv[1], -dv[0]], bot = spec.bottles || 0, bc = spec.bottleColor || '#f2f2f4';
  const bottleAt = (gg, c, dir, len) => { const A = P(0, yz(c, -len / 2, dir)), B = P(0, yz(c, len / 2, dir)); gg.tube(A, B, [0.032, 0.032], [0.032, 0.032], bc, { sides: 10 }); gg.tube(B, P(0, yz(c, len / 2 + 0.02, dir)), [0.02, 0.02], [0.016, 0.016], '#2a2a2e', { sides: 8 }); gg.tube(P(0, yz(c, -0.03, dir)), P(0, yz(c, -0.018, dir)), [0.0335, 0.0335], [0.0335, 0.0335], '#121214', { sides: 10, cap: false }); };
  const dlen = Math.hypot(DTa[0] - bb[0], DTa[1] - bb[1]), dtC = yz(yz(bb, dlen * 0.56, dv), 0.03 * dp + 0.038, dPerp);
  let bottle = null;
  if (bot >= 1) { const bg = new BikeGeo(smooth); bottleAt(bg, dtC, dv, 0.18); bottle = bg.out(); }
  if (bot >= 2) bottleAt(g, yz(yz(bb, 0.27, SEAT), 0.022 * dp + 0.036, [-SEAT[1], SEAT[0]]), SEAT, 0.18);
  // pompa sotto l'orizzontale e borsetta sottosella (La mia bici)
  if (spec.pump) {
    const td = norm([0, SCx[0] - TTa[0], SCx[1] - TTa[1]]), tv = [td[1], td[2]], d0 = [tv[1], -tv[0]], down = d0[0] < 0 ? d0 : [-d0[0], -d0[1]];
    const c = yz(lerp2(TTa, SCx, 0.5), 0.017 * Math.pow(dp, 0.6) + 0.015, down);
    g.tube(P(0, yz(c, -0.12, tv)), P(0, yz(c, 0.12, tv)), [0.012, 0.012], [0.012, 0.012], '#151518', { sides: 8 });
    for (const k of [-0.06, 0.06]) g.tube(P(0, yz(c, k - 0.01, tv)), P(0, yz(c, k + 0.01, tv)), [0.02, 0.03], [0.02, 0.03], '#0e0e10', { sides: 6, cap: false });
  }
  if (spec.bag) g.tube([0, 0.872, -0.34], [0, 0.868, -0.455], [0.04, 0.03], [0.034, 0.026], '#1d1d21');
  if (brick) for (const [q, w] of [[bb, 0.048], [yz(HT, -0.012, AX), 0.022 * tw + 0.014], [yz(HB, 0.006, AX), 0.022 * tw + 0.014], [SC, 0.019 * tw + 0.014]])      // Mattoncini: perni grigi nei giunti
    g.tube([-w, q[0], q[1]], [w, q[0], q[1]], [0.011, 0.011], [0.011, 0.011], PIN, { round: true, sides: 10 });
  const hoods = [BC[0] + 0.035, BC[1] + 0.095], drops = [BC[0] - 0.1, BC[1] + 0.07];
  return { frame: g.out(), bottle, wheels: [wheelGeo(spec, false, smooth || brick), wheelGeo(spec, true, smooth || brick)], cranks: [crankGeo(spec, false, smooth), crankGeo(spec, true, smooth)],
    hoods, drops, hx: hx + 0.004, wheelR: BGEO.R, crankX: BGEO.crankX, fa, ra, saddleTop: 0.938 };
}
