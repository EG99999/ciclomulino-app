// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Modelli 3D a blocchi (scatole colorate) e sprite pixel-art per i 4 stili. Richiede THREE (js/vendor/three.min.js).
import { hsh, casaDims, CHURCH } from './layout3d.js';
import { buildBike } from './bike3d.js';
import { resolveBike } from './bikes.js';

/* ---------- geometria unita: tante scatole in una sola mesh ---------- */
export class Merger {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  quad(a, b, c2, d, nrm, col) { const o = this.p.length / 3; for (const v of [a, b, c2, d]) { this.p.push(v[0], v[1], v[2]); this.n.push(nrm[0], nrm[1], nrm[2]); this.c.push(col.r, col.g, col.b); } this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  tri(a, b, c2, col) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c2[0] - a[0], c2[1] - a[1], c2[2] - a[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l); const o = this.p.length / 3; for (const q of [a, b, c2]) { this.p.push(q[0], q[1], q[2]); this.n.push(n[0], n[1], n[2]); this.c.push(col.r, col.g, col.b); } this.i.push(o, o + 1, o + 2); }
  box(w, h, d, color, x, y, z, ry = 0) {
    const col = new THREE.Color(BRICK ? brickHex(color) : color), cs = Math.cos(ry), sn = Math.sin(ry), hw = w / 2, hd = d / 2;
    const T = (lx, ly, lz) => [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs], N = (nx, nz) => [nx * cs + nz * sn, 0, -nx * sn + nz * cs];
    const sh = k => new THREE.Color(col.r * k, col.g * k, col.b * k);
    this.quad(T(hw, 0, -hd), T(hw, h, -hd), T(hw, h, hd), T(hw, 0, hd), N(1, 0), sh(0.9));
    this.quad(T(-hw, 0, hd), T(-hw, h, hd), T(-hw, h, -hd), T(-hw, 0, -hd), N(-1, 0), sh(0.8));
    this.quad(T(-hw, h, -hd), T(-hw, h, hd), T(hw, h, hd), T(hw, h, -hd), [0, 1, 0], sh(1.08));
    this.quad(T(hw, 0, hd), T(hw, h, hd), T(-hw, h, hd), T(-hw, 0, hd), N(0, 1), sh(0.95));
    this.quad(T(-hw, 0, -hd), T(-hw, h, -hd), T(hw, h, -hd), T(hw, 0, -hd), N(0, -1), sh(0.85));
    if (BRICK && this.studs) {        // Mattoncini: bottoncini in cima (li disegna world3d, solo vicino al ciclista); quelli che il blocco copre spariscono
      this._cover(x, y, z, hw, h, hd, cs, sn);
      if (w >= 0.45 && d >= 0.45) {
        const nx = Math.max(1, Math.round(w / STUD_P)), nz = Math.max(1, Math.round(d / STUD_P)), s = Math.min(w / nx, d / nz), c = sh(1.08);
        for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const q = T((i + 0.5) * w / nx - hw, h, (k + 0.5) * d / nz - hd); this._stud(q[0], q[1], q[2], c, s); }
      }
    }
  }
  /** Mattoncini: un bottoncino [x, y, z, r, g, b, passo] in this.studs, indicizzato per riquadri di 2 m (per _cover) */
  _stud(x, y, z, c, s) {
    const i = this.studs.length, key = Math.floor(x / 2) + ',' + Math.floor(z / 2), H = this._sh || (this._sh = new Map()); let a = H.get(key); if (!a) H.set(key, a = []);
    a.push(i); this.studs.push(x, y, z, c.r, c.g, c.b, s);
  }
  /** Mattoncini: i bottoncini dentro il blocco (centro della base x, y, z; mezze misure hw, hd; altezza h; girato di cs, sn) non si vedono: passo 0 = da saltare */
  _cover(x, y, z, hw, h, hd, cs, sn) {
    const H = this._sh; if (!H || !H.size) return;
    const ex = Math.abs(hw * cs) + Math.abs(hd * sn), ez = Math.abs(hw * sn) + Math.abs(hd * cs), S = this.studs;
    for (let gx = Math.floor((x - ex) / 2); gx <= Math.floor((x + ex) / 2); gx++) for (let gz = Math.floor((z - ez) / 2); gz <= Math.floor((z + ez) / 2); gz++) {
      const a = H.get(gx + ',' + gz); if (!a) continue;
      for (const i of a) {
        if (!S[i + 6]) continue; const sy = S[i + 1]; if (sy < y - 0.03 || sy > y + h - 0.01) continue;
        const dx = S[i] - x, dz = S[i + 2] - z, lx = dx * cs - dz * sn, lz = dx * sn + dz * cs; if (Math.abs(lx) < hw - 0.01 && Math.abs(lz) < hd - 0.01) S[i + 6] = 0;
      }
    }
  }
  pyramid(w, h, d, color, x, y, z, ry = 0) {
    if (BRICK) { const n = h > 20 ? Math.min(14, Math.max(6, Math.round(h / 12))) : 4; for (let k = 0; k < n; k++) this.box(w * (n - k) / n, h / n, d * (n - k) / n, color, x, y + k * h / n, z, ry); return; }      // Mattoncini: a gradoni
    const col = new THREE.Color(color), cs = Math.cos(ry), sn = Math.sin(ry), hw = w / 2, hd = d / 2;
    const T = (lx, ly, lz) => [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs];
    const a = T(-hw, 0, -hd), b = T(hw, 0, -hd), c2 = T(hw, 0, hd), e = T(-hw, 0, hd), t = T(0, h, 0), sh = k => new THREE.Color(col.r * k, col.g * k, col.b * k);
    this.tri(a, t, b, sh(.85)); this.tri(b, t, c2, sh(.95)); this.tri(c2, t, e, sh(1.05)); this.tri(e, t, a, sh(.78));
  }
  /** forma morbida (stile Realistico) da un modello di TPL: scalata (sx, sy, sz), ruotata di ry come box; o.jit = bozzi casuali (chiome), o.seed, o.ao = più scura in basso */
  geo(name, sx, sy, sz, color, x, y, z, ry = 0, o = {}) {
    const t = tpl(name), col = new THREE.Color(BRICK ? brickHex(color) : color), cs = Math.cos(ry), sn = Math.sin(ry), jit = o.jit || 0, seed = o.seed || 0, ao = o.ao || 0, base = this.p.length / 3;
    for (let i = 0; i < t.p.length; i += 3) {
      const v = t.v[i / 3], f = jit ? 1 + (hsh(seed * 131 + v) - 0.5) * 2 * jit : 1, lx = t.p[i] * sx * f, ly = t.p[i + 1] * sy * f, lz = t.p[i + 2] * sz * f;
      let nx = t.n[i] / sx, ny = t.n[i + 1] / sy, nz = t.n[i + 2] / sz; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const k = 1 - ao * (1 - t.h[i / 3]);
      this.p.push(x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs); this.n.push(nx * cs + nz * sn, ny, -nx * sn + nz * cs); this.c.push(col.r * k, col.g * k, col.b * k);
    }
    for (let i = 0; i < t.p.length / 3; i++) this.i.push(base + i);
  }
  /** tetto a due falde (coppi): pianta w (di lato) × d (lungo il colmo, asse z locale), colmo alto h; i due timpani del colore del muro */
  roof(w, h, d, color, wall, x, y, z, ry = 0) {
    if (BRICK) { const n = 4; for (let k = 0; k < n; k++) this.box(w * (n - k) / n, h / n, d, color, x, y + k * h / n, z, ry); return; }      // Mattoncini: tetto a gradini
    const cs = Math.cos(ry), sn = Math.sin(ry), hw = w / 2, hd = d / 2, T = (lx, ly, lz) => [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs];
    const a = T(-hw, 0, -hd), b = T(hw, 0, -hd), c2 = T(hw, 0, hd), e = T(-hw, 0, hd), r0 = T(0, h, -hd), r1 = T(0, h, hd), R = new THREE.Color(color), W = new THREE.Color(wall);
    this.tri(a, e, r1, R); this.tri(a, r1, r0, R); this.tri(b, r0, r1, R); this.tri(b, r1, c2, R);
    const wi = T(-hw + 0.35, 0, -hd + 0.35), wb = T(hw - 0.35, 0, -hd + 0.35), wr = T(0, h - 0.3, -hd + 0.35), wi2 = T(-hw + 0.35, 0, hd - 0.35), wb2 = T(hw - 0.35, 0, hd - 0.35), wr2 = T(0, h - 0.3, hd - 0.35);
    this.tri(wi, wr, wb, W); this.tri(wb2, wr2, wi2, W);
  }
  /** striscia di terreno/strada: per ogni riga una lista di punti [x,y,z] e un colore per punto */
  strip(rows, colors) {
    const o = this.p.length / 3, w = rows[0].length;
    rows.forEach((row, i) => row.forEach((q, j) => { this.p.push(q[0], q[1], q[2]); this.n.push(0, 1, 0); const c = colors[i][j]; this.c.push(c.r, c.g, c.b); }));
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < w - 1; j++) { const a = o + i * w + j, b = a + 1, c2 = a + w, d = c2 + 1; this.i.push(a, c2, b, b, c2, d); }
  }
  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    if (this.recompute) g.computeVertexNormals();
    return new THREE.Mesh(g, material);
  }
}

/* ---------- modelli delle forme morbide: triangoli sciolti {p, n, v = indice del vertice (per i bozzi), h = altezza 0..1 (per l'ombra in basso)} ----------
   Calcolati a mano (niente geometrie di Three.js): così il mondo si costruisce anche nei test in Node. */
const TPL = {};
function tpl(name) {
  if (TPL[name]) return TPL[name];
  const p = [], n = [], v = [], h = [], put = (q, nq, id, hh) => { p.push(...q); n.push(...nq); v.push(id); h.push(hh); };
  if (name === 'sph') {                                   // sfera bassa (raggio 1, centro nell'origine): 6 anelli × 10 spicchi
    const NL = 6, NM = 10, P = (i, j) => { const t = i / NL * Math.PI, f = j / NM * 2 * Math.PI; return [Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)]; }, id = (i, j) => i === 0 ? 0 : i === NL ? 1 : 2 + i * NM + (j % NM);
    for (let i = 0; i < NL; i++) for (let j = 0; j < NM; j++) {
      const A = [i, j], B = [i + 1, j], C = [i + 1, j + 1], D = [i, j + 1], q = ([a, b]) => { const x = P(a, b); put(x, x, id(a, b), (x[1] + 1) / 2); };
      if (i > 0) { q(A); q(D); q(C); } if (i < NL - 1) { q(A); q(C); q(B); }
    }
  } else if (name === 'cyl' || name === 'cone' || name === 'cylx') {   // cilindro / cono (raggio 1, da y = 0 a 1), 10 lati; cylx: cilindro coricato lungo x, centrato
    const NS = 10, cone = name === 'cone', k = cone ? Math.SQRT1_2 : 1;
    for (let j = 0; j < NS; j++) {
      const j1 = (j + 1) % NS, a0 = j / NS * 2 * Math.PI, a1 = (j + 1) / NS * 2 * Math.PI, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const b0 = [c0, 0, s0], b1 = [c1, 0, s1], n0 = [c0 * k, cone ? k : 0, s0 * k], n1 = [c1 * k, cone ? k : 0, s1 * k];
      if (cone) { put(b0, n0, 2 + j, 0); put([0, 1, 0], [(c0 + c1) / 2 * k, k, (s0 + s1) / 2 * k], 1, 1); put(b1, n1, 2 + j1, 0); continue; }   // il cono si chiude in punta
      const t0 = [c0, 1, s0], t1 = [c1, 1, s1];
      put(b0, n0, 2 + j, 0); put(t1, n1, 20 + j1, 1); put(b1, n1, 2 + j1, 0);
      put(b0, n0, 2 + j, 0); put(t0, n0, 20 + j, 1); put(t1, n1, 20 + j1, 1);
      put([0, 1, 0], [0, 1, 0], 1, 1); put(t1, [0, 1, 0], 20 + j1, 1); put(t0, [0, 1, 0], 20 + j, 1);              // tappo in cima
      if (name === 'cylx') { put([0, 0, 0], [0, -1, 0], 0, 0); put(b0, [0, -1, 0], 2 + j, 0); put(b1, [0, -1, 0], 2 + j1, 0); }   // la balla coricata si vede da tutti e due i lati
    }
    if (name === 'cylx') for (let i = 0; i < p.length; i += 3) { const [x, y, z] = [p[i], p[i + 1], p[i + 2]], [nx, ny, nz] = [n[i], n[i + 1], n[i + 2]]; p[i] = y - 0.5; p[i + 1] = x; p[i + 2] = z; n[i] = ny; n[i + 1] = nx; n[i + 2] = nz; h[i / 3] = (x + 1) / 2; }
  }
  return (TPL[name] = { p, n, v, h });
}

