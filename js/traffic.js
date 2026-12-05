// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Traffico con stato (patch «movimento», 4 dic 2026, scelte di Elia). Ogni mezzo ha posizione, velocità e riga di marcia sue:
// - avanti/indietro: IDM (Intelligent Driver Model): accelera verso la velocità che vuole, frena dietro a chi va più piano;
// - di lato: resta sulla sua riga; per superare si sposta solo se dietro, accanto e di fronte è libero, passa largo
//   (auto e trattori 1,5 m dai ciclisti) e poi rientra; se di fronte arriva qualcuno rinuncia e resta dietro;
// - il ciclista vero (rider) non sceglie la velocità (la fanno i watt): si sposta per superare, prende la scia
//   e, se davanti c'è qualcosa che non può superare, frena (frenata virtuale, scelta di Elia).
// Coordinate: s = metri lungo il giro (0…L), dir = +1 nel mio senso / -1 contromano, x = metri a destra della mezzeria.
// Nessuna dipendenza dal disegno: si prova in Node.

export const RH = 3.8;                                                        // mezza strada (m)
export const SIZE = { car: [2.1, 1.05], tractor: [1.8, 0.95], bike: [0.9, 0.35], rider: [0.9, 0.35] };      // mezza lunghezza, mezza larghezza (m)
export const HOME = { car: 1.9, tractor: 2.75, bike: 2.8, rider: 2.8 };      // riga di marcia nel mio senso (m a destra della mezzeria); contromano è speculare
/** carrozzerie dei mezzi a motore (patch «mondo», scelta di Elia: mix italiano, nessun marchio). Per il traffico sono tutti 'car' (stesse regole),
 *  ognuno con la sua scatola: mezza lunghezza hl, mezza larghezza hw, altezza h (m); v0 = quanto va rispetto a un'auto, idm/latv = come accelera e si sposta.
 *  Il modello 3D, lo sprite e il disegno 2D non escono mai dalla scatola (test/mezzi.test.js). */
export const BODY = {
  utilitaria: { hl: 1.85, hw: 0.85, h: 1.55, v0: 0.95 },
  berlina: { hl: 2.1, hw: 1.05, h: 1.45, v0: 1 },
  sw: { hl: 2.35, hw: 1.0, h: 1.5, v0: 1 },                                   // station wagon
  furgone: { hl: 2.75, hw: 1.05, h: 2.5, v0: 0.93, idm: 'van' },
  camion: { hl: 4.6, hw: 1.25, h: 3.4, v0: 0.82, idm: 'heavy', latv: 0.9 },
  bus: { hl: 6.05, hw: 1.3, h: 3.1, v0: 0.75, idm: 'heavy', latv: 0.9 },       // autobus di città: solo in paese (scene.js)
  moto: { hl: 1.1, hw: 0.45, h: 1.7, v0: 1.08, idm: 'moto' }
};
const IDM = { car: { a: 1.6, b: 2.6, s0: 2.5, T: 1.1 }, van: { a: 1.3, b: 2.5, s0: 2.5, T: 1.2 }, heavy: { a: 0.8, b: 2.0, s0: 3, T: 1.5 }, moto: { a: 2.2, b: 3.0, s0: 2, T: 0.9 }, tractor: { a: 0.7, b: 2.2, s0: 2.5, T: 1.4 }, bike: { a: 0.9, b: 2.6, s0: 0.9, T: 0.6 }, group: { a: 1.0, b: 2.8, s0: 0.45, T: 0.2 } };
const LATV = { car: 1.4, tractor: 0.6, bike: 0.7, rider: 0.8 };              // spostamento laterale massimo (m/s)
const isBike = t => t === 'bike' || t === 'rider';
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const wrapD = (d, L) => ((d + L / 2) % L + L) % L - L / 2;

/** distanza laterale (m) che chi è di tipo a tiene da b quando gli passa accanto */
export function clearance(a, b) {
  if (b === 'island') return 0.25;
  if (b === 'ring') return 0.1;                         // auto della rotonda: aspetta appena fuori dalla corsia (scatola larga perché è di traverso)
  if (b === 'ped') return 0.6;
  if (b === 'box') return 0.4;
  if (!isBike(a) && isBike(b)) return 1.5;              // auto e trattori passano i ciclisti a 1,5 m
  if (isBike(a) && isBike(b)) return 0.75;
  if (isBike(a)) return 0.9;                            // ciclista accanto a un'auto o a un trattore
  return 0.6;
}

