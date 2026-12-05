// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Anteprima 3D della bici nella scheda Bici (v29): un secondo renderer piccolo, vivo solo mentre la scheda è aperta.
// Stessi modelli e stesso stile della strada (Realistico/PS2 morbidi, gli altri a blocchi). Disegna solo quando serve:
// trascinamento, cambio di bici o colori, rotazione lenta (niente rotazione a movimento ridotto). Richiede THREE.
import * as M from './models3d.js';
import * as G from './scene.js';

const RES = { ps1: 0.4, voxel: 1, iso: 1, ps2: 0.8 };            // risoluzione per stile: PS1 a pixel grossi, PS2 un filo morbida, Realistico e Mattoncini nitidi
const SHARP = { real: true, brick: true };
const C = { z: -0.11, y: 0.86, yBike: 0.5, hw: 0.95, hh: 1.05, hhBike: 0.6 };   // centro della bici (fra i mozzi), mezza lunghezza e mezza altezza da far stare nel riquadro (con e senza ciclista)

/** apre l'anteprima su un canvas; o.style = stile in uso. Restituisce { update(), toggleRider(), rider, dispose() } o null senza WebGL */
export function bikeView(canvas, o = {}) {
  const THREE = window.THREE; if (!THREE || !canvas) return null;
  let R;
  try { R = new THREE.WebGLRenderer({ canvas, antialias: !!SHARP[o.style || 'real'], alpha: true }); } catch (e) { return null; }
  const style = o.style || 'real', dpr = Math.min(window.devicePixelRatio || 1, 2);
  R.setPixelRatio(SHARP[style] ? dpr : (RES[style] || 1) * Math.min(dpr, 1.5));
  canvas.style.imageRendering = style === 'ps1' || style === 'voxel' ? 'pixelated' : '';
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1.3, 0.1, 60);
  const sun = new THREE.DirectionalLight(0xffffff, 0.85); sun.position.set(-3, 6, 2.5);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7d8a72, 0.8), sun);
  const pivot = new THREE.Group(); scene.add(pivot);
  const still = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };
  let yaw = -0.95, pitch = 0.16, rider = true, mesh = null, sig = '', raf = 0, last = 0, drag = null, dirty = true, dead = false;

  const size = () => { const w = canvas.clientWidth || 260, h = canvas.clientHeight || 200; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = true; };
  // butta via solo ciò che è dell'anteprima: materiali e geometrie della bici sono condivisi con la strada (keep)
  const free = g => g.traverse(n => {
    if (n.geometry && !n.geometry.userData.keep) n.geometry.dispose();
    const ms = Array.isArray(n.material) ? n.material : n.material ? [n.material] : [];
    for (const m of ms) if (!m.userData.keep) { if (m.map) m.map.dispose(); m.dispose(); }
  });
  const showRider = () => { if (!mesh) return; const u = mesh.userData; u.torso.visible = rider; u.leg2.forEach(L => { L.th.visible = rider; L.sh.visible = rider; }); dirty = true; };
  function build() {
    const K = G.V.kit || {}, spec = G.curBike(), s = JSON.stringify([spec, K, style]); if (s === sig && mesh) return; sig = s;
    if (mesh) { pivot.remove(mesh); free(mesh); }
    const bc = document.createElement('canvas'); bc.width = 12; bc.height = 19; G.drawKitBack(bc, K); const t = new THREE.CanvasTexture(bc); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
    const col = (c, d) => new THREE.Color(c || d);
    mesh = M.bikerMesh({ shirt: col(K.jersey, '#e8433a'), jersey2: col(K.jersey2, '#ffffff'), shorts: col(K.shorts, '#1a1a28'), helmet: col(K.helmet, '#f4f1ff'), skin: col(K.skin, '#f0b890'), bike: spec, scale: 1, backTex: t });
    M.pedal(mesh.userData, 0.6); mesh.position.z = -C.z; mesh.traverse(n => { if (n.userData.blob) n.visible = false; }); pivot.add(mesh); showRider();      // niente macchia d'ombra sotto: lo sfondo è già il prato
  }
  function frame() {
    const t = Math.tan(cam.fov * Math.PI / 360), d = Math.max((rider ? C.hh : C.hhBike) / t, C.hw / (t * cam.aspect)) + 0.5, y = rider ? C.y : C.yBike;      // la bici sta tutta nel riquadro anche di lato
    pivot.rotation.y = yaw; cam.position.set(0, y + Math.sin(pitch) * d, Math.cos(pitch) * d); cam.lookAt(0, y, 0);
    R.render(scene, cam); dirty = false;
  }
  function loop(t) {
    raf = 0; if (dead) return;
    if (!canvas.isConnected) { dispose(); return; }          // scheda chiusa: si spegne da sola
    const dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
    if (!drag && !still.matches && !document.hidden) { yaw += dt * 0.3; dirty = true; }
    if (dirty) frame();
    if (!still.matches || drag) raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (!raf && !dead) { last = 0; raf = requestAnimationFrame(loop); } };

  // trascinare per girarla (mouse, dito); frecce da tastiera quando il riquadro ha il fuoco
  canvas.style.touchAction = 'none';
  const down = e => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* niente */ } kick(); };
  const move = e => { if (!drag || e.pointerId !== drag.id) return; yaw += (e.clientX - drag.x) * 0.012; pitch = Math.max(-0.05, Math.min(0.9, pitch + (e.clientY - drag.y) * 0.006)); drag.x = e.clientX; drag.y = e.clientY; dirty = true; kick(); };
  const up = e => { if (drag && e.pointerId === drag.id) { drag = null; dirty = true; kick(); } };
  const key = e => { const k = { ArrowLeft: -0.2, ArrowRight: 0.2 }[e.key]; if (k) { yaw += k; dirty = true; kick(); e.preventDefault(); } };
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('keydown', key);
  const lost = e => { e.preventDefault(); dispose(); };
  canvas.addEventListener('webglcontextlost', lost);
  const ro = window.ResizeObserver ? new ResizeObserver(() => { size(); kick(); }) : null; if (ro) ro.observe(canvas);
  const mq = () => kick(); if (still.addEventListener) still.addEventListener('change', mq);

  function dispose() {
    if (dead) return; dead = true; if (raf) cancelAnimationFrame(raf); raf = 0;
    if (ro) ro.disconnect(); if (still.removeEventListener) still.removeEventListener('change', mq);
    canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up); canvas.removeEventListener('keydown', key); canvas.removeEventListener('webglcontextlost', lost);
    if (mesh) { pivot.remove(mesh); free(mesh); mesh = null; }
    try { R.dispose(); R.forceContextLoss(); } catch (_) { /* contesto già perso */ }
  }
  size(); build(); frame(); kick();
  return {
    update() { if (dead) return; build(); dirty = true; kick(); },
    toggleRider() { rider = !rider; showRider(); kick(); return rider; },
    get rider() { return rider; },
    dispose
  };
}