/* ---------- elementi di scenario a blocchi ---------- */
export const DECOR = {
  tree: (m, x, y, z) => { m.box(0.7, 2.4, 0.7, 0x6b4a2b, x, y, z); m.box(3.6, 2.6, 3.6, 0x2e8b2e, x, y + 2.2, z); m.box(2.4, 1.8, 2.4, 0x3aa43a, x, y + 4.5, z); },
  cyp: (m, x, y, z) => { m.box(0.6, 1, 0.6, 0x5a4a2a, x, y, z); m.box(1.6, 5.5, 1.6, 0x3d5a2a, x, y + 0.8, z); m.box(0.9, 1.6, 0.9, 0x4d6e34, x, y + 6, z); },
  pine: (m, x, y, z) => { m.box(0.6, 1.2, 0.6, 0x4a3320, x, y, z); m.box(3.6, 1.6, 3.6, 0x1f4d36, x, y + 1.1, z); m.box(2.6, 1.6, 2.6, 0x26603f, x, y + 2.5, z); m.box(1.5, 1.6, 1.5, 0x1f4d36, x, y + 3.9, z); m.box(0.5, 0.5, 0.5, 0xf4f8ff, x, y + 5.3, z); },
  rock: (m, x, y, z) => { m.box(3.2, 1.6, 2.6, 0x7a7a88, x, y, z, 0.4); m.box(2, 1.4, 1.6, 0x8c8c9a, x, y + 1.2, z, 0.2); },
  bush: (m, x, y, z) => { m.box(2.2, 1.2, 2.2, 0x2f7a30, x, y, z); m.box(1.4, 0.9, 1.4, 0x3e9a3c, x, y + 1, z); },
  hay: (m, x, y, z) => { m.box(2.4, 1.6, 2.4, 0xd8b84a, x, y, z); m.box(2.5, 0.2, 2.5, 0xa8882a, x, y + 0.7, z); },
  flower: (m, x, y, z, yaw, k) => { for (let i = 0; i < 5; i++) { m.box(0.1, 0.5 + hsh(k + i) * 0.4, 0.1, 0x2f7a30, x + (i - 2) * 0.55, y, z + hsh(k + i * 3) - 0.5); m.box(0.4, 0.3, 0.4, [0xff5a5f, 0xffd24a, 0xf4f1ff, 0xc06aff, 0xff9ad0][(k + i) % 5], x + (i - 2) * 0.55 - 0.15, y + 0.6 + hsh(k + i) * 0.4, z + hsh(k + i * 3) - 0.5 - 0.15); } },
  fence: (m, x, y, z, yaw) => { for (let i = 0; i < 5; i++) m.box(0.2, 1.1, 0.2, 0x8a6a42, x + (i - 2) * 1.4 * Math.cos(yaw), y, z - (i - 2) * 1.4 * Math.sin(yaw), yaw); m.box(6, 0.12, 0.12, 0xa8884e, x, y + 0.9, z, yaw); m.box(6, 0.12, 0.12, 0xa8884e, x, y + 0.45, z, yaw); },
  vine: (m, x, y, z, yaw) => { for (let i = 0; i < 4; i++) m.box(0.8, 1.2, 6, i % 2 ? 0x4f7a2a : 0x5d8a32, x + (i - 1.5) * 1.8 * Math.cos(yaw), y, z - (i - 1.5) * 1.8 * Math.sin(yaw), yaw); },
  // animali: il corpo è lungo nella direzione in cui guardano (asse z locale, dove stanno testa e zampe); prima era ruotato di 90°
  cow: (m, x, y, z, yaw, k) => { const a = yaw + k; const cs = Math.cos(a), sn = Math.sin(a); m.box(1.1, 1.3, 2.6, 0xf4f1ff, x, y + 0.5, z, a); m.box(0.9, 0.9, 0.9, 0x2a2a3a, x + sn * 1.4, y + 1.1, z + cs * 1.4); m.box(1.12, 0.7, 1.0, 0x2a2a3a, x - sn * 0.3, y + 0.8, z - cs * 0.3, a); for (const [u, v] of [[-.9, -.3], [-.9, .3], [.9, -.3], [.9, .3]]) m.box(0.22, 0.6, 0.22, 0xf4f1ff, x + sn * u + cs * v, y, z + cs * u - sn * v); },
  sheep: (m, x, y, z, yaw, k) => { const a = yaw + k * 0.7, sn = Math.sin(a), cs = Math.cos(a); m.box(1.0, 0.9, 1.5, 0xf0ece0, x, y + 0.4, z, a); m.box(0.5, 0.5, 0.5, 0x3a3a44, x + sn * 0.9, y + 0.7, z + cs * 0.9); for (const [u, v] of [[-.5, -.3], [-.5, .3], [.5, -.3], [.5, .3]]) m.box(0.14, 0.4, 0.14, 0x3a3a44, x + sn * u + cs * v, y, z + cs * u - sn * v); },
  goat: (m, x, y, z, yaw, k) => { const a = yaw + k, sn = Math.sin(a), cs = Math.cos(a); m.box(0.6, 0.7, 1.3, 0xd8d0c0, x, y + 0.45, z, a); m.box(0.4, 0.6, 0.4, 0xd8d0c0, x + sn * 0.8, y + 0.85, z + cs * 0.8); m.box(0.08, 0.3, 0.08, 0x6b4a2b, x + sn * 0.8, y + 1.4, z + cs * 0.8); for (const [u, v] of [[-.4, -.2], [-.4, .2], [.4, -.2], [.4, .2]]) m.box(0.1, 0.5, 0.1, 0xd8d0c0, x + sn * u + cs * v, y, z + cs * u - sn * v); },
  house: (m, x, y, z, yaw) => { m.box(6, 3.4, 5, 0xe8d8b8, x, y, z, yaw); m.pyramid(7.4, 2.4, 6.4, 0xb8553a, x, y + 3.4, z, yaw); m.box(1.1, 2, 0.2, 0x6b4a2b, x, y, z - 2.55, yaw); m.box(1.0, 1.0, 0.2, 0x7ab0d8, x + 1.8, y + 1.2, z - 2.55, yaw); },
  // lampione: il braccio e la luce sporgono verso la strada (side = +1 a destra della strada, −1 a sinistra)
  lamp: (m, x, y, z, yaw = 0, k = 0, side = 1) => { const s = -side, cs = Math.cos(yaw), sn = Math.sin(yaw); m.box(0.2, 5, 0.2, 0x555555, x, y, z); m.box(1.2, 0.2, 0.2, 0x555555, x - s * 0.5 * cs, y + 5, z + s * 0.5 * sn, yaw); m.box(0.5, 0.3, 0.5, 0xffe9a0, x - s * 1.0 * cs, y + 4.85, z + s * 1.0 * sn, yaw); },
  casa: (...a) => casa(...a), chiesa: (...a) => chiesa(...a)
};
/* ---------- paese lombardo (strato 3, scelte di Elia), uguale in tutti gli stili 3D: case in fila con intonaco caldo, persiane, coppi;
   ogni tanto un palazzo di 4-6 piani col portico; la chiesa col sagrato e il campanile di mattoni. Misure in layout3d (casaDims, CHURCH):
   la pianta che controlla townDecor è la stessa che si disegna. a = lungo la strada, b = verso i campi (la facciata è a b = −profondità/2). */
const WALLS = [0xe6c98e, 0xdcae7f, 0xe8d9bd, 0xd8a18c, 0xc9876a, 0xe9e2d2, 0xd9b96a, 0xcdbfa0], ROOFS = [0xb5583c, 0xa94f36, 0xbf6646, 0x9c4a34];
const shade = (c, k) => { const C = new THREE.Color(c); return new THREE.Color(C.r * k, C.g * k, C.b * k); };
const frame = (x, y, z, yaw, side) => { const [fx, fz] = fwd(yaw), [rx, rz] = right(yaw), ox = rx * side, oz = rz * side; return (a, b) => [x + fx * a + ox * b, z + fz * a + oz * b]; };
function casa(m, x, y, z, yaw, k, side = 1) {
  const { w, dp, fl, pal, h } = casaDims(k), P = frame(x, y, z, yaw, side), F = -dp / 2, bx = (W_, H, D_, col, a, b, yy) => { const [px, pz] = P(a, b); m.box(W_, H, D_, col, px, y + yy, pz, yaw); };
  const wall = WALLS[Math.floor(hsh(k + 1) * WALLS.length)], roofC = ROOFS[Math.floor(hsh(k + 2) * ROOFS.length)], shut = hsh(k + 5) < 0.6 ? 0x4d7a4a : 0x7a5236, glass = 0x2c3136, band = shade(wall, 1.08);
  const n = Math.max(2, Math.floor(w / 2.7)), A = i => (i - (n - 1) / 2) * (w / n), G0 = pal ? 3.4 : 0;
  if (pal) {                                                                                   // palazzo: portico a pilastri, botteghe in fondo
    bx(dp, h - G0, w, wall, 0, 0, G0); bx(dp - 2.6, G0 + 1.2, w - 0.2, shade(wall, 0.82), 0, 1.3, -1.2);
    for (let i = 0; i <= n; i++) bx(0.55, G0 + 1.2, 0.55, shade(wall, 0.95), -w / 2 + 0.3 + i * (w - 0.6) / n, F + 0.3, -1.2);
    for (let i = 0; i < n; i++) bx(0.1, 2.3, w / n - 0.8, glass, A(i), F + 2.55, 0.3);
  } else bx(dp, h + 1.2, w, wall, 0, 0, -1.2);                                                  // muri (scendono di 1,2 m: in pendenza non restano sospesi)
  if (!pal) bx(0.08, 2.1, w, shade(wall, 0.78), 0, F - 0.04, -1.2);                           // zoccolo
  { const [px, pz] = P(0, 0); m.roof(dp + 0.9, 1.7 + dp * 0.05, w + 0.12, roofC, wall, px, y + h, pz, yaw); }
  const door = Math.floor(hsh(k + 9) * n), shop = !pal && hsh(k + 11) < 0.3;
  for (let f = 0; f < fl; f++) {
    const yy = f * 3.1 + 0.95; if (f && f < fl) bx(0.07, 0.16, w, band, 0, F - 0.04, f * 3.1 + 0.1);   // marcapiano
    for (let i = 0; i < n; i++) {
      const a = A(i);
      if (f === 0) { if (pal) continue; if (i === door) { bx(0.12, 2.3, 1.2, 0x5a3e2a, a, F - 0.05, 0); continue; }
        if (shop && i !== door) { bx(0.1, 2.1, w / n - 0.6, glass, a, F - 0.05, 0.25); bx(0.9, 0.1, w / n - 0.3, [0x2f6b3e, 0xa8352c, 0x2d4f8a, 0x7a5236][Math.floor(hsh(k + 13) * 4)], a, F - 0.5, 2.5); continue; } }
      bx(0.1, 1.35, 0.85, glass, a, F - 0.04, yy); bx(0.13, 1.42, 0.34, shut, a - 0.6, F - 0.06, yy - 0.03); bx(0.13, 1.42, 0.34, shut, a + 0.6, F - 0.06, yy - 0.03);
      if (f === 1 && i === door && hsh(k + 15) < 0.5) { bx(0.9, 0.12, 1.5, 0xcfc8b8, a, F - 0.45, 3.1 + 0.6); bx(0.05, 0.85, 1.5, 0x2a2a2a, a, F - 0.88, 3.1 + 0.72); }   // balconcino
    }
  }
}
function chiesa(m, x, y, z, yaw, k, side = 1) {
  const C = CHURCH, P = frame(x, y, z, yaw, side), F = -C.dp / 2, bx = (W_, H, D_, col, a, b, yy) => { const [px, pz] = P(a, b); m.box(W_, H, D_, col, px, y + yy, pz, yaw); };
  const wall = 0xe4d9c2, front = 0xeee5d0, stone = 0xd6ccb8, brick = 0xb26b4b, roofC = 0xa94f36;
  bx(C.dp, C.h + 1.5, C.w, wall, 0, 0, -1.5);                                                            // navata
  { const [px, pz] = P(0, 0); m.roof(C.w + 0.6, 4.2, C.dp + 0.4, roofC, wall, px, y + C.h, pz, yaw - Math.PI / 2); }      // tetto col colmo verso la strada
  bx(0.7, C.h + 2.6, C.w + 0.5, front, 0, F - 0.3, -1.5);                                              // facciata
  { const [px, pz] = P(0, F - 0.3); m.roof(C.w + 0.5, 4.8, 0.7, front, front, px, y + C.h + 1.1, pz, yaw - Math.PI / 2); }  // timpano
  for (const a of [-C.w / 2 + 0.2, -2.2, 2.2, C.w / 2 - 0.2]) bx(0.3, C.h + 1.0, 0.6, stone, a, F - 0.68, -1.5);          // lesene
  bx(0.14, 4.4, 2.4, 0x4f3524, 0, F - 0.72, 0); bx(0.16, 0.5, 3.2, stone, 0, F - 0.74, 4.4);                 // portale
  { const [px, pz] = P(0, F - 0.7); m.geo('cylx', 0.12, 1.45, 1.45, stone, px, y + C.h - 2.6, pz, yaw); m.geo('cylx', 0.16, 1.05, 1.05, 0x2c3136, px, y + C.h - 2.6, pz, yaw); }   // rosone
  for (const s of [-1, 1]) for (const b of [-5.5, 0, 5.5]) bx(1.1, 3.4, 0.1, 0x2c3136, s * (C.w / 2 + 0.03), b, 6.2);       // finestre alte dei fianchi
  const ta = C.towerA, tb = F + 3, T = C.towerH;                                                         // campanile di mattoni
  bx(C.tower, T + 1.5, C.tower, brick, ta, tb, -1.5);
  for (const yy of [T * 0.45, T - 6.4, T - 0.4]) bx(C.tower + 0.5, 0.45, C.tower + 0.5, stone, ta, tb, yy);              // cornici
  bx(0.1, 2.8, 1.5, 0x241e1a, ta, tb - C.tower / 2 - 0.04, T - 4.6); bx(1.5, 2.8, 0.1, 0x241e1a, ta - C.tower / 2 - 0.04, tb, T - 4.6); bx(1.5, 2.8, 0.1, 0x241e1a, ta + C.tower / 2 + 0.04, tb, T - 4.6);   // cella campanaria
  { const [px, pz] = P(ta, tb - C.tower / 2 - 0.08); m.geo('cylx', 0.1, 0.95, 0.95, 0xf2efe6, px, y + T - 9, pz, yaw); m.geo('cylx', 0.14, 0.12, 0.12, 0x222222, px, y + T - 9, pz, yaw); }   // orologio
  { const [px, pz] = P(ta, tb); m.pyramid(C.tower + 0.4, 5.2, C.tower + 0.4, roofC, px, y + T, pz, yaw); m.box(0.14, 1.6, 0.14, 0x3a3a3a, px, y + T + 5.0, pz, yaw); m.box(0.9, 0.14, 0.14, 0x3a3a3a, px, y + T + 5.9, pz, yaw); }   // cuspide e croce
}
/* ---------- stile Realistico: la Bassa bresciana (patch «mondo», scelte di Elia: cascine con i coppi, filari di pioppi, rotoballe, frisone) ----------
   Stessi tipi e stessi ingombri (DECOR_R) dello scenario a blocchi; side = +1 a destra della strada, −1 a sinistra. Quello che manca qui si disegna come prima. */