/** IDM: accelerazione di chi va a v e vuole v0, con davanti uno a distanza gap (m) che va a vL nel suo verso (anche negativa = viene incontro) */
export function idm(v, v0, gap, vL, p) {
  const free = 1 - Math.pow(Math.max(0, v) / Math.max(0.1, v0), 4);
  if (gap == null) return p.a * free;
  const dv = v - vL, ss = p.s0 + Math.max(0, v * p.T + v * dv / (2 * Math.sqrt(p.a * p.b)));
  return p.a * (free - (ss / Math.max(0.05, gap)) ** 2);
}

/** box sulla strada: { s, x, hl, hw, v (≥0), dir (+1, -1, 0 = fermo/di traverso), type, ref, only (vale solo per chi va in quel verso), grp,
 *  obst (ostacolo fermo da aggirare: cantiere), soft + key (linea del semaforo giallo/rosso: chi è troppo vicino per fermarsi passa) } */
const inWay = (a, b, x = a.x) => Math.abs(x - b.x) < a.hw + b.hw + clearance(a.type, b.type) - 0.01;
const along = (a, b) => b.v * b.dir * a.dir;
/** stesso oggetto sulla strada (i box fissi si rifanno a ogni passo: conta chi li ha creati) */
const same = (b, c) => b === c || (b.ref != null && b.ref === c.ref);
const inList = (list, b) => !!list && list.some(c => same(b, c));
const ONC = 0.3;                                                              // chi viene incontro si incrocia a 0,3 m
/** chi sta davanti ad a nella sua riga (o nella riga x): { b, gap, vL } oppure null. skip: box da non contare (la fila che si sta superando) */
export function leaderOf(a, boxes, L, x = a.x, look = 160, skip = null) {
  let best = null, bd = Infinity;
  for (const b of boxes) {
    if (b.ref === a || (b.only && b.only !== a.dir)) continue;
    const dz = wrapD(b.s - a.s, L) * a.dir;
    if (dz <= 0 || dz > look || dz >= bd) continue;
    const gap = dz - a.hl - b.hl;
    if (gap < -0.5 && a.v < 0.5 && (b.v || 0) < 0.5 && Math.abs(x - b.x) >= a.hw + b.hw) continue;      // fermi tutti e due e già accanto (senza toccarsi): si va avanti piano (prima trattore e bici affiancati si aspettavano a vicenda per sempre)
    if (b.dir === -a.dir) {
      // chi viene incontro (o è fermo) sulla mia riga mentre supera: ci si incrocia a 0,3 m e conta solo se è vicino davvero; prima ci si stringe al bordo e lui rientra
      if (Math.abs(x - b.x) >= a.hw + b.hw + ONC || (b.v > 0.3 && gap > 12 && gap / (a.v + b.v + 0.1) > 3.5)) continue;
    } else if (!inWay(a, b, x)) continue;
    if (b.soft) {                                                             // semaforo giallo o rosso: si decide una volta sola se fermarsi o passare
      if (a.softGo === b.key) continue;
      if (a.softStop !== b.key) { if (gap < (a.v || 0) ** 2 / 6) { a.softGo = b.key; continue; } a.softStop = b.key; }
    }
    if (skip && inList(skip, b)) continue;
    bd = dz; best = b;
  }
  return best ? { b: best, gap: bd - a.hl - best.hl, vL: along(a, best) } : null;
}
/** velocità laterale massima adesso (le auto da ferme sterzano poco) */
const latSpeed = a => (a.latv || LATV[a.type]) * (a.type === 'car' ? clamp(a.v / 7, 0.65, 1.3) : 1);
/** uscita dalla fila: chi deve ancora spostarsi di lato per non toccare l'ostacolo davanti non ci arriva prima di esserne fuori (parte piano e sterza) */
function creepV(a, lc) {
  const need = a.hw + lc.b.hw + clearance(a.type, lc.b.type) - Math.abs(a.x - lc.b.x), tl = Math.max(0, need) / (0.6 * latSpeed(a));
  const v = Math.max(0, lc.vL) + Math.max(0, lc.gap - 0.4) / Math.max(0.3, tl);
  return isBike(a.type) && lc.gap > 0.05 ? Math.max(0.6, v) : v;      // una bici gira attorno a un ostacolo anche quasi da ferma
}
/** chi viene incontro sta sulla mia riga davanti (mi sta superando contro)? Allora mi stringo verso il bordo */
function oncomingOn(a, boxes, L, x) {
  for (const b of boxes) {
    if (b.dir !== -a.dir || b.ref === a) continue;
    const dz = wrapD(b.s - a.s, L) * a.dir; if (dz <= 0 || dz > 140) continue;
    if (Math.abs(x - b.x) < a.hw + b.hw + ONC) return true;
  }
  return false;
}
/** mezzi lenti in fila davanti, da superare tutti insieme (non c'è posto per rientrare tra uno e l'altro) */
function chainFrom(a, first, boxes, L, vPass) {
  const chain = [first], room = a.hl * 2 + (a.type === 'car' ? 12 : 4);
  for (let i = 0; i < 8; i++) {
    const last = chain[chain.length - 1], dl = wrapD(last.s - a.s, L) * a.dir;
    let nx = null, nd = Infinity;
    for (const b of boxes) {
      if (b.ref === a || inList(chain, b) || (b.only && b.only !== a.dir) || b.dir === -a.dir) continue;
      const dz = wrapD(b.s - a.s, L) * a.dir; if (dz <= dl || dz >= nd) continue;
      if (!inWay(a, b)) continue;
      nd = dz; nx = b;
    }
    if (!nx || nd - dl - last.hl - nx.hl > room || along(a, nx) > vPass - 0.4) break;
    chain.push(nx);
  }
  return chain;
}
/** riga su cui passare a sinistra (nel proprio verso) di tutta la fila */
function passX(a, chain) {
  let x = a.dir > 0 ? Infinity : -Infinity;
  for (const b of chain) { const c = b.hw + clearance(a.type, b.type) + a.hw + 0.08; x = a.dir > 0 ? Math.min(x, b.x - c) : Math.max(x, b.x + c); }      // +8 cm: la molla ci arriva davvero (prima si fermava a un soffio dal bordo dell'ostacolo)
  return x;
}
/** la manovra di sorpasso sulla riga xp è sicura? (nessuno accanto o che arriva da dietro sulla riga, nessuno di fronte entro il tempo, niente di fermo davanti) */
function passClear(a, chain, xp, boxes, L, vPass, onlyFront = false) {
  const around = chain.every(b => b.obst);                                         // si aggira un cantiere restando nella propria corsia
  const lo = Math.min(a.x, xp), hi = Math.max(a.x, xp), first = chain[0], last = chain[chain.length - 1];
  const dFirst = wrapD(first.s - a.s, L) * a.dir, dLast = wrapD(last.s - a.s, L) * a.dir, vC = Math.min(...chain.map(b => along(a, b)));
  const D = dLast - dFirst + (dFirst - a.hl - first.hl) + a.hl * 2 + first.hl + last.hl + (a.type === 'car' ? 14 : 5);
  const Tm = D / Math.max(0.5, vPass - vC) + Math.abs(xp - a.x) / (a.latv || LATV[a.type]) + 1;
  if (Tm > 40) return false;
  for (const b of boxes) {
    if (b.ref === a || inList(chain, b) || (b.only && b.only !== a.dir)) continue;
    const dz = wrapD(b.s - a.s, L) * a.dir, gl = b.x < lo ? lo - b.x : b.x > hi ? b.x - hi : 0;
    if (b.dir === -a.dir) {                                                        // di fronte: deve restare lontano finché la manovra non è finita
      if (Math.abs(xp - b.x) >= a.hw + b.hw + clearance(a.type, b.type) || dz < -(a.hl + b.hl)) continue;
      if ((dz - a.hl - b.hl) / Math.max(0.5, vPass + b.v) < Tm + 1.5) return false;
      continue;
    }
    if (onlyFront) continue;                                                       // a manovra iniziata conta solo chi arriva di fronte: chi è dietro frena
    if (gl >= a.hw + b.hw + Math.max(clearance(a.type, b.type), clearance(b.type, a.type))) continue;
    if (dz < 0 && inWay(a, b) && (around || Math.abs(xp - b.x) >= a.hw + b.hw + clearance(a.type, b.type))) continue;   // chi mi segue sulla mia riga: frena lui (dietro a un cantiere è comunque in coda dietro a me)
    if (Math.abs(dz) < a.hl + b.hl + (dz < 0 && inWay(a, b) ? 0 : 0.5)) return false;   // qualcuno accanto, sulla riga dove andrei (chi mi segue in fila a pochi cm non conta)
    if (dz < 0) { if (around && a.type === 'rider') continue;                      // in allenamento il ciclista che scansa un cantiere ha la precedenza: chi è dietro frena
      if (dz > -45 && b.v * Math.abs(b.dir) > a.v + 0.3 && -dz - a.hl - b.hl < (b.v - a.v) * 3 + 4) return false; continue; }   // da dietro arriva qualcuno più veloce
    if (around && b.dir === a.dir && b.v > 1) continue;                               // attorno al cantiere si può andare dietro a uno più lento che lo sta già aggirando
    if (dz < D + 10 && along(a, b) < vPass - 1) return false;                         // davanti, sulla riga di sorpasso, qualcosa di lento o fermo
  }
  return true;
}
/** si sorpassa solo se si deve (davanti è lento) e si può (la riga di sorpasso è libera abbastanza a lungo) */
function tryPass(a, lead, boxes, L, vPass, ctx) {
  if (!lead || lead.b.grp && lead.b.grp === a.grp) return false;
  const full = chainFrom(a, lead.b, boxes, L, vPass), k = full.findIndex(b => !b.obst);
  // davanti c'è un cantiere e dopo una bici che lo sta aggirando: se non si può superare tutto, si aggira solo il cantiere e poi si sta dietro alla bici (prima si aspettava fermi che di fronte si liberasse tutta la corsia)
  for (const chain of k > 0 ? [full, full.slice(0, k)] : [full]) {
    const xp = passX(a, chain);
    if (a.dir * xp < a.hw - RH + 0.2) continue;                                       // non c'è posto sulla strada
    if (!chain.every(b => b.obst)) {
      if (ctx.noPass(a, xp)) continue;                                                // incroci, rotonde, immissioni: lì non si sorpassa (in corsia propria i ciclisti sì); un cantiere invece si aggira sempre
      // e si sorpassa solo se si finisce in tempo, prima di un punto dove non si può (prima un trattore superava un altro trattore a 1 km/h di differenza e restava affiancato fino alla rotonda)
      const last = chain[chain.length - 1], vC = Math.max(0, Math.min(...chain.map(b => along(a, b))));
      const T = (wrapD(last.s - a.s, L) * a.dir + a.hl + last.hl + 6) / Math.max(0.05, vPass - vC);
      if (a.type !== 'rider' && (T > 25 || ctx.noPass({ ...a, s: a.s + a.dir * vPass * T }, xp))) continue;     // il ciclista vero no: lui ha la precedenza e resterebbe in coda dietro a ogni fila
    }
    if (!passClear(a, chain, xp, boxes, L, vPass)) continue;
    a.st = 'pass'; a.chain = chain; a.xp = xp; a.pt = 0; return true;
  }
  return false;
}
/** durante il sorpasso: aggiorna la riga, rinuncia se serve, rientra quando ha superato tutta la fila */
function keepPassing(a, boxes, L, vPass, ctx) {
  // la fila con le posizioni di adesso (i box fissi si rifanno a ogni passo); chi non c'è più esce dalla fila
  const chain = a.chain = a.chain.map(c => boxes.find(b => same(b, c))).filter(b => b && b.ref !== a);
  const stop = () => { a.st = 'line'; a.chain = null; a.cool = isBike(a.type) ? 1.5 : 2.5; };
  if (!chain.length) { a.st = 'line'; a.chain = null; return; }
  while (chain.length > 1 && wrapD(chain[0].s - a.s, L) * a.dir < -(a.hl + chain[0].hl + 6)) chain.shift();      // quelli già superati escono dalla fila
  const first = chain[0], last = chain[chain.length - 1];
  a.pt += 1; a.xp = passX(a, chain);
  const dFirst = wrapD(first.s - a.s, L) * a.dir, dLast = wrapD(last.s - a.s, L) * a.dir;
  // rinuncia: prima di affiancarsi al primo, se di fronte arriva qualcuno che non lascerebbe finire la manovra
  if (a.dir * a.xp < a.hw - RH + 0.05) {                                              // la fila si è allargata fino al bordo: o si rinuncia o si resta sulla strada
    if (dFirst > a.hl + first.hl - 0.5) return stop();
    a.xp = a.dir * (a.hw - RH + 0.05);
  }
  if (dFirst > a.hl + first.hl - 0.5 && !passClear(a, chain, a.xp, boxes, L, vPass, true)) return stop();
  if (a.pt > 60 * 60 && dFirst > a.hl + first.hl) return stop();                     // troppo a lungo: si rinuncia, ma mai accanto a ciò che si sta superando
  if (a.pt > 60 && dFirst > a.hl + first.hl - 0.5 && along(a, first) > vPass + 0.05) return stop();    // chi è davanti va più forte di me e non l'ho ancora affiancato: torno in fila dietro (in scia) invece di restare largo
  // sulla riga di sorpasso c'è un altro ostacolo lento o fermo (es. il cantiere dopo la bici che sto superando): si supera anche quello, più largo
  const lp = leaderOf(a, boxes, L, a.xp, 40, chain);
  if (lp && lp.b.dir !== -a.dir && lp.vL < vPass - 0.4) {
    const ext = [...chain, lp.b], xe = passX(a, ext);
    // allargando la manovra si guarda anche chi è accanto o arriva da dietro sulla fascia nuova (5 dic 2026: un'auto che aggirava un cantiere allargava
    // il sorpasso fin nella corsia opposta e si spostava davanti al ciclista che la stava già superando)
    if (a.dir * xe >= a.hw - RH + 0.2 && (ext.every(b => b.obst) || !ctx.noPass(a, xe)) && passClear(a, ext, xe, boxes, L, vPass, false)) {
      chain.push(lp.b); chain.sort((p, q) => wrapD(p.s - a.s, L) * a.dir - wrapD(q.s - a.s, L) * a.dir); a.xp = xe;
      return keepPassing.call(null, a, boxes, L, vPass, ctx);
    }
    // non si può allargare: dietro a uno lento che va si resta sulla riga di sorpasso (lo si segue); davanti a qualcosa di fermo (isola) si rinuncia e si torna in fila
    if (lp.gap < 30 && lp.vL < 0.5 && dFirst > a.hl + first.hl - 0.5) return stop();
  }
  // davanti sulla riga di sorpasso c'è qualcosa di fermo (l'isola della rotonda): appena si è davanti all'ultimo si rientra subito, senza il solito margine (prima si restava lì e chi era superato aspettava per sempre)
  const wall = lp && lp.vL < 0.5 && lp.gap < 12;
  if (-dLast > a.hl + last.hl + (wall ? 0.3 : a.type === 'car' ? 6 : 2.5)) {          // superati tutti: si rientra se la riga di casa è libera davanti
    const home = ctx.home(a); const near = leaderOf(a, boxes, L, home, a.hl * 2 + 8);
    // un altro lento poco più avanti: si allunga il sorpasso solo se di fronte è ancora libero, altrimenti si rientra e ci si accoda (c'è posto: la fila si è scelta così)
    if (near && !inList(chain, near.b) && near.vL < vPass - 0.4 && passClear(a, [...chain, near.b], passX(a, [...chain, near.b]), boxes, L, vPass)) { chain.push(near.b); return; }
    a.st = 'line'; a.chain = null; return;
  }
}

