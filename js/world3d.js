// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Gatti Elia
// Renderer 3D di Open Trainer: 4 stili (voxel, low-poly retrò, diorama isometrico, HD-2D) sullo stesso mondo.
// Usa lo stato condiviso G.V (distanza, pendenza, divisa, ostacoli...) e la logica di gioco di scene.js.
import * as G from './scene.js';
import { Path } from './path3d.js';
import { CH, ROAD_HALF, PED_LAT, DECOR_IN, DECOR_R, onSideRoad, hsh, terrainH, groundH, setTerrainK, setTerrace, cellH, terrainLats, terrainStep, sideRoads, mergeGeom, mergePath, SIDE_DY, XROAD, ROUND, FLARE, flareW, chunkDecor, chunkHazards, chunkCrossings, townDecor, sagratoOf, SIGN, TOWN, CHURCH, casaDims } from './layout3d.js';
const SIGN_MATS = new Map();                         // facce dei cartelli coi nomi dei paesi: una per nome e tipo, mai liberate
export const EXTRA_LAT = { rail: 5.0, railHalf: 0.06, ditch: 5.7 };      // Realistico: guardrail in Prealpi, fosso in pianura (m dal centro): fuori dal marciapiede dei pedoni
import * as M from './models3d.js';
import { resolveBike } from './bikes.js';
import { tallK, tallFov } from './touch.js';      // telefono in verticale: inquadratura più alta (v33)
const NPC_BIKE = {};                                    // bici dei ciclisti del gioco: una sola risoluzione per modello

const V = G.V;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** terreno mosso per ambiente (patch «mondo»): pianura e paese quasi piatti, Franciacorta come prima, Prealpi più ripide */
const TERR_K = { country: 0.12, city: 0.04, hills: 1, mountains: 1.5 };
const GROUND = { country: [0x5aa844, 0x4e9a3a], hills: [0xb9c25a, 0xa3b04a], mountains: [0x5f8f5f, 0x547f55], city: [0x7aa14c, 0x6e9544] };          // paese di giorno (scelta di Elia): orti e giardini dietro le case
export const STYLES = {
  voxel: { name: 'Voxel', px: 4, levels: 7, dither: 0.0, blur: 0, bloom: 0, vig: 0.25, grain: 0, top: 0x5aa6ea, bottom: 0xd6efff, fog: [0xd6efff, 70, 280], W: 90, amp: 9, quant: 1.5, lim: 40, skirt: false, ortho: false, fov: 58, hemi: [0xdff0ff, 0x6b8a4a, 0.9], sun: [0xfff2d0, 0.85], sprite: false, mountains: true, flat: true, view: 260 },
  ps1: { name: 'Low-poly retrò', px: 2.5, levels: 9, dither: 0.7, blur: 0, bloom: 0.1, vig: 0.45, grain: 0.07, top: 0x2b2160, bottom: 0xff9c6b, fog: [0xc47a86, 25, 190], W: 90, amp: 13, quant: 0, lim: 40, skirt: false, ortho: false, fov: 62, hemi: [0xffc7a0, 0x3a2a55, 0.75], sun: [0xff9a55, 0.95], sprite: false, mountains: true, flat: true, view: 200,
    mtn: [0x3a2a68, 0x46327c, 0x7a5f9e],      // montagne lontane: oltre la nebbia (190 m) sarebbero triangoli rosa pieni contro il cielo viola; qui sagome viola senza nebbia
    // in paese è giorno (5 dic 2026, scelta di Elia), fuori resta il tramonto: cielo, nebbia e luci sfumano con la strada (_dayBlend); mtnK schiarisce
    // le sagome viola delle montagne verso un azzurro di foschia (moltiplica i colori dei vertici: il materiale delle montagne non ha nebbia)
    day: { top: 0x3f86da, bottom: 0xcfe6fa, fog: 0xcfe6fa, hemi: [0xe6f2ff, 0x5d7a48, 0.9], sun: [0xfff0d2, 0.9], mtnK: [1.85, 2.8, 1.65] } },
  iso: { name: 'Diorama isometrico', px: 3, levels: 10, dither: 0.25, blur: 0.9, bloom: 0, focus: 0.5, vig: 0.5, grain: 0, top: 0xe9dcbc, bottom: 0xe9dcbc, fog: null, W: 24, amp: 2.2, quant: 0, lim: 20, skirt: true, ortho: true, fov: 50, hemi: [0xffffff, 0xa6a0c4, 0.75], sun: [0xfff1d4, 1.0], sprite: false, mountains: false, flat: false, view: 110, bg: 0xe9dcbc },
  hd2d: { name: 'HD-2D', px: 1, levels: 0, dither: 0, blur: 0.55, bloom: 0.3, focus: 0.72, vig: 0.55, grain: 0.02, top: 0x3c78c8, bottom: 0xffd9a0, fog: [0xf3d9b0, 45, 320], W: 100, amp: 11, quant: 0, lim: 42, skirt: false, ortho: false, fov: 34, hemi: [0xfff0d8, 0x7a8a60, 0.8], sun: [0xffcf90, 1.05], sprite: true, mountains: true, flat: false, view: 300,
    mtn: [0x93a9c9, 0x8299bd, 0xf2f6ff], mtnSnow: true },      // montagne lontane (5 dic 2026, scelta di Elia): nella nebbia color sabbia erano piramidi gialle; ora azzurrine senza nebbia e con la neve in cima
  // Realistico (patch «mondo», scelta di Elia «tipo Zwift»): risoluzione piena e antialias, ombre vere, forme morbide, Bassa bresciana e Prealpi sempre a nord
  real: { name: 'Realistico', px: 1, hi: true, rg: true, levels: 0, dither: 0, blur: 0, bloom: 0, vig: 0.16, grain: 0, grade: 1, top: 0x3a86dc, bottom: 0xd5e6f1, fog: [0xd5e6f1, 110, 330], W: 110, amp: 9, quant: 0, lim: 40, skirt: false, ortho: false, fov: 58, hemi: [0xdcecff, 0x7c8b58, 0.58], sun: [0xfff1dc, 1.2], sprite: false, mountains: false, alps: true, shadows: true, smooth: true, flat: false, view: 300 },
  // PS2 (5 dic 2026, scelte di Elia: «PS2 classico», di giorno, sesto stile col tasto 6): le forme morbide del Realistico (rg) disegnate a 640 pixel
  // di larghezza e ingrandite morbide (vw, soft), senza ombre vere; nebbia lontana, bagliore leggero, colori un po' slavati (grade < 0), Prealpi a nord
  ps2: { name: 'PS2', px: 2, vw: 640, soft: true, rg: true, levels: 0, dither: 0, blur: 0, bloom: 0.18, vig: 0.22, grain: 0, grade: -2.6, top: 0x3f7fcf, bottom: 0xd3e1ea, fog: [0xcfdde8, 40, 235], W: 100, amp: 9, quant: 0, lim: 40, skirt: false, ortho: false, fov: 60, hemi: [0xdcecff, 0x7c8b58, 0.72], sun: [0xfff1dc, 1.0], sprite: false, mountains: false, alps: true, smooth: true, flat: false, view: 250 },
  // Mattoncini (v31, scelte di Elia): tutto a blocchi coi bottoncini, colori vivaci da scatola, plastica lucida e nitida con le ombre vere come il Realistico;
  // terreno a piastre (gradini di un mattoncino, 1,2 m), strada grigia, montagne a gradoni; bottoncini veri solo vicino al ciclista (_studs)
  brick: { name: 'Mattoncini', px: 1, hi: true, brick: true, levels: 0, dither: 0, blur: 0, bloom: 0, vig: 0.12, grain: 0, grade: 0.8, top: 0x2f86e6, bottom: 0xd4ecff, fog: [0xd4ecff, 150, 380], W: 90, amp: 9, quant: 1.2, lim: 40, skirt: false, ortho: false, fov: 58, hemi: [0xeef6ff, 0x6f8f52, 0.62], sun: [0xfff4e2, 1.15], sprite: false, mountains: true, mtnCol: [0x63676c, 0xa3a8ad, 0xf4f4f2], mtnSnow: true, shadows: true, flat: false, view: 280 }
};
/** Mattoncini: bottoncini (passo, raggio e altezza in m: le proporzioni dei mattoncini veri); ci sono da `back` m dietro a `far` m dal ciclista e fino a `lat` m
 *  di lato, negli ultimi `fade` m si abbassano fino a sparire; al più `max` (budget misurato: ~14 000 × 24 triangoli, 60 fps sulla Intel UHD 630) */
export const STUD = { p: 0.5, r: 0.15, h: 0.105, far: 46, fade: 8, back: 9, lat: 20, max: 14000 };
/** Mattoncini: colori delle piastre del terreno per ambiente (campi a riquadri) */
const ROAD_K = 0x585c62;                              // Mattoncini: asfalto (grigio scuro delle piastre stradali)
/** un bottoncino: cilindro di 8 lati col tappo (senza fondo), dal piano a STUD.h sopra (parte 4 cm più in basso: sui gradini non resta sospeso) */
function studGeo() {
  const n = 8, p = [], nr = [], ix = [], r = STUD.r, y0 = -0.04, y1 = STUD.h;
  for (let k = 0; k <= n; k++) { const a = k / n * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); p.push(r * c, y0, r * s, r * c, y1, r * s); nr.push(c, 0, s, c, 0, s); }
  for (let k = 0; k < n; k++) { const i = k * 2; ix.push(i, i + 1, i + 3, i, i + 3, i + 2); }
  const t = p.length / 3; p.push(0, y1, 0); nr.push(0, 1, 0);
  for (let k = 0; k <= n; k++) { const a = k / n * 2 * Math.PI; p.push(r * Math.cos(a), y1, r * Math.sin(a)); nr.push(0, 1, 0); }
  for (let k = 0; k < n; k++) ix.push(t, t + 2 + k, t + 1 + k);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.setIndex(ix); return g;
}
const BRICK_FIELDS = { country: [0x2ea84a, 0xa8cf3a, 0xf9cf26, 0x1d6b39, 0xa08454, 0x2ea84a, 0xa8cf3a], hills: [0xa8cf3a, 0x1d6b39, 0x2ea84a, 0xa8cf3a, 0xe2cc93], mountains: [0x1d6b39, 0x2ea84a, 0x1d6b39, 0xa8cf3a], city: [0x2ea84a, 0xa8cf3a, 0x1d6b39] };
/** sole del Realistico: da sud-est, alto 31° (+z = nord, x = −est). Lo stesso vettore per il disco nel cielo, la luce e le ombre */
const SUN = (([x, y, z]) => { const l = Math.hypot(x, y, z); return { x: x / l, y: y / l, z: z / l }; })([-0.42, 0.52, -0.74]);
const HI_SCALE = [1, 0.85, 0.72, 0.6];                 // risoluzione adattiva del Realistico: si scende di un gradino se i fotogrammi arrivano lenti
/** colori del Realistico: campi della Bassa (mais, prato, frumento, erba medica, arato), vigne e prati di Franciacorta, prati e boschi delle Prealpi, paese */
const FIELDS = { country: [0x5f9a3a, 0x7fb24e, 0xcdb35f, 0x4f8f3f, 0x95b955, 0x8c6f50, 0x6ea844], hills: [0x7a9f48, 0x8bb056, 0x6c9442, 0x9db766], mountains: [0x5c8d48, 0x4c7a3e, 0x6b9a50, 0x557f44], city: [0x6f9a45, 0x7da650, 0x8f9a72, 0x668f40] };
const colorMix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
/** pedoni sul marciapiede (layout3d.PED_LAT, 4,45 m): fuori dai mezzi della strada, dallo scenario e dalle auto ferme agli incroci. Prima camminavano a 7-12 m, dentro case, palazzi e alberi. */
export const pedLat = m => m.side * (PED_LAT + (m.dodge || 0));      // dodge (scene.js, negativo): un passo verso la strada per girare attorno a chi sta fermo
/** quota (sopra la mezzeria) di un'auto di rotonda o immissione: sulla piazza o sulla strada laterale (sideY), sennò sull'asfalto */
export const autoY = (c, d, sideY) => c.kind === 'ring' || Math.abs(c.m) > ROAD_HALF ? sideY(d, c.m) : 0.05;