const fwd = yaw => [Math.sin(yaw), Math.cos(yaw)], right = yaw => [-Math.cos(yaw), Math.sin(yaw)];
export const realTree = (m, x, y, z, k, s = 1) => {
  m.geo('cyl', 0.3 * s, 2.8 * s, 0.3 * s, 0x6a5b48, x, y, z);
  m.geo('sph', 2.7 * s, 2.3 * s, 2.7 * s, 0x4a8433, x, y + 4.5 * s, z, 0, { jit: 0.16, seed: k, ao: 0.5 });
  m.geo('sph', 1.8 * s, 1.5 * s, 1.8 * s, 0x5c9a3a, x + 0.7 * s, y + 5.8 * s, z - 0.4 * s, 0, { jit: 0.14, seed: k + 1, ao: 0.35 });
};
const poplar = (m, x, y, z, k, hh) => { m.geo('cyl', 0.2, 3.2, 0.2, 0x7a705e, x, y, z); m.geo('sph', 1.35, hh * 0.47, 1.35, 0x6b8f40, x, y + 2.4 + hh * 0.47, z, 0, { jit: 0.1, seed: k, ao: 0.4 }); };
export const DECOR_REAL = {
  // metà delle volte un platano/gelso tondo, metà un filare di pioppi che parte dalla strada e va verso i campi (lungo un fosso, come nella Bassa)
  tree: (m, x, y, z, yaw, k, side = 1, env = 'country') => {
    if (env !== 'country' || hsh(k + 3) < 0.5) { realTree(m, x, y, z, k, 0.85 + hsh(k) * 0.45); return; }      // i filari solo in pianura: sul terreno mosso i pioppi lontani galleggerebbero
    const [rx, rz] = right(yaw), n = 3 + Math.floor(hsh(k + 5) * 3);
    for (let i = 0; i < n; i++) { const o = i * 4.2 * side; poplar(m, x + rx * o, y, z + rz * o, k + i, 10 + hsh(k + i * 7) * 5); }
  },
  // cascina: casa padronale a due piani (intonaco giallo paglia, persiane verdi) e fienile di mattoni col portico, tetti di coppi
  house: (m, x, y, z, yaw, k, side = 1) => {
    const [fx, fz] = fwd(yaw), [rx, rz] = right(yaw), ox = rx * side, oz = rz * side;                             // a = lungo la strada, b = verso i campi (b < 0: verso la strada)
    const P = (a, b) => [x + fx * a + ox * b, z + fz * a + oz * b], bx = (w, h, d, col, a, b, yy) => { const [px, pz] = P(a, b); m.box(w, h, d, col, px, y + yy, pz, yaw); };
    const wall = [0xe9d3a2, 0xe2c08a, 0xeee0c2, 0xdcb487][Math.floor(hsh(k + 1) * 4)], roofC = [0xb5583c, 0xa94f36, 0xbf6646][Math.floor(hsh(k + 2) * 3)], brick = 0xa35a3e;
    bx(6, 6.2, 6.4, wall, -2.6, 0, 0); { const [px, pz] = P(-2.6, 0); m.roof(6.8, 2.1, 7.2, roofC, wall, px, y + 6.2, pz, yaw); }   // casa
    bx(0.5, 1.4, 0.5, wall, -1.2, 1.2, 6.6);                                                                       // comignolo
    for (const a of [-4.4, -2.6, -0.8]) for (const yy of [1.0, 3.7]) {
      if (a === -2.6 && yy === 1.0) { bx(0.14, 2.2, 1.1, 0x5a3e2a, a, -3.04, 0); continue; }                      // porta
      bx(0.12, 1.2, 0.8, 0x34302c, a, -3.03, yy); bx(0.14, 1.2, 0.26, 0x4d7a4a, a - 0.56, -3.05, yy); bx(0.14, 1.2, 0.26, 0x4d7a4a, a + 0.56, -3.05, yy);   // finestre con le persiane verdi
    }
    bx(6.2, 6.6, 5.6, brick, 3.4, 0, 0); { const [px, pz] = P(3.4, 0); m.roof(7.0, 1.6, 6.4, roofC, brick, px, y + 6.6, pz, yaw); }   // fienile
    for (const a of [2.05, 4.75]) { bx(0.16, 4.6, 2.0, 0x3a2a20, a, -3.12, 0.6); bx(0.2, 1.7, 2.0, 0xd3b35c, a, -3.14, 0.6); }   // portico col fieno
  },
  cow: (m, x, y, z, yaw, k) => {      // frisona
    const a = yaw + k, [fx, fz] = fwd(a), [rx, rz] = right(a);
    m.geo('sph', 0.62, 0.62, 1.25, 0xf4f2ec, x, y + 1.05, z, a, { ao: 0.3 }); m.geo('sph', 0.5, 0.45, 0.55, 0x22222a, x - fx * 0.35 + rx * 0.2, y + 1.25, z - fz * 0.35 + rz * 0.2, a);
    m.geo('sph', 0.3, 0.32, 0.45, 0x22222a, x + fx * 1.35, y + 1.25, z + fz * 1.35, a); m.geo('sph', 0.2, 0.16, 0.2, 0xe8b0a8, x + fx * 1.72, y + 1.12, z + fz * 1.72, a);
    for (const [u, w] of [[-0.8, -0.3], [-0.8, 0.3], [0.8, -0.3], [0.8, 0.3]]) m.geo('cyl', 0.1, 0.75, 0.1, 0xf4f2ec, x + fx * u + rx * w, y, z + fz * u + rz * w);
  },
  sheep: (m, x, y, z, yaw, k) => { const a = yaw + k * 0.7, [fx, fz] = fwd(a); m.geo('sph', 0.5, 0.45, 0.75, 0xeee8da, x, y + 0.7, z, a, { jit: 0.1, seed: k }); m.geo('sph', 0.2, 0.22, 0.28, 0x3a3a44, x + fx * 0.8, y + 0.85, z + fz * 0.8, a); for (const u of [-0.4, 0.4]) for (const w of [-0.2, 0.2]) m.geo('cyl', 0.06, 0.4, 0.06, 0x3a3a44, x + fx * u + right(a)[0] * w, y, z + fz * u + right(a)[1] * w); },
  hay: (m, x, y, z, yaw, k) => {      // rotoballe coricate, due o tre in fila
    const [fx, fz] = fwd(yaw), n = 2 + Math.floor(hsh(k) * 2);
    for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 1.7; m.geo('cylx', 1.35, 0.72, 0.72, 0xd8b862, x + fx * o, y + 0.72, z + fz * o, yaw + Math.PI / 2 + (hsh(k + i) - 0.5) * 0.3, { ao: 0.35 }); }
  },
  bush: (m, x, y, z, yaw, k) => { m.geo('sph', 1.3, 0.9, 1.3, 0x3f7a30, x, y + 0.7, z, 0, { jit: 0.2, seed: k, ao: 0.5 }); m.geo('sph', 0.9, 0.7, 0.9, 0x4f8c36, x + 0.6, y + 1.0, z + 0.3, 0, { jit: 0.2, seed: k + 2, ao: 0.4 }); },
  flower: (m, x, y, z, yaw, k) => { for (let i = 0; i < 7; i++) m.geo('sph', 0.16, 0.12, 0.16, [0xd9312b, 0xd9312b, 0xf2d14a, 0xf4f1ea, 0x8c6ad8][(k + i) % 5], x + (hsh(k + i) - 0.5) * 2.4, y + 0.35 + hsh(k + i * 5) * 0.25, z + (hsh(k + i * 3) - 0.5) * 2.4); m.geo('sph', 1.2, 0.3, 1.2, 0x5c9440, x, y + 0.1, z, 0, { jit: 0.2, seed: k }); },
  lamp: (m, x, y, z, yaw = 0, k = 0, side = 1) => {      // lampione di ghisa: braccio e lanterna verso la strada
    const [rx, rz] = right(yaw), tx = -rx * side, tz = -rz * side;
    m.geo('cyl', 0.09, 5.0, 0.09, 0x33373b, x, y, z); m.geo('sph', 0.16, 0.12, 0.16, 0x33373b, x, y + 5.0, z);
    m.box(0.07, 0.07, 1.1, 0x33373b, x + tx * 0.55, y + 4.95, z + tz * 0.55, yaw - Math.PI / 2);
    m.geo('cone', 0.26, 0.3, 0.26, 0x2b2e31, x + tx * 1.05, y + 4.72, z + tz * 1.05); m.geo('sph', 0.2, 0.26, 0.2, 0xfff1c4, x + tx * 1.05, y + 4.55, z + tz * 1.05);
  },
  casa: (...a) => casa(...a), chiesa: (...a) => chiesa(...a),
  // Franciacorta: cipresso (colonna scura con la punta), vigneto a filari corti (sui pendii ogni pezzo sta alla sua quota: niente filari sospesi)
  cyp: (m, x, y, z, yaw, k) => {
    const s = 0.85 + hsh(k + 1) * 0.4, g = [0x2f4a2a, 0x36522c, 0x2a4426][Math.floor(hsh(k + 2) * 3)];
    m.geo('cyl', 0.16, 1.0 * s, 0.16, 0x5a4a38, x, y, z);
    m.geo('sph', 0.8 * s, 3.3 * s, 0.8 * s, g, x, y + 3.9 * s, z, 0, { jit: 0.08, seed: k, ao: 0.45 }); m.geo('cone', 0.42 * s, 1.5 * s, 0.42 * s, g, x, y + 6.6 * s, z);
  },
  vine: (m, x, y, z, yaw, k) => {
    const [fx, fz] = fwd(yaw), [rx, rz] = right(yaw), leaf = hsh(k + 1) < 0.5 ? [0x5b7f2e, 0x668a34] : [0x6b8a33, 0x587a2c];
    for (let i = 0; i < 4; i++) { const b = (i - 1.5) * 1.8;
      for (const a of [-1.45, 1.45]) m.geo('sph', 0.32, 0.55, 1.4, leaf[(i + (a > 0)) % 2], x + rx * b + fx * a, y + 0.95, z + rz * b + fz * a, yaw, { jit: 0.08, seed: k + i * 3 + (a > 0), ao: 0.4 });
      for (const a of [-2.95, 0, 2.95]) m.geo('cyl', 0.05, 2.1, 0.05, 0x7a6248, x + rx * b + fx * a, y - 0.5, z + rz * b + fz * a);       // pali (affondati: sul pendio non restano sospesi)
    }
  },
  // Prealpi: abete rosso a palchi (a volte un larice, più chiaro e più snello), sasso di calcare con un po' di muschio, capra
  pine: (m, x, y, z, yaw, k) => {
    const s = 0.8 + hsh(k + 1) * 0.4, larch = hsh(k + 2) < 0.25, nar = larch ? 0.8 : 1, g = larch ? [0x5f8a3c, 0x6f9a46] : [0x24492f, 0x2d5737];
    m.geo('cyl', 0.2 * s, 2.2 * s, 0.2 * s, 0x5a4532, x, y, z);
    [[2.2, 1.3, 3.4], [1.75, 3.0, 3.0], [1.25, 4.6, 2.7], [0.7, 6.1, 2.2]].forEach(([r, b, h], i) => m.geo('cone', r * s * nar, h * s, r * s * nar, g[i % 2], x, y + b * s, z, hsh(k + i) * 6, { ao: 0.3 }));
  },
  rock: (m, x, y, z, yaw, k) => {
    const c = [0xa8a59b, 0xb5b1a5, 0x9c988d][Math.floor(hsh(k + 1) * 3)], a = hsh(k) * 6, [fx, fz] = fwd(a);
    m.geo('sph', 1.5, 0.95, 1.2, c, x, y + 0.35, z, a, { jit: 0.2, seed: k, ao: 0.45 });
    m.geo('sph', 0.85, 0.7, 0.75, c, x + fx * 1.0, y + 0.25, z + fz * 1.0, a + 0.8, { jit: 0.22, seed: k + 3, ao: 0.4 });
    m.geo('sph', 0.7, 0.18, 0.6, 0x6f8a4a, x - fx * 0.3, y + 1.15, z - fz * 0.3, a, { jit: 0.2, seed: k + 5 });     // muschio in cima
  },
  goat: (m, x, y, z, yaw, k) => {
    const a = yaw + k, [fx, fz] = fwd(a), [rx, rz] = right(a), col = [0xe9e4d8, 0x8a5c38, 0xc8a676][Math.floor(hsh(k + 1) * 3)], dark = 0x3a2e26;
    m.geo('sph', 0.28, 0.3, 0.55, col, x, y + 0.78, z, a, { ao: 0.3 });
    m.geo('sph', 0.12, 0.16, 0.12, col, x + fx * 0.55, y + 1.0, z + fz * 0.55, a); m.geo('sph', 0.12, 0.13, 0.22, col, x + fx * 0.72, y + 1.13, z + fz * 0.72, a);   // collo e testa
    for (const w of [-0.06, 0.06]) m.geo('cone', 0.035, 0.24, 0.035, dark, x + fx * 0.64 + rx * w, y + 1.22, z + fz * 0.64 + rz * w);                      // corna
    for (const u of [-0.32, 0.32]) for (const w of [-0.13, 0.13]) m.geo('cyl', 0.045, 0.62, 0.045, col === 0x8a5c38 ? dark : col, x + fx * u + rx * w, y, z + fz * u + rz * w);   // la camosciata ha le zampe nere
  },
  fence: (m, x, y, z, yaw) => { const [fx, fz] = fwd(yaw); for (let i = 0; i < 5; i++) m.geo('cyl', 0.08, 1.1, 0.08, 0x8a6e4c, x + fx * (i - 2) * 1.4, y, z + fz * (i - 2) * 1.4); m.box(0.08, 0.1, 6, 0x9c7e56, x, y + 0.85, z, yaw); m.box(0.08, 0.1, 6, 0x9c7e56, x, y + 0.45, z, yaw); }
};
export function addHazard(m, h, f) {            // f = {x,y,z,yaw} sulla corsia
  if (h.type === 'island') return;                   // l'isola della rotonda si costruisce con la rotonda
  if (h.type === 'pothole') {                       // buca vera: schegge d'asfalto, bordo sbriciolato, conca a gradini sempre più scura, parete lontana più chiara, a volte una pozzanghera
    const sn = Math.sin(f.yaw), cs = Math.cos(f.yaw), rx = -cs, rz = sn, k = Math.abs(Math.sin(f.x * 12.9898 + f.z * 78.233) * 43758.5453) % 1, s = 0.7 + k * 0.45;
    const put = (a, b, w, hh, d, col, dy, yaw) => m.box(w * s, hh, d * s, col, f.x + rx * a * s + sn * b * s, f.y + dy, f.z + rz * a * s + cs * b * s, f.yaw + yaw);
    for (let i = 0; i < 7; i++) { const t = i * 0.9 + k * 6; put(Math.cos(t) * 0.85, Math.sin(t) * 0.95, 0.14 + 0.06 * (i % 3), 0.05, 0.12 + 0.1 * (i % 2), 0x6f6f7c, 0.075, t); }
    put(0, 0, 1.55, 0.04, 1.75, 0x4b4b57, 0.07, 0.25 + k); put(0.12, -0.05, 1.35, 0.04, 1.5, 0x3d3d49, 0.075, -0.2);
    put(0, 0, 1.15, 0.03, 1.3, 0x22202b, 0.085, 0.12); put(0.05, 0.04, 0.85, 0.03, 0.95, 0x15131c, 0.095, -0.15); put(0, 0.05, 0.55, 0.03, 0.6, 0x0b0a10, 0.105, 0.3);
    put(0, 0.55, 1.0, 0.1, 0.08, 0x6b6052, 0.1, 0.05);
    if (k > 0.45) put(-0.1, 0.0, 0.4, 0.02, 0.28, 0x3b4b60, 0.125, 0.4);
    return;
  }
  const sn = Math.sin(f.yaw), cs = Math.cos(f.yaw), halfW = h.w / 2 * 3.8, rx = -cs, rz = sn;   // destra = (-cos, sin). h.w è la larghezza INTERA in unità di corsia (scene.js: lane ± w/2): prima la transenna era larga il doppio e il ciclista che la evitava ci passava dentro
  m.box(0.12, 1.1, 0.12, 0x555555, f.x + rx * halfW, f.y, f.z + rz * halfW, f.yaw); m.box(0.12, 1.1, 0.12, 0x555555, f.x - rx * halfW, f.y, f.z - rz * halfW, f.yaw);
  m.box(halfW * 2, 0.32, 0.12, 0xf4f1ff, f.x, f.y + 0.75, f.z, f.yaw + Math.PI / 2 * 0); for (let i = 0; i < 6; i += 2) m.box(halfW / 3, 0.32, 0.14, 0xe8433a, f.x + rx * (-halfW + halfW / 3 * (i + 0.5) * 1), f.y + 0.75, f.z + rz * (-halfW + halfW / 3 * (i + 0.5) * 1), f.yaw);
  const nc = Math.max(2, Math.floor(halfW * 2 / 0.55)), span = halfW - 0.25;                 // coni dentro la transenna (dic 2026: il cantiere è un restringimento stretto sul bordo e i coni ne uscivano)
  for (let i = 0; i < nc; i++) { const u = -span + i * 2 * span / (nc - 1); m.box(0.5, 0.06, 0.5, 0x222222, f.x + rx * u, f.y, f.z + rz * u); m.box(0.4, 0.6, 0.4, 0xff7a1a, f.x + rx * u, f.y + 0.06, f.z + rz * u, f.yaw); m.box(0.42, 0.12, 0.42, 0xf4f1ff, f.x + rx * u, f.y + 0.3, f.z + rz * u, f.yaw); }
  m.box(0.3, 0.3, 0.3, 0xffd24a, f.x + rx * (halfW + 0.3), f.y + 1.2, f.z + rz * (halfW + 0.3));
}