/** un passo di tutti i mezzi. T = { L, agents, boxes (fissi o mossi da altri: incroci, rotonde, cantieri, semafori, pedoni), ctx }
 *  ctx: desired(a) velocità voluta, home(a) riga di casa, noPass(a, b) tratti dove non si sorpassa, active(a) esiste qui (es. trattori solo in campagna) */
export function stepTraffic(T, dt) {
  const { L, agents, ctx } = T, boxes = [...T.boxes];
  for (const a of agents) { a.active = ctx.active(a); if (a.active) boxes.push(a.box || (a.box = { ref: a, type: a.type, hl: a.hl, hw: a.hw, grp: a.grp })); }
  for (const a of agents) if (a.box) Object.assign(a.box, { s: a.s, x: a.x, v: a.v, dir: a.dir });
  for (const a of agents) {
    const v0 = ctx.desired(a);
    if (!a.active) { a.v = v0; a.s = ((a.s + a.dir * a.v * dt) % L + L) % L; a.x = a.xT = ctx.home(a); a.st = 'line'; a.chain = null; continue; }
    const home = ctx.home(a);
    if (a.st === 'pass') keepPassing(a, boxes, L, v0, ctx);
    let lead = leaderOf(a, boxes, L);
    if (a.st !== 'pass') {
      a.xT = home;
      if (ctx.dodge) { const dx = ctx.dodge(a); if (dx != null) a.xT = dx; }
      // chi viene incontro sta superando sulla mia corsia: mi stringo verso il bordo (come nella realtà)
      if (oncomingOn(a, boxes, L, home)) { const edge = a.dir * (RH - a.hw - 0.1); if (Math.abs(edge) > Math.abs(a.xT)) a.xT = edge; }
      const near = a.type === 'car' ? Math.max(70, a.v * 5) : Math.max(25, a.v * 5);
      const vS = a.draft ? ctx.desired({ ...a, draft: 0 }) : v0;                     // per decidere il sorpasso conta la velocità da solo: chi ti tira non lo superi solo perché in scia vai più forte
      if (lead && lead.gap < near && lead.vL < vS - (a.type === 'car' ? 1.2 : 0.4) && !(lead.b.grp && lead.b.grp === a.grp)) {
        if ((a.cool || 0) <= 0) { if (tryPass(a, lead, boxes, L, v0, ctx)) lead = null; else a.cool = 0.5; }
      }
    }
    if (a.cool > 0) a.cool -= dt;
    const pOf = l => a.grp && l && l.b.grp === a.grp ? IDM.group : IDM[a.idm] || IDM[a.type] || IDM.car;
    const accOf = l => clamp(idm(a.v, v0, l ? l.gap : null, l ? l.vL : 0, pOf(l)), -8, pOf(l).a);
    let acc, vMax = Infinity;
    if (a.st === 'pass') {
      // in sorpasso: conta chi c'è sulla riga di sorpasso e, sulla riga di adesso, chi non fa parte della fila; la fila si aggira uscendo piano
      a.xT = a.xp;
      acc = Math.min(accOf(leaderOf(a, boxes, L, a.x, 160, a.chain)), accOf(leaderOf(a, boxes, L, a.xp)));
      const lc = leaderOf(a, a.chain, L, a.x, 80); if (lc) vMax = creepV(a, lc);
    } else acc = accOf(lead);
    a.v = Math.max(0, Math.min(a.v + acc * dt, Math.max(vMax, a.v - 8 * dt)));
    const s0 = a.s;
    a.s = ((a.s + a.dir * a.v * dt) % L + L) % L;
    // di lato: molla smorzata verso la riga voluta (curva a S dolce), con velocità laterale massima
    const lv = latSpeed(a), w = a.type === 'car' ? 1.5 : 1.8;
    a.xv = clamp((a.xv || 0) + ((a.xT - a.x) * w * w - 2 * w * (a.xv || 0)) * dt, -lv, lv);
    const nx = a.x + a.xv * dt;
    // di lato non si entra in chi è accanto (prima due bici potevano finire una dentro l'altra spostandosi)
    // (conta chi è davanti o proprio accanto; chi è più indietro di mezza macchina deve aspettare lui, altrimenti ci si blocca a vicenda in rotonda)
    let blocked = false;
    for (const b of boxes) {
      if (b.ref === a || (b.only && b.only !== a.dir) || b.soft) continue;
      const dz = wrapD(b.s - a.s, L) * a.dir; if (Math.abs(dz) >= a.hl + b.hl || dz < -a.hl * 0.5) continue;
      const lim = a.hw + b.hw + 0.05;
      if (Math.abs(nx - b.x) < lim && Math.abs(nx - b.x) < Math.abs(a.x - b.x)) { blocked = true; break; }
    }
    if (blocked) a.xv = 0; else a.x = nx;
    // sicurezza: mai dentro chi sta davanti nella stessa riga (dopo il passo)
    const ld = leaderOf(a, boxes, L, a.x, a.hl + 6);
    if (ld && ld.gap < 0.12) {                                              // ci si ferma dietro, ma mai all'indietro (prima si poteva finire addosso a chi segue)
      const back = wrapD(ld.b.s - a.dir * (a.hl + ld.b.hl + 0.12) - s0, L) * a.dir;
      a.s = back > 0 ? ((ld.b.s - a.dir * (a.hl + ld.b.hl + 0.12)) % L + L) % L : s0; a.v = Math.min(a.v, Math.max(0, ld.vL));
    }
    // muso (solo disegno): segue lo spostamento di lato; da quasi fermo un mezzo non si gira (prima con max(0,8, v) a passo d'uomo girava
    // al massimo e lo spigolo usciva dalla strada); sotto 2,5 m/s il giro cala fino a zero. Il limite vero lo mette scene.js drawYaw (calcolato dopo la frenata di sicurezza: con la velocità vera)
    a.hd = Math.atan2(a.xv, Math.max(2.5, a.v)) * Math.min(1, a.v / 2.5);
    a.box && Object.assign(a.box, { s: a.s, x: a.x, v: a.v, dir: a.dir });
  }
}