/** nome della scheda video (riga di debug: dice se Edge usa la NVIDIA o la Intel) */
function gpuName(r) {
  try { const gl = r.getContext(), ex = gl.getExtension('WEBGL_debug_renderer_info'), s = String(ex ? gl.getParameter(ex.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)), m = s.match(/ANGLE \([^,]*,\s*(.+?)\s*(?:\(0x[0-9a-f]+\)|Direct3D|OpenGL|Vulkan|,)/i); return (m ? m[1] : s).slice(0, 80); } catch (e) { return '?'; }
}
const SH_R = 38;                                     // mezzo lato (m) del quadrato dove il sole del Realistico disegna le ombre, attorno al ciclista
/** Realistico: scenario lontano (44–100 m) solo dove fa paesaggio: filari e cascine in pianura, cipressi in Franciacorta, abeti in Prealpi */
/** HD-2D: larghezza e altezza (m) dello sprite di ogni elemento di scenario (la casa è alta quanto i suoi piani). Ogni tipo che lo scenario mette deve esserci (test) */
export const SPRITE_SIZE = { tree: [5, 6.3], cyp: [2.2, 6.6], pine: [4.5, 6.8], house: [8, 6], cow: [3, 1.8], sheep: [1.8, 1.2], goat: [1.8, 1.4], bush: [2.6, 1.7], rock: [3.6, 2.2], hay: [2.4, 2], flower: [2.6, 1.5], fence: [5, 1.4], vine: [5, 1.6], lamp: [1.6, 5], casa: [9, 9], chiesa: [16, 24] };
export const FAR_PICK = (env, r) => env === 'country' ? (r < .62 ? 'tree' : r < .85 ? 'house' : null) : env === 'hills' ? (r < .45 ? 'cyp' : r < .65 ? 'house' : r < .85 ? 'tree' : null) : env === 'mountains' ? (r < .75 ? 'pine' : null) : null;
export class World3D {
  constructor(canvas) {
    this.canvas = canvas; this.ok = false; this.on = false; this.style = STYLES.voxel; this.key = 'voxel'; this.quality = 3; this.chunks = new Map(); this.movObj = new Map(); this.cross = new Map(); this.birds = []; this.route = null; this.sprites = null;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); this.renderer.setPixelRatio(1);
      this.gpu = gpuName(this.renderer); this.hiLevel = 0;
      this.scene = new THREE.Scene(); this.persp = new THREE.PerspectiveCamera(58, 1, 0.3, 800); this.ortho = new THREE.OrthographicCamera(-24, 24, 17, -17, -300, 500); this.scene.add(this.persp);
      this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 0.8); this.sun = new THREE.DirectionalLight(0xffffff, 0.9); this.scene.add(this.hemi, this.sun, this.sun.target);
      this._sky(); this._post(); this.world = new THREE.Group(); this.scene.add(this.world); this.actors = new THREE.Group(); this.scene.add(this.actors);
      this.chunks = new Map(); this.path = new Path(null); this.route = null; this.sprites = null; this.movObj = new Map(); this.cross = new Map(); this.birds = [];
      this.camPos = new THREE.Vector3(); this.camInit = false; this.tick = 0; this.sig = ''; this._kc = new Map(); setTerrainK(d => this._kAt(d)); this.ok = true;
      canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.fail(new Error('contesto WebGL perso')); });
    } catch (e) { this.err = e; this.ok = false; }
  }
  active() { return this.ok && this.on; }
  /** errore nel 3D (contesto WebGL perso, GPU in difficoltà...): torna da solo al Pixel 2D */
  fail(e) { console.error(e); this.on = false; this.ok = false; this.canvas.hidden = true; const c2 = document.getElementById('scene'); if (c2) c2.hidden = false; this.onFail && this.onFail(e); }
  setOn(on) { this.on = on && this.ok; this.canvas.hidden = !this.on; }
  _sky() {
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(-0.5, 0.35, -0.6).normalize() } },
      vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: 'uniform vec3 top,bottom,sunDir; varying vec3 d; void main(){ float h=clamp(d.y*1.5+0.1,0.0,1.0); vec3 c=mix(bottom,top,pow(h,0.7)); float s=max(dot(normalize(d),normalize(sunDir)),0.0); c+=vec3(1.0,0.92,0.7)*(pow(s,400.0)*1.4+pow(s,10.0)*0.1); gl_FragColor=vec4(c,1.0);}' }));
    this.scene.add(this.sky);
  }
  _post() {
    this.qScene = new THREE.Scene(); this.qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.qMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(1, 1) }, grade: { value: 0 }, levels: { value: 0 }, dither: { value: 0 }, blur: { value: 0 }, focus: { value: 0.58 }, bloom: { value: 0 }, vig: { value: 0 }, grain: { value: 0 }, time: { value: 0 }, flash: { value: 0 }, tint: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0);}',
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 res; uniform float grade,levels,dither,blur,focus,bloom,vig,grain,time,flash,tint; varying vec2 vUv;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
void main(){
  vec2 px=1.0/res; vec3 c=texture2D(tDiffuse,vUv).rgb;
  float r=blur*abs(vUv.y-focus)*res.y*0.03;
  if(r>0.6){ vec3 s=c; float n=1.0;
    for(int i=0;i<8;i++){ float a=float(i)*0.7853982; vec2 o=vec2(cos(a),sin(a))*r*px; s+=texture2D(tDiffuse,vUv+o).rgb; s+=texture2D(tDiffuse,vUv+o*0.5).rgb; n+=2.0; }
    c=s/n; }
  if(bloom>0.0){ vec3 b=vec3(0.0); for(int i=0;i<8;i++){ float a=float(i)*0.7853982; vec2 o=vec2(cos(a),sin(a))*7.0*px; b+=max(texture2D(tDiffuse,vUv+o).rgb-0.7,0.0); } c+=b/8.0*bloom*2.4; }
  if(grade!=0.0){ float l=dot(c,vec3(0.299,0.587,0.114)); c=mix(vec3(l),c,1.0+0.12*grade); c=mix(c,c*c*(3.0-2.0*c),0.16*grade); }
  c*=mix(1.0,smoothstep(0.95,0.3,distance(vUv,vec2(0.5))),vig);
  c=mix(c,vec3(1.0,0.2,0.25),flash*0.35+tint*0.12);
  c+=(ign(gl_FragCoord.xy+time)-0.5)*grain;
  if(levels>1.0){ float d=(ign(gl_FragCoord.xy)-0.5)*dither/levels; c=floor((c+d)*levels+0.5)/levels; }
  gl_FragColor=vec4(c,1.0);
}`, depthTest: false, depthWrite: false });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.qMat); q.frustumCulled = false; this.qScene.add(q);
  }
  resize() {
    const st = this.style;
    if (st.hi) {                // Realistico: pixel veri dello schermo (fino a 1,5× sugli schermi ingranditi), antialias multisample se c'è WebGL2, scala adattiva
      const q = this.quality, dpr = Math.min(window.devicePixelRatio || 1, q >= 3 ? 1.5 : q === 2 ? 1.25 : 1) * (q === 1 ? 0.8 : 1) * HI_SCALE[this.hiLevel || 0];
      const w = Math.max(320, Math.round(innerWidth * dpr)), h = Math.max(180, Math.round(innerHeight * dpr)), ms = q >= 2 && this.renderer.capabilities.isWebGL2 && !!THREE.WebGLMultisampleRenderTarget;
      this.renderer.setSize(w, h, false); if (this.rt) this.rt.dispose();
      const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true };
      this.rt = ms ? new THREE.WebGLMultisampleRenderTarget(w, h, o) : new THREE.WebGLRenderTarget(w, h, o); if (ms) this.rt.samples = q >= 3 ? 4 : 2;
      this.qMat.uniforms.res.value.set(w, h); this.persp.aspect = w / h; this.persp.updateProjectionMatrix(); this.canvas.style.imageRendering = 'auto';
      this.rtInfo = w + '×' + h + (ms ? ' MSAA ' + this.rt.samples + '×' : ' senza MSAA') + ' · scala ' + Math.round(HI_SCALE[this.hiLevel || 0] * 100) + '%'; return;
    }
    const mul = this.quality >= 3 ? 1 : this.quality === 2 ? 1.6 : 2.4, px0 = (st.vw ? innerWidth / st.vw : st.px) * mul;      // vw: larghezza fissa dell'immagine (PS2: 640)
    const px = Math.max(1, Math.min(px0, innerWidth / 160, innerHeight / 90));      // almeno 160×90 punti, ma con le proporzioni dello schermo (prima sul telefono l'immagine usciva stirata)
    const w = Math.ceil(innerWidth / px), h = Math.ceil(innerHeight / px);
    this.renderer.setSize(w, h, false); if (this.rt) this.rt.dispose();
    this.rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    this.qMat.uniforms.res.value.set(w, h); this.persp.aspect = w / h; this.persp.updateProjectionMatrix();
    const s = 17 * tallK(w / h); this.ortho.left = -s * w / h; this.ortho.right = s * w / h; this.ortho.top = s; this.ortho.bottom = -s; this.ortho.updateProjectionMatrix();
    this.canvas.style.imageRendering = px > 1 && !st.soft ? 'pixelated' : 'auto';      // soft (PS2): ingrandita morbida come su una TV di allora
  }
  setQuality(q) { this.quality = q; if (!this.ok) return; if (this.style.hi) this.setStyle(this.key); else this.resize(); }     // nel Realistico la qualità decide anche ombre e antialias: si rifà tutto
  setRoute(route) { this.route = route; if (!this.ok) return; this.path = new Path(route); this._pathKind = route ? 'route' : 'gen'; this._wsig = null; this._kc.clear(); this.clearWorld(); }
  envOf(d) { return G.envD(d); }
  /** quanto è mosso il terreno (moltiplica l'ampiezza dello stile): media dell'ambiente sui ±60 m, così i passaggi sono dolci (patch «mondo») */
  _kAt(d) {
    const key = Math.round(d * 100); let k = this._kc.get(key); if (k != null) return k;
    k = 0; for (let o = -60; o <= 60; o += 20) k += TERR_K[this.envOf(d + o)] ?? 1; k /= 7; this._kc.set(key, k); return k;
  }
  /** strada del workout (scene.js wkGen/wkCut): tracciato nuovo a ogni seduta; dopo una riprevisione si rifanno i pezzi di mondo da lì in avanti.
   *  Cambio di ambiente a mano, di percorso o di strada: la cache del terreno si svuota e il mondo si rifà (sennò persone e mezzi galleggerebbero). */
  _syncWorld() {
    const wk = !this.route && G.wkOn(), sig = [V.theme, this.route ? this.route.id || this.route.name : '-', wk ? G.wkGen() : 'no'].join('|');
    if (sig !== this._wsig) {
      this._wsig = sig; this._kc.clear();
      const want = wk ? 'wk' + G.wkGen() : 'gen'; if (!this.route && want !== this._pathKind) { this._pathKind = want; this.path = new Path(null, wk ? d => G.wkGrade(d) : null); this._cutGen = G.wkCut().gen; }
      this.clearWorld(); return;
    }
    if (!wk) return; const c = G.wkCut(); if (c.gen === this._cutGen) return; this._cutGen = c.gen; this._kc.clear(); this._studRows = null; if (this._tsc) this._tsc.clear(); this.path.cutY(c.at);
    for (const [k, old] of this.chunks) if (k * CH >= c.at - 1e-6) { this.chunks.set(k, this._buildChunk(k)); this._dispose(old); }      // prima il nuovo, poi via il vecchio: la strada non sparisce mai
  }
  setStyle(key) {
    if (!this.ok) return; this.key = STYLES[key] ? key : 'voxel'; const st = this.style = STYLES[this.key];
    this.scene.background = new THREE.Color(st.bg || st.bottom); this.scene.fog = st.fog ? new THREE.Fog(st.fog[0], st.fog[1], st.fog[2]) : null;
    this.sky.material.uniforms.top.value.set(st.top); this.sky.material.uniforms.bottom.value.set(st.bottom);
    this.hemi.color.set(st.hemi[0]); this.hemi.groundColor.set(st.hemi[1]); this.hemi.intensity = st.hemi[2]; this.sun.color.set(st.sun[0]); this.sun.intensity = st.sun[1];
    M.setSmooth(!!st.smooth); M.setBrick(!!st.brick); this._tsc = new Map(); setTerrace(st.brick ? (i, l0, l1) => this._terrSmooth(i, l0, l1) : null); this.sky.material.uniforms.sunDir.value.set(...(st.hi ? [SUN.x, SUN.y, SUN.z] : [-0.5, 0.35, -0.6])).normalize();
    const u = this.qMat.uniforms; u.grade.value = st.grade || 0; u.levels.value = st.levels; u.dither.value = st.dither; u.blur.value = st.blur; u.focus.value = st.focus || 0.58; u.bloom.value = st.bloom; u.vig.value = st.vig; u.grain.value = st.grain;
    this.persp.fov = st.fov; this.persp.far = st.view + 450; this.persp.updateProjectionMatrix();     // +450: le montagne lontane (fino a ~570 m) non vengono tagliate dal piano lontano
    this.matV = st.brick ? new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 70, specular: 0x3a3a3a }) : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });      // Mattoncini: plastica lucida
    this.matR = st.brick ? new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 24, specular: 0x141414 }) : this.matV;      // strada a mattoncini: piastra opaca, senza il riflesso bianco del sole
    this.matM = st.mtn ? new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }) : this.matV;
    if (st.sprite && !this.sprites) this.sprites = M.makeSprites();
    this._shadowCfg(); this._studsOn(!!st.brick); this._alpsOn(!!st.alps); this.hiLevel = 0; this._acc = -3000; this._dayK = 0;
    this.clearWorld(); this.clearActors(); this.camInit = false; this.resize();
  }
  /** ombre vere (Realistico, qualità alta o media): mappa 2048 o 1024, bordi morbidi */
  _shadowCfg() {
    const sh = !!this.style.shadows && this.quality >= 2, R = this.renderer; R.shadowMap.enabled = sh; R.shadowMap.type = THREE.PCFSoftShadowMap; this.sun.castShadow = sh; this.shadows = sh;
    if (!sh) return; const S = this.sun.shadow, n = this.quality >= 3 ? 2048 : 1024;
    if (S.mapSize.x !== n) { S.mapSize.set(n, n); if (S.map) { S.map.dispose(); S.map = null; } }
    const c = S.camera; c.left = -SH_R; c.right = SH_R; c.top = SH_R; c.bottom = -SH_R; c.near = 1; c.far = 420; c.updateProjectionMatrix(); S.bias = -0.0005; S.normalBias = 0.03; S.radius = 2;
  }
  /** mezzi, persone e ciclista: con le ombre vere fanno ombra e il disco scuro finto sparisce */
  _prep(g) { if (this.shadows) g.traverse(o => { if (o.userData && o.userData.blob) o.visible = false; else if (o.isMesh) o.castShadow = true; }); return g; }
  /* ---------- Prealpi (Realistico): una catena sempre a nord (+z), che segue la camera come il cielo; più alta e nitida quando si è in Prealpi ---------- */
  _alpsOn(on) {
    if (on && !this.alps) { this.alps = this._alpsMesh(); this.scene.add(this.alps); }
    if (this.alps) { this.alps.visible = on; if (on) this.alps.material.uniforms.uHaze.value.set(this.style.fog ? this.style.fog[0] : this.style.bottom); }
  }
  _alpsMesh() {
    const pos = [], col = [], top = [], shd = [], snow = [], idx = [], c = new THREE.Color();
    const vn = (x, sd) => { const i = Math.floor(x), f = x - i, a = hsh(i * 7 + sd * 1013 + 50000), b = hsh((i + 1) * 7 + sd * 1013 + 50000), t = f * f * (3 - 2 * f); return a + (b - a) * t; };
    // tre file di monti: le cime lontane con la neve, le prealpi in mezzo, le colline davanti (a sud non c'è niente: la pianura è aperta)
    for (const r of [{ R: 485, h: 30, v: 20, col: 0x8a9bbb, snow: 0.62, a: 1.8, s: 1 }, { R: 468, h: 17, v: 11, col: 0x7189a6, snow: 1.15, a: 1.65, s: 2 }, { R: 450, h: 7, v: 5, col: 0x60806f, snow: 9, a: 1.5, s: 3 }]) {
      const N = 360, H = a => { const e = Math.abs(a) / r.a, tp = e < 0.7 ? 1 : Math.max(0, 1 - (e - 0.7) / 0.3), n = vn(a * 5 + 3, r.s) * 0.55 + vn(a * 17, r.s + 9) * 0.3 + Math.abs(vn(a * 55, r.s + 21) - 0.5) * 0.3; return (r.h * (0.45 + n) + r.v * Math.pow(vn(a * 9, r.s + 4), 2)) * tp - 6 * (1 - tp); };
      c.setHex(r.col); const b = pos.length / 3;
      for (let i = 0; i <= N; i++) {
        const a = -r.a + 2 * r.a * i / N, h = H(a), dh = (H(a + 0.004) - H(a - 0.004)) / (0.008 * r.R), x = -Math.sin(a) * r.R, z = Math.cos(a) * r.R, sh = clamp(0.92 - dh * 2.2, 0.62, 1.12);   // a > 0 = est: i versanti verso est (sole) più chiari
        for (const y of [-70, h]) { pos.push(x, y, z); col.push(c.r, c.g, c.b); top.push(Math.max(h, 1)); shd.push(sh); snow.push(r.h * r.snow + (vn(a * 30, r.s + 40) - 0.5) * 4); }
        if (i) { const k = b + i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
      }
    }
    const g = new THREE.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    A('position', pos, 3); A('aCol', col, 3); A('aTop', top, 1); A('aShade', shd, 1); A('aSnow', snow, 1); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uHaze: { value: new THREE.Color() }, uClose: { value: 0 } }, side: THREE.DoubleSide,
      vertexShader: 'attribute vec3 aCol; attribute float aTop,aShade,aSnow; uniform float uClose; varying vec3 vCol; varying float vY,vTop,vShade,vSnow,vX; void main(){ vCol=aCol; vY=position.y; vTop=aTop; vShade=aShade; vSnow=aSnow; vX=position.x*0.07+position.z*0.05; vec3 p=position; if(p.y>0.0) p.y*=1.0+uClose*0.9; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }',
      fragmentShader: 'uniform vec3 uHaze; uniform float uClose; varying vec3 vCol; varying float vY,vTop,vShade,vSnow,vX; void main(){ float t=clamp(vY/vTop,0.0,1.0); vec3 c=vCol*vShade*(0.9+0.12*t); float s=smoothstep(vSnow-1.2,vSnow+0.8,vY+sin(vX*3.1)*0.9+sin(vX*7.3)*0.5); c=mix(c,vec3(0.95,0.96,1.0)*(0.8+0.2*vShade),s); float hz=mix(0.42,0.2,uClose)*(1.0-0.45*t)+(1.0-smoothstep(-4.0,6.0,vY))*0.55; gl_FragColor=vec4(mix(c,uHaze,clamp(hz,0.0,1.0)),1.0); }' }));
    m.frustumCulled = false; m.renderOrder = -1; return m;
  }
  /** Realistico, a ogni fotogramma: sole e ombre centrati poco davanti al ciclista (arrotondati ai texel: le ombre non tremolano) */
  /** Prealpi (Realistico e PS2): seguono la camera come il cielo; più alte e nitide in Prealpi */
  _alpsFrame(cam, dt) {
    { this.alps.position.set(cam.position.x, cam.position.y - 4, cam.position.z); const e = V.env, t = e === 'mountains' ? 1 : e === 'hills' ? 0.4 : 0, u = this.alps.material.uniforms.uClose; u.value += (t - u.value) * Math.min(1, dt * 0.25); }
  }
  _hiFrame(cam, dt) {
    if (!this.shadows) return;
    const f = this.path.frame(V.dist + 12, 0), zx = SUN.x, zy = SUN.y, zz = SUN.z, xl = Math.hypot(zz, zx), xx = zz / xl, xz = -zx / xl, yx = zy * xz, yy = zz * xx - zx * xz, yz = -zy * xx;
    const tx = this.sun.shadow.mapSize.x, k = 2 * SH_R / tx, u = Math.round((f.x * xx + f.z * xz) / k) * k, v = Math.round((f.x * yx + f.y * yy + f.z * yz) / k) * k, w = f.x * zx + f.y * zy + f.z * zz;
    const px = xx * u + yx * v + zx * w, py = yy * v + zy * w, pz = xz * u + yz * v + zz * w;
    this.sun.target.position.set(px, py, pz); this.sun.position.set(px + zx * 200, py + zy * 200, pz + zz * 200);
  }
  /** risoluzione adattiva del Realistico: dal tempo fra un fotogramma e l'altro (comprende il lavoro della scheda video). Sotto ~48 fps si scende di un gradino;
   *  si risale solo dopo 8 s buoni e almeno un minuto dopo essere scesi da lì (niente su e giù continui) */
  _autoScale(now) {
    const iv = now - (this._fl || now); this._fl = now; if (document.hidden || iv <= 0 || iv > 150) return;
    this._ema = this._ema ? this._ema * 0.94 + iv * 0.06 : iv; this._acc = (this._acc || 0) + iv; if (this._acc < 2000) return; this._acc = 0;
    const L = this.hiLevel || 0; this._down = this._down || [];
    if (this._ema > 21 && L < HI_SCALE.length - 1) { this._down[L] = now; this.hiLevel = L + 1; this._good = 0; this.resize(); }
    else if (this._ema < 17.8 && L > 0) { this._good = (this._good || 0) + 1; if (this._good >= 4 && now - (this._down[L - 1] || 0) > 60000) { this.hiLevel = L - 1; this._good = 0; this.resize(); } }
    else this._good = 0;
  }
  /* ---------- mondo a pezzi ---------- */
  clearWorld() { for (const g of this.chunks.values()) this._dispose(g); this.chunks.clear(); this._studRows = null; if (this._tsc) this._tsc.clear(); if (this.lamps) { for (const l of this.lamps.values()) this.actors.remove(l.g); this.lamps.clear(); } }
  /** le tre luci dei semafori: una scatola per colore, accesa o spenta secondo lo stato dell'incrocio */
  _updateLights() {
    const X = G.XING, dist = V.dist, n = G.junctions.length; this.lamps = this.lamps || new Map();
    const k0 = Math.ceil((dist - 40 - 360) / X), k1 = Math.floor((dist + 200 - 360) / X), live = new Set();
    for (let k = k0; k <= k1; k++) {
      const jn = G.junctions[((k % n) + n) % n], dc = 360 + k * X; if (jn.kind !== 'light' || this.envOf(dc) === 'mountains') continue;
      live.add(k); let l = this.lamps.get(k);
      if (!l) {
        const q = this.path.frame(dc - 9.3, ROAD_HALF + 1.4), g = new THREE.Group(), mats = [];
        for (let i = 0; i < 3; i++) { const m = new THREE.MeshBasicMaterial({ color: 0x3a3a44 }), b = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.1), m); b.position.set(q.x, q.y + 4.7 - i * 0.5, q.z); b.rotation.y = q.yaw; g.add(b); mats.push(m); }
        this.actors.add(g); l = { g, mats }; this.lamps.set(k, l);
      }
      const L = G.lightOf(jn); ['red', 'yellow', 'green'].forEach((c, i) => l.mats[i].color.setHex(L.main === c ? { red: 0xff3b3b, yellow: 0xffcf33, green: 0x35d36b }[c] : 0x3a3a44));
    }
    for (const [k, l] of this.lamps) if (!live.has(k)) { this.actors.remove(l.g); l.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); this.lamps.delete(k); }
  }
  _dispose(g) { this.world.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  _killBubble(b) { if (!b) return; if (b.parent) b.parent.remove(b); if (b.material) { if (b.material.map) b.material.map.dispose(); b.material.dispose(); } }
  clearActors() { for (const o of this.movObj.values()) this.actors.remove(o.g); this.movObj.clear(); if (this.people) { for (const g of this.people.values()) this.actors.remove(g); this.people.clear(); } for (const o of this.cross.values()) this.actors.remove(o); this.cross.clear(); if (this.rider) { this.actors.remove(this.rider.g); this.rider = null; } for (const b of this.birds) this.actors.remove(b.g); this.birds = []; this.sig = ''; if (this.fp) { this.persp.remove(this.fp); this.fp = null; } }
  _groundColor(d, lat, row) {
    const env = this.envOf(d), env2 = this.envOf(d + 40), base = GROUND[env] || GROUND.country, other = GROUND[env2] || base, ch = Math.floor(d / 8 + lat / 10) % 2 ? 0 : 1;
    if (Math.abs(lat) < 6) return new THREE.Color(env === 'city' ? 0x9c978c : 0x8a8a70);
    return colorMix(base[ch], other[ch], env === env2 ? 0 : 0.5);
  }
  /** terreno del Realistico: banchina di ghiaia, prato del ciglio, poi campi a appezzamenti (70 m lungo la strada, 38 m di profondità) */
  _groundReal(d, lat) {
    const a = Math.abs(lat), env = this.envOf(d);
    if (a < 5 || a < 7 && env === 'city') return new THREE.Color(env === 'city' ? 0xa9a59b : 0x9d9785);      // in paese il marciapiede arriva alle facciate
    const pick = e => { if (a < 7 && e !== 'city') return 0x83b154; const P = FIELDS[e] || FIELDS.country, side = lat < 0 ? 1 : 0, w = e === 'country' ? 70 : 45;
      return P[Math.floor(hsh(Math.floor((d + side * 37) / w) * 131 + Math.floor((a - 7) / 38) * 17 + side * 7919) * P.length) % P.length]; };
    const e2 = this.envOf(d + 40), c1 = new THREE.Color(pick(env)); return e2 === env ? c1 : c1.lerp(new THREE.Color(pick(e2)), 0.5);
  }
  /** strada provinciale (Realistico): asfalto grigio con le tracce delle ruote appena più chiare, righe bianche continue ai bordi, tratteggio bianco in mezzo (4,5 m ogni 12) */
  _roadReal(R, d0, d1) {
    const P = this.path, LT = [-ROAD_HALF, -2.9, -1.9, -0.9, 0, 0.9, 1.9, 2.9, ROAD_HALF], tone = l => { const a = Math.abs(l); return a > 0.5 && a < 1.4 || a > 2.4 && a < 3.4 ? 1.05 : 1; }, rows = [], cols = [];
    for (let d = d0; d <= d1 + 0.01; d += 4) { const k = 0.96 + hsh(Math.floor(d / 4) * 13 + 77) * 0.07, row = [], cr = []; for (const l of LT) { const f = P.frame(d, l); row.push([f.x, f.y + 0.05, f.z]); cr.push(new THREE.Color(0x585b61).multiplyScalar(tone(l) * k)); } rows.push(row); cols.push(cr); }
    R.strip(rows, cols);
    const white = new THREE.Color(0xeeeeea);
    for (const [l0, l1] of [[-3.62, -3.47], [3.47, 3.62]]) { const rr = [], cc = []; for (let d = d0; d <= d1 + 0.01; d += 4) { const a = P.frame(d, l0), b = P.frame(d, l1); rr.push([[a.x, a.y + 0.09, a.z], [b.x, b.y + 0.09, b.z]]); cc.push([white, white]); } R.strip(rr, cc); }
    for (let d = Math.ceil(d0 / 12) * 12; d < d1; d += 12) { const rr = [], cc = []; for (const dd of [d, d + 4.5]) { const a = P.frame(dd, -0.07), b = P.frame(dd, 0.07); rr.push([[a.x, a.y + 0.1, a.z], [b.x, b.y + 0.1, b.z]]); cc.push([white, white]); } R.strip(rr, cc); }
  }
  /** fossi in pianura (5,7–7,7 m dal centro, interrotti dalle strade laterali) e guardrail in Prealpi (a 5 m: fuori dal marciapiede dei pedoni, 4,2–4,7 m) */
  _extrasReal(E, d0, d1, roads) {
    const P = this.path, s0 = this._surf; this._surf = null;                 // i fossi non sono strade: mezzi e pedoni non ci salgono sopra
    for (const side of [-1, 1]) {
      let a = null; const flush = b => { if (a == null) return; for (const [l0, l1, col, dy] of [[EXTRA_LAT.ditch, 6.3, 0x4f7f37, 0.03], [6.3, 7.1, 0x4f6f72, 0.035], [7.1, 7.7, 0x4a7834, 0.03]]) this._drape(E, a, b, side > 0 ? l0 : -l1, side > 0 ? l1 : -l0, col, dy); a = null; };
      for (let d = d0; d < d1 - 1e-6; d += 4) { const ok = this.envOf(d + 2) === 'country' && !onSideRoad(roads, d + 2, side * 6.7, 2.5, null); if (ok && a == null) a = d; if (!ok) flush(d); }
      flush(d1);
    }
    this._surf = s0;
    for (let d = d0; d < d1 - 1e-6; d += 4) { if (this.envOf(d + 2) !== 'mountains') continue;
      for (const side of [-1, 1]) { const q = P.frame(d, side * EXTRA_LAT.rail), m = P.frame(d + 2, side * EXTRA_LAT.rail); E.box(0.12, 0.78, 0.12, 0x8f969c, q.x, q.y, q.z, q.yaw); E.box(0.08, 0.3, 4.05, 0xc5cacf, m.x, m.y + 0.42, m.z, m.yaw); } }
  }
  /** Mattoncini: colore della piastra del terreno nel riquadro di centro (d, lat): banchina grigia, campi a riquadri, in Prealpi roccia e neve in alto */
  _groundBrick(d, lat) {
    const a = Math.abs(lat), env = this.envOf(d);
    if (a < 4.5 || env === 'city' && a < TOWN.facade) return 0xa3a8ad;
    if (env === 'mountains') { const h = terrainH(d, lat, this.style.amp, this.style.quant); if (h > 9.5) return 0xf4f4f2; if (h > 6) return 0x63676c; }
    const P = BRICK_FIELDS[env] || BRICK_FIELDS.country, side = lat < 0 ? 1 : 0, w = env === 'country' ? 30 : 18;
    return P[Math.floor(hsh(Math.floor((d + side * 37) / w) * 131 + Math.floor((a - 4.5) / 15) * 17 + side * 7919) * P.length) % P.length];
  }
  /** Mattoncini: colore della piastra sotto il punto (d, lat) (lo stesso riquadro della mesh: righe ogni terrainStep, colonne fra i campioni laterali) */
  _plateAt(d, lat) {
    const s = terrainStep(this.style.quant), L = terrainLats(this.style.W); let j = 0; while (j < L.length - 2 && L[j + 1] < lat) j++;
    return this._groundBrick(Math.floor(d / s) * s + s / 2, (L[j] + L[j + 1]) / 2);
  }
  /** Mattoncini: terreno a piastre, ogni riquadro di un colore pieno (vertici non condivisi). Fuori dalla fascia a bordo strada (TERRACE_BAND) i riquadri
   *  sono gradoni piani (cellH) coi muretti verticali verso i vicini; nella fascia e sotto le strade laterali gli stessi due triangoli di Merger.strip.
   *  groundH dà la stessa quota (scenario, pedoni e strade laterali ci stanno sopra come negli altri stili) */
  _plates(T, rows, d0, step, lats) {
    const st = this.style, gi0 = Math.round(d0 / step), nL = lats.length, base = rows.map((r, i) => r[0][1] - terrainH(d0 + i * step, lats[0], st.amp, st.quant));
    const hc = new Map(), H = (gi, j) => { const k = gi * 64 + j; let v = hc.get(k); if (v === undefined) hc.set(k, v = cellH(gi, j, st.amp, st.quant, st.W)); return v; };
    const rel = (gi, j, d, cj) => { const h = H(gi, j); return h != null ? h : terrainH(d, lats[cj], st.amp, st.quant); };      // quota dello spigolo cj del riquadro (gi, j) alla riga d
    const colOf = (gi, j) => new THREE.Color(this._groundBrick((gi + 0.5) * step, (lats[j] + lats[j + 1]) / 2));
    const wall = (p, q, ya0, ya1, yb0, yb1, ca, cb) => {             // muretto fra due riquadri lungo lo spigolo p-q: quote del primo (ya) e del secondo (yb)
      if (Math.abs(ya0 - yb0) < 1e-4 && Math.abs(ya1 - yb1) < 1e-4) return;
      const c = (ya0 + ya1 >= yb0 + yb1 ? ca : cb).clone().multiplyScalar(0.78);      // il fianco del gradone più alto, un po' in ombra
      const A0 = [p[0], ya0, p[2]], A1 = [q[0], ya1, q[2]], B0 = [p[0], yb0, p[2]], B1 = [q[0], yb1, q[2]];
      if (Math.abs(ya0 - ya1) > 1e-4 || Math.abs(yb0 - yb1) > 1e-4) { T.tri(A0, A1, B1, c); T.tri(A0, B1, B0, c); return; }      // verso un riquadro inclinato: un solo pezzo
      const lo = Math.min(ya0, yb0), hi = Math.max(ya0, yb0), dark = c.clone().multiplyScalar(0.55), seam = 0.05;      // fra due gradoni: un mattoncino ogni 1,2 m, con la fuga scura in mezzo
      for (let y = lo; y < hi - 1e-4; y += 1.2) {
        const y1 = Math.min(hi, y + 1.2), ys = Math.max(y, y1 - seam), q0 = [p[0], y, p[2]], q1 = [q[0], y, q[2]], s0 = [p[0], ys, p[2]], s1 = [q[0], ys, q[2]], t0 = [p[0], y1, p[2]], t1 = [q[0], y1, q[2]];
        T.tri(q0, q1, s1, c); T.tri(q0, s1, s0, c); if (y1 < hi - 1e-4) { T.tri(s0, s1, t1, dark); T.tri(s0, t1, t0, dark); } else { T.tri(s0, s1, t1, c); T.tri(s0, t1, t0, c); }
      }
    };
    for (let i = 0; i < rows.length - 1; i++) {
      const gi = gi0 + i, dA = d0 + i * step, dB = dA + step;
      for (let j = 0; j < nL - 1; j++) {
        const pa = rows[i][j], pb = rows[i][j + 1], pc = rows[i + 1][j], pe = rows[i + 1][j + 1], col = colOf(gi, j);
        const a = [pa[0], base[i] + rel(gi, j, dA, j), pa[2]], b = [pb[0], base[i] + rel(gi, j, dA, j + 1), pb[2]], c2 = [pc[0], base[i + 1] + rel(gi, j, dB, j), pc[2]], e = [pe[0], base[i + 1] + rel(gi, j, dB, j + 1), pe[2]];
        T.tri(a, b, c2, col); T.tri(b, e, c2, col);           // giro antiorario visto dall'alto: la normale va in su
        if (j < nL - 2) wall(pb, pe, b[1], e[1], base[i] + rel(gi, j + 1, dA, j + 1), base[i + 1] + rel(gi, j + 1, dB, j + 1), col, colOf(gi, j + 1));      // verso il riquadro a fianco
        wall(pa, pb, a[1], b[1], base[i] + rel(gi - 1, j, dA, j), base[i] + rel(gi - 1, j, dA, j + 1), col, colOf(gi - 1, j));      // verso il riquadro prima (anche nel pezzo prima: lo spigolo di fine pezzo lo fa il pezzo dopo)
      }
    }
  }
  /** Mattoncini: il riquadro (riga i dei gradoni, fra i campioni laterali l0 e l1) tocca una strada laterale (incrocio, rotonda, immissione)? Allora resta inclinato */
  _terrSmooth(i, l0, l1) {
    const s = terrainStep(this.style.quant), m = 1.5; let r = this._tsc.get(i);
    if (!r) {
      const a = i * s - m, b = (i + 1) * s + m; r = [];
      for (const q of this._sideRoads(a, b)) {
        let box = null;
        if (q.k === 'rect') box = [q.d0, q.d1, q.l0, q.l1];
        else if (q.k === 'disc') box = [q.d - q.r, q.d + q.r, q.l - q.r, q.l + q.r];
        else if (q.k === 'path') { box = [Infinity, -Infinity, Infinity, -Infinity]; for (const [d, l] of q.pts) { box[0] = Math.min(box[0], d - q.w); box[1] = Math.max(box[1], d + q.w); box[2] = Math.min(box[2], l - q.w); box[3] = Math.max(box[3], l + q.w); } }
        if (box && box[0] < b && box[1] > a) r.push(box);          // l'allargamento delle rotonde (flare) sta nella fascia a bordo strada
      }
      if (this._tsc.size > 3000) this._tsc.clear(); this._tsc.set(i, r);
    }
    for (const q of r) if (q[2] < l1 + m && q[3] > l0 - m) return true;
    return false;
  }
  /** Mattoncini: strada a piastre grigio scuro, righe bianche ai bordi e tratteggio bianco in mezzo */
  _roadBrick(R, d0, d1) {
    const P = this.path, g = new THREE.Color(ROAD_K), white = new THREE.Color(0xf4f4f2), road = [], rc = [];
    for (let d = d0; d <= d1 + 0.01; d += 4) { const a = P.frame(d, -ROAD_HALF), b = P.frame(d, ROAD_HALF); road.push([[a.x, a.y + 0.05, a.z], [b.x, b.y + 0.05, b.z]]); rc.push([g, g]); }
    R.strip(road, rc);
    for (const [l0, l1] of [[-3.65, -3.4], [3.4, 3.65]]) { const rr = [], cc = []; for (let d = d0; d <= d1 + 0.01; d += 4) { const a = P.frame(d, l0), b = P.frame(d, l1); rr.push([[a.x, a.y + 0.09, a.z], [b.x, b.y + 0.09, b.z]]); cc.push([white, white]); } R.strip(rr, cc); }
    for (let d = Math.ceil(d0 / 12) * 12; d < d1; d += 12) { const rr = [], cc = []; for (const dd of [d, d + 4]) { const a = P.frame(dd, -0.12), b = P.frame(dd, 0.12); rr.push([[a.x, a.y + 0.1, a.z], [b.x, b.y + 0.1, b.z]]); cc.push([white, white]); } R.strip(rr, cc); }
  }
  /** Mattoncini: i bottoncini sono un'unica mesh a istanze che segue il ciclista (non nei pezzi di mondo: 120 m sono troppi per sparire a 70 m) */
  _studsOn(on) {
    if (on && !this.studMesh) {
      const s = this.studMesh = new THREE.InstancedMesh(studGeo(), new THREE.MeshPhongMaterial({ shininess: 70, specular: 0x3a3a3a }), STUD.max);
      s.instanceMatrix.setUsage(THREE.DynamicDrawUsage); s.setColorAt(0, new THREE.Color(1, 1, 1)); s.instanceColor.setUsage(THREE.DynamicDrawUsage);      // il colore per bottoncino c'è dal primo fotogramma
      s.frustumCulled = false; s.count = 0; this.scene.add(s);
    }
    if (this.studMesh) { this.studMesh.visible = on; this.studMesh.receiveShadow = on && !!this.shadows; this.studMesh.count = 0; } this._studKey = null; this._studRows = null;
  }
  /** una riga di bottoncini del terreno alla distanza d: [x, y, z, r, g, b] ciascuno; la banchina (4,1 m) e i campi da 4,75 a STUD.lat m, non sulle strade laterali */
  _studRow(d) {
    const P = this.path, st = this.style, out = [], roads = this._sideRoads(d - 1, d + 1), c = new THREE.Color(), lats = [4.1];
    for (let l = 4.75; l <= STUD.lat + 1e-6; l += STUD.p) lats.push(l);
    for (const side of [-1, 1]) for (const l of lats) {
      const lat = side * l; if (onSideRoad(roads, d, lat, 0.7, 0.7) || l > TOWN.facade && this.envOf(d) === 'city') continue;      // in paese dietro le facciate ci sono le case
      const f = P.frame(d, lat); c.setHex(this._plateAt(d, lat)); out.push(f.x, f.y + groundH(d, lat, st.amp, st.quant, st.W), f.z, c.r, c.g, c.b);
    }
    return out;
  }
  /** a ogni mezzo metro fatto: i bottoncini entro STUD.far m dal ciclista (terreno e blocchi dello scenario); negli ultimi STUD.fade m si abbassano fino a sparire */
  _studs() {
    const s = this.studMesh; if (!s || !s.visible) return;
    const dist = V.dist, key = Math.round(dist * 2) + '|' + (this._gen || 0); if (key === this._studKey) return; this._studKey = key;
    const P = this.path, rp = P.frame(dist, 0), rows = this._studRows || (this._studRows = new Map()), m = s.instanceMatrix.array, cl = s.instanceColor.array, far = STUD.far;
    let n = 0; const fx = Math.sin(rp.yaw), fz = Math.cos(rp.yaw);
    const put = (x, y, z, r, g, b, sc) => {
      if (n >= STUD.max) return; const dx = x - rp.x, dz = z - rp.z; if (dx * fx + dz * fz < -STUD.back) return;      // dietro la camera non si vedono
      const k = Math.min(1, (far - Math.hypot(dx, dz)) / STUD.fade); if (k <= 0) return;
      const o = n * 16; m[o] = sc; m[o + 5] = sc * k; m[o + 10] = sc; m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1; cl[n * 3] = r; cl[n * 3 + 1] = g; cl[n * 3 + 2] = b; n++;
    };
    const a = Math.floor((dist - STUD.back) / STUD.p), b = Math.ceil((dist + far) / STUD.p);
    for (const k of rows.keys()) if (k < a || k > b) rows.delete(k);
    for (let i = a; i <= b; i++) { let row = rows.get(i); if (!row) rows.set(i, row = this._studRow((i + 0.5) * STUD.p)); for (let j = 0; j < row.length; j += 6) put(row[j], row[j + 1], row[j + 2], row[j + 3], row[j + 4], row[j + 5], 1); }      // a metà passo: mai sul bordo di un gradone (righe ogni 6 m)
    for (let c = Math.floor((dist - STUD.back) / CH); c <= Math.floor((dist + far) / CH); c++) { const g = this.chunks.get(c), q = g && g.userData.studs; if (!q) continue; for (let j = 0; j < q.length; j += 7) if (q[j + 6] > 0) put(q[j], q[j + 1], q[j + 2], q[j + 3], q[j + 4], q[j + 5], q[j + 6] / STUD.p); }      // passo 0: coperto da un altro blocco
    s.count = n; s.instanceMatrix.needsUpdate = true; s.instanceColor.needsUpdate = true; this.studN = n;
  }
  /** paese: marciapiede fino alle facciate (interrotto dalle strade laterali) e sagrato davanti alla chiesa. Non sono strade: mezzi e pedoni non ci salgono */
  _townGround(R, d0, d1, roads, town) {
    const s0 = this._surf, st = this.style, col = st.rg ? 0xa9a59b : st.brick ? 0xa3a8ad : 0x9c978c, pav = st.rg ? 0xc9c0ae : st.brick ? 0xe2cc93 : 0xb8ae98; this._surf = null;
    for (const side of [-1, 1]) {
      let a = null; const flush = b => { if (a != null) this._drape(R, a, b, side > 0 ? ROAD_HALF : -TOWN.facade, side > 0 ? TOWN.facade : -ROAD_HALF, col, -0.07); a = null; };
      for (let d = d0; d < d1 - 1e-6; d += 4) { const ok = this.envOf(d + 2) === 'city' && !onSideRoad(roads, d + 2, side * 5.2, 1.5, null); if (ok && a == null) a = d; if (!ok) flush(d); }
      flush(d1);
    }
    for (const it of town) if (it.type === 'chiesa') { const l0 = TOWN.facade - 0.2, l1 = TOWN.facade + TOWN.churchFront + 0.5, [a, b] = sagratoOf(it); this._drape(R, a, b, it.side > 0 ? l0 : -l1, it.side > 0 ? l1 : -l0, pav, -0.06); }
    this._surf = s0;
  }
  _buildChunk(c) {
    const st = this.style, P = this.path, grp = new THREE.Group(), d0 = c * CH, d1 = d0 + CH, step = terrainStep(st.quant);     // lo stesso passo di groundH
    this._surf = [];                                  // triangoli delle strade laterali di questo pezzo (per surfY)
    // terreno
    const W = st.W, lats = terrainLats(W);          // campioni laterali: gli stessi di groundH, così ciò che sta per terra combacia con la mesh
    const T = new M.Merger(); T.recompute = !st.brick; let rows = [], cols = [];
    for (let d = d0; d <= d1 + 0.01; d += step) { const row = [], col = []; for (const lat of lats) { const f = P.frame(d, lat); row.push([f.x, f.y + terrainH(d, lat, st.amp, st.quant), f.z]); col.push(st.rg ? this._groundReal(d, lat) : this._groundColor(d, lat)); } rows.push(row); cols.push(col); }
    if (st.brick) this._plates(T, rows, d0, step, lats); else T.strip(rows, cols);
    // strada, bordi, tratteggio
    const R = new M.Merger(); R.recompute = true;
    if (st.rg) this._roadReal(R, d0, d1); else if (st.brick) this._roadBrick(R, d0, d1); else {
      const road = [], rcol = []; for (let d = d0; d <= d1 + 0.01; d += 4) { const a = P.frame(d, -ROAD_HALF), b = P.frame(d, ROAD_HALF); road.push([[a.x, a.y + 0.05, a.z], [b.x, b.y + 0.05, b.z]]); const k = Math.floor(d / 12) % 2 ? 0x5a5a68 : 0x52525f; rcol.push([new THREE.Color(k), new THREE.Color(k)]); }
      R.strip(road, rcol);
      for (const [l0, l1] of [[-3.7, -3.4], [3.4, 3.7]]) { const rr = [], cc = []; for (let d = d0; d <= d1 + 0.01; d += 4) { const a = P.frame(d, l0), b = P.frame(d, l1); rr.push([[a.x, a.y + 0.09, a.z], [b.x, b.y + 0.09, b.z]]); const k = Math.floor(d / 8) % 2 ? 0xf0f0f0 : 0xd93a3a; cc.push([new THREE.Color(k), new THREE.Color(k)]); } R.strip(rr, cc); }
      for (let d = Math.ceil(d0 / 12) * 12; d < d1; d += 12) { const rr = [], cc = []; for (const dd of [d, d + 4]) { const a = P.frame(dd, -0.12), b = P.frame(dd, 0.12); rr.push([[a.x, a.y + 0.1, a.z], [b.x, b.y + 0.1, b.z]]); cc.push([new THREE.Color(0xf1e9b0), new THREE.Color(0xf1e9b0)]); } R.strip(rr, cc); }
    }
    // incroci con strisce pedonali
    const D = new M.Merger(); D.studs = st.brick ? [] : null;          // Mattoncini: i blocchi dello scenario lasciano qui i loro bottoncini (_studs)
    for (const dc of chunkCrossings(c, G.XING)) {
      if (this.envOf(dc) === 'mountains') continue;
      const Lx = Math.min(XROAD.reach, W);           // la strada laterale: ±45 m (in iso fino al bordo del diorama), 8 m lungo la strada, posata sul terreno anche dove scende sotto la strada
      this._drape(R, dc - XROAD.half, dc + XROAD.half, -Lx, Lx, st.rg ? 0x5a5d62 : st.brick ? ROAD_K : 0x555566);
      const jn = G.junctions[(((Math.round((dc - 360) / G.XING)) % G.junctions.length) + G.junctions.length) % G.junctions.length], sl = P.frame(dc - 8, 2.0), q = P.frame(dc - 9, ROAD_HALF + 1.4);
      D.box(3.4, 0.05, 0.5, 0xf4f4f4, sl.x, sl.y + 0.1, sl.z, sl.yaw);          // linea di stop sulla corsia di chi pedala
      if (st.rg) this._signReal(D, jn.kind, q);                                   // Realistico: palo tondo, STOP rosso, precedenza a triangolo
      else D.box(0.12, 5.0, 0.12, 0x555555, q.x, q.y, q.z);                     // palo
      if (jn.kind === 'light') D.box(0.7, 1.7, 0.5, 0x1b1b22, q.x, q.y + 3.4, q.z, q.yaw);
      else if (st.rg) { /* il cartello l'ha fatto _signReal */ }
      else if (jn.kind === 'stop') { D.box(1.3, 1.3, 0.08, 0xd6232c, q.x, q.y + 3.7, q.z, q.yaw); D.box(1.0, 0.26, 0.1, 0xffffff, q.x, q.y + 4.2, q.z, q.yaw); }
      else { D.box(1.5, 0.45, 0.08, 0xd6232c, q.x, q.y + 4.55, q.z, q.yaw); D.box(1.0, 0.4, 0.08, 0xd6232c, q.x, q.y + 4.15, q.z, q.yaw); D.box(0.5, 0.35, 0.08, 0xd6232c, q.x, q.y + 3.8, q.z, q.yaw); }
      for (const off of [-6.2, 6.2]) for (let i = -3; i <= 3; i++) { const q = P.frame(dc + off, i * 1.0); D.box(0.55, 0.05, 1.4, 0xf4f4f4, q.x, q.y + 0.1, q.z, q.yaw); }
    }
    for (const ft of G.features) {                    // rotonde e immissioni
      const j0 = Math.ceil((d0 - ft.zc) / G.TRACK), dcf = ft.zc + j0 * G.TRACK; if (dcf < d0 || dcf >= d1 || this.envOf(dcf) === 'mountains') continue;
      this._buildFeature(D, R, ft, dcf, G.hiddenAt(dcf));
    }
    // ostacoli
    for (const h of chunkHazards(c, G.hazards, G.TRACK)) { if (!V.hazards) break; if (G.hiddenAt(h.d)) continue; const f = P.frame(h.d, h.lane * ROAD_HALF); M.addHazard(D, h, { x: f.x, y: f.y + 0.05, z: f.z, yaw: f.yaw }); if (h.type === 'works') { const q = P.frame(h.d - 40, ROAD_HALF + 2); D.box(0.1, 2.2, 0.1, 0x666666, q.x, q.y, q.z); D.box(1.1, 0.8, 0.1, 0xffd24a, q.x, q.y + 2.2, q.z, q.yaw); } }
    // scenario
    const roads = this._sideRoads(d0 - 10, d1 + 10), dOpt = { envOf: d => this.envOf(d), path: P, amp: st.amp, quant: st.quant, lim: st.lim, W, roads };
    let items;
    if (st.rg) {           // Realistico: la cascina è lunga (±6,6 m); in pianura lo scenario comincia dopo il fosso; più un giro di filari e cascine lontane
      const R2 = { ...DECOR_R, house: 7.0 }; items = chunkDecor(c, { ...dOpt, R: R2, inner: e => e === 'country' ? 8.2 : DECOR_IN });
      items.push(...chunkDecor(c, { ...dOpt, R: R2, lim: 100, density: 13, salt: 3, inner: () => 44, pick: FAR_PICK }));      // entro 110 m: più in là, nelle curve strette, il terreno si ripiega su se stesso
    } else items = chunkDecor(c, dOpt);
    const town = townDecor(c, { ...dOpt, townOf: d => G.townOf(d), roadsAt: (a, b) => this._sideRoads(a, b) }); items.push(...town);
    this._townGround(R, d0, d1, roads, town);
    if (st.sprite) {
      for (const it of items) { const s = this._decorSprite(it); if (s) grp.add(s); }
    } else for (const it of items) { const fn = (st.rg && M.DECOR_REAL[it.type]) || M.DECOR[it.type]; if (fn) fn(D, it.x, it.y, it.z, it.yaw, it.k, Math.sign(it.lat), it.env); }
    if (st.mountains) {                                    // montagne lontane, che sfumano nella nebbia (in PS1 sagome senza nebbia: vedi STYLES.ps1.mtn)
      const MM = new M.Merger(), mc = st.mtn || st.mtnCol || [0x6f9a8a, 0x8a93b0, 0xf4f8ff];
      for (let j = 0; j < 2; j++) { const seed = c * 53 + j; if (hsh(seed) < 0.55) { const side = hsh(seed + 1) < 0.5 ? -1 : 1, lat = side * (230 + hsh(seed + 2) * 140), d = d0 + hsh(seed + 3) * CH, f = P.frame(d, lat), hgt = 70 + hsh(seed + 4) * 110, w = 110 + hsh(seed + 5) * 90, hi = this.envOf(d) === 'mountains';
        MM.pyramid(w, hgt, w * 0.8, hi ? mc[1] : mc[0], f.x, f.y - 4, f.z, hsh(seed) * 3); if (hi || st.mtnSnow) MM.pyramid(w * 0.34, hgt * 0.3, w * 0.27, mc[2], f.x, f.y - 4 + hgt * 0.7, f.z, hsh(seed) * 3); } }      // neve girata come la montagna (prima girata a 0 sporgeva dai fianchi)
      grp.add(MM.mesh(this.matM || this.matV));
    }
    if (st.skirt) { const S2 = new M.Merger(); for (const side of [-1, 1]) { const rr = [], cc = []; for (let d = d0; d <= d1 + 0.01; d += 6) { const f = P.frame(d, side * W), y = f.y + terrainH(d, side * W, st.amp, st.quant); rr.push([[f.x, y, f.z], [f.x, y - 7, f.z]]); cc.push([new THREE.Color(0x73a047), new THREE.Color(Math.floor(d / 6) % 2 ? 0x8a5a3a : 0x7a4e32)]); } S2.strip(rr, cc); } grp.add(S2.mesh(this.matV)); }
    if (st.rg) { const E = new M.Merger(); this._extrasReal(E, d0, d1, roads); if (E.p.length) { const em = E.mesh(this.matV); em.receiveShadow = !!this.shadows; grp.add(em); } }
    const signs = G.townSignsAt(d0, d1, (a, b) => this._sideRoads(a, b));      // cartelli d'inizio e fine paese (niente col tema bloccato)
    for (const s of signs) this._townSign(D, grp, s); grp.userData.signs = signs;
    const tm = T.mesh(this.matV), rm = R.mesh(this.matR || this.matV), dm = D.mesh(this.matV);                   // terreno, strada e scenario restano gli ultimi tre (i test li leggono lì)
    if (this.shadows) { tm.receiveShadow = rm.receiveShadow = true; dm.castShadow = true; }
    grp.add(tm, rm, dm); grp.userData.surf = this._surf; grp.userData.studs = D.studs; this._surf = null; this._gen = (this._gen || 0) + 1; this.world.add(grp); return grp;
  }
  /** rotonda (piazza di asfalto, isola con albero, bracci laterali, cartello) o immissione (corsia di accelerazione, riga tratteggiata, strada laterale) */
  _buildFeature(D, R, f, dc, clear = false) {
    const P = this.path, st = this.style, W = st.W, asph = st.rg ? 0x5a5d62 : st.brick ? ROAD_K : 0x555566;
    if (f.type === 'round') {
      // piazza rotonda: un disco a cerchi concentrici posato su strada e terreno (segue la pendenza: prima era un piano piatto alla quota del centro)
      const rings = [0, 1.9, 4, 6, 7.2, 8.5, ROUND.r], n = 28;
      this._ribbon(R, rings.map(r => { const row = []; for (let i = 0; i <= n; i++) { const a = i / n * 2 * Math.PI; row.push([dc + r * Math.sin(a), ROUND.x + r * Math.cos(a)]); } return row; }), asph);
      const r2 = Math.min(ROUND.reach, W); this._drape(R, dc - ROUND.half, dc + ROUND.half, ROUND.arm0, r2, asph, -0.01); this._drape(R, dc - ROUND.half, dc + ROUND.half, -r2, -ROUND.arm0, asph, -0.01);   // bracci laterali, 1 cm sotto la piazza dove si toccano
      // allargamento sul lato contromano (FLARE): dal bordo della strada (2 cm sotto) al bordo che segue i mezzi, 2 cm sotto la piazza dove si toccano
      const fp = FLARE.pts, out = d => FLARE.side * (ROAD_HALF + flareW(d - dc)), inn = FLARE.side * (ROAD_HALF - 0.02);
      this._drape(R, dc + fp[0][0], dc + fp[fp.length - 1][0], FLARE.side < 0 ? out : inn, FLARE.side < 0 ? inn : out, asph, -0.02, fp.map(([u]) => dc + u));
      if (!clear && st.rg) {                                                                                         // Realistico: cordolo tondo, prato, un albero vero e il cartello blu tondo verso chi arriva
        const c0 = P.frame(dc, ROUND.x), y0 = c0.y + this.sideY(dc, ROUND.x);
        D.geo('cyl', 2.05, 0.55, 2.05, 0xd8d6cf, c0.x, y0 - 0.3, c0.z); D.geo('cyl', 1.85, 0.62, 1.85, 0x5c9440, c0.x, y0 - 0.28, c0.z);
        M.realTree(D, c0.x, y0 + 0.3, c0.z, Math.round(dc) + 11, 0.8);
        const b = P.frame(dc - 3.4, ROUND.x), yb = b.y + this.sideY(dc - 3.4, ROUND.x), fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
        D.geo('cyl', 0.05, 2.3, 0.05, 0x80868c, b.x, yb, b.z);
        D.geo('cylx', 0.04, 0.42, 0.42, 0xf2f2f2, b.x - fx * 0.07, yb + 1.95, b.z - fz * 0.07, b.yaw + Math.PI / 2); D.geo('cylx', 0.05, 0.38, 0.38, 0x1f5fb8, b.x - fx * 0.09, yb + 1.95, b.z - fz * 0.09, b.yaw + Math.PI / 2);
        for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5, rx = -Math.cos(b.yaw), rz = Math.sin(b.yaw), u = Math.cos(a) * 0.22, h = Math.sin(a) * 0.22;      // tre frecce bianche in giro (rotatoria)
          D.box(0.16, 0.07, 0.02, 0xffffff, b.x + rx * u - fx * 0.13, yb + 1.95 + h - 0.035, b.z + rz * u - fz * 0.13, b.yaw); }
      } else if (!clear) {                                                                                           // se si parte dentro la rotonda, l'isola con albero e cartello non c'è
        const c0 = P.frame(dc, ROUND.x), y0 = c0.y + this.sideY(dc, ROUND.x);
        for (let k = 0; k < 3; k++) D.box(3.8, 0.55, 1.5, 0xd2d2da, c0.x, y0 - 0.25, c0.z, c0.yaw + k * Math.PI / 3);    // cordolo dell'isola (affonda un po': in pendenza non resta sospeso)
        for (let k = 0; k < 3; k++) D.box(3.3, 0.64, 1.0, 0x4f9a45, c0.x, y0 - 0.25, c0.z, c0.yaw + k * Math.PI / 3);   // erba
        D.box(0.3, 2.2, 0.3, 0x6b4a2b, c0.x, y0 + 0.3, c0.z); D.box(2.4, 1.8, 2.4, 0x2f7a30, c0.x, y0 + 2.0, c0.z); D.box(1.6, 1.3, 1.6, 0x3f8f3a, c0.x, y0 + 3.7, c0.z);
        const b = P.frame(dc - 3.4, ROUND.x), yb = b.y + this.sideY(dc - 3.4, ROUND.x);
        D.box(0.1, 1.6, 0.1, 0x555555, b.x, yb, b.z); D.box(1.7, 0.9, 0.08, 0x1b4fb0, b.x, yb + 1.5, b.z, b.yaw); D.box(1.1, 0.14, 0.1, 0xffffff, b.x, yb + 1.9, b.z, b.yaw);   // cartello blu
      }
    } else {
      const g = mergeGeom(dc), ln = g.lane;
      this._drape(R, ln.d0, ln.d1, ln.l0, ln.l1, asph);                                                              // corsia di accelerazione
      const tp = []; for (let k = 0; k <= 6; k++) { const d = ln.d1 + ln.taper * k / 6, l1 = ln.l1 - (ln.l1 - ln.l0) * k / 6; tp.push([[d, ln.l0], [d, (ln.l0 + l1) / 2], [d, l1]]); }
      this._ribbon(R, tp, asph);                                                                                     // e si stringe fino alla strada: lì l'auto ferma in fondo finisce di immettersi
      for (let d = ln.d0, i = 0; d < ln.d1; d += 6, i++) if (i % 2 === 0) { const q = P.frame(d + 1.5, ln.l0); D.box(0.16, 0.07, 3, 0xf4f4f4, q.x, q.y + this.sideY(d + 1.5, ln.l0) - 0.03, q.z, q.yaw); }   // tratteggio
      // strada laterale lungo la curva che fanno le auto (prima era una lastra piatta alla quota del terreno a 25 m: sospesa o sepolta)
      const raw = mergePath(dc, Math.min(46, W)).filter(p => p[1] <= W - 0.5), pts = [], rows = [];
      for (let i = 0; i < raw.length; i++) { if (i) { const [a, b] = [raw[i - 1], raw[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.2); for (let k = 1; k < n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } pts.push(raw[i]); }   // un punto ogni ~1,2 m: segue bene il terreno
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], td = b[0] - a[0], tl = b[1] - a[1], L = Math.hypot(td, tl) || 1, nd = -tl / L * g.half, nl = td / L * g.half;
        rows.push([-1, -0.5, 0, 0.5, 1].map(k => [pts[i][0] + nd * k, pts[i][1] + nl * k]));
      }
      if (rows.length > 1) this._ribbon(R, rows, asph);
    }
  }
  /** cartello d'inizio o fine paese: palo e retro grigio nel pezzo di mondo (D); la faccia scritta è una mesh a parte con la texture del nome (in cache per nome) */
  _townSign(D, grp, s) {
    const P = this.path, st = this.style, f = P.frame(s.d, SIGN.lat), y = f.y + groundH(s.d, SIGN.lat, st.amp, st.quant, st.W), fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
    if (st.rg) D.geo('cyl', 0.05, SIGN.y + SIGN.h, 0.05, 0x80868c, f.x + fx * 0.06, y, f.z + fz * 0.06); else D.box(0.1, SIGN.y + SIGN.h, 0.1, 0x777777, f.x + fx * 0.06, y, f.z + fz * 0.06);
    D.box(SIGN.w, SIGN.h, 0.04, 0x9aa0a6, f.x, y + SIGN.y, f.z, f.yaw);
    if (typeof document === 'undefined') return;                                 // nei test in Node niente texture: il cartello c'è lo stesso (palo e retro)
    const m = new THREE.Mesh(new THREE.PlaneGeometry(SIGN.w - 0.04, SIGN.h - 0.04), this._signMat(s.kind, s.name));
    m.position.set(f.x - fx * 0.03, y + SIGN.y + SIGN.h / 2, f.z - fz * 0.03); m.rotation.y = f.yaw + Math.PI; m.receiveShadow = !!this.shadows; grp.add(m);
  }
  /** faccia del cartello: bianca col bordo nero e il nome (su due righe se è lungo); a fine paese la barra rossa. Una per nome, tenuta per sempre (sono al più 42) */
  _signMat(kind, name) {
    const key = kind + '|' + name; let m = SIGN_MATS.get(key); if (m) return m;
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const c = cv.getContext('2d'), maxW = 432, font = s => `bold ${s}px "Arial Narrow", Arial, Helvetica, sans-serif`;
    c.fillStyle = '#f5f5f0'; c.fillRect(0, 0, 512, 256); c.strokeStyle = '#161616'; c.lineWidth = 14; c.strokeRect(18, 18, 476, 220);
    c.fillStyle = '#161616'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const fit = (lines, s, min) => { c.font = font(s); while (s > min && Math.max(...lines.map(l => c.measureText(l).width)) > maxW) { s -= 4; c.font = font(s); } return s; };
    const cut = [...name].map((ch, i) => ch === ' ' || ch === '-' ? i : -1).filter(i => i > 0).sort((p, q) => Math.abs(p - name.length / 2) - Math.abs(q - name.length / 2))[0];
    if (fit([name], 112, 72) <= 72 && c.measureText(name).width > maxW && cut != null) {          // non ci sta su una riga: due righe, tagliate allo spazio (o al trattino) più vicino al centro
      const l1 = name[cut] === '-' ? name.slice(0, cut + 1) : name.slice(0, cut), l2 = name.slice(cut + 1), s = fit([l1, l2], 92, 40);
      c.fillText(l1, 256, 128 - s * 0.55); c.fillText(l2, 256, 128 + s * 0.6);
    } else { fit([name], 112, 40); c.fillText(name, 256, 132); }
    if (kind === 'out') { c.strokeStyle = '#c8202a'; c.lineWidth = 22; c.beginPath(); c.moveTo(44, 216); c.lineTo(468, 40); c.stroke(); }
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    m = new THREE.MeshLambertMaterial({ map: tex }); SIGN_MATS.set(key, m); return m;
  }
  /** cartello dell'incrocio nel Realistico, rivolto a chi arriva: palo tondo; STOP rosso col bordo bianco; precedenza = triangolo rovesciato bianco col bordo rosso (il semaforo resta com'è) */
  _signReal(D, kind, q) {
    const fx = Math.sin(q.yaw), fz = Math.cos(q.yaw), rx = -Math.cos(q.yaw), rz = Math.sin(q.yaw), at = (a, h, f) => [q.x + rx * a - fx * f, q.y + h, q.z + rz * a - fz * f], face = q.yaw + Math.PI / 2;
    D.geo('cyl', 0.055, 5.0, 0.055, 0x80868c, q.x, q.y, q.z);
    if (kind === 'light') return;
    if (kind === 'stop') { D.geo('cylx', 0.04, 0.6, 0.6, 0xf2f2f2, ...at(0, 4.1, 0.08), face); D.geo('cylx', 0.05, 0.53, 0.53, 0xc8202a, ...at(0, 4.1, 0.1), face); D.box(0.62, 0.15, 0.02, 0xffffff, ...at(0, 4.03, 0.14), q.yaw); return; }
    const tri = (pts, col, f) => { const [a, b, c] = pts.map(([u, h]) => at(u, h, f)), C = new THREE.Color(col); D.tri(a, b, c, C); D.tri(a, c, b, C); };
    tri([[-0.72, 4.75], [0.72, 4.75], [0, 3.5]], 0xc8202a, 0.06); tri([[-0.5, 4.63], [0.5, 4.63], [0, 3.76]], 0xf4f4f4, 0.08);
  }
  /** PS1: quanto è giorno (0 tramonto … 1 giorno) = parte di paese fra 60 m dietro e 120 m davanti, ogni 15 m: entrando in paese il cielo si schiarisce
   *  in ~180 m, uscendo torna il tramonto. Da fermi non cambia niente. Solo colori e intensità (niente da ricostruire). */
  dayK(dist) { let n = 0, c = 0; for (let d = dist - 60; d <= dist + 120 + 1e-6; d += 15) { n++; if (this.envOf(d) === 'city') c++; } return c / n; }
  _dayBlend(dist) {
    const st = this.style, D = st.day, k = this.dayK(dist); if (k === this._dayK) return; this._dayK = k;
    const C = (a, b, out) => out.set(a).lerp(new THREE.Color(b), k), L = (a, b) => a + (b - a) * k, sk = this.sky.material.uniforms;
    C(st.top, D.top, sk.top.value); C(st.bottom, D.bottom, sk.bottom.value); C(st.bottom, D.bottom, this.scene.background); if (this.scene.fog) C(st.fog[0], D.fog, this.scene.fog.color);
    C(st.hemi[0], D.hemi[0], this.hemi.color); C(st.hemi[1], D.hemi[1], this.hemi.groundColor); this.hemi.intensity = L(st.hemi[2], D.hemi[2]); C(st.sun[0], D.sun[0], this.sun.color); this.sun.intensity = L(st.sun[1], D.sun[1]);
    if (this.matM !== this.matV) this.matM.color.setRGB(L(1, D.mtnK[0]), L(1, D.mtnK[1]), L(1, D.mtnK[2]));
  }
  /** quota (sopra la mezzeria) delle strade laterali e delle auto che ci passano: il terreno come lo disegna la mesh + 10,5 cm */
  sideY(d, lat) { const st = this.style; return groundH(d, lat, st.amp, st.quant, st.W) + SIDE_DY; }
  /** striscia di asfalto posata sul terreno: rows = righe di punti [d, lat]. I triangoli restano anche in this._surf, per mettere le auto sulla strada disegnata */
  _ribbon(M2, rows, col, dy = 0) {
    const P = this.path, c = new THREE.Color(col), pts = rows.map(r => r.map(([d, lat]) => { const f = P.frame(d, lat); return [f.x, f.y + this.sideY(d, lat) + dy, f.z]; }));
    M2.strip(pts, pts.map(r => r.map(() => c)));
    if (this._surf) { const tris = [], ds = rows.flat().map(p => p[0]), w = pts[0].length;
      for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < w - 1; j++) { const a = pts[i][j], b = pts[i][j + 1], c2 = pts[i + 1][j], e = pts[i + 1][j + 1]; tris.push([...a, ...c2, ...b], [...b, ...c2, ...e]); }
      this._surf.push({ d0: Math.min(...ds), d1: Math.max(...ds), tris }); }
  }
  /** striscia rettangolare [d0, d1] × [lo, hi] posata ESATTAMENTE sulla mesh del terreno: una fascia per ogni riga della mesh e, dentro, le colonne dove passa
   *  la diagonale dei triangoli del terreno (così ogni triangolo della striscia sta dentro un triangolo del terreno, anche col terreno a gradini del voxel) */
  //  lo e hi possono essere funzioni di d (bordo dritto fra due tagli; knots = altri tagli, dove il bordo piega): l'allargamento delle rotonde
  _drape(M2, d0, d1, lo, hi, col, dy = 0, knots = []) {
    const s = terrainStep(this.style.quant), L = terrainLats(this.style.W), cuts = [d0], fLo = typeof lo === 'function' ? lo : () => lo, fHi = typeof hi === 'function' ? hi : () => hi;
    for (let d = Math.floor(d0 / s) * s + s; d < d1 - 1e-6; d += s) cuts.push(d); cuts.push(d1);
    for (const q of knots) if (q > d0 + 1e-3 && q < d1 - 1e-3 && !cuts.some(c => Math.abs(c - q) < 1e-3)) cuts.push(q);
    cuts.sort((x, y) => x - y);
    for (let k = 0; k < cuts.length - 1; k++) {
      const a = cuts[k], b = cuts[k + 1], m0 = Math.floor((a + 1e-6) / s) * s, us = [1 - (b - m0) / s, 1 - (a - m0) / s].filter(u => u > 1e-6 && u < 1 - 1e-6);
      const la = fLo(a), lb = fLo(b), ha = fHi(a), hb = fHi(b), l0 = Math.min(la, lb), h0 = Math.max(ha, hb), ls = [l0, h0];
      for (let j = 0; j < L.length - 1; j++) for (const l of [L[j], ...us.map(u => L[j] + u * (L[j + 1] - L[j]))]) if (l > l0 + 0.02 && l < h0 - 0.02) ls.push(l);
      const cols = [...new Set(ls.map(l => Math.round(l * 1e4) / 1e4))].sort((x, y) => x - y);
      this._ribbon(M2, [cols.map(l => [a, clamp(l, la, ha)]), cols.map(l => [b, clamp(l, lb, hb)])], col, dy);
    }
  }
  /** quota della strada laterale disegnata (strisce di incroci, rotonde, immissioni) nel punto (x, z) alla distanza d; null se lì non c'è */
  surfY(d, x, z) {
    let best = null; const c = Math.floor(d / CH);
    for (let k = c - 1; k <= c + 1; k++) { const g = this.chunks.get(k), list = g && g.userData.surf; if (!list) continue;
      for (const r of list) { if (d < r.d0 - 3 || d > r.d1 + 3) continue;
        for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of r.tris) {
          if (x < Math.min(ax, bx, cx) - 1e-6 || x > Math.max(ax, bx, cx) + 1e-6 || z < Math.min(az, bz, cz) - 1e-6 || z > Math.max(az, bz, cz) + 1e-6) continue;
          const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(det) < 1e-9) continue;
          const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det, l3 = 1 - l1 - l2;
          if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue; const y = l1 * ay + l2 * by + l3 * cy; if (best == null || y > best) best = y;
        } } }
    return best;
  }
  /** strade fuori carreggiata (incroci, rotonde, immissioni) nel tratto [a, b): lì non va lo scenario */
  _sideRoads(a, b) { return sideRoads(a, b, { XING: G.XING, TRACK: G.TRACK, features: G.features, on: d => this.envOf(d) !== 'mountains', W: this.style.W }); }
  _decorSprite(it) {
    const sz = SPRITE_SIZE[it.type], t = this.sprites[it.type]; if (!sz || !t) return null;
    const [w, h] = it.type === 'casa' ? [sz[0], casaDims(it.k).h + 2] : sz, s = M.sprite(Array.isArray(t) ? t[it.k % t.length] : t, w, h, it.y); s.position.x = it.x; s.position.z = it.z; return s;
  }
  _ensureChunks() {
    const a = Math.floor((V.dist - 90) / CH), b = Math.floor((V.dist + this.style.view) / CH); let built = 0;
    // nuova zona libera (partenza o ripartenza): i pezzi di mondo già costruiti che la toccano si rifanno senza ostacoli (prima il nuovo, poi si butta il vecchio: la strada non sparisce mai)
    if (V.clearAt != null && this._clrGen !== V.clearGen) { this._clrGen = V.clearGen; for (const [c, old] of this.chunks) if (G.zoneTouches(c * CH + CH / 2, CH / 2)) { this.chunks.set(c, this._buildChunk(c)); this._dispose(old); } }
    for (let c = a; c <= b; c++) if (!this.chunks.has(c) && built < 2) { this.chunks.set(c, this._buildChunk(c)); built++; }
    for (const [c, g] of this.chunks) if (c < a - 1 || c > b + 1) { this._dispose(g); this.chunks.delete(c); }
  }
  /* ---------- attori ---------- */
  /** persone (patch «movimento», scelta di Elia «strisce + persone ferme»): chi attraversa sulle strisce e chi sta fermo sul bordo (fermata, bar, chiacchiere, cane) */
  _personObj(key, sh, dog) {
    this.people = this.people || new Map(); let g = this.people.get(key); if (g) return g;
    g = this.style.sprite ? M.sprite(this.sprites.ped(sh), 0.8, 1.9) : M.pedMesh(new THREE.Color(sh), dog); g.visible = false; this._prep(g); this.actors.add(g); this.people.set(key, g); return g;
  }
  _updatePeople() {
    const T = G.TRACK, dist = V.dist, st = this.style, seen = new Set();
    const put = (key, sh, dog, z, lat, face, walk) => {
      const rel = ((z - dist + T / 2) % T + T) % T - T / 2; if (rel < -30 || rel > st.view * 0.7 || G.hiddenAt(z)) return;
      const d = dist + rel, g = this._personObj(key, sh, dog), f = this.path.frame(d, lat), sy = this.surfY(d, f.x, f.z); seen.add(key); g.visible = true;
      g.position.set(f.x, sy != null ? sy : Math.abs(lat) > ROAD_HALF ? f.y + groundH(d, lat, st.amp, st.quant, st.W) : f.y + 0.05, f.z);
      if (!st.sprite) { g.rotation.y = f.yaw + face; const sw = walk ? Math.sin(V.time * 6 + key.length) : 0; if (g.userData.legs) g.userData.legs.forEach((l, i) => { l.rotation.x = (i ? -1 : 1) * sw * 0.6; }); }
    };
    if (V.traffic) {
      // sulle strisce: guarda dove va (dall'altra parte della strada), le gambe si muovono solo mentre attraversa
      for (const p of G.crossPeds) if (p.st !== 'gone' && G.junctionOn(p.jn)) put('x' + p.k, p.sh, false, p.zc, p.x, p.from * Math.PI / 2, p.st === 'cross');
      for (const q of G.idlers) {
        if (q.kind === 'bar' && this.envOf(dist + ((q.z - dist + T / 2) % T + T) % T - T / 2) !== 'city') continue;      // il bar solo in paese (distanza vera, non quella del giro)
        for (let i = 0; i < q.n; i++) {
          const dz = (i - (q.n - 1) / 2) * (q.kind === 'bar' ? 0.9 : 0.7), face = q.kind === 'bus' ? -q.side * Math.PI / 2 : i % 2 ? Math.PI : 0;     // alla fermata guardano la strada, gli altri si guardano
          put('i' + q.k + '_' + i, q.sh[i], q.kind === 'dog' && i === 0, q.z + dz, q.side * (PED_LAT + 0.35), face, false);
        }
      }
    }
    if (this.people) for (const [k, g] of this.people) if (!seen.has(k)) g.visible = false;
  }
  _moverObj(m) {
    let o = this.movObj.get(m); if (o) return o; const st = this.style, S = this.sprites; let g;
    const hex = n => '#' + (n >>> 0).toString(16).padStart(6, '0'), cs = typeof m.col === 'string' ? m.col : hex(m.col);
    if (m.type === 'car') { const b = m.body || 'berlina'; g = st.sprite ? M.vehSprite(S, b, cs, !!m.front) : M.vehicleMesh(b, new THREE.Color(cs), m.k); }      // ogni mezzo con la sua carrozzeria (mix italiano)
    else if (m.type === 'bike') { const id = G.BIKES[m.k % G.BIKES.length].id, bk = NPC_BIKE[id] || (NPC_BIKE[id] = resolveBike(id)); g = st.sprite ? M.sprite(S.bikeNpc(m.sh, bk.frame), 1.2, 2.4) : M.bikerMesh({ shirt: new THREE.Color(m.sh), jersey2: 0xffffff, shorts: 0x1a1a28, helmet: 0xf4f1ff, skin: 0xf0b890, bike: bk, scale: 1 }); }     // v29: ogni ciclista con la forma vera del suo modello
    else if (m.type === 'tractor') g = st.sprite ? M.sprite(S.tractor, 3.4, 2.4) : M.tractorMesh();
    else g = st.sprite ? M.sprite(S.ped(m.sh), 0.8, 1.9) : M.pedMesh(new THREE.Color(m.sh), m.dog);
    g.visible = false; this._prep(g); this.actors.add(g); o = { g, honk: null }; this.movObj.set(m, o); return o;
  }
  _updateMovers() {
    const T = G.TRACK, dist = V.dist, st = this.style;
    for (const m of G.movers) {
      const o = this.movObj.get(m); if (!V.traffic) { if (o) o.g.visible = false; continue; }
      if (!G.moverOn(m)) { if (o) o.g.visible = false; continue; }             // dic 2026: i mezzi guidano da soli (js/traffic.js); chi non è sulla strada non si disegna
      const zabs = m.s, rel = ((zabs - dist + T / 2) % T + T) % T - T / 2, back = m.dir ? m.dir < 0 : m.vel < 0;
      if (rel < -30 || rel > st.view * 0.8 || G.hiddenAt(zabs)) { if (o) o.g.visible = false; continue; }
      const d = dist + rel, env = this.envOf(d);
      if (m.type === 'tractor' && env !== 'country') { if (o) o.g.visible = false; continue; }
      if (m.type === 'ped' && env === 'mountains' && m.k % 3) { if (o) o.g.visible = false; continue; }
      if (m.type === 'ped' && this.pedHidden(d, pedLat(m))) { if (o) o.g.visible = false; continue; }      // sulla rotonda ci girano le auto: lì il pedone non c'è
      const ob = this._moverObj(m), g = ob.g; g.visible = true;
      const lat = m.type === 'ped' ? pedLat(m) : G.moverLane(m, rel) * ROAD_HALF, f = this.path.frame(d, lat);
      const sy = this.surfY(d, f.x, f.z);              // sopra le strisce di incroci e rotonde (10,5 cm sopra la strada) nessuno affonda
      g.position.set(f.x, m.type === 'ped' ? (sy != null ? sy : f.y + groundH(d, lat, st.amp, st.quant, st.W)) : Math.max(f.y + 0.05, sy != null ? sy : -Infinity), f.z);
      if (!st.sprite && g.userData.wheels) g.userData.wheels.forEach(w => { w.rotation.x = (m.dir ? m.s * m.dir : Math.abs(m.vel) * V.time) / (g.userData.wheelR || 0.43); });     // le ruote girano con la strada fatta: da fermi stanno ferme
      if (!st.sprite && g.userData.leg2) {                 // ciclisti del gioco: pedalano coi loro giri, in piedi in salita, a uovo in discesa
        const u = g.userData; M.pedal(u, m.tuck ? Math.PI / 2 : m.phase, !!m.stand);
        u.lean.rotation.z = m.stand ? Math.sin(m.phase) * 0.1 : 0; M.pose(u, m.tuck ? 'tuck' : m.stand ? 'stand' : 'sit');          // le mani restano sulle leve (v29)
      }
      // la direzione del muso segue lo spostamento di lato (sorpassi, rientri) invece di scivolare dritta
      if (!st.sprite) { g.rotation.y = f.yaw + (back ? Math.PI : 0) - (m.dir || 1) * G.drawYaw(m);      // muso girato: al più yawMax e senza spigoli fuori strada (scene.js drawYaw)
                        const sw = m.phase != null ? Math.sin(m.phase) : m.type === 'bike' || m.type === 'tractor' ? 0 : Math.sin(V.time * 6 + m.k); if (g.userData.legs) g.userData.legs.forEach((l, i) => { l.rotation.x = (i ? -1 : 1) * sw * (m.type === 'ped' ? 0.6 : 0.7); }); }
      else if (m.type === 'ped') g.position.y += Math.abs(Math.sin(V.time * 6 + m.k)) * 0.05;
      if (m.honkUntil > V.time) { if (!ob.honk) { ob.honk = M.bubbleSprite('BEEP!', '#ffd24a'); ob.honk.position.set(0, m.body ? M.VEHICLE_DIM[m.body][2] + 1.2 : 2.9, 0); g.add(ob.honk); } } else if (ob.honk) { this._killBubble(ob.honk); ob.honk = null; }
    }
    this._updatePeople();
    // auto delle rotonde e delle immissioni
    for (const c of G.autos) {
      let o = this.cross.get(c); const T3 = G.TRACK, rel = (((c.z - dist + T3 / 2) % T3) + T3) % T3 - T3 / 2;
      if (!V.traffic || !c.vis || rel < -30 || rel > 200 || G.hiddenAt(c.z) || this.envOf(dist + rel) === 'mountains' || Math.abs(c.m) > st.W - 2) { if (o) o.visible = false; continue; }      // in iso: oltre il bordo del diorama non si vede
      if (!o) { o = st.sprite ? M.sprite(this.sprites.car(c.col, false), 4.4, 2.6) : M.vehicleMesh(G.shortBodyOf(c.k), new THREE.Color(c.col), c.k); if (st.sprite) o.userData = { view: 'rear', tex: { rear: o.material.map } }; else this._prep(o); this.actors.add(o); this.cross.set(c, o); }
      const f = this.path.frame(dist + rel, c.m); o.visible = true; o.position.set(f.x, this._autoY(c, dist + rel, f), f.z);
      if (!st.sprite) o.rotation.y = f.yaw + c.h; else { const ch = Math.cos(c.h); this._carView(o, c.col, ch > 0.55 ? 'rear' : ch < -0.55 ? 'front' : Math.sin(c.h) < 0 ? 'R' : 'L'); }
    }
    // auto che attraversano
    for (const x of G.crossers) {
      let o = this.cross.get(x); const T2 = G.TRACK, rel = (((x.zc - dist + T2 / 2) % T2) + T2) % T2 - T2 / 2;
      if (!V.traffic || rel < -12 || rel > 200 || G.hiddenAt(x.zc) || this.envOf(dist + rel) === 'mountains') { if (o) o.visible = false; continue; }
      const u = G.crosserU(x), lat = u * ROAD_HALF * 1.2;
      if (Math.abs(lat) > st.W - 2) { if (o) o.visible = false; continue; }                       // in iso: oltre il bordo del diorama non si vede
      const cs = typeof x.col === 'string' ? x.col : '#' + (x.col >>> 0).toString(16).padStart(6, '0');
      if (!o) { const v = x.vx > 0 ? 'R' : 'L'; o = st.sprite ? M.sprite(this.sprites.carSide(cs, v === 'R'), 4.8, 2.2) : M.vehicleMesh(G.shortBodyOf(x.k + 9100), new THREE.Color(cs), x.k); if (st.sprite) o.userData = { view: v, tex: { [v]: o.material.map } }; else this._prep(o); this.actors.add(o); this.cross.set(x, o); }
      o.visible = true; const f = this.path.frame(dist + rel, lat); o.position.set(f.x, this._sideCarY(dist + rel, lat, f), f.z);      // sulla strada laterale disegnata, che segue il terreno
      if (!st.sprite) o.rotation.y = f.yaw + (x.vx > 0 ? -Math.PI / 2 : Math.PI / 2); else this._carView(o, cs, x.vx > 0 ? 'R' : 'L');
    }
  }
  /** true se un pedone alla distanza d starebbe vicino a una rotonda: lì le auto che girano tagliano il marciapiede e quelle che vanno dritto
   *  si spostano verso il bordo per passare accanto all'isola (scene.js islandLane, entro 24 m dal centro) */
  /** niente pedoni sulla rotonda e sull'asfalto allargato (scene.js pedHiddenAt, uguale nel Pixel 2D) */
  pedHidden(d, lat = 0) { return G.pedHiddenAt(d, lat); }
  /** quota di un'auto sulla strada laterale o sulla piazza della rotonda: la strada disegnata sotto di lei; se lì non c'è ancora, il terreno + 10,5 cm */
  _sideCarY(d, lat, f) { const s = this.surfY(d, f.x, f.z); return s != null ? s : f.y + this.sideY(d, lat); }
  /** quota di un'auto di rotonda o immissione: sulla strada laterale/piazza, oppure sull'asfalto della strada (mai sotto una striscia che ci passa sopra) */
  _autoY(c, d, f) { const base = f.y + autoY(c, d, (dd, l) => this.sideY(dd, l)), s = this.surfY(d, f.x, f.z); return s == null ? base : c.kind === 'ring' || Math.abs(c.m) > ROAD_HALF ? s : Math.max(base, s); }
  /** HD-2D: lo sprite giusto per come l'auto si presenta alla camera (da dietro, di fronte, di lato verso destra o sinistra) */
  _carView(o, col, view) {
    const u = o.userData; if (u.view === view) return; u.tex = u.tex || {};
    const t = u.tex[view] || (u.tex[view] = view === 'rear' ? this.sprites.car(col, false) : view === 'front' ? this.sprites.car(col, true) : this.sprites.carSide(col, view === 'R'));
    o.material.map = t; const side = view === 'R' || view === 'L'; o.scale.set(side ? 4.8 : 4.4, side ? 2.2 : 2.6, 1); u.view = view;
  }
  _updateBirds(dt, p) {
    if (!this.birds.length) for (let i = 0; i < 14; i++) { const b = new THREE.Group(); const m1 = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.3), new THREE.MeshBasicMaterial({ color: 0x20202a, side: THREE.DoubleSide })), m2 = m1.clone(); m1.position.x = -0.5; m2.position.x = 0.5; b.add(m1, m2); b.userData = { m1, m2 }; this.actors.add(b); this.birds.push({ g: b, a: hsh(i) * 6.28, r: 25 + hsh(i + 1) * 40, h: 18 + hsh(i + 2) * 22, sp: 0.15 + hsh(i + 3) * 0.2 }); }
    for (const b of this.birds) { b.a += b.sp * dt; b.g.visible = this.key !== 'iso'; b.g.position.set(p.x + Math.cos(b.a) * b.r, p.y + b.h + Math.sin(V.time + b.a) * 1.5, p.z + Math.sin(b.a) * b.r + 20); b.g.rotation.y = -b.a; const f = Math.sin(V.time * 9 + b.a * 5) * 0.6; b.g.userData.m1.rotation.z = f; b.g.userData.m2.rotation.z = -f; }
  }
  _riderSig() { const K = V.kit; return [this.key, K.jersey, K.jersey2, K.pattern, K.shorts, K.helmet, K.skin, K.emblem, K.emblemColor, K.text, K.img ? K.img.length : 0, V.bikeSig || V.bike].join('|'); }
  _buildRider() {
    if (this.rider) { this.actors.remove(this.rider.g); }
    const st = this.style, K = V.kit, bk = G.curBike();
    if (st.sprite) {
      const cv = G.riderCanvas(); this.riderTex = new THREE.CanvasTexture(cv); this.riderTex.magFilter = THREE.NearestFilter; this.riderTex.minFilter = THREE.NearestFilter;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.riderTex, transparent: true, alphaTest: 0.3, fog: false })); s.center.set(0.5, 0); s.scale.set(2.8, 3.6, 1); this.rider = { g: s, sprite: true };
    } else {
      const bc = document.createElement('canvas'); bc.width = 12; bc.height = 19; G.drawKitBack(bc, K); const t = new THREE.CanvasTexture(bc); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
      const g = M.bikerMesh({ shirt: new THREE.Color(K.jersey), jersey2: new THREE.Color(K.jersey2), shorts: new THREE.Color(K.shorts), helmet: new THREE.Color(K.helmet), skin: new THREE.Color(K.skin), bike: bk, scale: 1.3, backTex: t });
      this.rider = { g: this._prep(g), sprite: false };
    }
    this.actors.add(this.rider.g); this.sig = this._riderSig(); this.bubble = null; this.bubbleText = ''; if (this.fp) { this.persp.remove(this.fp); this.fp = null; }
  }
  _fpRig() {
    if (this.fp) return; const g = new THREE.Group(), K = V.kit, bk = G.curBike();
    const sh = bk.shape || {}, stem = sh.cockpit === 'int' ? bk.frame : '#16161a', tape = bk.tape || '#16161a';                          // v29: i colori della tua bici (nastro, attacco, telaio)
    M.part(0.3, 0.05, 0.05, stem, 0, -0.34, -0.7, g, true); M.part(0.21, 0.052, 0.052, tape, -0.255, -0.34, -0.7, g, true); M.part(0.21, 0.052, 0.052, tape, 0.255, -0.34, -0.7, g, true);   // manubrio col nastro (Mattoncini: colori esatti della tua bici e della divisa)
    M.part(0.1, 0.1, 0.24, 0x15151c, -0.3, -0.4, -0.74, g); M.part(0.1, 0.1, 0.24, 0x15151c, 0.3, -0.4, -0.74, g);   // comandi
    M.part(0.07, 0.2, 0.07, stem, 0, -0.55, -0.55, g, true); M.part(0.14, 0.04, 0.3, bk.frame, 0, -0.36, -0.4, g, true);      // attacco e telaio
    M.part(0.15, 0.6, 0.15, K.jersey, -0.32, -0.85, -0.5, g, true).rotation.x = -1.15; M.part(0.15, 0.6, 0.15, K.jersey, 0.32, -0.85, -0.5, g, true).rotation.x = -1.15;
    // ciclocomputer sul manubrio: schermo disegnato su una texture, aggiornato solo quando cambiano i valori
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 96; const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
    const body = M.part(0.2, 0.155, 0.03, 0x15151c, 0, -0.2, -0.62, g); body.rotation.x = -0.5;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.135), new THREE.MeshBasicMaterial({ map: tex, fog: false })); scr.position.set(0, 0, 0.0165); body.add(scr);   // lo schermo è figlio della scatola: stessa inclinazione, niente sovrapposizioni
    this.fpCc = { cv, tex, scr, body, sig: '', on: bk.computer !== false };          // senza ciclocomputer (scelto nella scheda Bici) lo schermo non c'è
    if (this.matR !== this.matV) g.traverse(o => { if (o.isMesh && o.material.vertexColors) o.material = this.matR; });      // Mattoncini: plastica opaca anche qui (la lucida, ferma davanti all'occhio, col sole alle spalle diventava tutta bianca)
    this.persp.add(g); this.fp = g;
  }
  /** obiettivo della camera prospettica (gradi): cambia solo quando serve */
  _fov(v) { if (this.fov0 == null) this.fov0 = this.persp.fov; v = tallFov(v ?? this.fov0, this.persp.aspect); if (this.persp.fov !== v) { this.persp.fov = v; this.persp.updateProjectionMatrix(); } }      // v: angolo voluto sullo schermo largo (uguale a prima); in verticale si allarga
  _drawCc() {
    const c = this.fpCc, v = c && c.on ? V.ccView : null; if (!c) return; c.body.visible = !!v; if (!v) return;
    const sig = v.cells.map(x => x.value).join('|') + '#' + v.page + '/' + v.pages; if (sig === c.sig) return; c.sig = sig;
    const g = c.cv.getContext('2d'), W = 128, H = 96, rows = Math.ceil(v.cells.length / 2), ch = Math.floor((H - 10) / rows);
    g.fillStyle = '#0b0a1c'; g.fillRect(0, 0, W, H); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    v.cells.forEach((x, i) => {
      const cx = (i % 2) * 64, cy = Math.floor(i / 2) * ch + 2; g.fillStyle = '#17143a'; g.fillRect(cx + 2, cy + 1, 60, ch - 2);
      g.fillStyle = '#9a93c9'; g.font = '6px "Press Start 2P", monospace'; g.fillText(String(x.label).slice(0, 9), cx + 5, cy + 9);
      g.fillStyle = '#f4f1ff'; g.font = (rows > 2 ? 11 : 14) + 'px "Press Start 2P", monospace'; g.fillText(String(x.value).slice(0, 6), cx + 5, cy + ch - 5);
    });
    for (let i = 0; i < v.pages; i++) { g.fillStyle = i === v.page ? '#ffd24a' : '#3a3470'; g.fillRect(W / 2 - v.pages * 6 + i * 12 + 1, H - 6, 10, 3); }
    c.tex.needsUpdate = true;
  }
  _animateRider(dt, p) {
    const R = this.rider, g = R.g, lat = V.lat * 0.7 * ROAD_HALF, f = this.path.frame(V.dist, lat), sy = this.surfY(V.dist, f.x, f.z);
    // salto vero in metri (20 cm, V.hop); niente più rimbalzo a ogni pedalata (patch «movimento»)
    g.position.set(f.x, Math.max(f.y + 0.06, sy != null ? sy + 0.01 : -Infinity) + (V.hop || 0), f.z);     // sugli incroci e sulle rotonde non affonda nella striscia
    // piega vera in curva: tan(angolo) = v²·curvatura / g, dalla strada 3D davanti e dietro (curva a sinistra = imbardata che cresce = piega a sinistra); più un filo quando si cambia riga
    const ya = this.path.frame(V.dist + 4, lat).yaw, yb = this.path.frame(V.dist - 4, lat).yaw, k = Math.atan2(Math.sin(ya - yb), Math.cos(ya - yb)) / 8, v = V.speed || 0;
    const leanT = clamp(-Math.atan(v * v * k / 9.81) + (V.latV || 0) * 0.7 * ROAD_HALF * 0.12, -0.6, 0.6);
    this.leanRad = (this.leanRad || 0) + (leanT - (this.leanRad || 0)) * Math.min(1, dt * 4); V.leanRad = this.leanRad;
    const vis = V.cam !== 'first' && !(V.inv > 0 && ((V.time * 10) | 0) % 2);          // nel gioco lampeggia dopo un urto
    if (R.sprite) { if ((this.tick & 3) === 0) { const cv = G.riderCanvas(); if (cv) { this.riderTex.image = cv; this.riderTex.needsUpdate = true; } } g.visible = vis; return; }
    g.rotation.y = f.yaw; const u = g.userData;
    const fd = !!V.footDown, stand = V.running && !fd && !!V.stand, tuck = V.running && !fd && !!V.tuck, air = (V.hop || 0) > 0.02, ph = air ? Math.PI / 2 : V.phase, gn = V.gesture ? V.gesture.name : '', gt = V.gesture ? V.gesture.t : 0;
    // in piedi la bici dondola sotto al corpo a ogni pedalata (in volata di più); seduti resta ferma
    this.footK = (this.footK || 0) + ((fd ? 1 : 0) - (this.footK || 0)) * Math.min(1, dt * 3);      // v30: fermo per la foratura, la bici si piega a destra e il piede va a terra
    u.lean.rotation.z = this.leanRad + (stand ? Math.sin(ph) * (V.sprint ? 0.16 : 0.1) : 0) + this.footK * 0.2;
    M.pedal(u, ph, stand); if (this.footK > 0.5) M.footDown(u, u.lean.rotation.z);
    // v30 gomma a terra: la ruota gira dentro al suo gruppo e il gruppo si schiaccia (in basso resta schiacciata anche mentre gira);
    // il mozzo resta nella forcella: è la bici che si abbassa da quel lato (beccheggio del gruppo «lean», l'altra ruota resta a terra)
    const kf = Math.min(1, dt * 4); this.flF = (this.flF || 0) + ((V.flat === 'front' ? 1 : 0) - (this.flF || 0)) * kf; this.flR = (this.flR || 0) + ((V.flat === 'rear' ? 1 : 0) - (this.flR || 0)) * kf;
    u.wheels.forEach((w, i) => {
      const m = w.children[0], p = i ? this.flR : this.flF;
      w.rotation.x = 0; if (m) m.rotation.x = V.dist / (u.wheelR || 0.43);
      w.scale.set(1 + 0.3 * p, 1 - 0.14 * p, 1 + 0.04 * p);
    });
    if (u.wheels.length === 2) {
      const [wf, wr] = u.wheels, wb = wf.position.z - wr.position.z, dF = 0.14 * this.flF * wf.position.y, dR = 0.14 * this.flR * wr.position.y, th = (dF - dR) / wb;
      u.lean.rotation.x = th; u.lean.position.y = -dR + wr.position.z * th;
    }
    M.pose(u, tuck ? 'tuck' : stand ? (V.sprint ? 'sprint' : 'stand') : 'sit'); u.torso.rotation.z = stand ? -Math.sin(ph) * 0.08 : 0;      // mani sulle leve (a uovo sulla parte bassa)
    u.head.rotation.set(0, 0, 0); u.bottle.visible = false; if (u.dtBottle) u.dtBottle.visible = gn !== 'drink';
    if (gn && gn !== 'shake') { M.straight(u.armR); if (gn === 'cheer' || gn === 'stretch') M.straight(u.armL); }      // nei gesti il braccio si distende
    if (gn === 'wave' || gn === 'thumbs') { u.armR.rotation.set(-3.0, 0, Math.sin(gt * 14) * 0.4 * (gn === 'wave' ? 1 : 0)); }
    else if (gn === 'cheer' || gn === 'stretch') { u.armR.rotation.set(-3.0, 0, Math.sin(gt * 12) * 0.3); u.armL.rotation.set(-3.0, 0, -Math.sin(gt * 12) * 0.3); }
    else if (gn === 'drink') M.drink(u);                                                // mano alla bocca con la borraccia (segue il busto in ogni posa)
    else if (gn === 'shake') u.head.rotation.y = Math.sin(gt * 18) * 0.5;
    else if (gn === 'bell') u.armR.rotation.set(-1.2, 0, 0);
    g.visible = vis;
  }
  _bubble(p) {
    const text = V.gesture && V.gesture.say && V.gesture.t > 0.2 && V.gesture.t < V.gesture.dur - 0.2 ? V.gesture.say : V.hitT > 0 ? 'AHI!' : '';
    if (text !== this.bubbleText) { if (this.bubble) { this._killBubble(this.bubble); this.bubble = null; } this.bubbleText = text; if (text && V.cam !== 'first') { this.bubble = M.bubbleSprite(text); this.bubble.position.set(0, this.rider.sprite ? 4.4 : 3.6, 0); this.rider.g.add(this.bubble); } }
  }
  /* ---------- un fotogramma ---------- */
  draw() {
    if (!this.ok) return; const dt = clamp(V.time - (this._lt ?? V.time), 0, 0.2); this._lt = V.time; this.tick++; if (this.style.hi) this._autoScale(performance.now());
    G.trafficTick(); this._syncWorld(); V.env = this.envOf(V.dist);
    this._ensureChunks();
    if (!this.rider || this.sig !== this._riderSig() && (this.tick % 10 === 0)) this._buildRider();
    const st = this.style, P = this.path, dist = V.dist, f = P.frame(dist, 0), lat = V.lat * 0.7 * ROAD_HALF;
    this._updateMovers(); this._updateLights(); this._animateRider(dt, f); this._bubble(f); this._updateBirds(dt, f); if (st.brick) this._studs();
    // camera
    const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw); let cam = this.persp; const shake = V.shake > 0 ? V.shake * 0.5 : 0;
    const rp = P.frame(dist, lat);
    if (V.cam === 'first') {
      this._fpRig(); this.fp.visible = true; this._drawCc(); const eye = P.frame(dist + 0.3, lat), la = P.frame(dist + 22, lat * 0.5);
      // «come in sella» (scelta di Elia): occhi a 1,5 m (più su in piedi), il salto vero, la testa che piega con la bici in curva; seduti niente sobbalzi
      const stand = V.running && !!V.stand; this._fov();
      this.persp.position.set(eye.x, eye.y + (stand ? 1.62 : 1.5) + (V.hop || 0), eye.z); this.persp.lookAt(la.x, la.y + 1.1, la.z); this.persp.rotateZ(-(this.leanRad || 0) * 0.7);
      this.fp.rotation.z = stand ? Math.sin(V.phase) * 0.05 : 0; this.fp.position.y = 0; this.sky.visible = true; this.sun.target.position.copy(this.persp.position);
    } else {
      if (this.fp) this.fp.visible = false;
      if (st.ortho) {
        cam = this.ortho; const dd = 60, c = Math.cos(f.yaw), s = Math.sin(f.yaw), ox = -0.7 * dd, oz = -0.7 * dd; const tx = rp.x + (ox * c + oz * s), tz = rp.z + (-ox * s + oz * c), ty = rp.y + dd * 0.85;
        if (!this.camInit) { this.camPos.set(tx, ty, tz); this.camInit = true; } else this.camPos.lerp(new THREE.Vector3(tx, ty, tz), Math.min(1, dt * 4));
        this.ortho.position.copy(this.camPos); this.ortho.lookAt(rp.x, rp.y + 1, rp.z); this.sky.visible = false; this.sun.target.position.set(rp.x, rp.y, rp.z);
      } else if (st.sprite) {
        this._fov();
        const cp = P.frame(dist - 9, lat * 0.7), la = P.frame(dist + 16, lat * 0.5), target = new THREE.Vector3(cp.x, cp.y + 4.0, cp.z);
        if (!this.camInit) { this.camPos.copy(target); this.camInit = true; } else this.camPos.lerp(target, Math.min(1, dt * 7));
        this.persp.position.copy(this.camPos); this.persp.lookAt(la.x, la.y + 1.4, la.z); this.sky.visible = true; this.sun.target.position.copy(this.camPos);
      } else {
        // «moto TV» (scelta di Elia): la moto delle riprese 7 m dietro e un po' a sinistra, bassa, con l'obiettivo un po' lungo; ti segue con un filo di ritardo e ondeggia piano
        this._fov(48);
        const sway = Math.sin(V.time * 0.23) * 0.7, mx = clamp(lat - 2.3 + sway, -ROAD_HALF + 0.6, ROAD_HALF - 0.6), cp = P.frame(dist - 7, mx), la = P.frame(dist + 3, lat);
        const target = new THREE.Vector3(cp.x, cp.y + 1.9 + Math.sin(V.time * 0.31) * 0.15, cp.z);
        if (!this.camInit) { this.camPos.copy(target); this.camInit = true; } else this.camPos.lerp(target, Math.min(1, dt * 3));
        this.persp.position.copy(this.camPos); this.persp.lookAt(la.x, la.y + 1.0, la.z); this.sky.visible = true; this.sun.target.position.copy(this.camPos);
      }
    }
    if (shake) cam.position.add(new THREE.Vector3((Math.random() - .5) * shake, (Math.random() - .5) * shake, 0));
    this.sky.position.copy(cam.position); this.sun.position.set(cam.position.x - 60, cam.position.y + 90, cam.position.z + 40); if (this.alps && this.alps.visible) this._alpsFrame(cam, dt); if (st.hi) this._hiFrame(cam, dt);
    if (st.day) this._dayBlend(dist);
    this.qMat.uniforms.flash.value = V.hitT > 0 ? Math.min(1, V.hitT * 2) : 0; this.qMat.uniforms.tint.value = V.reduced ? 1 : 0; this.qMat.uniforms.time.value = (V.time * 30) % 100;
    this.renderer.setRenderTarget(this.rt); this.renderer.render(this.scene, cam);
    this.renderer.setRenderTarget(null); this.qMat.uniforms.tDiffuse.value = this.rt.texture; this.renderer.render(this.qScene, this.qCam);
    void fx; void fz;
  }
}