/* ---------- attori ---------- */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const matCache = {};
/* stile Realistico (patch «mondo»): pezzi con gli spigoli arrotondati e un filo di lucido; fumetti col carattere di sistema. setSmooth lo accende (world3d.setStyle). */
let SMOOTH = false;
export function setSmooth(on) { on = !!on; if (on === SMOOTH) return; SMOOTH = on; for (const k in matCache) delete matCache[k]; }
export const isSmooth = () => SMOOTH;
/* ---------- stile Mattoncini (v31, scelte di Elia): colori vivaci da scatola di costruzioni, plastica lucida, bottoncini sulle cime dei blocchi ---------- */
let BRICK = false;
export function setBrick(on) { on = !!on; if (on === BRICK) return; BRICK = on; for (const k in matCache) delete matCache[k]; }
export const isBrick = () => BRICK;
/** passo dei bottoncini sui blocchi dello scenario (m): uno ogni ~0,5 m come sul terreno (world3d STUD), almeno uno per blocco */
export const STUD_P = 0.5;
/** tavolozza: bianco, grigio chiaro, grigio scuro, nero, rosso, rosso scuro, arancio, giallo, sabbia, sabbia scura, marrone, verde, verde scuro, lime, azzurro, blu, blu scuro, celeste, rosa, viola */
export const BRICK_PAL = [0xf4f4f2, 0xa3a8ad, 0x63676c, 0x26282c, 0xd01e1e, 0x7e1d1d, 0xf28a1c, 0xf9cf26, 0xe2cc93, 0xa08454, 0x7b3e1f, 0x2ea84a, 0x1d6b39, 0xa8cf3a, 0x5c9fe0, 0x1f5bb5, 0x1b3062, 0x48bfe8, 0xf29fc5, 0x8b4fb0];
const palCache = new Map();
/** il colore della tavolozza più vicino (distanza «redmean», vicina a come la vede l'occhio) */
export function brickHex(c) {
  const h = c && c.isColor ? c.getHex() : typeof c === 'string' ? parseInt(c.replace('#', ''), 16) || 0 : (c >>> 0); let r = palCache.get(h); if (r != null) return r;
  const R = h >> 16 & 255, Gc = h >> 8 & 255, B = h & 255; let bd = Infinity; r = BRICK_PAL[0];
  for (const p of BRICK_PAL) { const pr = p >> 16 & 255, pg = p >> 8 & 255, pb = p & 255, rm = (R + pr) / 2, dr = R - pr, dg = Gc - pg, db = B - pb, d = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db; if (d < bd) { bd = d; r = p; } }
  palCache.set(h, r); return r;
}
const rbCache = new Map();
/** scatola con gli spigoli tondi (raggio 0,42 × il lato più corto): la scatola di Three.js con i vertici spinti sulla superficie arrotondata; stessi gruppi di facce (la maglia dietro resta) */
function roundBox(w, h, d) {
  const key = w + ',' + h + ',' + d; let g = rbCache.get(key); if (g) return g;
  const r = Math.min(Math.min(w, h, d) * 0.42, 0.12),     // spigoli tondi ma al più 12 cm: le auto non sembrano cuscini
    hw = w / 2 - r, hh = h / 2 - r, hd = d / 2 - r; g = new THREE.BoxGeometry(w, h, d, 4, 4, 4);
  const P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), ix = clamp(x, -hw, hw), iy = clamp(y, -hh, hh), iz = clamp(z, -hd, hd), l = Math.hypot(x - ix, y - iy, z - iz);
    if (l < 1e-9) continue; const nx = (x - ix) / l, ny = (y - iy) / l, nz = (z - iz) / l; P.setXYZ(i, ix + nx * r, iy + ny * r, iz + nz * r); N.setXYZ(i, nx, ny, nz);
  }
  g.translate(0, h / 2, 0); g.userData.keep = true; rbCache.set(key, g); return g;      // keep: condivisa, l'anteprima della bici non la butta
}
const bgCache = new Map();
const hexNum = c => c && c.isColor ? c.getHex() : typeof c === 'string' ? parseInt(c.replace('#', ''), 16) || 0 : (c >>> 0);
/** Mattoncini: pezzo w×h×d (base in y = 0) fatto di mattoncini impilati: corsi alti ~0,24 m con la fuga scura in mezzo,
 *  bottoncini in cima ogni STUD_P (uno solo se il lato è fra 0,2 m e STUD_P, nessuno sotto). Colori nei vertici: un materiale per tutti */
