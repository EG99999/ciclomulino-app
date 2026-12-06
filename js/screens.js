// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Schermate di Open Trainer: home, scelta attività, collegamento, impostazioni, storico, creatore di workout.
import { drawLogo } from './logo.js';
import { TYPES, newStep, newRep, toSession, fromBlocks, totalSeconds, check } from './creator.js';
import { REPO_URL, BUILD, VERSION, NOVITA } from './config.js';
import { RIMS, RIM_ORDER, GROUPS, GROUP_COLORS, TYRES, TYRE_TYPES, TYRE_ORDER, COCKPITS, FAMILIES, MINE, MINE_NAME, MY_DEFAULT } from './bikes.js';
import { FLAT } from './flat.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`; };
const getPath = (o, p) => p.split('.').reduce((a, k) => a && a[k], o);
const setPath = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => a[k], o); t[last] = v; };
export const KINDS = [
  ['plan', '📅', 'ALLENAMENTI', 'Il tuo piano, le prove FTP e i tuoi allenamenti, con ERG.'],
  ['create', '🛠', 'CREA UN ALLENAMENTO', 'Costruisci un allenamento: step, ripetizioni, watt o % FTP.'],
  ['free', '🚴', 'PEDALATA LIBERA', 'Pedali e basta: il trainer segue la pendenza del percorso.'],
  ['keys', '⌨', 'GIOCO CON LA TASTIERA', 'Niente trainer: guidi tu con le frecce.']
];
const ZCOL = ['#8a8aa0', '#4bc4ff', '#4be37a', '#ffd24a', '#ff9a3a', '#ff4d6d', '#c06aff'];      // colori delle zone di potenza 1-7
const GROUP = { ramp: 'plan', ftp20: 'plan' };                                                       // le prove FTP stanno nella pagina Allenamenti