/** Il ciclista vero in allenamento: riga, sorpasso, scia e frenata virtuale. R = { s, v (m/s da watt), vSolo (velocità senza scia), x, ... }
 *  restituisce { xT, capV, draft, lead } */
export function riderStep(R, T, dt, auto = true) {
  const { L, ctx } = T, boxes = T.boxes.concat(T.agents.filter(a => a.active && a.box).map(a => a.box));
  Object.assign(R, { type: 'rider', dir: 1, hl: 0.9, hw: 0.35 });
  // scia: dietro a un ciclista (entro 8 m, quasi sulla stessa riga) l'aria frena fino al 30% in meno (come Zwift, scelta di Elia)
  let draft = 0;
  for (const b of boxes) {
    if (b.type !== 'bike' || b.dir !== 1) continue;
    const gap = wrapD(b.s - R.s, L) - R.hl - b.hl; if (gap < -0.2 || gap > 8 || Math.abs(b.x - R.x) > 0.55) continue;
    draft = Math.max(draft, 0.3 * clamp((8 - gap) / 7, 0, 1));
  }
  if (!auto) { R.st = 'line'; R.chain = null; R.stuck = 0; return { xT: null, capV: Infinity, draft, lead: null }; }
  R.vSm = R.vSm == null || !(R.vSolo > 0) ? (R.vSolo || 0) : R.vSm + (R.vSolo - R.vSm) * Math.min(1, dt / 3);      // velocità da solo mediata su ~3 s: la potenza di un trainer vero balla, e i sorpassi non devono andare avanti e indietro
  const home = ctx.home(R), vPass = Math.max(R.v, R.vSm || 0), free = Object.assign(Object.create(ctx), { noPass: () => false });
  // frenati in coda (scelta di Elia, 4 dic 2026: «passa dopo 8 s»): da 5 s si passa comunque sul lato libero, anche se arriva qualcuno di fronte (lui si stringe al bordo, come nella realtà)
  const noOnc = () => boxes.filter(b => b.dir !== -1);
  if (R.st === 'pass') keepPassing(R, R.force ? noOnc() : boxes, L, vPass, R.force ? free : ctx);
  if (R.st !== 'pass') R.force = false;
  let lead = leaderOf(R, boxes, L, R.x, 120);
  if (R.st !== 'pass') {
    R.xT = home;
    if (lead && lead.gap < Math.max(25, R.v * 5) && (lead.vL < (R.vSm || R.v) - 0.25 || lead.vL < 1.5) && (R.cool || 0) <= 0) {
      // fermo da un po' dietro a qualcosa: come un ciclista vero passa anche dove le auto non sorpassano (accanto alla fila, se di fronte è libero)
      const vp = Math.max(vPass, lead.vL + 0.6);
      if (tryPass(R, lead, boxes, L, vp, (R.held || 0) > 4 ? free : ctx)) R.force = false;
      else if ((R.held || 0) > 5 && !(ctx.ring && ctx.ring(R)) && tryPass(R, lead, noOnc(), L, vp, free)) R.force = true;      // mai attorno all'isola di una rotonda
      else R.cool = 0.4;
    }
  }
  if (R.cool > 0) R.cool -= dt;
  // frenata virtuale: non si entra in chi sta davanti sulla propria riga (velocità con cui ci si ferma, o ci si accoda, a 0,6 m); vale anche se lui riparte appena più veloce di me, sennò a ruota si riaccelera di colpo dentro di lui
  const capOf = l => !l || l.gap >= 40 ? Infinity : l.gap < 0 ? Math.max(0, l.vL - 1.5) : Math.sqrt(Math.max(0, l.vL) ** 2 + 2 * 2.5 * Math.max(0, l.gap - 0.6));      // già accanto a chi ci viene davanti di lato: si resta indietro e lo si lascia rientrare
  let capV;
  if (R.st === 'pass') {
    R.xT = R.xp;
    capV = Math.min(capOf(leaderOf(R, boxes, L, R.x, 120, R.chain)), capOf(leaderOf(R, boxes, L, R.xp, 120)));
    const lc = leaderOf(R, R.chain, L, R.x, 60); if (lc) capV = Math.min(capV, creepV(R, lc));
  } else capV = capOf(lead);
  R.held = capV < 0.9 * (R.vSm || R.v) ? (R.held || 0) + dt : 0;                    // frenato da chi sta davanti (dopo 4 s passa anche dove le auto non sorpassano, dopo 5 s anche con qualcuno di fronte, dopo 8 s attraverso)
  R.stuck = capV < Math.min(1, 0.6 * (R.vSm || R.v)) ? (R.stuck || 0) + dt : 0;      // fermo davvero (sotto 1 m/s), non solo in coda che avanza piano
  // rete di sicurezza: fermo per più di 12 s (ingorgo raro) il ciclista passa comunque per 3 s, così l'allenamento non resta mai bloccato
  // e se dopo 8 s si è ancora frenati si passa attraverso, come in Zwift, finché si è dentro a chi sta davanti: le frenate restano di pochi secondi
  if (R.stuck > 8 || R.held > 8) R.ghost = Math.max(R.ghost || 0, 1);
  if (R.ghost > 0) {
    const l = leaderOf(R, boxes, L, R.x, 12); if (l && l.gap < 2) R.ghost = Math.max(R.ghost, 0.5);
    // finché si è ancora dentro a un mezzo (un camion è lungo 9 m, un autobus 12: passata la sua metà non è più «davanti») si resta fantasma
    if (boxes.some(b => b.ref !== R && !b.soft && !(b.only && b.only !== 1) && Math.abs(wrapD(b.s - R.s, L)) < R.hl + b.hl && Math.abs(b.x - R.x) < R.hw + b.hw)) R.ghost = Math.max(R.ghost, 0.3);
    R.ghost -= dt; capV = Infinity; R.stuck = 0; R.held = 0;
  }
  // di lato non si entra in chi è accanto: ci si ferma a 5 cm
  for (const b of boxes) {
    if (b.ref === R || b.soft || (b.only && b.only !== 1) || Math.abs(wrapD(b.s - R.s, L)) >= R.hl + b.hl) continue;
    const to = Math.sign(R.xT - R.x), side = Math.sign(b.x - R.x), lim = R.hw + b.hw + 0.05;
    if (!to || side !== to) continue;
    const stopAt = b.x - to * lim; if ((stopAt - R.x) * to < (R.xT - R.x) * to) R.xT = (stopAt - R.x) * to > 0 ? stopAt : R.x;
  }
  return { xT: R.xT, capV, draft, lead };
}

/** solo per i test e la revisione */
export const _internals = { chainFrom, passX, passClear, tryPass };