export function brickGeo(w, h, d, hex) {
  const key = w + ',' + h + ',' + d + ',' + hex; let g = bgCache.get(key); if (g) return g;
  const P = [], N = [], C = [], I = [], col = new THREE.Color(hex), dark = col.clone().multiplyScalar(0.45), hw = w / 2, hd = d / 2;
  const quad = (a, b, c, e, n, k) => { const s = P.length / 3; for (const v of [a, b, c, e]) { P.push(v[0], v[1], v[2]); N.push(n[0], n[1], n[2]); C.push(k.r, k.g, k.b); } I.push(s, s + 1, s + 2, s, s + 2, s + 3); };
  const box = (ex, ez, y0, y1, k, caps) => {
    quad([ex, y0, -ez], [ex, y1, -ez], [ex, y1, ez], [ex, y0, ez], [1, 0, 0], k); quad([-ex, y0, ez], [-ex, y1, ez], [-ex, y1, -ez], [-ex, y0, -ez], [-1, 0, 0], k);
    quad([ex, y0, ez], [ex, y1, ez], [-ex, y1, ez], [-ex, y0, ez], [0, 0, 1], k); quad([-ex, y0, -ez], [-ex, y1, -ez], [ex, y1, -ez], [ex, y0, -ez], [0, 0, -1], k);
    if (caps) { quad([-ex, y1, -ez], [-ex, y1, ez], [ex, y1, ez], [ex, y1, -ez], [0, 1, 0], k); quad([-ex, y0, ez], [-ex, y0, -ez], [ex, y0, -ez], [ex, y0, ez], [0, -1, 0], k); }
  };
  const n = h >= 0.3 && Math.min(w, d) > 0.05 ? Math.max(2, Math.round(h / 0.24)) : 1, gap = 0.014, ins = Math.min(0.008, Math.min(w, d) * 0.08);
  for (let i = 0; i < n; i++) {
    const y0 = i * h / n + (i ? gap / 2 : 0), y1 = (i + 1) * h / n - (i < n - 1 ? gap / 2 : 0); box(hw, hd, y0, y1, col, true);
    if (i < n - 1) box(hw - ins, hd - ins, y1, y1 + gap, dark, false);                                  // fuga fra due mattoncini
  }
  if (w >= 0.2 && d >= 0.2) {
    const nx = Math.max(1, Math.round(w / STUD_P)), nz = Math.max(1, Math.round(d / STUD_P)), s = Math.min(w / nx, d / nz), r = 0.3 * s, sh = 0.21 * s, K = 8;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const cx = (i + 0.5) * w / nx - hw, cz = (j + 0.5) * d / nz - hd;
      for (let k = 0; k < K; k++) {
        const a0 = k / K * Math.PI * 2, a1 = (k + 1) / K * Math.PI * 2, am = (a0 + a1) / 2, x0 = cx + Math.sin(a0) * r, z0 = cz + Math.cos(a0) * r, x1 = cx + Math.sin(a1) * r, z1 = cz + Math.cos(a1) * r;
        quad([x0, h, z0], [x1, h, z1], [x1, h + sh, z1], [x0, h + sh, z0], [Math.sin(am), 0, Math.cos(am)], col);
      }
      const c0 = P.length / 3; P.push(cx, h + sh, cz); N.push(0, 1, 0); C.push(col.r, col.g, col.b);
      for (let k = 0; k < K; k++) { const a = k / K * Math.PI * 2; P.push(cx + Math.sin(a) * r, h + sh, cz + Math.cos(a) * r); N.push(0, 1, 0); C.push(col.r, col.g, col.b); }
      for (let k = 0; k < K; k++) I.push(c0, c0 + 1 + k, c0 + 1 + (k + 1) % K);
    }
  }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  g.userData.keep = true; bgCache.set(key, g); return g;
}
export const pmat = c => { const k = c && c.isColor ? 'c' + c.getHex() : c; if (matCache[k]) return matCache[k]; const m = matCache[k] = BRICK ? new THREE.MeshPhongMaterial({ color: c, shininess: 70, specular: 0x3a3a3a }) : SMOOTH ? new THREE.MeshPhongMaterial({ color: c, shininess: 24, specular: 0x202020 }) : new THREE.MeshLambertMaterial({ color: c }); m.userData.keep = true; return m; };      // Mattoncini: plastica lucida
export function part(w, h, d, color, x, y, z, parent, exact = false) {
  const isMat = typeof color === 'object' && color.isMaterial; let m;
  if (BRICK && !isMat) m = new THREE.Mesh(brickGeo(w, h, d, exact ? hexNum(color) : brickHex(color)), vmat());      // Mattoncini: colore della scatola (la divisa resta esatta)
  else { let g; if (SMOOTH) g = roundBox(w, h, d); else { g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); } m = new THREE.Mesh(g, isMat ? color : pmat(color)); }
  m.position.set(x, y, z); if (parent) parent.add(m); return m;
}
/** pezzo del ciclista: in Mattoncini coi colori esatti della divisa */
const kp = (w, h, d, c, x, y, z, p) => part(w, h, d, c, x, y, z, p, true);
/** ombra finta (disco scuro sotto i piedi): con le ombre vere del Realistico si nasconde (userData.blob) */
export function blob(r, parent) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 10), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.06; m.userData.blob = true; parent.add(m); return m; }
/* ---------- mezzi a motore (patch «mondo», 5 dic 2026, scelta di Elia: mix italiano, nessun marchio né scritta) ----------
   Muso verso +z, fianco destro verso -x (come la strada: path3d.frame). Ogni modello sta dentro la scatola del traffico (traffic.js BODY:
   mezza lunghezza, mezza larghezza, altezza), specchietti e paraurti compresi: due mezzi che nel traffico non si toccano non si compenetrano
   neanche a schermo (test/mezzi.test.js). L'ombra finta (blob) è un'ellisse grande quanto la scatola. */