export function createScreens(api) {
  const root = $('scr'); let onResize = null; let cur = 'home', tab = 'profilo', selKind = null, edit = null, bview = null;      // bview: anteprima 3D della scheda Bici (un renderer acceso solo lì)
  const park = () => { for (const [id, home] of [['cloudBox', 'cloudHome'], ['folderBox', 'folderHome']]) { const n = $(id), h = $(home); if (n && h && n.parentNode !== h) h.appendChild(n); } };

  function show(name, arg) {
    if (bview) { bview.dispose(); bview = null; }
    park(); if (onResize && name !== 'home') { removeEventListener('resize', onResize); onResize = null; } cur = name; document.body.dataset.screen = name; root.hidden = name === 'ride'; if (name === 'ride') { root.innerHTML = ''; api.onScreen && api.onScreen(name); return; }
    root.innerHTML = ''; views[name](arg); api.onScreen && api.onScreen(name);
  }
  const back = (to, label = '← INDIETRO') => `<button class="mc" data-go="${to}">${label}</button>`;
  const wire = () => root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go));

  /* ---------------- HOME ---------------- */
  function home() {
    root.innerHTML = `<div class="home">
      <div class="logowrap"><canvas id="logoCv" aria-label="Open Trainer"></canvas></div>
      <div class="homeRow"><button class="mc big" id="hGo">VAI</button><button class="mc sq" id="hSet" title="Impostazioni" aria-label="Impostazioni">⚙</button></div>
      <div class="homeSub"><button class="mc small" data-go="history">STORICO</button><button class="mc small" id="hTut">TUTORIAL</button><button class="mc small" id="hExit" title="Chiude Open Trainer">⏻ ESCI</button></div>
      <div class="ver">Open Trainer · <button class="lnk" data-go="novita" title="Novità di questa versione">versione ${VERSION} · novità</button>${api.S.name ? ' · ciao ' + esc(api.S.name) : ''} · <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer">codice sorgente (AGPL-3.0)</a></div></div>`;
    const draw = () => { const cv = $('logoCv'); if (cv) drawLogo(cv, Math.min(14, Math.max(5, Math.floor(Math.min(innerWidth * 0.82, 880) / 44)))); };
    draw(); if (onResize) removeEventListener('resize', onResize); onResize = draw; addEventListener('resize', onResize);
    $('hGo').onclick = () => show('select'); $('hSet').onclick = () => show('settings'); $('hTut').onclick = () => api.startTutorial(); $('hExit').onclick = () => api.exitApp(); wire();
  }

  /* ---------------- SCELTA ---------------- */
  function select() {
    const P = api.S.lastPick; selKind = selKind || P.kind || 'plan';
    root.innerHTML = `<div class="panel wide"><h1>COSA VUOI FARE OGGI?</h1><div class="split">
      <div class="kinds">${KINDS.map(k => k[0] === 'keys' && api.touch && api.touch() ? [k[0], '🎮', 'GIOCO', 'Niente trainer: guidi tu coi tasti a schermo.'] : k).map(k => `<button class="mc kind ${k[0] === (GROUP[selKind] || selKind) ? 'sel' : ''}" data-k="${k[0]}"><span>${k[1]}</span><b>${k[2]}</b><i>${k[3]}</i></button>`).join('')}</div>
      <div class="detail" id="selDetail"></div></div>
      <div class="nav">${back('home')}<span></span><button class="mc go" id="selNext">AVANTI → COLLEGA</button></div></div>`;
    root.querySelectorAll('.kind').forEach(b => b.onclick = () => { selKind = b.dataset.k; select(); });
    detail(); wire();
  }
  const routeOptions = (cur) => ['<option value="auto">Generato dal workout (pixel)</option>', ...api.routes().map(r => `<option value="${esc(r.id)}" ${r.id === cur ? 'selected' : ''}>${esc(r.name)} · ${(r.len / 1000).toFixed(0)} km · +${r.gain} m</option>`)].join('');
  function routeBlock(P) {
    const pl = api.places();
    return `<label class="f">Percorso<select id="rtSel">${routeOptions(api.currentRoute())}</select></label>
      <label class="f" id="stRow" ${pl.length ? '' : 'hidden'}>Partenza<select id="stSel">${pl.map(p => `<option value="${Number(p.d)}" ${+P.start === p.d ? 'selected' : ''}>${esc(p.n)} · km ${(p.d / 1000).toFixed(1)}</option>`).join('')}</select></label>`;
  }
  function bindRoute(P) {
    const rs = $('rtSel'); if (!rs) return;
    rs.onchange = async () => { P.start = 0; await api.applyRoute(rs.value); P.route = rs.value; api.saveS(); detail(); };
    const ss = $('stSel'); if (ss) ss.onchange = () => { P.start = +ss.value; api.setStart(+ss.value); api.saveS(); };
  }
  /** scheda di un allenamento: titolo, data, grafico a colori per zona, durata, potenza media, zone */
  function workoutCard(w, selected, ftp, extra = '') {
    const st = w.stats, today = new Date().toISOString().slice(0, 10);
    const when = w.date ? (w.date === today ? 'OGGI' : w.date.slice(8) + '/' + w.date.slice(5, 7)) + (w.time ? ' ' + w.time : '') : '';
    let chart = '';
    if (st && st.bars.length) { const top = Math.max(st.maxW * 1.05, ftp * 1.25, 1); chart = '<svg class="wprof" viewBox="0 0 144 36" preserveAspectRatio="none" aria-hidden="true">' + st.bars.map((b, i) => '<rect x="' + (i * 2) + '" y="' + (36 - Math.max(1.5, b.w / top * 35)).toFixed(1) + '" width="1.7" height="' + Math.max(1.5, b.w / top * 35).toFixed(1) + '" fill="' + ZCOL[b.z] + '"/>').join('') + '</svg>'; }
    const zones = st ? st.zones.map((z, i) => [i, z]).filter(([, z]) => z >= 60 && z >= st.total * 0.04).map(([i, z]) => '<i style="--zc:' + ZCOL[i] + '">Z' + (i + 1) + ' ' + fmt(z) + '</i>').join('') : '';
    const line = st && st.total ? '⏱ ' + fmt(st.total) + ' · ⌀ ' + Math.round(st.avgW) + ' W (' + Math.round(st.avgPct) + '% FTP) · max ' + Math.round(st.maxW) + ' W' : '';
    return '<button class="wcard ' + (selected ? 'sel' : '') + '" data-w="' + esc(w.id || w.kind) + '"><div class="wh"><b>' + esc(w.title) + (w.mine ? ' ✎' : '') + '</b><span>' + esc(when) + '</span></div>' + chart + '<div class="ws">' + esc(line) + extra + '</div><div class="wz">' + zones + '</div></button>';
  }
  function planDetail(box, P, ftp, next, nx) {
    const list = api.sessions(), tests = api.testList(), src = api.planSource();
    if (selKind === 'plan' && !(P.sessId && list.some(x => x.id === P.sessId)) && list.length) P.sessId = list[api.defaultSessionIndex()].id;
    const isTest = selKind === 'ramp' || selKind === 'ftp20', cur = isTest ? selKind : P.sessId;
    const hint = src === 'onedrive' ? '✓ Gli allenamenti si aggiornano da soli da OneDrive.' : src === 'cartella' ? '✓ Gli allenamenti si aggiornano da soli dalla cartella dati.' : 'Per averli in automatico collega OneDrive (Impostazioni). Altrimenti carica il file a mano.';
    box.innerHTML = '<h2>Allenamenti</h2><div class="wlist">' + (list.length ? [...list].sort((x, y) => (x.date || '9999').localeCompare(y.date || '9999') || (x.time || '').localeCompare(y.time || '')).map(w => workoutCard(w, !isTest && w.id === cur, ftp)).join('') : '<p class="hint">Nessun allenamento del piano per ora.</p>') + '</div>'
      + '<h2>Prove FTP</h2><div class="wlist">' + tests.map(t => workoutCard({ id: t.kind, title: t.title, stats: t.stats }, isTest && t.kind === cur, ftp, ' · fino al limite')).join('') + '</div>'
      + '<div class="note" id="plNote"></div>' + routeBlock(P)
      + '<div class="rowb"><span class="hint">' + hint + '</span><label class="mc small" for="plFile">📂 CARICA piano-app.json</label><input type="file" id="plFile" accept=".json" hidden>' + (src === 'file' ? '<button class="mc small" data-go="settings">IMPOSTAZIONI</button>' : '') + '</div>';
    const showNote = () => {
      const w = list.find(x => x.id === P.sessId);
      $('plNote').textContent = isTest ? api.testInfo(selKind).text + ' FTP di riferimento: ' + ftp + ' W (' + api.ftpSource() + ').' : w ? (w.notes || 'Nessuna nota.') + ' · ' + w.steps + ' step' : '';
    };
    box.querySelectorAll('.wcard').forEach(b => b.onclick = () => {
      const id = b.dataset.w;
      if (id === 'ramp' || id === 'ftp20') { selKind = id; P.kind = id; }
      else { selKind = 'plan'; P.kind = 'plan'; P.sessId = id; api.chooseSession(id); }
      api.saveS(); detail();
    });
    const f = $('plFile'); if (f) f.onchange = async e => { if (e.target.files[0]) { await api.loadPlanFile(e.target.files[0]); select(); } };
    if (!isTest && P.sessId) api.chooseSession(P.sessId);
    showNote(); bindRoute(P); wire(); nx('AVANTI → COLLEGA', () => show('connect'), isTest || !!list.length);
  }
  function detail() {
    const P = api.S.lastPick, box = $('selDetail'), ftp = api.ftp(), next = $('selNext'); P.kind = selKind; api.saveS();
    const nx = (label, fn, ok = true) => { next.hidden = false; next.textContent = label; next.disabled = !ok; next.onclick = fn; };
    if (selKind === 'plan' || selKind === 'ramp' || selKind === 'ftp20') {
      planDetail(box, P, ftp, next, nx);
    } else if (selKind === 'create') {
      const mine = api.myWorkouts();
      box.innerHTML = `<h2>I tuoi allenamenti</h2>${mine.length ? mine.map(w => `<div class="wk"><b>${esc(w.title)}</b><span>${w.steps} step · ${fmt(w.total)}</span><button class="mc small" data-edit="${esc(w.id)}">MODIFICA</button><button class="mc small" data-del="${esc(w.id)}">ELIMINA</button></div>`).join('') : '<p>Ancora nessun allenamento.</p>'}<button class="mc big2" id="newWk">+ NUOVO ALLENAMENTO</button>`;
      $('newWk').onclick = () => show('creator', null);
      box.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => show('creator', b.dataset.edit));
      box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (confirm('Eliminare questo allenamento?')) { api.deleteWorkout(b.dataset.del); select(); } });
      next.hidden = true;
    } else if (selKind === 'free') {
      box.innerHTML = `<h2>Pedalata libera</h2><p>Il trainer simula la pendenza del percorso (come in Zwift): in salita senti più resistenza, in discesa meno. Nessun obiettivo, nessun limite di tempo: premi «Termina» quando hai finito.</p>${routeBlock(P)}<p class="hint">Se il tuo trainer non accetta la modalità a pendenza, l'app passa a un carico fisso che regoli con ${api.touch && api.touch() ? 'i tasti -5 W / +5 W' : '↑/↓'}.</p>`;
      bindRoute(P); nx('AVANTI → COLLEGA', () => show('connect'));
    } else if (selKind === 'ramp' || selKind === 'ftp20') {
      const info = api.testInfo(selKind);
      box.innerHTML = `<h2>${selKind === 'ramp' ? 'Ramp test' : 'Test FTP 20 minuti'}</h2><p>${info.text}</p><div class="note">FTP di riferimento: <b>${ftp} W</b> (${api.ftpSource()}).</div><p class="hint">Alla fine ti propongo di salvare la nuova FTP nelle impostazioni; il piano del coach non viene toccato.</p>`;
      nx('AVANTI → COLLEGA', () => show('connect'));
    } else {
      const tch = api.touch && api.touch();      // telefono e tablet: tasti a schermo
      box.innerHTML = `<h2>${tch ? 'Gioco' : 'Gioco con la tastiera'}</h2><p>${tch ? '▲ pedala, ▼ frena, ◀ ▶ sterza, SALTA salta, II pausa; per uscire: menu → ESCI DAL GIOCO.' : '↑ pedala, ↓ frena, ← → sterza, Spazio salta, P pausa, Esc esci.'}</p><p>Qui tutto vale: auto, ciclisti, trattori e lavori in corso ti fanno perdere una delle 3 vite e riparti dall'ultimo checkpoint (a ogni paese o ogni 2 km). A zero vite è game over.</p><p>Nelle buche, e a volte a caso, buchi una gomma (dipende dalle gomme scelte nella scheda Bici): ti fermi sul bordo e la cambi premendo ${tch ? 'i tasti che ti indica il riquadro' : "i tasti a schermo nell'ordine giusto, frecce e Spazio"}. Un tasto sbagliato costa 10 s. Non serve il trainer: usa il simulatore.</p>`;
      nx('GIOCA', () => api.launch('keys'));
    }
  }

  /* ---------------- COLLEGA ---------------- */
  function connect() {
    const d = api.devices(), kind = api.S.lastPick.kind, needs = kind !== 'keys', ok = !needs || d.trainer.connected;
    const row = (icon, name, st, btn, id) => `<div class="devrow ${st.connected ? 'ok' : ''}"><span class="ic">${icon}</span><div><b>${name}</b><i>${st.connected ? '✓ ' + esc(st.name || 'collegato') : 'non collegato'}</i></div>${btn ? `<button class="mc small" id="${id}">${st.connected ? 'SCOLLEGA' : 'COLLEGA'}</button>` : ''}</div>`;
    root.innerHTML = `<div class="panel"><h1>COLLEGA LE TUE COSE</h1>
      ${!needs ? '<p>Per il gioco non serve niente.</p>' : d.iosNoBt ? '<div class="note">Su iPhone/iPad il trainer si collega solo dal PC o da Android. Qui puoi provare gli allenamenti col simulatore.</div>' : row('⚡', 'Trainer (Elite Suito-T)', d.trainer, !d.sim, 'cTr') + row('♥', 'Frequenza cardiaca (Fenix 7 broadcast / fascia)', d.hr, !d.sim, 'cHr')}
      ${needs ? `<label class="opt"><input type="checkbox" id="cSim" ${d.sim ? 'checked' : ''}><span><b>Usa il simulatore</b><br>Trainer e cardio finti, per provare tutto senza pedalare.</span></label>` : ''}
      ${needs && !d.ble && !d.iosNoBt ? '<div class="note warn">Il Bluetooth non è disponibile in questo browser: usa Edge o Chrome. Puoi comunque provare col simulatore.</div>' : ''}
      <div class="nav">${back('select')}<span></span><button class="mc go big2" id="cGo" ${ok ? '' : 'disabled'}>PEDALA!</button></div></div>`;
    const tr = $('cTr'); if (tr) tr.onclick = async () => { await api.connectTrainer(); connect(); };
    const hr = $('cHr'); if (hr) hr.onclick = async () => { await api.connectHr(); connect(); };
    const sm = $('cSim'); if (sm) sm.onchange = async () => { await api.toggleSim(); connect(); };
    $('cGo').onclick = () => api.launch(kind); wire();
  }

  /* ---------------- IMPOSTAZIONI ---------------- */
  const WHEELS = [[2096, '700x23C'], [2105, '700x25C'], [2136, '700x28C (di serie sulle bici da strada)'], [2155, '700x32C'], [2168, '700x35C'], [2180, '700x38C'], [2200, '700x40C']];   // circonferenze esterne in mm (tabelle dei ciclocomputer)
  const TABS = [['profilo', 'PROFILO'], ['bici', 'BICI'], ['computer', 'COMPUTER'], ['ciclista', 'CICLISTA'], ['gioco', 'GIOCO'], ['audio', 'AUDIO'], ['grafica', 'GRAFICA'], ['dati', 'DATI'], ['debug', 'DEBUG'], ['aiuto', 'AIUTO']];
  const fld = {
    num: (k, label, o = {}) => `<label class="f">${label}<input type="number" data-k="${k}" data-t="n" value="${esc(getPath(api.S, k) || '')}" ${o.min != null ? `min="${o.min}"` : ''} ${o.max != null ? `max="${o.max}"` : ''} step="${Number(o.step) || 1}" placeholder="${esc(o.ph || '')}">${o.hint ? `<i class="hint">${o.hint}</i>` : ''}</label>`,
    txt: (k, label, o = {}) => `<label class="f">${label}<input type="text" data-k="${k}" value="${esc(getPath(api.S, k))}" maxlength="${Number(o.max) || 30}" placeholder="${esc(o.ph || '')}"></label>`,
    col: (k, label) => `<label class="f row">${label}<input type="color" data-k="${k}" value="${esc(getPath(api.S, k) || '#ffffff')}"></label>`,
    chk: (k, label, hint) => `<label class="opt"><input type="checkbox" data-k="${k}" data-t="b" ${getPath(api.S, k) ? 'checked' : ''}><span><b>${label}</b>${hint ? '<br>' + hint : ''}</span></label>`,
    sel: (k, label, opts) => `<label class="f">${label}<select data-k="${k}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(getPath(api.S, k)) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`,
    rng: (k, label, min, max, step) => `<label class="f">${label} <b id="v_${k.replace('.', '_')}">${esc(getPath(api.S, k))}</b><input type="range" data-k="${k}" data-t="n" min="${min}" max="${max}" step="${step}" value="${esc(getPath(api.S, k))}"></label>`,
    sw: (k, label, vals) => `<div class="f">${label}<div class="swrow">${vals.map(v => `<button class="sw ${getPath(api.S, k) === v ? 'sel' : ''}" data-sw="${k}" data-v="${esc(v)}" style="background:${esc(v)}" aria-label="${esc(v)}"></button>`).join('')}</div></div>`
  };
  function settings() {
    if (bview) { bview.dispose(); bview = null; }
    park();
    const S = api.S, bikes = api.bikes(), brands = [...new Set(bikes.map(b => b.name.split(' ')[0]))];
    const cur = bikes.find(b => b.id === S.bike) || bikes[0], brand = cur.name.split(' ')[0];
    const bc = S.bikeColor;
    const body = {
      profilo: () => `<h2>Profilo</h2>${fld.txt('name', 'Nome', { ph: 'es. Elia', max: 24 })}${fld.num('weight', 'Peso (kg)', { min: 30, max: 200, step: 0.1, ph: 'es. 72', hint: 'Serve per i watt per chilo (W/kg).' })}${fld.num('height', 'Altezza (cm) — facoltativa', { min: 120, max: 230 })}${fld.num('hrMax', 'FC massima (bpm) — facoltativa', { min: 100, max: 230 })}
        <h2>FTP</h2><div class="note">Dal piano del coach: <b>${api.planFtp()} W</b>.</div>${fld.sel('ftpMode', 'Quale FTP usare per i test e il gioco libero', [['plan', 'Quella del piano del coach'], ['personal', 'La mia FTP personale (sotto)']])}${fld.num('ftp', 'La mia FTP personale (W)', { min: 50, max: 600, hint: 'Si aggiorna da sola quando salvi il risultato di un test.' })}
        <div class="note" id="wkgNote"></div>`,
      bici: () => {      // v29: «La mia bici» con tutto personalizzabile, catalogo con solo i colori, prestazioni e anteprima 3D nello stile in uso
        const sp = api.bikeSpec(), mine = sp.id === MINE, my = S.myBike || {}, rimOpts = RIM_ORDER.map(k => [k, RIMS[k].name]);
        const sel = `<label class="f">Bici in uso<select data-k="bike"><option value="${MINE}" ${mine ? 'selected' : ''}>${esc(MINE_NAME)}</option>${brands.map(br => `<optgroup label="${esc(br)}">${bikes.filter(b => b.name.split(' ')[0] === br).map(b => `<option value="${b.id}" ${!mine && b.id === sp.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
        const ed = mine ? `<h3>Telaio</h3>${fld.sel('myBike.base', 'Forma (modello)', bikes.map(b => [b.id, b.name]))}${fld.col('myBike.frame', 'Colore del telaio')}
          <label class="opt"><input type="checkbox" id="bkFade" ${my.fade ? 'checked' : ''}><span><b>Sfumato</b><br>Il colore passa a un secondo colore verso il dietro.</span></label><div id="bkFadeCol" ${my.fade ? '' : 'hidden'}>${fld.col('myBike.fade', 'Colore della sfumatura')}</div>
          ${fld.col('myBike.accent', 'Scritte e dettagli')}${fld.sel('myBike.cockpit', 'Manubrio', Object.entries(COCKPITS))}
          <h3>Ruote e componenti</h3>${fld.sel('myBike.wheels', 'Ruote', rimOpts)}${fld.sel('myBike.tyreType', 'Gomme', TYRE_ORDER.map(k => [k, TYRE_TYPES[k].name]))}${fld.sel('myBike.tyre', 'Fianco dei copertoni', Object.entries(TYRES))}${fld.sel('myBike.group', 'Gruppo', Object.entries(GROUPS))}${fld.sel('myBike.groupColor', 'Colore del gruppo', Object.entries(GROUP_COLORS).map(([k, v]) => [k, v[0]]))}${fld.col('myBike.saddle', 'Sella')}${fld.col('myBike.tape', 'Nastro del manubrio')}
          <h3>Accessori</h3>${fld.sel('myBike.bottles', 'Borracce', [[0, 'Nessuna'], [1, 'Una'], [2, 'Due']])}<div id="bkBotCol" ${+my.bottles > 0 ? '' : 'hidden'}>${fld.col('myBike.bottleColor', 'Colore delle borracce')}</div>
          ${fld.chk('myBike.computer', 'Ciclocomputer sull’attacco', 'In visuale in sella mostra i tuoi dati veri.')}${fld.chk('myBike.pump', 'Pompa sotto l’orizzontale')}${fld.chk('myBike.bag', 'Borsa sottosella')}
          <div class="rowb"><button class="mc small" data-act="myBikeReset">RIMETTI LA MIA PROPEL</button></div>`
          : `${fld.col('bikeColor.frame', 'Colore telaio')}${fld.col('bikeColor.accent', 'Colore dettagli e ruote')}${fld.sel('bikeColor.deep', 'Ruote', [[-1, 'Quelle originali'], ...rimOpts])}${fld.sel('bikeColor.tyreType', 'Gomme', [['', TYRE_TYPES.camera.name + ' (di serie)'], ['tubeless', TYRE_TYPES.tubeless.name], ['tubolare', TYRE_TYPES.tubolare.name]])}
          <div class="rowb"><button class="mc small" data-act="bikeReset">COLORI ORIGINALI</button></div><p class="hint">Le bici del catalogo hanno livrea e componenti tipici del modello. Gruppo, sella, nastro, fianco dei copertoni e accessori si scelgono su «${esc(MINE_NAME)}».</p>`;
        const pv = api.bikeView3d() ? `<canvas id="bkView" class="bkview" tabindex="0" aria-label="Anteprima 3D della bici: trascina o usa le frecce per girarla"></canvas><button class="mc small" data-act="bkRider" id="bkRiderBtn">TOGLI IL CICLISTA</button><p class="hint">Trascina per girarla.</p>`
          : `<canvas id="pvRider" width="56" height="72"></canvas>`;
        return `<h2>Bici</h2><div class="split2"><div>${sel}<div class="note" id="bkPerf">${perfHtml()}</div>${ed}<p class="hint">Marche e modelli indicano solo la forma e i colori tipici della livrea: nessun logo ufficiale.</p></div>
        <div class="pv sticky">${pv}</div></div>
        <h2>Ruota</h2><label class="f">Misura<select id="wheelSel">${WHEELS.map(([mm, n]) => `<option value="${mm}" ${+S.wheelMm === mm ? 'selected' : ''}>${esc(n)} · ${mm} mm</option>`).join('')}<option value="custom" ${WHEELS.some(w => w[0] === +S.wheelMm) ? '' : 'selected'}>Altra misura (scrivila sotto)</option></select></label>
        ${fld.num('wheelMm', 'Circonferenza esterna della ruota (mm)', { min: 1000, max: 2600, step: 1, hint: 'Di serie 2136 mm (700x28C). Serve a calcolare la velocità reale dai giri della ruota del trainer.' })}
        <div class="note">Velocità reale ora: <b id="realSrc">${esc(api.realSource())}</b>. Se il Suito-T non manda i giri ruota, uso la velocità che calcola lui.</div>`;
      },
      computer: () => { const pages = api.ccPages(), ids = api.ccFields(); return `<h2>Ciclocomputer</h2>${fld.chk('ccCorner', 'Riquadro a schermo', 'Un piccolo ciclocomputer sullo schermo di gara. Clic sopra o tasto C per cambiare pagina.')}${fld.chk('ccBar', 'Sul manubrio (vista in 1ª persona)', 'Si vede sulla bici quando usi la visuale in prima persona (tasto V).')}
        <h2>Pagine e valori</h2><p class="hint">Ogni pagina ha da 4 a 6 valori. Scegli tu quali.</p>
        ${pages.map((p, pi) => `<div class="ccp"><b>PAGINA ${pi + 1}</b><div class="ccsel">${p.map((f, fi) => `<select data-cc="${pi}:${fi}" aria-label="Valore ${fi + 1} pagina ${pi + 1}">${ids.map(([id, n]) => `<option value="${id}" ${id === f ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`).join('')}</div>
          <div class="rowb"><button class="mc small" data-ccadd="${pi}" ${p.length >= 6 ? 'disabled' : ''}>+ VALORE</button><button class="mc small" data-ccrem="${pi}" ${p.length <= 4 ? 'disabled' : ''}>− VALORE</button><button class="mc small danger" data-ccdel="${pi}" ${pages.length <= 1 ? 'disabled' : ''}>ELIMINA PAGINA</button></div></div>`).join('')}
        <div class="rowb"><button class="mc small" data-act="ccAddPage" ${pages.length >= 6 ? 'disabled' : ''}>+ NUOVA PAGINA</button><button class="mc small" data-act="ccReset">VALORI DI PARTENZA</button></div>`; },
      ciclista: () => `<h2>Il tuo ciclista</h2><div class="split2"><div>${fld.col('kit.jersey', 'Maglia · colore principale')}${fld.col('kit.jersey2', 'Maglia · secondo colore')}${fld.sel('kit.pattern', 'Motivo', Object.entries(api.patterns()))}${fld.col('kit.shorts', 'Pantaloncini')}${fld.col('kit.helmet', 'Casco')}${fld.sw('kit.skin', 'Pelle', ['#f6d5b8', '#f0b890', '#c68b5b', '#8d5a3b', '#5a3a28'])}
        <h2>Logo</h2>${fld.sel('kit.emblem', 'Emblema', [['', 'Nessuno'], ...Object.keys(api.emblems()).map(k => [k, ({ bolt: 'Fulmine', star: 'Stella', heart: 'Cuore', mountain: 'Montagna', flame: 'Fiamma', wheel: 'Ruota', sun: 'Sole', crown: 'Corona' })[k] || k])])}${fld.col('kit.emblemColor', 'Colore emblema e scritta')}${fld.txt('kit.text', 'Scritta (max 3 caratteri)', { max: 3, ph: 'es. ELI' })}
        <div class="rowb"><label class="mc small" for="imgIn">📷 LA TUA IMMAGINE</label><input type="file" id="imgIn" accept="image/*" hidden><button class="mc small" data-act="imgDel">TOGLI IMMAGINE</button></div><p class="hint">L'immagine viene ridotta a 10×10 pixel e resta solo sul tuo computer.${S.kit.img ? ' (caricata)' : ''}</p></div>
        <div class="pv"><canvas id="pvRider" width="56" height="72"></canvas></div></div>`,
      gioco: () => `<h2>Gioco</h2>${fld.chk('traffic', 'Traffico e persone', 'Auto, ciclisti, pedoni e animali lungo la strada.')}${fld.chk('hazards', 'Buche e lavori in corso', 'Nelle sedute con ERG le schiva il ciclista da solo.')}${fld.chk('gestures', 'Gesti del ciclista', 'Saluta, beve, esulta…')}${fld.chk('coachMsgs', 'Messaggi motivazionali', 'Testo a schermo ai cambi di step e ogni tanto.')}${fld.chk('autoPause', 'Pausa automatica quando ti fermi', 'Riparte da sola appena pedali.')}${fld.chk('showFps', 'Mostra FPS e prestazioni')}`,
      audio: () => `<h2>Audio</h2>${fld.chk('sound', 'Suoni attivi')}${fld.rng('vol', 'Volume', 0, 1, 0.05)}${fld.chk('ambient', 'Ambiente', 'Vento, uccelli e auto che passano.')}<button class="mc small" data-act="testSound">PROVA UN SUONO</button>`,
      grafica: () => `<h2>Grafica</h2>${fld.sel('style', 'Stile', [['voxel', 'Voxel (blocchi 3D)'], ['ps1', 'Low-poly retrò (PlayStation 1)'], ['iso', 'Diorama isometrico'], ['hd2d', 'HD-2D (sprite in 3D)'], ['real', 'Realistico (Lombardia, ombre vere)'], ['ps2', 'PS2 (PlayStation 2)'], ['brick', 'Mattoncini (blocchi coi bottoncini)']])}${fld.sel('quality', 'Qualità', [[0, 'Automatica (parte media, scende da sola se rallenta)'], [3, 'Alta (consigliata sul PC)'], [2, 'Media'], [1, 'Veloce (PC e telefoni lenti)']])}<div class="note">Se il PC fa fatica abbassa la qualità o scegli «Pixel 2D». Se il browser non supporta il 3D (WebGL) l'app usa da sola il Pixel 2D.</div>`,
      dati: () => `<h2>Dati e sincronizzazione</h2><p>Il piano entra e i .FIT, lo storico e i test escono dalla cartella che scegli (la tua cartella OneDrive «Open Trainer»: ci pensa OneDrive a sincronizzare).</p><div id="folderSlot"></div><div id="cloudSlot"></div>
        <h2>Impostazioni</h2><div class="rowb"><button class="mc small" data-act="expSet">ESPORTA</button><label class="mc small" for="impSet">IMPORTA</label><input type="file" id="impSet" accept=".json" hidden><button class="mc small danger" data-act="wipe">CANCELLA I DATI LOCALI</button></div>`,
      debug: () => `<h2>Debug</h2>${fld.chk('debug', 'Registra tutto (scatola nera)', 'Salva nel browser ogni dato che entra e che esce: pacchetti Bluetooth grezzi, comandi al trainer, logica ERG, tasti, errori, prestazioni. Contiene watt, cadenza, FC, tempi, nomi dei dispositivi e dei piani, versione del browser e scheda video. Non contiene password né token. Non viene inviato a nessuno.')}${fld.chk('debugFolder', 'Salva il log anche nella cartella dati', 'Nella sottocartella «debug» (restano gli ultimi 10 file). Se la cartella è dentro OneDrive il log viene caricato su Microsoft e copiato sugli altri tuoi computer.')}
        <div class="note" id="dbgStat">…</div>
        <div class="rowb"><button class="mc small" data-act="dbgSave">SCARICA IL LOG</button><button class="mc small" data-act="dbgMark">SEGNA UN PUNTO</button><button class="mc small" data-act="dbgPanel">PANNELLO LIVE</button></div>
        <label class="f">Nota per il log<input type="text" id="dbgNote" maxlength="200" placeholder="es. il carico ha fatto uno strappo a metà"></label><div class="rowb"><button class="mc small" data-act="dbgNoteAdd">AGGIUNGI LA NOTA</button></div>
        <h2>Log salvati su questo computer</h2><div id="dbgRuns" class="note">…</div><div class="rowb"><button class="mc small danger" data-act="dbgClear">CANCELLA I LOG SALVATI</button></div>
        <p class="hint">Prima di allegare un log a una segnalazione pubblica, aprilo e controlla che non contenga nulla di tuo che non vuoi mostrare. In gara: <b>B</b> segna un punto nel log, <b>I</b> apre il pannello live con i pacchetti Bluetooth.</p>`,
      aiuto: () => `<h2>Aiuto</h2><div class="rowb"><button class="mc small" data-act="tut">TUTORIAL</button><button class="mc small" data-act="wiz">CONFIGURAZIONE INIZIALE</button></div>${api.touch && api.touch() ? '<p class="hint">In gara: tocca ☰ per il menu (pausa, step, vista, suoni); scorri col dito la striscia dei numeri per vedere gli altri.</p>' : '<p class="hint">Tasti in gara: Spazio avvia/pausa · V vista · M menu · F schermo intero · N suoni · C pagina del ciclocomputer · B segna un punto nel log · I pannello debug.</p>'}
        <h2>Informazioni</h2><p class="hint">Open Trainer è software libero, licenza GNU AGPL-3.0 o successiva, © 2026 Gatti Elia. Versione ${esc(BUILD)}.<br>Codice sorgente: <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer">${esc(REPO_URL.replace('https://', ''))}</a><br><a href="${REPO_URL}/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">Licenza</a> · <a href="${REPO_URL}/blob/main/NOTICE.md" target="_blank" rel="noopener noreferrer">Licenze di terzi e marchi</a> · <a href="${REPO_URL}/blob/main/SECURITY.md" target="_blank" rel="noopener noreferrer">Segnalare un problema di sicurezza</a><br>Il programma è fornito «così com'è», senza alcuna garanzia. Non è affiliato né approvato da Garmin, Zwift, Elite, Microsoft o dai marchi di biciclette e componenti citati.<br>Percorsi inclusi: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> (licenza ODbL) · quote EU-DEM © Copernicus.</p>
        <h2>Privacy</h2><p class="hint">Nessun account nostro, nessun server nostro, nessuna statistica, nessun cookie di tracciamento. Impostazioni, storico e percorsi importati restano nel tuo browser. Se scegli una cartella dati, i file entrano ed escono da lì. Se accedi con Microsoft, impostazioni (compresi nome, peso, altezza e FTP), storico e percorsi importati (un GPX può rivelare dove abiti) vengono salvati nella cartella «Apps/Open Trainer» del tuo OneDrive e copiati sugli altri tuoi computer; l'app legge anche il nome del tuo account Microsoft e non vede né salva la tua password. Il registro di debug è spento di serie. Il sito è servito da GitHub Pages (vede il tuo indirizzo IP, come ogni sito).</p>`
    };
    root.innerHTML = `<div class="panel wide"><h1>IMPOSTAZIONI</h1><div class="split set"><div class="tabs">${TABS.map(t => `<button class="mc tab ${t[0] === tab ? 'sel' : ''}" data-tab="${t[0]}">${t[1]}</button>`).join('')}</div><div class="pane" id="setPane">${body[tab]()}</div></div>
      <div class="nav">${back('home', '← FATTO')}<span></span></div></div>`;
    root.querySelectorAll('.tab').forEach(b => b.onclick = () => { tab = b.dataset.tab; settings(); });
    bindSettings(); wire();
    const bv = $('bkView'); if (bv) bview = api.bikeView(bv);
    if (tab === 'dati') { $('folderSlot').appendChild($('folderBox')); $('cloudSlot').appendChild($('cloudBox')); api.cloudUi && api.cloudUi(); api.folderUi && api.folderUi(); }
    if (tab === 'debug') { dbgRefresh(); const c = root.querySelector('[data-k="debug"]'); if (c) c.addEventListener('change', () => setTimeout(dbgRefresh, 500)); }
    preview(); wkg();
  }
  /** pagina DEBUG: stato della registrazione e log salvati nel browser */
  async function dbgRefresh() {
    const el = $('dbgStat'); if (!el) return;
    const st = api.dbgStats(), fm = n => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1e3) + ' kB');
    el.innerHTML = st.on ? `<b>● In registrazione</b> · ${st.lines} righe · ${fm(st.bytes)} · punti segnati: ${st.marks}<br>Salvataggio: ${st.sinks.map(k => esc(k.name) + ': ' + (k.dead ? 'ERRORE (' + esc(k.err) + ')' : k.sent ? 'ok' : k.name === 'cartella' ? (api.S.debugFolder ? 'non collegata o da riautorizzare (Impostazioni → Dati)' : 'spenta (la accendi qui sopra)') : 'in attesa')).join(' · ') || 'solo memoria'}` : 'Registrazione spenta.';
    const runs = await api.dbgRuns(), box = $('dbgRuns'); if (!box) return;
    box.innerHTML = runs.length ? runs.map(r => `<div class="rowb" style="align-items:center;justify-content:space-between"><span>${esc(new Date(r.start).toLocaleString('it-IT'))} · ${r.lines} righe${st.on && r.runId === st.runId ? ' · in corso' : ''}</span><button class="mc small" data-run="${esc(r.runId)}">SCARICA</button></div>`).join('') : 'Nessun log salvato nel browser.';
    box.querySelectorAll('[data-run]').forEach(b => { b.onclick = () => api.dbgRun(b.dataset.run); });
  }
  const wkg = () => { const n = $('wkgNote'); if (!n) return; const w = +api.S.weight, f = api.ftp(); n.innerHTML = w > 0 ? `Con la FTP di riferimento (${f} W): <b>${(f / w).toFixed(2)} W/kg</b>.` : 'Inserisci il peso per vedere i W/kg.'; };
  const preview = () => { const c = $('pvRider'); if (c) api.previewRider(c); if (bview) bview.update(); const pn = $('bkPerf'); if (pn) pn.innerHTML = perfHtml(); };
  /** prestazioni della bici in uso rispetto alla Propel di Elia (stessi watt): famiglia, ruote e km/h in più o in meno */
  function perfHtml() {
    const sp = api.bikeSpec(), d = api.bikeDelta(), fam = FAMILIES[sp.shape && sp.shape.fam] || FAMILIES.aero, rim = RIMS[sp.deep] || RIMS[3];
    const kmh = x => Math.abs(x) < 0.05 ? 'uguale' : (x > 0 ? '+' : '−') + Math.abs(x).toFixed(1).replace('.', ',') + ' km/h';
    const ty = TYRE_TYPES[sp.tyreType] ? sp.tyreType : 'camera', seal = FLAT.seal[ty] ? ' (metà le tappa il lattice); ogni buca è una foratura, una su tre la tappa il lattice.' : '; ogni buca è una foratura.';
    return `<b>${esc(fam.name)}</b> · ${esc(rim.name.toLowerCase())} · ${esc(TYRE_TYPES[ty].name.toLowerCase())}<br>Rispetto alla tua Propel: in pianura a 250 W <b>${kmh(d.flat)}</b>, in salita al 7% a 300 W <b>${kmh(d.climb)}</b>. I watt restano i tuoi: cambiano velocità e distanza (anche nel .FIT).<br>Nel gioco: una foratura a caso ogni ${FLAT.every[ty]} minuti circa${seal}`;
  }
  /** colore più scuro (sfumatura di partenza) */
  const darker = (hex, k = 0.35) => { const n = parseInt(String(hex || '#888888').slice(1), 16) || 0; return '#' + [16, 8, 0].map(sh => Math.round(((n >> sh) & 255) * k).toString(16).padStart(2, '0')).join(''); };
  function bindSettings() {
    const pane = $('setPane'); if (!pane) return;
    pane.querySelectorAll('[data-k]').forEach(el => {
      const k = el.dataset.k; if (k === '__brand') { el.onchange = () => { const first = api.bikes().find(b => b.name.split(' ')[0] === el.value); if (first) { api.S.bike = first.id; apply('bike'); settings(); } }; return; }
      const h = () => { let v = el.type === 'checkbox' ? el.checked : el.dataset.t === 'n' ? (el.value === '' ? 0 : +el.value) : el.value; if (k === 'bikeColor.deep' || k === 'quality' || k === 'myBike.wheels' || k === 'myBike.bottles') v = +v; if (k === 'wheelMm') v = Math.min(2600, Math.max(1000, +v || 2136)); if (k === 'ftp') v = v > 0 ? Math.min(600, Math.max(50, v)) : 0; if (k === 'weight') v = Math.min(300, Math.max(0, v)); if (k === 'height' || k === 'hrMax') v = Math.min(250, Math.max(0, v)); setPath(api.S, k, v); const lab = $('v_' + k.replace('.', '_')); if (lab) lab.textContent = v; apply(k); if (k === 'bike') { settings(); return; } if (k === 'myBike.bottles') { const b = $('bkBotCol'); if (b) b.hidden = !(v > 0); } preview(); wkg(); };
      el.addEventListener(el.type === 'range' || el.type === 'color' || el.type === 'text' || el.type === 'number' ? 'input' : 'change', h);
    });
    pane.querySelectorAll('[data-sw]').forEach(b => b.onclick = () => { setPath(api.S, b.dataset.sw, b.dataset.v); apply(b.dataset.sw); settings(); });
    const fd = $('bkFade'); if (fd) fd.onchange = () => { const m = api.S.myBike; m.fade = fd.checked ? darker(m.frame) : ''; apply('myBike.fade'); const w = $('bkFadeCol'); if (w) { w.hidden = !fd.checked; const i = w.querySelector('input'); if (i && fd.checked) i.value = m.fade; } preview(); };
    const ws = $('wheelSel'); if (ws) ws.onchange = () => { if (ws.value === 'custom') { const i = pane.querySelector('[data-k="wheelMm"]'); if (i) i.focus(); } else { api.S.wheelMm = +ws.value; apply('wheelMm'); settings(); } };
    pane.querySelectorAll('[data-cc]').forEach(sel => sel.onchange = () => { const [pi, fi] = sel.dataset.cc.split(':').map(Number), pages = api.ccPages(); if (pages[pi] && pages[pi][fi] != null) { pages[pi][fi] = sel.value; api.ccSet(pages); } });
    const ids = () => api.ccFields().map(f => f[0]);
    pane.querySelectorAll('[data-ccadd]').forEach(b => b.onclick = () => { const pages = api.ccPages(), p = pages[+b.dataset.ccadd], nx = ids().find(id => !p.includes(id)); if (p && p.length < 6 && nx) p.push(nx); api.ccSet(pages); settings(); });
    pane.querySelectorAll('[data-ccrem]').forEach(b => b.onclick = () => { const pages = api.ccPages(), p = pages[+b.dataset.ccrem]; if (p && p.length > 4) p.pop(); api.ccSet(pages); settings(); });
    pane.querySelectorAll('[data-ccdel]').forEach(b => b.onclick = () => { const pages = api.ccPages(); if (pages.length > 1) pages.splice(+b.dataset.ccdel, 1); api.ccSet(pages); settings(); });
    pane.querySelectorAll('[data-act]').forEach(b => b.onclick = () => act(b.dataset.act));
    const im = $('imgIn'); if (im) im.onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 10; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 10, 10); api.S.kit.img = c.toDataURL('image/png'); apply('kit.img'); settings(); }; img.src = r.result; }; r.readAsDataURL(f); };
    const si = $('impSet'); if (si) si.onchange = async e => { if (e.target.files[0]) { await api.importSettings(e.target.files[0]); settings(); } };
  }
  function apply(k) { api.saveS(); api.applySettings(k); }
  function act(a) {
    if (a === 'bkRider') { if (bview) { const on = bview.toggleRider(), b = $('bkRiderBtn'); if (b) b.textContent = on ? 'TOGLI IL CICLISTA' : 'METTI IL CICLISTA'; } }
    else if (a === 'myBikeReset') { api.S.myBike = { ...MY_DEFAULT }; apply('myBike'); settings(); }
    else if (a === 'bikeReset') { Object.assign(api.S.bikeColor, { frame: '', accent: '', deep: -1, tyreType: '' }); apply('bikeColor'); settings(); }
    else if (a === 'imgDel') { api.S.kit.img = null; apply('kit.img'); settings(); }
    else if (a === 'ccAddPage') { const pages = api.ccPages(); if (pages.length < 6) pages.push(['w', 'cad', 'hr', 'kmh']); api.ccSet(pages); settings(); }
    else if (a === 'ccReset') { api.ccSet(null); settings(); }
    else if (a === 'testSound') api.testSound(); else if (a === 'tut') api.startTutorial(); else if (a === 'wiz') api.openWizard();
    else if (a === 'expSet') api.exportSettings(); else if (a === 'wipe') api.wipe();
    else if (a === 'dbgSave') api.dbgDownload(); else if (a === 'dbgMark') { api.dbgMark(); dbgRefresh(); } else if (a === 'dbgPanel') api.dbgPanel();
    else if (a === 'dbgNoteAdd') { const i = $('dbgNote'); if (i && i.value.trim()) { api.dbgNote(i.value.trim()); i.value = ''; dbgRefresh(); } }
    else if (a === 'dbgClear') { if (confirm('Cancellare i log di debug salvati nel browser? (Il log in corso e i file nella cartella dati non vengono toccati)')) api.dbgClear().then(dbgRefresh); }
  }

  /* ---------------- STORICO ---------------- */
  function history() {
    const rides = api.history(), sum = d => api.summary(d), s7 = sum(7), s30 = sum(30);
    root.innerHTML = `<div class="panel wide"><h1>STORICO</h1>
      <div class="stats3"><div class="t"><i>ULTIMI 7 GIORNI</i><b>${s7.n} sedute</b><span>${fmt(s7.durS)} · ${s7.km} km</span></div><div class="t"><i>ULTIMI 30 GIORNI</i><b>${s30.n} sedute</b><span>${fmt(s30.durS)} · ${s30.km} km</span></div><div class="t"><i>ENERGIA 30 GG</i><b>${s30.kj} kJ</b><span>${rides.length} in archivio</span></div></div>
      <div class="tbl">${rides.length ? `<table><thead><tr><th>Data</th><th>Seduta</th><th>Durata</th><th>km</th><th>W medi</th><th>NP</th><th>W/kg</th><th>kJ</th></tr></thead><tbody>${rides.map(r => `<tr><td>${new Date(r.when).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: '2-digit' })}</td><td>${esc(r.title)}</td><td>${fmt(r.durS)}</td><td>${r.km}</td><td>${r.avgP}</td><td>${r.np}</td><td>${r.wkg ?? '—'}</td><td>${r.kj}</td></tr>`).join('')}</tbody></table>` : '<p>Ancora nessuna seduta. Appena ne finisci una compare qui.</p>'}</div>
      <div class="nav">${back('home')}<span></span><button class="mc small" id="hCsv" ${rides.length ? '' : 'disabled'}>ESPORTA CSV</button></div></div>`;
    $('hCsv').onclick = () => api.exportCsv(); wire();
  }

  /* ---------------- CREATORE ---------------- */
  function creator(id) {
    const ex = id ? api.getWorkout(id) : null; const ftp = api.ftp();
    edit = edit && edit.id === (id || null) ? edit : { id: id || null, title: ex ? ex.title : '', notes: ex ? ex.notes : '', nodes: ex ? fromBlocks(ex.blocks) : [newStep('warmup'), newRep(), newStep('cooldown')] };
    const E = edit;
    const find = path => { const parts = path.split('.').map(Number); let list = E.nodes, node = null; for (let i = 0; i < parts.length; i++) { node = list[parts[i]]; if (i < parts.length - 1) list = node.steps; } return { list, idx: parts[parts.length - 1], node }; };
    const nn = v => (v === '' || v == null || !Number.isFinite(+v)) ? '' : +v, mmss = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`, parseT = v => { const m = String(v).match(/^(\d+):(\d{1,2})$/); return m ? +m[1] * 60 + +m[2] : (+v || 0) * 60; };
    const nodeHtml = (n, path, depth) => {
      if (n.kind === 'rep') return `<div class="rep" style="margin-left:${depth * 14}px"><div class="rephead"><b>RIPETI</b><input type="number" min="1" max="50" value="${nn(n.rep)}" data-p="${path}" data-f="rep" class="sm"><b>VOLTE</b><span></span>${rowBtns(path)}</div>${n.steps.map((c, i) => nodeHtml(c, path + '.' + i, depth + 1)).join('')}<div class="rowb sub"><button class="mc small" data-add="${path}:step">+ STEP</button><button class="mc small" data-add="${path}:rep">+ RIPETIZIONE</button></div></div>`;
      const pw = n.pw === 'watt' ? `<input class="sm" type="number" data-p="${path}" data-f="lo" value="${nn(n.lo)}" aria-label="W min"> – <input class="sm" type="number" data-p="${path}" data-f="hi" value="${nn(n.hi)}" aria-label="W max"> W` : n.pw === 'pct' ? `<input class="sm" type="number" step="1" data-p="${path}" data-f="plo" value="${Math.round(n.pct[0] * 100)}" aria-label="% min"> – <input class="sm" type="number" step="1" data-p="${path}" data-f="phi" value="${Math.round(n.pct[1] * 100)}" aria-label="% max"> % FTP${ftp ? ` <i class="hint">(${Math.round(n.pct[0] * ftp)}–${Math.round(n.pct[1] * ftp)} W)</i>` : ''}` : '<i class="hint">carico minimo</i>';
      return `<div class="step" style="margin-left:${depth * 14}px"><select data-p="${path}" data-f="t">${TYPES.map(t => `<option value="${t[0]}" ${t[0] === n.t ? 'selected' : ''}>${t[1]}</option>`).join('')}</select><input type="text" data-p="${path}" data-f="n" value="${esc(n.n)}" class="nm" aria-label="Nome">
        <span class="g"><select data-p="${path}" data-f="by"><option value="time" ${n.by === 'time' ? 'selected' : ''}>tempo</option><option value="dist" ${n.by === 'dist' ? 'selected' : ''}>distanza</option></select>${n.by === 'time' ? `<input class="md" type="text" data-p="${path}" data-f="d" value="${mmss(n.d)}" aria-label="mm:ss">` : `<input class="md" type="number" data-p="${path}" data-f="dist" value="${nn(n.dist)}" aria-label="m"> m`}</span>
        <span class="g"><select data-p="${path}" data-f="pw"><option value="pct" ${n.pw === 'pct' ? 'selected' : ''}>% FTP</option><option value="watt" ${n.pw === 'watt' ? 'selected' : ''}>watt</option><option value="none" ${n.pw === 'none' ? 'selected' : ''}>senza</option></select>${pw}</span>
        <span class="g">cad <input class="sm" type="number" data-p="${path}" data-f="cadlo" value="${n.cad ? nn(n.cad[0]) : ''}" placeholder="–"> – <input class="sm" type="number" data-p="${path}" data-f="cadhi" value="${n.cad ? nn(n.cad[1]) : ''}" placeholder="–"> pend. <input class="sm" type="number" step="0.5" data-p="${path}" data-f="grade" value="${nn(n.grade)}" placeholder="auto"> FC max <input class="sm" type="number" data-p="${path}" data-f="hrCap" value="${nn(n.hrCap)}" placeholder="–"></span>${rowBtns(path)}</div>`;
    };
    const rowBtns = path => `<span class="rb"><button class="mc xs" data-op="up:${path}" title="Su">↑</button><button class="mc xs" data-op="down:${path}" title="Giù">↓</button><button class="mc xs" data-op="dup:${path}" title="Duplica">⧉</button><button class="mc xs danger" data-op="del:${path}" title="Elimina">✕</button></span>`;
    const draw = () => {
      const c = check(E.nodes, ftp);
      root.innerHTML = `<div class="panel wide"><h1>${id ? 'MODIFICA ALLENAMENTO' : 'NUOVO ALLENAMENTO'}</h1>
        <div class="split3"><label class="f">Nome<input type="text" id="wkTitle" value="${esc(E.title)}" maxlength="40" placeholder="es. 4×8' sweet spot"></label><label class="f">Note (facoltative)<input type="text" id="wkNotes" value="${esc(E.notes)}" maxlength="120"></label></div>
        <div class="steps" id="steps">${E.nodes.map((n, i) => nodeHtml(n, String(i), 0)).join('')}</div>
        <div class="rowb"><span class="lbl">AGGIUNGI:</span>${TYPES.map(t => `<button class="mc small" data-add="root:${t[0]}">${t[1].toUpperCase()}</button>`).join('')}<button class="mc small" data-add="root:rep">+ RIPETIZIONE</button></div>
        <canvas id="wkPrev" width="720" height="70"></canvas>
        <div class="info">Durata: <b>${fmt(totalSeconds(E.nodes))}</b> · FTP di riferimento ${ftp} W</div>
        ${c.errors.map(e => `<div class="note warn">✖ ${esc(e)}</div>`).join('')}${c.warnings.map(e => `<div class="note">⚠ ${esc(e)}</div>`).join('')}
        <div class="nav"><button class="mc" id="wkCancel">← ANNULLA</button><span></span><button class="mc small" id="wkExp">ESPORTA .JSON</button><label class="mc small" for="wkImp">IMPORTA</label><input type="file" id="wkImp" accept=".json" hidden><button class="mc go" id="wkSave" ${c.errors.length || !E.title.trim() ? 'disabled' : ''}>SALVA</button></div></div>`;
      bind(); api.drawPreview && api.drawPreview($('wkPrev'), E.nodes);
    };
    const bind = () => {
      $('wkTitle').oninput = e => { E.title = e.target.value; $('wkSave').disabled = !E.title.trim() || !!check(E.nodes, ftp).errors.length; }; $('wkNotes').oninput = e => { E.notes = e.target.value; };
      root.querySelectorAll('[data-f]').forEach(el => el.onchange = () => {
        const { node } = find(el.dataset.p), f = el.dataset.f, v = el.value; if (!node) return;
        if (f === 'rep') node.rep = Math.max(1, +v || 1); else if (f === 't') { const d = newStep(v), isDefault = /^(Riscaldamento|Work|Recupero|Pausa|Defaticamento)$/.test(node.n); node.t = v; if (isDefault) node.n = d.n; if (v === 'rest') node.pw = 'none'; else if (node.pw === 'none') { node.pw = 'pct'; node.pct = [...d.pct]; } }
        else if (f === 'n') node.n = v; else if (f === 'by') node.by = v; else if (f === 'd') node.d = parseT(v); else if (f === 'dist') node.dist = +v; else if (f === 'pw') { node.pw = v; if (v === 'pct' && !(node.pct[1] > 0)) node.pct = [0.9, 1]; if (v === 'watt' && !(node.hi > 0)) { node.lo = Math.round(node.pct[0] * ftp) || 100; node.hi = Math.round(node.pct[1] * ftp) || 110; } }
        else if (f === 'lo') node.lo = +v; else if (f === 'hi') node.hi = +v; else if (f === 'plo') node.pct[0] = +v / 100; else if (f === 'phi') node.pct[1] = +v / 100;
        else if (f === 'cadlo' || f === 'cadhi') { const lo = f === 'cadlo' ? +v : (node.cad ? node.cad[0] : 0), hi = f === 'cadhi' ? +v : (node.cad ? node.cad[1] : 0); node.cad = lo || hi ? [lo, hi] : null; }
        else if (f === 'grade') node.grade = v === '' ? null : +v; else if (f === 'hrCap') node.hrCap = v === '' ? null : +v;
        draw();
      });
      root.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { const [p, w] = b.dataset.add.split(':'), list = p === 'root' ? E.nodes : find(p).node.steps; list.push(w === 'rep' ? newRep() : w === 'step' ? newStep('interval') : newStep(w)); draw(); });
      root.querySelectorAll('[data-op]').forEach(b => b.onclick = () => { const [op, p] = b.dataset.op.split(':'), { list, idx } = find(p); if (op === 'del') list.splice(idx, 1); else if (op === 'dup') list.splice(idx + 1, 0, JSON.parse(JSON.stringify(list[idx]))); else if (op === 'up' && idx > 0) [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]]; else if (op === 'down' && idx < list.length - 1) [list[idx + 1], list[idx]] = [list[idx], list[idx + 1]]; draw(); });
      $('wkCancel').onclick = () => { edit = null; show('select'); };
      $('wkSave').onclick = () => { const raw = toSession({ id: E.id || undefined, title: E.title.trim(), notes: E.notes, nodes: E.nodes }); api.saveWorkout(raw); edit = null; selKind = 'plan'; api.S.lastPick.sessId = raw.id; api.saveS(); show('select'); };
      $('wkExp').onclick = () => api.exportWorkout(toSession({ id: E.id || undefined, title: E.title || 'workout', notes: E.notes, nodes: E.nodes }));
      $('wkImp').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { if (f.size > 1000000) throw new Error('file troppo grande'); const o = JSON.parse(await f.text()), s = Array.isArray(o.sessions) ? o.sessions[0] : o; E.nodes = fromBlocks(s.blocks); E.title = typeof s.title === 'string' && s.title.trim() ? s.title.replace(/[\u0000-\u001f]/g, '').slice(0, 40) : E.title; E.notes = typeof s.notes === 'string' ? s.notes.replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, 600) : ''; draw(); } catch (x) { api.toast('File non valido: ' + x.message); } };
    };
    draw();
  }

  /* ---------------- NOVITÀ ---------------- */
  function novita() {
    root.innerHTML = `<div class="panel"><h1>NOVITÀ</h1><p class="hint">Versione installata: <b>${VERSION}</b> (${esc(BUILD)}).</p>
      ${NOVITA.map(n => `<h2>Versione ${n.v} · ${new Date(n.data + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })}</h2><ul class="novita">${n.voci.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`).join('')}
      <div class="nav">${back('home')}</div></div>`;
    wire();
  }

  const views = { home, select, connect, settings, history, creator, novita };
  return { show, get cur() { return cur; }, refreshConnect: () => { if (cur === 'connect') connect(); }, park };
}