const GLASS = 0x27313b, TRIM = 0x2b2c30, TYRE = 0x141416, RIM = 0xb9bcc2, HEAD = 0xfff4d6, TAIL = 0xd42a22, PLATE = 0xf2f2ee, BOXC = 0xdedfdc;
/** ruota (cilindro con cerchio chiaro; nei modelli a blocchi una scatola) di raggio r e larghezza w, centrata in x, z */
function wheel(r, w, x, z, g) {
  if (!SMOOTH && !BRICK) { part(w, 2 * r, 2 * r, TYRE, x, 0, z, g); return; }      // Mattoncini: ruote tonde col mozzo grigio, come nel Realistico
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20), pmat(TYRE)); t.rotation.z = Math.PI / 2; t.position.set(x, r, z); g.add(t);
  const h = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.56, r * 0.56, w + 0.012, 14), pmat(RIM)); h.rotation.z = Math.PI / 2; h.position.set(x, r, z); g.add(h);
}
const pair = (w, h, d, col, x, y, z, g) => { for (const sx of [-1, 1]) part(w, h, d, col, sx * x, y, z, g); };
/** auto (utilitaria, berlina, station wagon): scocca, vetri con montanti, tetto, paraurti, fari, targa e specchietti */
function carShape(col, o, g) {
  const { L, W, r, wb, low, gh, gl, gz, gw } = o, y0 = r * 0.75, yt = y0 + low;
  part(W, low, L, col, 0, y0, 0, g);
  part(gw, gh, gl, GLASS, 0, yt, gz, g);
  part(gw + 0.01, 0.07, gl - 0.1, col, 0, yt + gh, gz, g);                                             // tetto
  for (const dz of [gl / 2 - 0.07, -gl / 2 + 0.07, o.bz]) part(gw + 0.01, gh, 0.12, col, 0, yt, gz + dz, g);      // montanti
  if (o.rails) pair(0.05, 0.05, gl - 0.5, TRIM, gw / 2 - 0.12, yt + gh + 0.07, gz, g);                    // barre sul tetto della station wagon
  for (const sz of [-1, 1]) part(W, 0.2, 0.09, TRIM, 0, y0 - 0.03, sz * (L / 2 + 0.035), g);          // paraurti
  pair(0.3, 0.12, 0.04, HEAD, W / 2 - 0.24, yt - 0.24, L / 2 + 0.005, g);
  pair(0.26, 0.14, 0.04, TAIL, W / 2 - 0.2, yt - 0.26, -L / 2 - 0.005, g);
  part(0.48, 0.11, 0.03, PLATE, 0, y0 + 0.02, -L / 2 - 0.085, g);
  pair(0.09, 0.08, 0.13, col, gw / 2 + 0.05, yt + 0.04, gz + gl / 2 - 0.22, g);                           // specchietti
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wheel(r, 0.2, sx * (W / 2 - 0.08), sz * wb + (o.wz || 0), g);
}
const BUILD = {
  utilitaria: (c, g) => carShape(c, { L: 3.5, W: 1.62, r: 0.29, wb: 1.15, low: 0.62, gh: 0.6, gl: 2.1, gz: -0.3, gw: 1.42, bz: 0.1, wz: -0.05 }, g),
  berlina: (c, g) => carShape(c, { L: 4.0, W: 1.82, r: 0.32, wb: 1.32, low: 0.6, gh: 0.52, gl: 2.0, gz: -0.15, gw: 1.6, bz: 0.05 }, g),
  sw: (c, g) => carShape(c, { L: 4.5, W: 1.8, r: 0.32, wb: 1.4, low: 0.62, gh: 0.51, gl: 2.85, gz: -0.5, gw: 1.6, bz: 0.25, rails: true, wz: -0.05 }, g),
  furgone(c, g) {
    const W = 1.96, y0 = 0.27;
    part(W, 2.15, 3.5, c, 0, y0, -0.85, g);                                                            // vano di carico
    part(W, 1.95, 0.95, c, 0, y0, 1.375, g); part(W, 0.95, 0.75, c, 0, y0, 2.225, g);                 // cabina e muso
    part(W - 0.2, 0.75, 0.04, GLASS, 0, 1.32, 1.86, g); part(W + 0.004, 0.6, 0.72, GLASS, 0, 1.4, 1.38, g);      // parabrezza e finestrini
    part(0.03, 1.9, 0.02, TRIM, 0, y0 + 0.12, -2.61, g); pair(0.7, 0.45, 0.02, GLASS, 0.42, 1.7, -2.61, g);     // porte dietro
    pair(0.12, 0.3, 0.04, TAIL, W / 2 - 0.08, 0.55, -2.62, g); pair(0.34, 0.16, 0.04, HEAD, 0.68, 0.86, 2.61, g); part(0.9, 0.24, 0.03, TRIM, 0, 0.62, 2.61, g);
    for (const sz of [-1, 1]) part(W, 0.22, 0.08, TRIM, 0, 0.22, sz * 2.64, g);
    part(0.5, 0.11, 0.03, PLATE, 0, 0.45, -2.69, g);
    pair(0.08, 0.22, 0.14, TRIM, W / 2 + 0.02, 1.4, 1.75, g);                                         // specchietti grandi
    for (const sx of [-1, 1]) for (const z of [1.9, -1.65]) wheel(0.36, 0.22, sx * (W / 2 - 0.1), z, g);
  },
  camion(c, g) {
    const W = 2.36;
    part(1.0, 0.35, 8.4, TRIM, 0, 0.5, -0.1, g);                                                      // telaio
    part(W, 2.35, 1.85, c, 0, 0.75, 3.525, g); part(W - 0.2, 0.25, 1.4, c, 0, 3.1, 3.4, g);           // cabina e spoiler
    part(W - 0.3, 0.9, 0.04, GLASS, 0, 1.95, 4.46, g); part(W + 0.004, 0.75, 0.9, GLASS, 0, 2.05, 3.95, g);
    part(W, 0.4, 0.1, TRIM, 0, 0.55, 4.5, g); pair(0.34, 0.16, 0.03, HEAD, 0.85, 0.74, 4.56, g); part(1.3, 0.35, 0.03, TRIM, 0, 1.15, 4.46, g);
    part(W + 0.02, 2.55, 6.6, BOXC, 0, 0.85, -0.9, g);                                                 // cassone
    part(0.03, 2.3, 0.02, 0x9a9a96, 0, 1.0, -4.21, g);
    part(2.2, 0.15, 0.08, TRIM, 0, 0.5, -4.27, g); pair(0.3, 0.14, 0.04, TAIL, 0.92, 0.7, -4.23, g); part(0.5, 0.11, 0.03, PLATE, 0, 0.68, -4.235, g);
    pair(0.08, 0.32, 0.16, TRIM, W / 2 + 0.03, 2.1, 4.15, g);
    for (const sx of [-1, 1]) for (const z of [3.3, -2.4, -3.45]) wheel(0.5, 0.3, sx * (W / 2 - 0.16), z, g);
  },
  bus(c, g) {
    const W = 2.46;
    part(W, 2.55, 11.9, c, 0, 0.32, 0, g);
    part(W + 0.006, 1.05, 10.2, GLASS, 0, 1.45, -0.45, g);                                             // finestrini
    part(W - 0.12, 1.55, 0.04, GLASS, 0, 1.05, 5.96, g);                                               // parabrezza
    part(W - 0.5, 0.24, 0.03, 0x111111, 0, 2.58, 5.965, g); part(W - 0.9, 0.08, 0.02, 0xffb020, 0, 2.66, 5.98, g);   // indicatore di linea (senza scritte)
    part(W - 0.4, 0.8, 0.03, GLASS, 0, 1.75, -5.965, g); part(W - 0.6, 0.5, 0.03, TRIM, 0, 0.62, -5.965, g);
    part(1.5, 0.22, 2.6, BOXC, 0, 2.87, 1.0, g);                                                      // clima sul tetto
    for (const z of [4.6, 0.3]) part(0.01, 2.1, 1.2, TRIM, -W / 2 - 0.004, 0.42, z, g);               // porte a destra
    pair(0.3, 0.16, 0.03, HEAD, 0.95, 0.66, 5.96, g); pair(0.18, 0.35, 0.03, TAIL, 1.08, 0.72, -5.96, g);
    for (const sz of [-1, 1]) part(W, 0.3, 0.08, TRIM, 0, 0.28, sz * 5.99, g);
    pair(0.08, 0.3, 0.14, TRIM, W / 2 + 0.03, 2.1, 5.7, g);
    for (const sx of [-1, 1]) for (const z of [3.9, -2.6]) wheel(0.5, 0.3, sx * (W / 2 - 0.16), z, g);
  },
  moto(c, g, k) {
    const jacket = [0x2a2d33, 0x1d2a44, 0x3b3f46][k % 3];
    wheel(0.31, 0.14, 0, 0.7, g); wheel(0.31, 0.14, 0, -0.7, g);
    part(0.34, 0.32, 0.7, TRIM, 0, 0.3, 0, g); part(0.32, 0.24, 0.5, c, 0, 0.62, 0.15, g); part(0.28, 0.1, 0.62, 0x1a1a1a, 0, 0.66, -0.4, g); part(0.24, 0.14, 0.35, c, 0, 0.66, -0.78, g);
    pair(0.05, 0.6, 0.06, 0x9a9aa0, 0.09, 0.35, 0.82, g); part(0.18, 0.16, 0.06, HEAD, 0, 0.86, 0.9, g); part(0.78, 0.04, 0.05, TRIM, 0, 1.02, 0.58, g); part(0.14, 0.06, 0.04, TAIL, 0, 0.78, -0.96, g);
    pair(0.13, 0.4, 0.5, 0x22242a, 0.17, 0.5, -0.1, g);                                                // gambe del pilota
    part(0.42, 0.58, 0.3, jacket, 0, 0.78, -0.2, g); pair(0.1, 0.1, 0.55, jacket, 0.24, 1.12, 0.22, g);
    part(0.28, 0.3, 0.3, k % 2 ? c : 0xf2f2ee, 0, 1.36, -0.1, g);                                    // casco
  }
};
/** modello 3D di un mezzo (carrozzeria di traffic.js BODY); k varia i dettagli (giacca del motociclista) */
export function vehicleMesh(body, col, k = 0) {
  const g = new THREE.Group(), b = BUILD[body] ? body : 'berlina'; BUILD[b](col, g, k);
  const sh = blob(1, g), d = VEHICLE_DIM[b]; sh.scale.set(d[1] * 0.98, d[0] * 0.98, 1); return g;
}
/** mezza lunghezza, mezza larghezza, altezza dei modelli: le stesse della scatola del traffico (traffic.js BODY, controllato dal test) */
export const VEHICLE_DIM = { utilitaria: [1.85, 0.85, 1.55], berlina: [2.1, 1.05, 1.45], sw: [2.35, 1.0, 1.5], furgone: [2.75, 1.05, 2.5], camion: [4.6, 1.25, 3.4], bus: [6.05, 1.3, 3.1], moto: [1.1, 0.45, 1.7] };
/** misure (px, 1 px = 10 cm) degli sprite dei mezzi: mai più larghi o alti della scatola */
export const VEH_PX = Object.fromEntries(Object.entries(VEHICLE_DIM).map(([b, [, hw, h]]) => [b, [Math.floor(hw * 20), Math.floor(h * 10)]]));
/** sprite HD-2D di un mezzo, grande quanto la sua scatola */
export function vehSprite(S, b, col, front) { const [w, h] = VEH_PX[b] || VEH_PX.berlina; return sprite(S.veh(b, col, front), w / 10, h / 10); }
/** la vecchia auto (incroci e rotonde nei test): ora una berlina */
export function carMesh(col) { return vehicleMesh('berlina', col); }
export function pedMesh(shirt, dog) {
  const g = new THREE.Group(), legs = [];
  for (const sx of [-0.1, 0.1]) { const l = new THREE.Group(); l.position.set(sx, 0.85, 0); part(0.16, 0.85, 0.18, 0x2a3050, 0, -0.85, 0, l); g.add(l); legs.push(l); }
  part(0.5, 0.65, 0.28, shirt, 0, 0.85, 0, g); part(0.26, 0.26, 0.26, 0xf0b890, 0, 1.52, 0, g); part(0.28, 0.12, 0.28, hsh(shirt) < .5 ? 0x3a2a1a : 0xc8a860, 0, 1.7, 0, g);
  if (dog) { part(0.3, 0.3, 0.7, 0x8a5a2a, 0.1, 0.2, 0.8, g); part(0.25, 0.25, 0.25, 0x8a5a2a, 0.1, 0.35, 1.25, g); }      // cane davanti al guinzaglio, non di fianco: il pedone con il cane resta largo ±0,25 m e sta sul marciapiede (layout3d.PED_LAT)
  g.userData.legs = legs; blob(0.5, g); return g;
}
// trattore largo 1,9 m (prima 2,9): sulla corsia 0.82 resta sulla strada, fuori dal marciapiede dei pedoni
export function tractorMesh() { const g = new THREE.Group(); part(1.6, 1.0, 3.2, 0xc8301e, 0, 0.7, 0, g); part(1.4, 1.2, 1.4, 0x8ab4c8, 0, 1.7, -0.5, g); for (const sx of [-0.8, 0.8]) { part(0.3, 1.4, 1.4, 0x1a1a22, sx, 0, -0.9, g); part(0.3, 0.9, 0.9, 0x1a1a22, sx, 0, 1.1, g); } blob(2.2, g); return g; }
/** bici da corsa vista da dietro (colori della bici) con ciclista; ritorna gruppo con userData per animare */
/* ---------- ciclista e bici (v29: bici vera da bike3d.js, braccia con il gomito che arrivano alle leve) ---------- */
const vmat = () => { if (matCache.__v) return matCache.__v; const m = matCache.__v = BRICK ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x3a3a3a }) : SMOOTH ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 36, specular: 0x2a2a2a }) : new THREE.MeshLambertMaterial({ vertexColors: true }); m.userData.keep = true; return m; };
const bikeCache = new Map();
/** geometrie della bici (condivise fra i ciclisti con la stessa bici e lo stesso stile: i mezzi tolti dalla strada non le buttano via) */
function bikeGeos(spec) {
  const key = (BRICK ? 'K' : SMOOTH ? 'S' : 'B') + JSON.stringify(spec); let r = bikeCache.get(key); if (r) { bikeCache.delete(key); bikeCache.set(key, r); return r; }      // in fondo: usata da poco
  const b = buildBike(spec, SMOOTH, BRICK), G = d => { if (!d) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(d.c, 3)); g.setIndex(d.i); g.userData.keep = true; return g; };
  r = { b, frame: G(b.frame), bottle: G(b.bottle), wheels: b.wheels.map(G), cranks: b.cranks.map(G) };
  bikeCache.set(key, r);
  for (const [k, o] of bikeCache) { if (bikeCache.size <= 60) break; bikeCache.delete(k); for (const g of [o.frame, o.bottle, ...o.wheels, ...o.cranks]) if (g) g.dispose(); }   // colori provati col selettore: via dalla scheda video le meno usate (se servono ancora, three.js le ricarica)
  return r;
}
const hexOf = c => c && c.isColor ? '#' + c.getHexString() : typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c;
/** braccia: spalla nel busto, omero e avambraccio (m); la mano arriva alle leve (seduti, in piedi) o alla parte bassa della piega (a uovo) */
export const ARM = { L1: 0.31, L2: 0.31, sh: [0.62, 0.02] };
/** braccio a due pezzi verso un punto (in coordinate del busto, rispetto alla spalla): angoli di braccio e avambraccio, gomito in basso */
function solveArm(ty, tz, c, s) {
  const { L1, L2 } = ARM; let d = Math.hypot(ty, tz);
  const dm = L1 + L2 - 0.004; if (d > dm) { ty *= dm / d; tz *= dm / d; d = dm; }        // troppo lontano: braccio teso
  const base = Math.atan2(-tz, -ty), al = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  let best = null;
  for (const sg of [1, -1]) { const th = base + sg * al, ey = -Math.cos(th) * L1, ez = -Math.sin(th) * L1, wy = (ey + ARM.sh[0]) * c - (ez + ARM.sh[1]) * s; if (!best || wy < best.wy) best = { th, ey, ez, wy }; }   // gomito in basso
  return { th: best.th, fo: Math.atan2(-(tz - best.ez), -(ty - best.ey)) - best.th, d };
}
export function reach(u, low = false) {
  const T = u.torso, tg = low ? u.drops : u.hoods; if (!T || !tg || !u.armL || !u.armL.userData.fore) return;
  const rx = T.rotation.x, c = Math.cos(rx), s = Math.sin(rx), dy = tg[0] - T.position.y, dz = tg[1] - T.position.z;
  const r = solveArm(dy * c + dz * s - ARM.sh[0], -dy * s + dz * c - ARM.sh[1], c, s), inw = Math.asin(clamp((0.3 - (u.hx || 0.21)) / Math.max(0.3, r.d), -0.5, 0.5));
  u.armL.rotation.set(r.th, 0, inw); u.armR.rotation.set(r.th, 0, -inw); u.armL.userData.fore.rotation.set(r.fo, 0, 0); u.armR.userData.fore.rotation.set(r.fo, 0, 0);
}
/** gesto «bere»: testa un po' indietro, borraccia ferma nella testa col beccuccio alla bocca (inclinata in su), mano destra che la tiene.
    DRINK: inclinazione della testa, bocca (y, z nella testa), angolo della borraccia, punto di presa lungo la borraccia, mano verso il centro (x) */
export const DRINK = { tilt: -0.3, mouth: [-0.05, 0.12], ang: 0.73, grip: 0.13, x: 0.07 };
export function drink(u) {
  const T = u.torso, a = u.armR, h = u.head; if (!T || !a || !a.userData.fore || !h) return;
  h.rotation.x = DRINK.tilt; if (u.bottle) u.bottle.visible = true;
  const ch = Math.cos(DRINK.tilt), sh = Math.sin(DRINK.tilt), my = DRINK.mouth[0] + DRINK.grip * Math.cos(DRINK.ang), mz = DRINK.mouth[1] + DRINK.grip * Math.sin(DRINK.ang);
  const ty = h.position.y + my * ch - mz * sh - ARM.sh[0], tz = h.position.z + my * sh + mz * ch - ARM.sh[1], dx = DRINK.x - a.position.x;     // presa, nel busto, rispetto alla spalla
  const { L1, L2 } = ARM, c = Math.cos(T.rotation.x), s = Math.sin(T.rotation.x), H = new THREE.Vector3(dx, ty, tz);
  const d = Math.min(H.length(), L1 + L2 - 0.004), ax = H.normalize(), a1 = (L1 * L1 + d * d - L2 * L2) / (2 * d), r = Math.sqrt(Math.max(0, L1 * L1 - a1 * a1));
  const n = new THREE.Vector3(Math.sign(a.position.x), -c * 0.6, s * 0.6); n.addScaledVector(ax, -ax.dot(n)).normalize();      // gomito in fuori e un po' in basso (si vede anche da dietro)
  const E = ax.clone().multiplyScalar(a1).addScaledVector(n, r), down = new THREE.Vector3(0, -1, 0);
  a.quaternion.setFromUnitVectors(down, E.clone().normalize());
  const fd = ax.multiplyScalar(d).sub(E).applyQuaternion(a.quaternion.clone().invert()).normalize(); a.userData.fore.quaternion.setFromUnitVectors(down, fd);
}
/** braccio dritto (gesti: saluto, bere…) */
export const straight = a => { if (a && a.userData.fore) a.userData.fore.rotation.set(0, 0, 0); };
/** pose del busto: [piega in avanti, altezza, avanti/indietro]; in piedi più chinato di prima così le mani restano sulle leve */
export const POSE = { sit: [0.62, 0.95, -0.3], stand: [0.75, 1.05, 0], sprint: [0.85, 1.05, 0.02], tuck: [0.95, 0.92, -0.24] };      // seduti sulla sella vera (prima 15 cm più avanti)
export function pose(u, mode) { const p = POSE[mode] || POSE.sit; u.torso.rotation.x = p[0]; u.torso.position.set(0, p[1], p[2]); reach(u, mode === 'tuck'); }
/** ciclista sulla sua bici. o.bike = bici completa (bikes.js resolveBike); senza, una tuttofare coi colori frame/accent/deep */
export function bikerMesh(o) {
  const { shirt, jersey2, shorts, helmet, skin, scale = 1, backTex = null } = o;
  const spec = o.bike || { ...resolveBike('tarmac'), frame: hexOf(o.frame) || '#888888', accent: hexOf(o.accent) || '#222222', deep: o.deep >= 0 && o.deep <= 3 ? o.deep : 0 };
  const g = new THREE.Group(), legs = [], lean = new THREE.Group(); g.add(lean);
  const B = bikeGeos(spec), bk = B.b, R = bk.wheelR;
  const fm = new THREE.Mesh(B.frame, vmat()); lean.add(fm);
  let dtBottle = null; if (B.bottle) { dtBottle = new THREE.Mesh(B.bottle, vmat()); lean.add(dtBottle); }
  const wheels = [];                                                                                                                 // ruote vere: copertone, cerchio, raggi e disco che girano
  for (const [k, z] of [[0, bk.fa[1]], [1, bk.ra[1]]]) { const w = new THREE.Group(); w.position.set(0, R, z); w.add(new THREE.Mesh(B.wheels[k], vmat())); lean.add(w); wheels.push(w); }
  const torso = new THREE.Group(); lean.add(torso);
  const faces = [pmat(shirt), pmat(shirt), pmat(shirt), pmat(shirt), pmat(shirt), backTex ? new THREE.MeshLambertMaterial({ map: backTex }) : pmat(shirt)];
  const tg = new THREE.BoxGeometry(0.5, 0.7, 0.3); tg.translate(0, 0.35, 0); const tm = new THREE.Mesh(tg, faces); torso.add(tm);                // faccia 5 = dietro (-z)
  if (BRICK) {          // Mattoncini: il busto (con la divisa dietro) diventa tre mattoncini impilati, con un bottoncino su ogni spalla
    const h = hexNum(shirt), dk = ((h >> 16 & 255) * 0.45 << 16) + ((h >> 8 & 255) * 0.45 << 8) + ((h & 255) * 0.45 | 0);
    for (const y of [0.7 / 3, 1.4 / 3]) kp(0.506, 0.014, 0.306, dk, 0, y - 0.007, 0, torso);
    for (const sx of [-0.15, 0.15]) kp(0.2, 0.02, 0.2, shirt, sx, 0.68, 0, torso);
  }
  kp(0.52, 0.2, 0.32, shorts, 0, -0.08, 0, torso);
  const head = new THREE.Group(); head.position.set(0, 0.72, 0.05); torso.add(head);
  kp(0.22, 0.24, 0.22, skin, 0, 0, 0, head); kp(0.3, 0.14, 0.3, helmet, 0, 0.2, 0, head); kp(0.31, 0.05, 0.31, jersey2, 0, 0.17, 0, head);
  const mkArm = sx => {
    const a = new THREE.Group(); a.position.set(sx, ARM.sh[0], ARM.sh[1]); torso.add(a); kp(0.13, ARM.L1 + 0.03, 0.13, shirt, 0, -ARM.L1, 0, a);
    const f = new THREE.Group(); f.position.set(0, -ARM.L1, 0); a.add(f); kp(0.12, ARM.L2, 0.12, shirt, 0, -ARM.L2 + 0.04, 0, f); kp(0.14, 0.11, 0.14, 0x1a1a1a, 0, -ARM.L2 - 0.055, 0, f);
    a.userData.fore = f; a.rotation.x = -0.95; return a;
  };
  const armL = mkArm(-0.3), armR = mkArm(0.3);
  // gambe vere (patch «movimento», dic 2026): coscia e stinco che seguono i pedali sul cerchio della pedivella
  const leg2 = [], cranks = [];
  for (const sx of [-0.14, 0.14]) {
    const th = new THREE.Group(); kp(0.17, LEG.th, 0.17, shorts, 0, -LEG.th, 0, th); lean.add(th);
    const sh = new THREE.Group(); kp(0.12, LEG.sh, 0.12, skin, 0, -LEG.sh, 0, sh); kp(0.13, 0.1, 0.13, 0xf4f1ff, 0, -LEG.sh + 0.02, 0, sh); kp(0.12, 0.07, 0.26, 0x1a1a1a, 0, -LEG.sh - 0.06, 0.05, sh); lean.add(sh);
    const c = new THREE.Group(); c.position.set(Math.sign(sx) * bk.crankX, LEG.bb[0], LEG.bb[1]); c.add(new THREE.Mesh(B.cranks[sx < 0 ? 1 : 0], vmat())); lean.add(c);   // lato catena: -x
    leg2.push({ th, sh, sx }); cranks.push(c);
  }
  const bottle = kp(0.075, 0.2, 0.075, spec.bottleColor || 0x4bc4ff, 0, DRINK.mouth[0], DRINK.mouth[1], head); bottle.rotation.x = DRINK.ang; bottle.visible = false;   // borraccia del gesto «bere»: beccuccio alla bocca
  g.userData = { legs, leg2, cranks, torso, head, armL, armR, lean, bottle, dtBottle, wheels, wheelR: R * scale, hoods: bk.hoods, drops: bk.drops, hx: bk.hx };
  g.scale.setScalar(scale); blob(1.0, g); pedal(g.userData, 0); pose(g.userData, 'sit'); return g;
}
/** misure delle gambe (m, nel gruppo della bici: y in alto, z avanti): coscia, stinco, pedivella, movimento centrale, anca seduti e in piedi */
export const LEG = { th: 0.46, sh: 0.44, crank: 0.17, bb: [0.3, -0.2], hipSit: [0.97, -0.31], hipStand: [1.05, -0.07] };
/** pedalata: pedivelle a ph (rad, 0 = pedale destro in alto, cresce in avanti) e ogni piede sul suo pedale, ginocchio in avanti; in piedi l'anca sale e va avanti */
export function pedal(u, ph, stand = false) {
  if (!u || !u.leg2) return;
  const [hy, hz] = stand ? LEG.hipStand : LEG.hipSit, L1 = LEG.th, L2 = LEG.sh;
  u.leg2.forEach((L, i) => {
    const a = ph + (L.sx > 0 ? 0 : Math.PI); u.cranks[i].rotation.x = a;
    let dy = LEG.bb[0] + LEG.crank * Math.cos(a) - hy, dz = LEG.bb[1] + LEG.crank * Math.sin(a) - hz, d = Math.hypot(dy, dz);
    const dmax = L1 + L2 - 0.005; if (d > dmax) { dy *= dmax / d; dz *= dmax / d; d = dmax; }            // pedale troppo lontano (in piedi, in basso): gamba tesa
    const al = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), uy = dy / d, uz = dz / d;
    const ky = uy * Math.cos(al) + uz * Math.sin(al), kz = -uy * Math.sin(al) + uz * Math.cos(al);      // direzione della coscia: ruotata verso l'avanti
    const Ky = hy + L1 * ky, Kz = hz + L1 * kz, sy = (hy + dy - Ky) / L2, sz = (hz + dz - Kz) / L2;
    L.th.position.set(L.sx, hy, hz); L.th.rotation.set(Math.atan2(-kz, -ky), 0, 0);      // set intero: footDown usa i quaternioni
    L.sh.position.set(L.sx, Ky, Kz); L.sh.rotation.set(Math.atan2(-sz, -sy), 0, 0);
  });
}
/** piede a terra (v30, fermo per la foratura sul bordo destro): la bici è piegata di `tilt` rad verso destra (-x, lato catena)
 *  e la gamba destra scende a terra di lato, ginocchio in avanti; l'altra resta sul pedale. Da chiamare dopo pedal(). */
export const FOOT = { x: -0.36, y: 0.03, dz: 0.12 };
export function footDown(u, tilt) {
  const L = u && u.leg2 && u.leg2.find(l => l.sx < 0); if (!L) return;
  const [hy, hz] = LEG.hipSit, L1 = LEG.th, L2 = LEG.sh, c = Math.cos(tilt), s = Math.sin(tilt);
  const H = new THREE.Vector3(L.sx, hy, hz), F = new THREE.Vector3(FOOT.x * c + FOOT.y * s, -FOOT.x * s + FOOT.y * c, hz + FOOT.dz);   // piede: da terra al gruppo piegato
  const D = F.sub(H); let d = D.length(); const dmax = L1 + L2 - 0.005; if (d > dmax) { D.multiplyScalar(dmax / d); d = dmax; }
  const al = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), u0 = D.clone().normalize();
  const ax = new THREE.Vector3().crossVectors(u0, new THREE.Vector3(0, 0, 1)).normalize(), kd = u0.clone().applyAxisAngle(ax, al);   // coscia ruotata verso l'avanti
  const K = H.clone().addScaledVector(kd, L1), sd = H.clone().add(D).sub(K).normalize(), down = new THREE.Vector3(0, -1, 0);
  L.th.position.copy(H); L.th.quaternion.setFromUnitVectors(down, kd);
  L.sh.position.copy(K); L.sh.quaternion.setFromUnitVectors(down, sd);
}
/** testo in un fumetto (sprite) */
export function bubbleSprite(text, color = '#f4f1ff', ink = '#14102c') {
  if (SMOOTH) {                       // Realistico: fumetto tondo, carattere di sistema, bordi morbidi
    const c = document.createElement('canvas'); c.width = 320; c.height = 104; const g = c.getContext('2d'); g.fillStyle = color;
    g.beginPath(); g.moveTo(40, 8); g.arcTo(312, 8, 312, 76, 32); g.arcTo(312, 76, 8, 76, 32); g.lineTo(178, 76); g.lineTo(160, 100); g.lineTo(142, 76); g.arcTo(8, 76, 8, 8, 32); g.arcTo(8, 8, 312, 8, 32); g.closePath(); g.fill();
    g.fillStyle = ink; g.font = '600 38px system-ui, "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 160, 43);
    const t = new THREE.CanvasTexture(c); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); s.scale.set(2.2, 0.72, 1); s.renderOrder = 10; return s;
  }
  const c = document.createElement('canvas'); c.width = 160; c.height = 48; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(2, 2, 156, 34); g.fillRect(0, 4, 160, 30); g.fillRect(70, 36, 14, 8);
  g.fillStyle = ink; g.font = '16px "Press Start 2P", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 80, 20);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); s.scale.set(2.2, 0.66, 1); s.renderOrder = 10; return s;
}

/* ---------- sprite pixel-art (HD-2D) ---------- */
export function tex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; draw((x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); }, g); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; return t; }
export function sprite(t, w, h, y0 = 0) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, alphaTest: 0.4, fog: true })); s.center.set(0.5, 0); s.scale.set(w, h, 1); s.position.y = y0; return s; }
export function makeSprites() {
  const S = {};
  S.tree = tex(32, 40, R => { R(14, 26, 4, 14, '#6b4a2b'); R(4, 6, 24, 22, '#2e8b2e'); R(8, 0, 16, 10, '#3aa43a'); R(4, 14, 6, 10, '#237023'); R(20, 10, 6, 6, '#58c058'); });
  S.cyp = tex(16, 48, R => { R(6, 40, 4, 8, '#5a4a2a'); R(3, 8, 10, 34, '#3d5a2a'); R(5, 2, 6, 10, '#4d6e34'); R(3, 8, 3, 34, '#2f4720'); });
  S.pine = tex(32, 48, R => { R(14, 38, 4, 10, '#4a3320'); R(2, 26, 28, 14, '#1f4d36'); R(6, 14, 20, 14, '#26603f'); R(10, 4, 12, 12, '#1f4d36'); R(14, 0, 4, 4, '#f4f8ff'); });
  S.house = tex(64, 48, R => { R(6, 18, 52, 30, '#e8d8b8'); R(0, 6, 64, 14, '#b8553a'); R(6, 0, 52, 8, '#c8654a'); R(28, 28, 10, 20, '#6b4a2b'); R(44, 24, 8, 8, '#7ab0d8'); R(12, 24, 8, 8, '#7ab0d8'); });
  // casa lombarda (intonaco caldo, persiane verdi, coppi) e chiesa col campanile di mattoni: il paese di giorno (scelta di Elia)
  S.casa = ['#e6c98e', '#dcae7f', '#e8d9bd', '#d8a18c', '#c9876a', '#e9e2d2'].map(wl => tex(40, 40, R => { R(0, 8, 40, 32, wl); R(0, 2, 40, 7, '#b5583c'); R(2, 0, 36, 3, '#c8654a'); R(0, 34, 40, 6, '#9a8a72');
    for (const y of [12, 22]) for (const x of [5, 17, 29]) { R(x, y, 6, 7, '#2c3136'); R(x - 2, y, 2, 7, '#4d7a4a'); R(x + 6, y, 2, 7, '#4d7a4a'); } R(17, 31, 6, 9, '#5a3e2a'); }));
  S.chiesa = tex(48, 72, R => { R(0, 40, 30, 32, '#eee5d0'); R(3, 33, 24, 8, '#eee5d0'); R(8, 28, 14, 6, '#eee5d0'); R(12, 54, 6, 18, '#4f3524'); R(11, 43, 8, 8, '#2c3136');
    R(32, 8, 12, 64, '#b26b4b'); R(31, 22, 14, 2, '#d6ccb8'); R(34, 12, 8, 7, '#241e1a'); R(33, 2, 10, 6, '#a94f36'); R(37, 0, 2, 3, '#3a3a3a'); R(35, 26, 6, 6, '#f2efe6'); });
  S.lamp = tex(16, 48, R => { R(7, 6, 2, 42, '#555'); R(7, 4, 8, 2, '#555'); R(12, 6, 4, 4, '#ffe9a0'); });
  S.cow = tex(40, 24, R => { R(4, 4, 28, 12, '#f4f1ff'); R(8, 4, 10, 6, '#2a2a3a'); R(30, 2, 8, 10, '#f4f1ff'); R(36, 8, 3, 3, '#e8a0a0'); for (const x of [6, 10, 24, 28]) R(x, 16, 3, 8, '#f4f1ff'); });
  S.sheep = tex(28, 18, R => { R(2, 3, 20, 10, '#f0ece0'); R(20, 4, 6, 6, '#3a3a44'); for (const x of [4, 8, 16, 19]) R(x, 13, 2, 5, '#3a3a44'); });
  S.goat = tex(28, 22, R => { R(3, 6, 18, 8, '#d8d0c0'); R(18, 2, 7, 8, '#d8d0c0'); R(22, 0, 2, 4, '#6b4a2b'); for (const x of [4, 7, 16, 19]) R(x, 14, 2, 8, '#d8d0c0'); });
  S.bush = tex(24, 16, R => { R(0, 6, 24, 10, '#2f7a30'); R(4, 0, 16, 8, '#3e9a3c'); });
  S.rock = tex(32, 20, R => { R(0, 6, 32, 14, '#7a7a88'); R(6, 0, 20, 8, '#8c8c9a'); });
  S.hay = tex(24, 20, R => { R(0, 2, 24, 18, '#d8b84a'); R(0, 10, 24, 2, '#a8882a'); });
  S.flower = tex(24, 16, R => { for (let i = 0; i < 5; i++) { R(2 + i * 5, 6, 1, 10, '#2f7a30'); R(1 + i * 5, 3 + (i % 2) * 2, 3, 3, ['#ff5a5f', '#ffd24a', '#f4f1ff', '#c06aff', '#ff9ad0'][i]); } });
  S.fence = tex(48, 14, R => { for (let i = 0; i < 6; i++) R(2 + i * 8, 0, 2, 14, '#8a6a42'); R(0, 3, 48, 2, '#a8884e'); R(0, 8, 48, 2, '#a8884e'); });
  S.vine = tex(40, 14, R => { for (let i = 0; i < 4; i++) R(i * 10, 2, 8, 12, i % 2 ? '#4f7a2a' : '#5d8a32'); });
  S.ped = c => tex(12, 28, R => { R(2, 14, 3, 14, '#2a3050'); R(7, 14, 3, 14, '#2a3050'); R(1, 6, 10, 10, c); R(3, 0, 6, 6, '#f0b890'); R(3, 0, 6, 2, '#3a2a1a'); });
  S.car = (c, f) => tex(40, 24, R => { R(2, 10, 36, 10, c); R(8, 2, 24, 10, c); R(10, 4, 20, 6, f ? '#9fd4ff' : '#27324a'); R(2, 20, 6, 4, '#111'); R(32, 20, 6, 4, '#111'); R(4, 12, 6, 3, f ? '#fff6b0' : '#ff3030'); R(30, 12, 6, 3, f ? '#fff6b0' : '#ff3030'); });
  // auto vista di lato, col muso a destra (right = true) o a sinistra: per chi attraversa e per chi gira in rotonda
  S.carSide = (c, right) => tex(48, 20, R0 => { const R = (x, y, w, h, col) => R0(right ? x : 48 - x - w, y, w, h, col);
    R(2, 8, 44, 8, c); R(12, 2, 22, 7, c); R(14, 3, 8, 5, '#9fd4ff'); R(24, 3, 8, 5, '#9fd4ff'); R(6, 13, 7, 7, '#111'); R(34, 13, 7, 7, '#111'); R(8, 15, 3, 3, '#888'); R(36, 15, 3, 3, '#888'); R(43, 9, 3, 2, '#fff6b0'); R(2, 9, 2, 2, '#ff3030'); });
  S.bikeNpc = (c, fr) => tex(16, 32, R => { R(7, 14, 2, 18, '#15131f'); R(7, 14, 2, 6, fr); R(4, 8, 8, 10, c); R(5, 2, 6, 6, '#f0b890'); R(4, 0, 8, 3, '#f4f1ff'); R(5, 18, 2, 8, '#1a1a28'); R(9, 18, 2, 8, '#1a1a28'); });
  // mezzi visti da dietro (front = false) o di fronte: 1 px = 10 cm, larghi e alti quanto la loro scatola (VEH_PX)
  S.veh = (b, c, f) => { const [w, h] = VEH_PX[b] || VEH_PX.berlina, gl = f ? '#6f93b3' : '#27313b', lc = f ? '#fff4d6' : '#d42a22', T = '#2b2c30', K = '#141416';
    return tex(w, h, R => {
      if (b === 'moto') { R(3, h - 6, 3, 6, K); R(0, 7, w, 1, T); R(1, h - 10, 2, 5, '#22242a'); R(6, h - 10, 2, 5, '#22242a'); R(1, 4, 7, 6, '#2a2d33'); R(2, 0, 5, 4, c); R(3, h - 8, 3, 1, lc); return; }
      if (b === 'furgone' || b === 'camion' || b === 'bus') {
        const top = b === 'camion' && f ? 5 : 0;
        if (b === 'camion' && !f) { R(0, 0, w, h - 6, '#dedfdc'); R(Math.floor(w / 2), 1, 1, h - 8, '#9a9a96'); }
        else { if (top) R(1, 0, w - 2, top, '#dedfdc'); R(0, top, w, h - 3 - top, c); }
        if (b === 'bus') { if (f) { R(1, 1, w - 2, 3, '#111'); R(3, 2, w - 6, 1, '#ffb020'); R(1, 5, w - 2, 14, gl); } else { R(3, 5, w - 6, 8, gl); R(5, h - 10, w - 10, 4, T); } }
        if (b === 'furgone') { if (f) R(1, 5, w - 2, 7, gl); else { R(2, 4, 7, 4, gl); R(w - 9, 4, 7, 4, gl); R(Math.floor(w / 2), 3, 1, h - 8, '#9a9a96'); } }
        if (b === 'camion' && f) R(2, top + 3, w - 4, 9, gl);
        R(0, h - 5, w, 2, T); R(1, h - 8, 3, 2, lc); R(w - 4, h - 8, 3, 2, lc); R(1, h - 3, 4, 3, K); R(w - 5, h - 3, 4, 3, K); return;
      }
      R(1, 0, w - 2, 1, c); R(1, 1, w - 2, h - 10, gl); R(1, 1, 1, h - 10, c); R(w - 2, 1, 1, h - 10, c);       // tetto, vetro e montanti
      R(0, h - 9, w, 6, c); R(1, h - 8, 3, 2, lc); R(w - 4, h - 8, 3, 2, lc); R(Math.floor(w / 2) - 2, h - 5, 4, 1, '#f2f2ee');
      R(0, h - 3, w, 1, T); R(1, h - 3, 3, 3, K); R(w - 4, h - 3, 3, 3, K);
    }); };
  S.tractor = tex(40, 28, R => { R(4, 10, 28, 12, '#c8301e'); R(10, 2, 14, 10, '#8ab4c8'); R(0, 12, 10, 16, '#1a1a22'); R(28, 16, 10, 12, '#1a1a22'); });
  return S;
}
