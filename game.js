/* Spiellogik: Menü, Rennen, Gegner, Boxenstopp, Anzeige, Ton.
   Gemeinsam genutzte Namen (G, T, O, cam, ...) sind offen, damit rennleitung.js, gegner.js, reifen.js und effekte.js sie verwenden können. */
const $ = id => document.getElementById(id), cvs = $('cv');
if (!window.THREE) { $('lp').textContent = 'Die 3D-Bibliothek wurde nicht geladen. Prüfe die Verbindung und lade die Seite neu.'; throw new Error('THREE fehlt'); }
const TOUCH = matchMedia('(pointer:coarse)').matches;
// Bühnengröße: am Handy im Hochformat wird die ganze Bühne gedreht
let SW = innerWidth, SH = innerHeight, turned = false;
function stage() {
  const w = innerWidth, h = innerHeight, st = $('stage'), b = document.body.classList; turned = TOUCH && h > w; SW = turned ? h : w; SH = turned ? w : h;
  st.style.width = SW + 'px'; st.style.height = SH + 'px'; st.style.transform = turned ? `translateX(${w}px) rotate(90deg)` : '';
  b.toggle('turn', turned); b.toggle('flat', SH < 480); b.toggle('low', SH < 370); b.toggle('slim', SW < 780); { const w = $('wx'), t = TOUCH && SH < 480 && SW >= 740 ? $('btn2') : $('hud'); if (w.parentNode !== t) t.prepend(w); } /* Handy quer: Wetter oben neben der Rückblende */ st.style.setProperty('--ph', Math.round(clamp(SH * .33, 84, 118)) + 'px'); b.toggle('port', SW < SH && SW <= 760); b.toggle('touch', TOUCH);
}
stage();
// Vollbild: am iPhone lässt Apple das nur für Videos zu, dort meldet der Knopf das
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
async function goFull() { const e = document.documentElement, f = e.requestFullscreen || e.webkitRequestFullscreen; if (!f || document.fullscreenEnabled === false && !document.webkitFullscreenEnabled) return false; try { await f.call(e, { navigationUI: 'hide' }); } catch { return false; } try { await screen.orientation.lock('landscape'); } catch { } return true; }
async function goLandscape() { if (TOUCH && !fsEl() && store.get('fs', 1)) await goFull(); }
async function toggleFull() { if (fsEl()) { store.set('fs', 0); try { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch { } return; } if (await goFull()) store.set('fs', 1); else { if (G.on) msg('Vollbild sperrt dieses Gerät', 2600); $('fsn').hidden = false; } }
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('sgp.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('sgp.' + k, JSON.stringify(v)); } catch { } } };
const fmt = t => t == null || !isFinite(t) ? '–' : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`;

/* ---------- Teams und Reifen (alles erfunden) ---------- */
const TEAMS = [['Falkner', '#c9252d', '#f4f1e8', '#f4c430'], ['Taurun', '#f28c13', '#22262b', '#f4f1e8'], ['Nordkamm', '#e9ecec', '#1a7f8c', '#e8553a'], ['Gletsch', '#1c62b8', '#cfe9ff', '#f4c430'], ['Zirbe', '#1f6b45', '#e8c34a', '#f4f1e8'], ['Violan', '#5b2a86', '#f07bb0', '#f4c430'], ['Kaltwasser', '#8fd3e8', '#1b2f45', '#f4f1e8'], ['Schieferberg', '#4b5158', '#e8552d', '#f4f1e8'], ['Rosenau', '#ec7fae', '#f6f1ea', '#7a2f6b'], ['Sonnfeld', '#f2cf2e', '#1d2024', '#d8412f'], ['Nachtwerk', '#1a2140', '#c7ccd4', '#f28c13']];
const NAMES = [['L. Harrach', 'HAR'], ['M. Dolezal', 'DOL'], ['S. Okafor', 'OKA'], ['T. Brandl', 'BRA'], ['I. Lindqvist', 'LIN'], ['R. Moretti', 'MOR'], ['J. Kovač', 'KOV'], ['A. Duval', 'DUV'], ['P. Steiner', 'STE'], ['N. Tanaka', 'TAN'], ['C. Whitlock', 'WHI'], ['E. Rantanen', 'RAN'], ['F. Oliveira', 'OLI'], ['G. Pichler', 'PIC'], ['H. van Dorn', 'VDO'], ['B. Marchetti', 'MAR'], ['Y. Demir', 'DEM'], ['D. Novák', 'NOV'], ['K. Eriksen', 'ERI'], ['V. Costa', 'COS'], ['O. Reuter', 'REU']];
// Eigene Bezeichnungen: je Team [Teamname, Fahrer 1, Fahrer 2]; leer = Vorgabe. Team 1 ist das eigene, Fahrer 1 bist du
const NMDEF = TEAMS.map((t, k) => [t[0], k ? NAMES[2 * k - 1][0] : 'Du', k ? NAMES[2 * k][0] : NAMES[0][0]]), CODE = Object.fromEntries(NAMES), esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let nmOwn = store.get('names', null); if (!Array.isArray(nmOwn)) nmOwn = []; nmOwn = NMDEF.map((d, k) => d.map((_, e) => String(nmOwn[k]?.[e] ?? '').slice(0, 24)));
// Eigene Farben je Team: [Grundfarbe, Akzent 1, Akzent 2]
const COLDEF = TEAMS.map(t => t.slice(1, 4)), HEX = /^#[0-9a-f]{6}$/i; let colOwn = store.get('cols', null); if (!Array.isArray(colOwn)) colOwn = [];
function setCols() { TEAMS.forEach((t, k) => { for (let e = 0; e < 3; e++) t[e + 1] = HEX.test(colOwn[k]?.[e]) ? colOwn[k][e] : COLDEF[k][e]; }); } setCols();
const swatch = t => `linear-gradient(180deg,${t[1]} 0 56%,${t[2]} 56% 80%,${t[3]} 80%)`;
const nmOf = (k, e) => (e ? nmOwn[k][e].replace(/\s*#?\d{1,2}\s*$/, '') : nmOwn[k][e]).trim() || NMDEF[k][e];
// Startnummern: aus dem Namensfeld ("Name 12"), sonst die Vorgabe; doppelte Vorgaben rücken weiter
const NRDEF = [[28, 57], [36, 71], [15, 49], [52, 9], [66, 34], [17, 83], [45, 61], [38, 92], [24, 79], [53, 19], [68, 39]];
function nrs() { const own = (k, e) => { const m = /(\d{1,2})\s*$/.exec(nmOwn[k][e]); return m && +m[1] ? +m[1] : 0; }, used = new Set(), r = NRDEF.map(() => [0, 0, 0]); for (const p of [0, 1]) for (let k = 0; k < r.length; k++) for (const e of [1, 2]) { let n = own(k, e); if (!p !== !!n) continue; if (p) { n = NRDEF[k][e - 1]; while (used.has(n)) n = n % 99 + 1; } used.add(n); r[k][e] = n; } return r; }
// Drei Buchstaben für die Rangliste aus dem Nachnamen, doppelte Kürzel bekommen eine Ziffer
function codes() { const used = new Set(), r = NMDEF.map(() => ['', '', '']); for (let k = 0; k < TEAMS.length; k++) for (const e of [1, 2]) { const n = nmOf(k, e), l = [...(n.split(/\s+/).pop().replace(/[^\p{L}\p{N}]/gu, '') || n)].slice(0, 3).join('').toUpperCase(); let c = CODE[n] || l, z = 2; while (used.has(c)) c = [...l].slice(0, 2).join('') + z++; used.add(c); r[k][e] = c; } return r; }
const TY = { S: { n: 'Soft', g: 1.03, w: .105 }, M: { n: 'Medium', g: 1.005, w: .07 }, H: { n: 'Hart', g: .982, w: .047 }, I: { n: 'Inter', g: 1, w: .06 }, W: { n: 'Wet', g: 1, w: .06 } };
/* Haftung nach Verschleiß: von Anfang an gleichmäßiger Verlust, ab 70 % Verschleiß die Klippe. 25 % → 96,5 %, 50 % → 93 %, 75 % → 89 %, 100 % → 78 % */
const wearGrip = w => 1 - .14 * w - .89 * Math.max(0, w - .7) ** 2;
const tyreGrip = (c, w) => tempGrip(c) * TY[c.ty].g * wetGrip(c.ty, w) * wearGrip(c.wear);
const lw = c => G.w.wet * (1 - DRYK * G.w.dry * (1 - smooth(1.3, 3.2, Math.abs(c.lat - T.val(T.line, c.s))))); // Wasser unter dem Auto: neben der Ideallinie bleibt es länger nass
const dyn = () => O.mode === 'race' && O.laps > 5;
const PTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], PACE = [.77, .87, .945, 1];

/* ---------- Einstellungen ---------- */
const CALM = matchMedia('(prefers-reduced-motion:reduce)').matches ? .25 : 1;
const O = Object.assign({ track: 0, mode: 'race', laps: 5, ai: 1, grid: 1, ty: 'M', wx: 'sun', as: 0, ab: 0, tc: 0, ln: 0, ag: 0, gfx: 0, snd: 1, dm: 1, pm: 1, cam: 3, ls: 90, cars: 22, fps: 1, sc: 1 }, store.get('opt', {}), { mb: 0, as: 0, ab: 0, ln: 0, ag: 0 }); // keine Fahrhilfen
if (!TRACKS[O.track]) O.track = 0; if (!store.get('quali', 0)) { O.grid = 3; store.set('opt', O); store.set('quali', 1); } // einmalig: Startplatz über das Qualifying, danach gilt die eigene Wahl
O.tc = 1; O.pm = 1; O.gfx = 0; if (O.snd && O.snd !== 6) O.snd = 8; O.ls = 90; O.cam = 3; // nur noch Außen und Cockpit, Einfahrt fährt der Spieler, ab der Limitlinie das Auto
const SEG = { sc: [[0, 'Aus'], [1, 'Ein']], fps: [[0, 'Aus'], [1, 'Ein']], cars: [[12, '12'], [22, '22']], mode: [['race', 'Rennen'], ['time', 'Zeitfahren']], laps: [[3, '3'], [5, '5'], [10, '10'], [20, '20']], ai: [[0, 'Leicht'], [1, 'Mittel'], [2, 'Schwer'], [3, 'Profi']], grid: [[3, 'Quali'], [0, 'Vorne'], [1, 'Mitte'], [2, 'Hinten']], ty: [['S', 'Soft'], ['M', 'Medium'], ['H', 'Hart'], ['I', 'Inter'], ['W', 'Wet']], wx: [['sun', 'Sonnig'], ['cloud', 'Bewölkt'], ['light', 'Leichter Regen'], ['heavy', 'Starker Regen']], snd: [[0, 'Aus'], [6, 'V6 Turbo'], [8, 'V8']], dm: [[0, 'Aus'], [1, 'Wenig'], [2, 'Streng']] };

/* ---------- Szene ---------- */
const rd = new THREE.WebGLRenderer({ canvas: cvs, antialias: true, powerPreference: 'high-performance' });
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping( vec3 color ) { // Farbabstimmung wie bei einer TV-Übertragung: mehr Kontrast, kühle Schatten, warme Lichter, ruhigere Grüntöne
  vec3 c = sqrt( ACESFilmicToneMapping( color ) ); float l = dot( c, vec3( .3, .59, .11 ) );
  float gn = clamp( ( c.g - max( c.r, c.b ) ) * 4., 0., 1. ); c = mix( c, mix( vec3( l ), c, .8 ) * vec3( 1.03, .97, 1. ), gn ); // Wiese und Wald
  c = mix( vec3( l ), c, 1.1 ); c = mix( c, c * c * ( 3. - 2. * c ), .3 ); // Sättigung und Kontrast
  c += vec3( -.006, .001, .009 ) * ( 1. - smoothstep( 0., .5, l ) ) * smoothstep( 0., .12, l ) + vec3( .024, .009, -.022 ) * smoothstep( .45, .95, l );
  c = clamp( c, 0., 1. ); return c * c;
}`);
rd.toneMapping = THREE.CustomToneMapping; rd.shadowMap.type = THREE.PCFShadowMap; // weicher Filter siehe engine.js
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .25, 7000), sun = new THREE.DirectionalLight('#ffe9c6', 3), hemi = new THREE.HemisphereLight('#c4dcf8', '#77764f', 1.5);
scene.add(sun, sun.target, hemi); cam.layers.enable(2); /* Ebene 2: Spiegelbilder auf nasser Straße */ Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 10, far: 260 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .04; sun.shadow.radius = .24;
let shOff = false; const sL = SUN.clone(), sR = new THREE.Vector3(0, 1, 0).cross(sL).normalize(), sU = new THREE.Vector3().crossVectors(sL, sR);
// Schattenfeld liegt vor dem Auto und rastet auf Bildpunkten ein, damit Kanten nicht flimmern
function sunAt(x, y, z, h = 0, a = 0) { const q = 68 / sun.shadow.mapSize.x, t = sun.target.position.set(x + Math.cos(h) * a, y, z + Math.sin(h) * a); for (const e of [sR, sU]) { const d = t.dot(e); t.addScaledVector(e, Math.round(d / q) * q - d); } sun.position.copy(t).addScaledVector(sL, 138); }
let T, world, sky, builtKey = '', ratio = 1;
const rain = (() => { const n = 1100, p = new Float32Array(n * 6), g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { const x = (Math.random() - .5) * 34, y = (Math.random() - .5) * 22, z = (Math.random() - .5) * 34, l = .35 + Math.random() * .75; p.set([x, y, z, x, y + l, z], i * 6); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#d5e0e7', transparent: true, opacity: .38, fog: false, depthWrite: false })); m.frustumCulled = false; m.visible = false; m.renderOrder = 10; scene.add(m); return m; })(), yAxR = new THREE.Vector3(0, 1, 0), zAxR = new THREE.Vector3(0, 0, 1), qR = new THREE.Quaternion();
const glowT = tex(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [a, v] of [[0, 1], [.12, .85], [.3, .28], [1, 0]]) g.addColorStop(a, `rgba(255,255,255,${v})`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
// Vier Gischtwolken, unten breit und zum Boden hin auslaufend, damit keine harte Kante an der Straße entsteht
const sprayTs = [12, 27, 41, 58].map(sd => tex(128, 128, x => { const r = rng(sd); for (let i = 0; i < 90; i++) { const h = r() ** 1.5, X = 64 + (r() - .5) * mix(92, 50, h), Y = 104 - h * 84, s = 8 + r() * 17, g = x.createRadialGradient(X, Y, 0, X, Y, s); g.addColorStop(0, `rgba(240,244,246,${mix(.27, .1, h)})`); g.addColorStop(1, 'rgba(240,244,246,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } x.globalCompositeOperation = 'destination-in'; const m = x.createLinearGradient(0, 0, 0, 128); for (const [a, v] of [[0, 0], [.12, .8], [.7, 1], [.97, 0], [1, 0]]) m.addColorStop(a, `rgba(0,0,0,${v})`); x.fillStyle = m; x.fillRect(0, 0, 128, 128); }));
function drop(o) { o.traverse(m => { m.geometry?.dispose?.(); for (const a of [].concat(m.material || [])) a.dispose?.(); }); scene.remove(o); }
let envs = [], envI = -1;
function build() {
  const key = [O.track, O.gfx].join(); if (key === builtKey) return; builtKey = key;
  if (world) { drop(world); drop(sky); }
  T = new Track(TRACKS[O.track]); world = buildWorld(T, 0, !O.gfx);
  const mkSky = () => { const s = buildSky(0), g = buildSky(1).children[0]; g.material.transparent = true; g.scale.setScalar(.99); s.add(g); s.userData.grey = g; return s; }; sky = mkSky(); scene.add(world, sky);
  // Spiegelungen für drei Stufen der Bewölkung
  if (!envs.length) { const pm = new THREE.PMREMGenerator(rd); for (const g of [0, .5, 1]) { const es = new THREE.Scene(), s = mkSky(); s.userData.grey.material.opacity = g; es.add(s.children[0], s.userData.grey); const gr = new THREE.Mesh(new THREE.CircleGeometry(5000, 20), new THREE.MeshBasicMaterial({ color: g > .7 ? '#4a5248' : '#56703c', side: THREE.DoubleSide })); gr.rotation.x = -Math.PI / 2; gr.position.y = -60; es.add(gr); const rdg = new THREE.Mesh(new THREE.CircleGeometry(150, 24), new THREE.MeshBasicMaterial({ color: g > .7 ? '#3c3f41' : '#55534f', side: THREE.DoubleSide })), hl = new THREE.Mesh(new THREE.CylinderGeometry(3000, 3000, 420, 40, 1, true), new THREE.MeshBasicMaterial({ color: g > .7 ? '#3d4a40' : '#3d6232', side: THREE.DoubleSide })); rdg.rotation.x = -Math.PI / 2; rdg.position.y = -59; hl.position.y = 130; es.add(rdg, hl); /* Asphalt und Hügel, damit Lack und Metall die Umgebung spiegeln */ envs.push(pm.fromScene(es, 0, 1, 6000).texture); } pm.dispose(); }
  scene.fog = new THREE.Fog('#c7dfee', 500, 5200); { const n = O.gfx ? 2048 : 1024; if (sun.shadow.mapSize.x !== n) { sun.shadow.mapSize.set(n, n); sun.shadow.map?.dispose(); sun.shadow.map = null; } } rd.shadowMap.enabled = sun.castShadow = O.gfx || !shOff; crews.forEach(c => c.free()); envI = -1;
  T.prof = T.profile(1); T.path = null; resize();
}
// Himmel, Licht, Nebel, Nässe und Regen an das aktuelle Wetter anpassen
const cF = [new THREE.Color('#bcd3e4'), new THREE.Color('#a9b4ba'), new THREE.Color('#87939a')], cS = [new THREE.Color('#ffffff'), new THREE.Color('#7e898f')], cW = [new THREE.Color('#ffffff'), new THREE.Color('#8f9499')], cP = [new THREE.Color('#c9cdd0'), new THREE.Color('#80868b')];
let haze = 0; const cHz = new THREE.Color('#aab3b8');
function applyWx(w) {
  const g = clamp(w.cloud * .72 + w.rain * .35 - .06, 0, 1), m = T.mats, n = smooth(.02, .5, w.wet); sky.userData.grey.material.opacity = g; for (const s of sky.children) if (s.isSprite) { if (s.userData.sun) { s.material.opacity = Math.max(0, 1 - g * 1.5); s.visible = g < .66; continue; } s.material.color.copy(cS[0]).lerp(cS[1], g * .6); s.material.opacity = .9 * (1 - smooth(.35, .95, g) * .75); }
  scene.fog.color.copy(cF[0]).lerp(cF[1], Math.min(1, g * 1.2)).lerp(cF[2], w.rain * .5); scene.fog.near = mix(mix(180, 160, g), 40, w.rain); scene.fog.far = mix(mix(3900, 3200, g), 1150, w.rain);
  sun.intensity = mix(4.1, .45, g); hemi.intensity = mix(.85, 1.3, g); rd.toneMappingExposure = mix(.98, 1.2, g); /* bei Wolken und Regen heller belichten, damit das Bild gleich hell bleibt */ const e = Math.round(g * 2); if (e !== envI) { envI = e; scene.environment = envs[e]; } ck.light(g, envs[e]);
  m.as.normalScale.setScalar(mix(.75, .22, n)); m.pit.normalScale.setScalar(mix(.6, .2, n)); uWet.value = w.wet; m.kerb.roughness = mix(.55, .16, n); m.as.metalness = .14 * n; m.as.color.copy(cW[0]).lerp(cW[1], n);  m.pit.color.copy(cP[0]).lerp(cP[1], n); m.dryMesh.visible = false; uDry.value = w.dry;
  rain.visible = w.rain > .03; rain.material.opacity = .14 + .3 * w.rain; rain.geometry.setDrawRange(0, 2 * Math.round(1100 * clamp(w.rain * 1.05, .1, 1)));
  uRain.value = w.rain; uTime.value = performance.now() * .001 % 1000; if (T.refl.visible = w.wet > .12 && eco < 2) for (const m of T.refl.children) { const b = m.userData.bs ||= (m.geometry.boundingSphere || m.geometry.computeBoundingSphere(), m.geometry.boundingSphere.clone().applyMatrix4(m.matrixWorld)); m.visible = b.center.distanceTo(cam.position) - b.radius < 240; } // weiter weg sind Spiegelbilder unsichtbar
  if (G.me) uRoadY.value = G.me.o.position.y - .03;
  { const k = w.rain; sky.userData.grey.material.color.setRGB(mix(1, .74, k), mix(1, .77, k), mix(1, .8, k)); scene.fog.color.multiplyScalar(mix(1, .86, k)); }
  // Im Sprühnebel der Vorderleute sinkt die Sicht
  { const p = G.me; let h = 0; if (p && G.on && w.wet > .1) for (const c of G.cars) if (c !== p && !c.pit && !c.gone) { const dx = c.x - p.x, dz = c.z - p.z, f = dx * Math.cos(p.h) + dz * Math.sin(p.h), l = Math.abs(dz * Math.cos(p.h) - dx * Math.sin(p.h)); if (f > 3 && f < 75 && l < 7) h = Math.max(h, (1 - f / 75) * (1 - l / 9) * clamp(c.v / 65, 0, 1) * smooth(.1, .85, w.wet)); } haze += (h - haze) * .06; if (haze > .01) { scene.fog.near = mix(scene.fog.near, 4, haze); scene.fog.far = mix(scene.fog.far, 130, Math.sqrt(haze)); scene.fog.color.lerp(cHz, haze * .6); } }
}
function resize() { stage(); ratio = Math.min(devicePixelRatio || 1, O.gfx ? 2 : 1.35); rd.setPixelRatio(ratio); rd.setSize(SW, SH, false); cam.aspect = SW / SH; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); screen.orientation?.addEventListener?.('change', () => setTimeout(resize, 150));

/* ---------- Eingabe ---------- */
const key = {}, inp = { steer: 0, thr: 0, brk: 0 }, tch = { steer: 0, gas: 0, brk: 0 };
const press = { box: () => boxCall(), boxc: () => boxCall(), rew: () => rewind(), cam: () => { camMode = camMode ? 0 : 3; O.cam = camMode; store.set('opt', O); camUI(); }, pau: () => pause() };
const KM = { KeyB: 'box', KeyR: 'rew', KeyC: 'cam', KeyP: 'pau', KeyF: 'fs', Escape: 'pau' };
addEventListener('keydown', e => { if (!G.on || e.ctrlKey || e.metaKey) return; if (G.paused) { if ((e.code === 'KeyP' || e.code === 'Escape') && !G.done) resume(); return; } if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (!e.repeat && KM[e.code]) press[KM[e.code]](); const dg = /^(?:Digit|Numpad)([1-5])$/.exec(e.code); if (dg && !$('boxp').hidden) boxPick('SMHIW'[dg[1] - 1]); if (/6$/.test(e.code) && !$('boxp').hidden) wingPick(); key[e.code] = 1; });
addEventListener('keyup', e => { key[e.code] = 0; }); addEventListener('blur', () => { for (const k in key) key[k] = 0; });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.on && !G.paused) pause(); });
const fsUI = () => { for (const i of ['b-fs', 'm-fs']) { $(i).classList.toggle('full', !!fsEl()); $(i).setAttribute('aria-label', fsEl() ? 'Vollbild beenden' : 'Vollbild'); } }; for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { fsUI(); setTimeout(resize, 120); });
$('m-fs').onclick = toggleFull; press.fs = toggleFull;
/* iPhone: langes Drücken öffnet sonst Textlupe und Auswahl. Im Rennen werden Berührungen deshalb selbst ausgewertet. */
{ const hud = $('hud'), down = new Map(), at = t => document.elementFromPoint(t.clientX, t.clientY)?.closest?.('button');
  hud.addEventListener('touchstart', e => { e.preventDefault(); for (const t of e.changedTouches) { const b = t.target.closest?.('button'); if (b && b.id !== 'gas' && b.id !== 'brk') down.set(t.identifier, b); } }, { passive: false });
  hud.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  hud.addEventListener('touchend', e => { e.preventDefault(); for (const t of e.changedTouches) { const b = down.get(t.identifier); down.delete(t.identifier); if (b && !b.disabled && at(t) === b) b.click(); } }, { passive: false });
  hud.addEventListener('touchcancel', e => { for (const t of e.changedTouches) down.delete(t.identifier); });
  for (const n of ['selectstart', 'dragstart', 'gesturestart', 'dblclick']) document.addEventListener(n, e => e.preventDefault(), { passive: false }); }
for (const k of ['rew', 'cam', 'pau', 'fs']) $('b-' + k).onclick = e => { press[k](); e.currentTarget.blur(); };
const hold = (el, f) => { const id = new Set(); el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { } id.add(e.pointerId); f(1); el.classList.add('on'); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, e => { id.delete(e.pointerId); if (!id.size) { f(0); el.classList.remove('on'); } }); };
hold($('gas'), v => tch.gas = v); hold($('brk'), v => tch.brk = v);
{ // Lenken: ganze linke Bildschirmhälfte, unsichtbar
  const pad = $('pad'); let id = null, x0 = 0; const px = e => turned ? e.clientY : e.clientX, free = () => { id = null; tch.steer = 0; tch.on = false; };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); if (id !== null) return; id = e.pointerId; try { pad.setPointerCapture(id); } catch { } x0 = px(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const w = O.ls, d = px(e) - x0; if (Math.abs(d) > w) x0 = px(e) - Math.sign(d) * w; tch.steer = clamp(Math.sign(d) * Math.max(0, Math.abs(d) - 1.5) / (w - 1.5), -1, 1); tch.on = true; });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, e => { if (e.pointerId === id) free(); }); }
document.addEventListener('contextmenu', e => { if (G.on) e.preventDefault(); });
let padB = {};
function readInput(dt) {
  let s = (key.ArrowRight || key.KeyD ? 1 : 0) - (key.ArrowLeft || key.KeyA ? 1 : 0), th = key.ArrowUp || key.KeyW ? 1 : 0, br = key.ArrowDown || key.KeyS ? 1 : 0, an = false;
  if (tch.steer) { s = Math.sign(tch.steer) * Math.abs(tch.steer) ** mix(1.2, 1.55, smooth(25, 80, G.me?.v || 0)); an = true; } else if (TOUCH && !s) an = true; th = Math.max(th, tch.gas); br = Math.max(br, tch.brk);
  try { const g = [...navigator.getGamepads()].find(Boolean); if (g) { const a = g.axes[0] || 0; if (Math.abs(a) > .06) { s = Math.sign(a) * ((Math.abs(a) - .06) / .94) ** 1.4; an = true; } const b = i => g.buttons[i]?.value || 0; th = Math.max(th, b(7)); br = Math.max(br, b(6)); for (const [i, n] of [[3, 'cam'], [1, 'rew'], [12, 'boxc'], [9, 'pau']]) { const d = b(i) > .5; if (d && !padB[i]) press[n](); padB[i] = d; } } } catch { }
  if (an) inp.steer += (s - inp.steer) * (1 - Math.exp(-dt / .022)); else { const rate = s === 0 || s * inp.steer < 0 ? 8 : 4; inp.steer += clamp(s - inp.steer, -rate * dt, rate * dt); }
  if (O.ag && !br) th = 1; inp.thr += clamp(th - inp.thr, -8 * dt, 6 * dt); inp.brk += clamp(br - inp.brk, -10 * dt, 8 * dt);
}

/* ---------- Rennen ---------- */
const G = { on: false, paused: false, cars: [], me: null, t: 0, state: '', done: false };
let camMode = O.cam;
const camUI = () => document.body.classList.toggle('ckp', camMode === 3);
function makeCar(i, me) {
  const tk = me ? 0 : (i + 1) >> 1, te = me ? 1 : i === 0 ? 2 : i % 2 ? 1 : 2, name = nmOf(tk, te), code = codes()[tk][te], tm = TEAMS[tk];
  const o = buildCar(tm[1], tm[2], me ? '#ffd21f' : ['#fff', '#ffd21f', '#27a0d8', '#e8443a'][i % 4], false, tm[3], nrs()[tk][te], nmOf(tk, 0), [0, 0, 2, 1, 0, 2, 1, 0, 2, 0, 1][tk % 11]); scene.add(o);
  // Gischtfahne aus drei Wolken, Regenlicht und Spiegelbild des Autos
  const sps = [0, 1, 2].map(k => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprayTs[k], transparent: true, depthWrite: false, opacity: 0 })); s.position.set(-3 - k * 3.3, .55 + k * .5, 0); s.visible = false; o.add(s); return s; });
  const rl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: '#ff2418', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); rl.position.set(-2.56, .4, 0); rl.scale.set(1.1, 1.1, 1); rl.visible = false; o.add(rl);
  const rr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: '#ff2418', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, depthFunc: THREE.GreaterDepth, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc })); rr.position.set(-2.56, -.95, 0); rr.scale.set(.7, 2.3, 1); rr.renderOrder = 6.6; rr.visible = false; rr.layers.set(2); o.add(rr);
  const mr = reflMesh(o.userData.far.geometry, o.userData.far.material); mr.scale.y = -1; mr.position.y = -.02; mr.visible = false; o.add(mr);
  return { o, sps, rl, rr, mr, me, tm: TEAMS.indexOf(tm), name, code, col: tm[1], sw: swatch(tm), team: nmOf(tk, 0), sk: me ? 1 : 1 - i * (O.cars > 12 ? .0023 : .0045) + (Math.random() - .5) * .012, dist: 0, s: 0, lat: 0, v: 0, vy: 0, x: 0, z: 0, h: 0, r: 0, laps: 0, t0: 0, lastLap: null, best: null, pen: 0, warn: 0, wear: 0, ty: 'M', drs: false, dmg: 0, fd: 0, rd: 0, burst: null, pv: 0, tt: null, gone: false, out: null, outT: 0, outL: 0, bad: false, fail: null, spin: null, yaw: 0, dt: null, dsq: null, rst: false, e: null, def: null, stuck2: 0, lapS: -1, lockT: 0, bt: 0, agg: Math.random(), err: Math.random(), pit: null, box: null, stops: 0, off: false, inval: false, fin: null, side: 0, roll: 0, sec: [], secs: [0, 0, 0], ta: 0 };
}
function start() {
  cam.clearViewOffset(); build(); mkCk(); envI = -1; T.boxM.forEach((m, k) => m.material.color.set(TEAMS[k][1])); const ql = goQ; goQ = false; G.q = null; if (ql && G.plan?.used) G.plan = null; setWx(!ql); if (ql) G.wxa = G.w; // Qualifying beim Wetter des Rennstarts, das Rennen übernimmt danach denselben Verlauf
  crews.forEach(c => c.free()); for (const c of G.cars) drop(c.o); if (G.ghost) { drop(G.ghost.o); G.ghost = null; }
  const race = O.mode === 'race' && !ql, n = race ? O.cars : 1, GQ = race && O.grid === 3 && G.gridQ?.length === n ? G.gridQ : null, pos = !race ? 0 : GQ ? GQ.findIndex(e => e.me) : (n > 12 ? [1, 10, 20, 10] : [1, 5, 10, 5])[O.grid]; G.cars = []; let ai = 0;
  for (let g = 0; g < n; g++) { const me = g === pos, q = GQ?.[g], c = makeCar(me ? 0 : q ? (ai++, q.i) : ai++, me); if (q && !me) Object.assign(c, { sk: q.sk, err: q.err, agg: q.agg }); c.dist = race ? -13 - g * 8 : -230; c.lat = race ? (g % 2 ? 2.8 : -2.8) : T.val(T.line, c.dist); c.s = mod(c.dist, T.L); if (me) G.me = c; c.ty = me ? O.ty : G.w.wet > .6 ? 'W' : G.w.wet > .2 ? 'I' : ['M', 'S', 'M', 'H'][g % 4]; if (!me && O.laps < 6 && c.ty === 'H') c.ty = 'S'; setTyre(c.o, c.ty); c.used = c.ty; if (!me && race) c.plan = 1 + Math.round((.1 + .8 * (ai * .618 % 1)) * Math.max(0, O.laps - 2)); const a = T.at(c.s, c.lat); c.x = a.x; c.z = a.z; c.h = a.h; if (!race) c.v = 55; G.cars.push(c); }
  Object.assign(G, { on: true, paused: false, done: false, race, laps: race ? O.laps : 999, t: 0, state: race ? 'lights' : 'go', lt: 0, lit: 0, hold: .6 + Math.random() * 2, snaps: [], snapT: 0, rews: 3, rec: [], recT: 0, trace: [], bestTr: null, bestTt: null, lastTr: null, sessBest: null, wearF: race ? clamp(9 / O.laps, .55, 1.5) : .3, ex: 0, go: 0, endT: 0, red: null, give: null, launch: 0, thrT: 0 });
  flagsReset(); fxReset(); for (const c of G.cars) tempStep(c, 0, 0, 0, G.w.wet); if (ql) qualiSetup(G.me);
  if (!race && !ql) loadGhost(); else { const b = store.get(recKey()); G.ref = b?.tr || null; G.refS = b?.s || null; } inp.steer = inp.thr = inp.brk = 0; camS = null;
  $('menu').hidden = true; $('over').hidden = true; $('hud').hidden = false; $('lamps').hidden = !race; $('pith').hidden = true; $('boxp').hidden = $('pitst').hidden = $('rc').hidden = true; boxUI.k = null; $('b-rew').hidden = !race; $('tower').hidden = !race && !ql; for (const l of $('lamps').children) l.className = ''; for (const l of T.lights) l.material.color.set('#2a0709');
  dr.length = 0; dropGL.fill(dr); haze = 0; camMode = O.cam; camUI(); mapPath(); fpsReset(); grace = 3; good = 0; need = 2; eco = G.race && G.w.wet > .12 && O.cars > 12 ? 1 : 0; ecoW = 8; cpuW = 0; warm(); snd.start(); msg(race ? `${T.d.name}, Startplatz ${pos + 1}` : ql ? `Qualifying: bis zu ${QN} Runden, die beste zählt` : 'Einführungsrunde: Zeit läuft ab der Linie', 2600);
}
const recKey = (id = T.d.id) => `best.${id}.${dyn() ? 'd' : { sun: 'd', cloud: 'd', light: 'l2', heavy: 'w2' }[O.wx]}`; // l2, w2: seit der strengeren Nasshaftung, ältere Regenbestzeiten zählen nicht mehr
/* Wetter für Menü und Rennen festlegen */
const lapSec = () => T.prof.time / PACE[O.ai] ** .5 * 1.03;
function setWx(go) {
  if (dyn()) { if (!G.plan || G.plan.laps !== O.laps || go && G.plan.used) { const re = go && G.plan?.used; G.plan = WX.plan(O.laps, lapSec(), go && G.plan && !re ? (G.plan.start === 'heavy' ? 'nass' : 'trocken') : null, store.get('wxk', [])); if (re) O.ty = G.plan.start === 'heavy' ? 'W' : 'SMH'.includes(O.ty) ? O.ty : 'M'; }
    if (go) { G.plan.used = true; store.set('wxk', [G.plan.k, ...store.get('wxk', [])].slice(0, 3)); } // die letzten drei Verläufe kommen nicht gleich wieder
    G.wxa = WX.simulate(G.plan, O.laps * lapSec() * 1.35 + 240); } else G.wxa = WX.fixed[O.wx];
  G.w = WX.at(G.wxa, 0); G.cls = WX.cls(G.w); G.wetLap = G.w.wet; G.said = null; applyWx(G.w);
}
const wearMul = (ty, w) => ty === 'I' ? (w < .14 ? 2.6 : 1) : ty === 'W' ? (w < .32 ? 2.8 : 1) : w > .2 ? .6 : 1; // Regenreifen überhitzen auf trockener Strecke
// Zeitverlust eines Reifens gegenüber idealem Grip über die nächsten Sekunden
function tyreLoss(ty, wear, sec) { let s = 0, w = wear; const wf = G.wearF || 1; for (let t = 0; t < sec; t += 4) { const x = WX.line(WX.at(G.wxa, G.t + t)); w = Math.min(1, w + 4 * TY[ty].w * wf * wearMul(ty, x) * 1.05 / T.prof.time); s += 4 * (1 / Math.sqrt(TY[ty].g * wetGrip(ty, x) * wearGrip(w)) - 1); } return s; }
function bestTyre(sec) { let b = 'M', l = 1e9; for (const t in TY) { const x = tyreLoss(t, 0, sec); if (x < l) { l = x; b = t; } } return b; }
// Reifenregel wie in der Formel 1: im trockenen Rennen zwei verschiedene Trockenmischungen, sonst Disqualifikation. Wer Inter oder Regenreifen gefahren ist, ist befreit
const DRY = 'SMH', needs2 = c => !!G.race && !/[IW]/.test(c.used || '') && new Set(c.used || '').size < 2, curLap = c => Math.max(1, Math.ceil(c.dist / T.L));
const badBox = (c, t) => needs2(c) && DRY.includes(t) && (c.used || '').includes(t);
function dryAlt(c) { const sec = Math.max(1, G.laps - curLap(c)) * lapSec(); let b = null, l = 1e9; for (const t of DRY) if (!(c.used || '').includes(t)) { const x = tyreLoss(t, 0, sec); if (x < l) { l = x; b = t; } } return b || 'M'; }
const suggest = c => { if (G.q) return qualiTyre(); const b = bestTyre(Math.max(40, Math.min(4, G.laps - c.laps) * lapSec())); return badBox(c, b) ? dryAlt(c) : b; };
function stepWx() {
  if (!Array.isArray(G.wxa)) return; G.w = WX.at(G.wxa, G.t); G.wetLap = Math.max(G.wetLap, G.w.wet); const k = WX.cls(G.w), r = x => x === 'light' || x === 'heavy', o = G.cls;
  if (k !== o) { G.cls = k; if (!r(o) && r(k)) rc('wx', 'Regen setzt ein', 'Die Strecke wird rutschig', 3200); else if (r(o) && !r(k)) rc('wx', 'Der Regen hört auf', 'Die Ideallinie trocknet zuerst', 3600); else if (o === 'light' && k === 'heavy') rc('wx', 'Starker Regen', 'Die Strecke wird sehr nass', 3200); }
  if ((G.fcT = (G.fcT || 0) + 1) % 60) return; const f = WX.forecast(G.wxa, G.t, lapSec()); const m = /^Regen (gleich|in)/.test(f); if (m && !G.said && /in (½|1|1½) Min/.test(f) && !r(k)) { G.said = true; rc('wx', f.replace('Min.', f.includes('in 1 ') || f.includes('in ½') ? 'Minute' : 'Minuten'), 'Plane deinen Boxenstopp', 3200); } if (!m) G.said = false;
}
function loadGhost() { const b = store.get(recKey()); G.sessBest = b?.t ?? null; if (b?.g) { const o = buildCar('#fff', '#fff', '#fff', true); scene.add(o); o.visible = false; G.ghost = { o, d: b.g, tr: b.tr }; } G.ref = b?.tr || null; G.refS = b?.s || null; }
const zone = c => T.d.drs.findIndex(([a, b]) => { const f = c.s / T.L; return a < b ? f > a && f < b : f > a || f < b; });
// DRS öffnet von selbst: in einer Zone und höchstens eine Sekunde hinter dem Vordermann, ab der zweiten Runde. Im Zeitfahren in jeder Zone.
function canDrs(c) { if (G.race && G.fl.sc || noPass(c) || c.out || c.spin || G.w.wet > .15 || G.state !== 'go' || c.pit || zone(c) < 0) return false; if (!G.race) return true; if (c.dist < T.L * .9) return false; if (c.drs) return true; const a = ahead(c, 100); return !!a && !a.pit && T.rel(a.s - c.s) / Math.max(20, c.v) <= 1; }
function ahead(c, r) { let b = null, d = r; for (const o of G.cars) if (o !== c && !o.gone && !o.out) { const q = T.rel(o.s - c.s); if (q > 2 && q < d) { d = q; b = o; } } return b; }
function slip(c) { const a = ahead(c, 45); if (!a || a.pit) return 1; const q = T.rel(a.s - c.s); return 1 - .28 * (1 - q / 45) * Math.max(0, 1 - Math.abs(a.lat - c.lat) / 2.4); }
const grade = c => T.val(T.slope, c.s);

const AB = [.3, .08]; // Bremshilfe: bei wenig Haftung weiter vorausschauen und etwas mehr Reserve lassen
function stepPlayer(c, dt) {
  const v = Math.max(c.v, .1), i = Math.floor(c.s / T.ds) % T.N, al = Math.abs(c.lat), wl = lw(c);
  const bu = c.burst != null; let g = tyreGrip(c, wl) * (1 - .14 * c.dmg) * (bu ? .62 : 1), sf = 'road'; const edge = T.hw + 1.1;
  if (al > edge) sf = T.outside(c.s, c.lat); else if (al > T.hw - .5 && (c.lat > 0 ? T.kR : T.kL)[i]) sf = 'kerb';
  const pit = c.pit; if (pit) sf = pit.l > -4 && pit.l < 5.6 ? 'road' : 'grass';
  c.sf = sf; if (sf === 'grass') g *= .56; if (sf === 'runoff') g *= .96; if (sf === 'gravel') g *= .5; if (sf === 'kerb') g *= .95;
  let st = inp.steer, th = inp.thr, br = inp.brk;
  // Lenkhilfe: Zielpunkt auf der Ideallinie
  const LM = PH.lat(v, g), rm = Math.min(LM * .995 / v, v / 6.5); // Lenkung bleibt immer knapp unter der Haftgrenze: kein Ausbrechen bei Vollgas
  const lead = pitLead(c); if (O.as) { const ld = 7 + v * .42, tl = T.val(T.line, c.s + ld), p = lead != null ? pitAim(c, lead + ld) : T.at(c.s + ld, O.as === 2 ? tl : mix(c.lat, tl, .3)), e = wrapA(Math.atan2(p.z - c.z, p.x - c.x) - c.h), a = clamp(2 * v * Math.sin(e) / ld / rm, -1, 1), sd = T.pit.side; if (lead == null && G.race && pitWin(c) != null) { c.want = st * sd > .55 && a * sd < .2 ? (c.want || 0) + dt : 0; if (c.want > .25) { c.pin = true; c.pno = false; } } st = O.as === 2 ? clamp(st * .6 + a * (1 - .45 * Math.abs(st)), -1, 1) : clamp(st + a * .5 * Math.max(0, 1 - Math.abs(st) * 1.8), -1, 1); } // leicht: hält nur mit, solange du kaum lenkst
  c.autoB = 0;
  if (O.ab && v > 12) { const lim = (lead != null && lead > 0 ? T.way(lead + v * .09).vc : T.val(T.prof.limit, c.s + v * (.09 + AB[0] * Math.max(0, .9 - g)))) * Math.sqrt(Math.min(1, g)) * (.965 - AB[1] * Math.max(0, .9 - g)); // hilft in der Boxengasse nur in den Kurven, nicht beim Limit
     if (v > lim) { c.autoB = clamp((v - lim) / 2.2, 0, 1); br = Math.max(br, c.autoB); } }
  const cap = scCap(c); if (cap < v - .3) { br = Math.max(br, clamp((v - cap) / 7, 0, .85)); } // hinter dem Safety-Car hält das Auto Tempo und Abstand selbst
  if (br > .05) th = 0; if (zone(c) < 0) c.drsX = false; else if (br > .3) c.drsX = true; // nach dem Bremsen bleibt der Flügel bis zur nächsten Zone zu
  c.drs = !c.drsX && br <= .05 && th > .2 && (sf === 'road' || sf === 'kerb') && canDrs(c);
  const r = st * rm + (bu ? (c.burst % 2 ? 1 : -1) * .022 * Math.min(1, v / 15) : 0), use = Math.min(1, Math.abs(r * v) / LM), lf = Math.sqrt(Math.max(.1, 1 - use * use * .88));
  let ax;
  if (br > 0.02) { const full = PH.brake(v, g); ax = -Math.min(br * full, full * Math.max(.35, lf)); }
  else { const pw = sf === 'gravel' ? .75 : 1, raw = PH.accel(v, g * (G.launch > 0 ? 1.12 : 1), pw, (c.drs ? .8 : 1) * slip(c)), dr = PH.drag * v * v; ax = th > 0 ? (raw + dr) * th * lf - dr : -dr - 2.2; }
  if (ax > 0 && cap < 900) ax = Math.min(ax, Math.max(0, cap - v) * 3);
  if (pit && pit.d > T.pit.way.in && pit.d < T.pit.way.out) { if (v > 22.5) ax = Math.min(ax, -9); else if (v > 22.1) ax = Math.min(ax, 0); } // Tempobegrenzer
  if (sf === 'gravel') ax -= 4 + v * .16; if (sf === 'grass') ax -= 1 + v * .05;
  if (bu) ax -= Math.min(1, v / 8) * (1 + Math.max(0, v - 24) * .55); ax -= 9.8 * grade(c); if (c.v < 1.5 && br > .1) { ax = 0; c.v = 0; }
  c.r += (r - c.r) * Math.min(1, dt * 26); if (v < 1) c.r = 0;
  const ay = clamp(c.r * v - c.vy * 9, -LM, LM); c.vy += (ay - c.r * v) * dt; c.vy = clamp(c.vy, -14, 14); c.v = clamp(c.v + (ax - Math.abs(c.vy) * .35) * dt, 0, 100);
  c.h = wrapA(c.h + c.r * dt - clamp(c.vy, -6, 6) * .012 * dt); const C = Math.cos(c.h), S = Math.sin(c.h);
  c.x += (C * c.v - S * c.vy) * dt; c.z += (S * c.v + C * c.vy) * dt; c.ax = ax; c.ay = ay; c.st = st; c.br = br; c.th = th; c.slide = Math.abs(c.vy) + (br > .97 && use > .6 ? 1 : 0);
  c.wear = Math.min(1, c.wear + dt * TY[c.ty].w * G.wearF * wearMul(c.ty, wl) * tempWear(c) * (.55 + .75 * use + .3 * br + c.slide * .25) / T.prof.time);
  tempStep(c, dt, use, br, wl); if (br > .92 && v > 48 && !(c.brk > .92) && Math.random() < .03 + (tempGrip(c) < .965 ? .05 : 0) + (c.wear > .65 ? .07 : 0)) c.lockT = .3; /* Rad blockiert nur ausnahmsweise */ c.brk = br; c.lockT = Math.max(0, c.lockT - dt);
  tyreRisk(c, dt); follow(c); if (pitDrive(c, dt)) return;
  // Leitplanke
  const q = T.at(c.s, 0), w = c.lat > 0 ? T.val(T.bR, c.s) : T.val(T.bL, c.s), lim = w - 1;
  if (Math.abs(c.lat) > lim) {
    const sd = Math.sign(c.lat), p = T.at(c.s, sd * lim), rel = wrapA(c.h - q.h), vn = (Math.sin(rel) * c.v + Math.cos(rel) * c.vy) * sd; c.x = p.x; c.z = p.z; c.lat = sd * lim;
    if (vn > 0) { c.v *= Math.max(.25, 1 - vn * .035); c.vy = -sd * Math.min(4, vn * .25); c.h = wrapA(c.h - rel * .35 - sd * .02); if (vn > 3) { shake = Math.min(1, vn * .06); snd.hit(vn); spark(c, .5, 14, 1.2, sd * .9); damage(c, vn, 10, 'Harter Einschlag, Flügel beschädigt'); } }
  }
  // Festgefahren oder verkehrt: zurück auf die Strecke
  c.stuck = c.v < 4 && inp.thr > .3 || Math.abs(wrapA(c.h - q.h)) > 2 ? (c.stuck || 0) + dt : 0; if (c.stuck > 2.2) { const l = T.val(T.line, c.s), p = T.at(c.s, l); Object.assign(c, { x: p.x, z: p.z, h: p.h, lat: l, v: 14, vy: 0, r: 0, stuck: 0, inval: true }); camS = null; msg('Zurück auf der Strecke', 1300); }
  limits(c, q.h);
}
/* Streckenlimits wie in der Formel 1 (FIA-Richtlinien 2026):
   Draußen ist, wer mit keinem Rad mehr Strecke oder weiße Linie berührt, Randsteine zählen nicht zur Strecke.
   Die Rundenzeit wird gelöscht und zählt im Rennen als Strike: 3. = schwarz-weiße Flagge, 4. und jeder weitere = 5 s.
   Gewertet wird nur, wer dadurch Zeit gewinnt. Wer sich verbremst und Zeit verliert, bleibt ohne Strike und die Runde zählt.
   Kein Strike auch beim Ausweichen in Runde 1 und nach Berührungen. Platz gewonnen: zurückgeben oder 10 s. */
const WHEEL = [[1.78, .97], [1.78, -.97], [-1.62, .99], [-1.62, -.99]];
function outside(c, h) { const r = wrapA(c.h - h), C = Math.cos(r), S = Math.sin(r); let lo = 1e9, hi = -1e9; for (const [x, z] of WHEEL) { const l = c.lat + x * S + z * C; lo = Math.min(lo, l); hi = Math.max(hi, l); } return lo > T.hw || hi < -T.hw; }
/* Zeitvergleich: tA = gebrauchte Zeit, tR = Zeit des Idealtempos für dieselbe Strecke, pace = eigenes übliches Verhältnis der beiden.
   Damit lässt sich für jeden Ausflug berechnen, ob er Zeit gebracht oder gekostet hat. */
function paceStep(c, ds, dt) {
  if (G.state !== 'go' || c.dist <= 0) return; const vr = Math.max(12, T.val(T.prof.v, c.s) * Math.sqrt(tyreGrip(c, lw(c)))); c.tA = (c.tA || 0) + dt; c.tR = (c.tR || 0) + ds / vr;
  const H = c.tH ||= []; if (!H.length || c.tA - H.at(-1)[0] >= .1) { H.push([c.tA, c.tR]); if (H.length > 24) H.shift(); }
  if (!c.off && !c.offD && !c.pit && c.v > 15 && !noPass(c)) { const k = Math.min(1, dt / 22); c.eA = mix(c.eA ?? 1.06, 1, k); c.eR = mix(c.eR ?? 1, ds / vr / dt, k); }
}
const paceOf = c => clamp((c.eA ?? 1.06) / Math.max(.2, c.eR ?? 1), .86, 1.35);
const VORT = .1; // ab so vielen Sekunden Gewinn gilt der Ausflug als Vorteil
function limits(c, h) {
  if (G.state !== 'go') return; const out = outside(c, h), lastC = T.d.corners.at(-1)[0];
  if (out && !c.off && c.v > 8 && !c.offD) { // verlassen: vorläufig ungültig, bis feststeht, ob es ein Vorteil war
    const b = (c.tH || [])[Math.max(0, (c.tH?.length || 1) - 16)] || [c.tA || 0, c.tR || 0]; // Vergleich beginnt 1,5 s davor, damit spätes Bremsen mitzählt
    c.offD = { b, end: null, inv: c.inval, nx: c.next, lap: c.laps, hit: G.t - (c.hitT ?? -9) < 2, first: G.race && c.dist < T.L * .12, front: G.race ? G.cars.filter(o => { const q = T.rel(o.s - c.s); return o !== c && !o.pit && !o.gone && !o.out && !o.spin && q > 0 && q < 60; }) : [] };
    if (c.dist > 0) { c.inval = true; const f = c.s / T.L; if (f > lastC - .02 && f < lastC + .06) c.next = true; } // letzte Kurve: auch die nächste Runde
  }
  const D = c.offD; if (D) {
    if (G.t - (c.hitT ?? -9) < .5) D.hit = true; if (out) D.end = null;
    else if (D.end == null) { D.end = c.tA; if (!D.won) { const won = D.front.filter(o => T.rel(o.s - c.s) < -1 && !o.pit && !o.out && !o.spin); if (won.length) { D.won = true; G.give = { l: won, t: G.t + 12 }; } } }
    else if (c.tA - D.end > 1.6 || c.pit) { // Urteil 1,6 s nach der Rückkehr, damit auch Schwung am Kurvenausgang zählt
      c.offD = null; const gain = paceOf(c) * (c.tR - D.b[1]) - (c.tA - D.b[0]), adv = !D.hit && !D.first && !noPass(c) && !c.pit && gain > VORT; c.lastGain = gain;
      if (!adv && !D.won) { // kein Vorteil: Runde zählt weiter, kein Strike
        if (D.lap === c.laps) { c.inval = D.inv; c.next = D.nx; } else { c.inval = false; c.next = false; if (!D.inv) { c.lastBad = false; if (c.lastLap && (c.best == null || c.lastLap < c.best)) c.best = c.lastLap; } }
        if (gain < -.3) rc('', 'Kein Strike', `${(-gain).toFixed(1).replace('.', ',')} s verloren, Runde zählt`, 1800);
      } else { const del = D.nx !== c.next && c.next ? 'Zwei Runden gelöscht' : 'Runde gelöscht', g = `Vorteil ${Math.max(0, gain).toFixed(1).replace('.', ',')} s`;
        if (!G.race) rc('', del, `Neben der Strecke, ${g}`); else if (D.won) { } // Platz gewonnen: zurückgeben, eigene Meldung
        else if (c.strikeLap !== c.laps) { c.strikeLap = c.laps; c.warn++; if (c.warn < 3) rc('', `Strike ${c.warn} von 3`, `${g}. ${del}`); else if (c.warn === 3) { rc('bw', 'Schwarz-weiße Flagge', 'Ab jetzt je 5 s Strafe', 4500); snd.beep(330); } else penalty(c, 5, `Streckenlimits, Verstoß ${c.warn}`); }
      }
    }
  }
  c.off = out;
}
// Unerlaubt gewonnenen Platz zurückgeben
function giveBack() {
  const g = G.give, c = G.me; if (!g) return; g.l = g.l.filter(o => !o.pit && !o.gone && o.fin == null && T.rel(o.s - c.s) < 1);
  if (!g.l.length) { G.give = null; if (!c.pit) rc('', 'Platz zurückgegeben', 'Keine Strafe', 2000); } else if (G.t > g.t) { G.give = null; penalty(c, g.k || 10, g.why || 'Vorteil neben der Strecke'); } else rc('give', `${g.l.length > 2 ? g.l.length + ' Autos' : g.l.map(o => o.code).join(', ')} vorbeilassen`, `noch ${Math.ceil(g.t - G.t)} s, sonst ${g.k === 'DT' ? 'Durchfahrtsstrafe' : g.k === 'SG' ? 'Stop-and-go' : '10 s Strafe'}`, 400);
}
// Meldung der Rennleitung
let rcT = 0; function rc(k, a, b, ms = 2600) { $('msg').className = ''; const e = $('rc'), h = `<i class="${k}"></i><div><b></b><span></span></div>`; if (rc.k !== k) { e.innerHTML = h; rc.k = k; } e.querySelector('b').textContent = a; e.querySelector('span').textContent = b; e.className = 'num ' + k; e.hidden = false; clearTimeout(rcT); rcT = setTimeout(() => e.hidden = true, ms); }
function follow(c) { const l = T.locate(c.x, c.z, c.s), d = T.rel(l.s - c.s); c.s = l.s; c.lat = l.lat; if (c.me) paceStep(c, d, G.dt); advance(c, d); }
function advance(c, d) {
  const a = c.dist; c.dist += d; const L = T.L; if (G.race && d > 0 && c.dist > 0) { const P = c.passT ||= []; for (let i = Math.max(0, Math.floor(a / 50) + 1); i * 50 <= c.dist; i++) P[i] = G.t - G.dt * (c.dist - i * 50) / d; }
  if (c.me && d > 0 && c.dist > 0 && Math.floor(a / L) === Math.floor(c.dist / L)) { const x0 = mod(a, L), x1 = mod(c.dist, L); for (let i = Math.floor(x0 / 40) + 1; i * 40 <= x1; i++) G.trace[i] = G.t - c.t0 - G.dt * (x1 - i * 40) / d; } // Zeit alle 40 m, genau auf den Punkt gerechnet
  if (c.dist > 0) { const p = (c.dist % L) / L, sn = Math.min(2, Math.floor(p * 3)); if (c.me && sn !== c.sn) { if (c.sn != null && c.dist > 5) sector(c, c.sn); c.sn = sn; } }
  const n = Math.floor(c.dist / L); if (n > c.laps || (n === 0 && a < 0 && c.dist >= 0)) {
    if (a < 0) { c.t0 = G.race ? 0 : G.t; if (c.me) { G.rec = []; G.trace = []; c.inval = false; } return; }
    if (c.rst) { c.rst = false; c.laps = n; c.t0 = G.t; if (c.me) { c.inval = false; G.rec = []; G.trace = []; c.tk = Math.floor(c.dist / 40) - 1; } return; }
    c.laps = n; const t = G.t - c.t0; c.t0 = G.t; c.lastLap = t; c.lastBad = c.me && c.inval; if (!(c.me && c.inval) && (c.best == null || t < c.best)) c.best = t;
    if (c.me) lapDone(c, t); if (c.me && G.race && needs2(c) && G.w.wet < .2 && n === G.laps - 2 && !c.box) setTimeout(() => { if (G.on && !G.done) rc('bw', 'Pflichtstopp offen', 'Letzte Chance am Ende dieser Runde', 5000); }, 1800); if (n >= G.laps && c.fin == null) { c.fin = G.t; if (c.me) finish(); }
  }
}
function sector(c, i) { const t = G.t - c.t0, prev = i ? c.sec[i - 1] || 0 : 0; c.sec[i] = t; const st = t - prev, b = (G.refS ||= []), good = b[i] == null || st < b[i]; c.secs[i] = c.inval ? 3 : good ? 1 : 2; if (good && !c.inval) b[i] = st; if (i === 0) c.secs[1] = c.secs[2] = 0; }
/* Delta: Vergleich mit der schnellsten gültigen Runde dieses Rennens, vorher mit der gespeicherten Rekordrunde, sonst mit der letzten Runde */
const fullTr = a => a && a.length > T.L / 40 - 3 && a.filter(v => v != null).length > T.L / 40 - 6;
function deltaNow(p) {
  if (!(p.dist > 0) || p.fin != null) return null; const x = mod(p.dist, T.L) / 40, i = Math.floor(x), r = [G.bestTr, fullTr(G.ref) && G.ref, G.lastTr].find(fullTr); if (!r || x < 1) return null;
  const A = i ? r[i] : 0, B = r[i + 1]; if (A == null) return null; return G.t - p.t0 - (B == null ? A + (x - i) * 40 / Math.max(20, p.v) : mix(A, B, x - i));
}
function lapDone(c, t) {
  if (fullTr(G.trace)) { G.trace[0] = 0; if (c.inval) G.lastTr = G.trace; else if (!G.bestTr || t < G.bestTt) { G.bestTr = G.trace; G.bestTt = t; } else G.lastTr = G.trace; }
  if (G.q) { qualiLap(c, t); G.rec = []; G.trace = []; c.inval = !!c.next; c.next = false; return; }
  const old = store.get(recKey()), ok = !c.inval && (!dyn() || G.wetLap < .06); G.wetLap = G.w.wet; if (ok && (!old || t < old.t)) { store.set(recKey(), { t, g: G.race ? old?.g : G.rec, tr: G.trace.slice(), s: G.refS }); if (!G.race) { if (G.ghost) G.ghost.d = G.rec; else { G.sessBest = t; loadGhost(); } } G.ref = G.trace.slice(); if (old || !G.race) msg(`Neue Bestzeit ${fmt(t)}`, 2600); }
  else if (!G.race) msg(ok ? `Runde ${fmt(t)}` : 'Ungültige Runde', 2000);
  if (G.race && G.laps - c.laps === 1) msg('Letzte Runde', 2000); G.rec = []; G.trace = []; c.inval = !!c.next; c.next = false; c.tk = -1; c.tk = Math.floor(c.dist / 40) - 1;
}

/* ---------- Boxenstopp (Autopilot für alle) ---------- */
const boxS = c => T.pit.way.find(T.pit.box + (c.tm - 5) * PITB);
// Steht der Teamkollege noch am gemeinsamen Platz, wartet das Auto dahinter
const mateIn = c => G.cars.some(o => o !== c && o.tm === c.tm && o.pit && !o.pit.done && o.pit.d > c.pit.d);
// Box-Knopf: Stopp ansagen oder absagen. Die Reifen wählst du in der Gasse, vom Limiter bis zum eigenen Standplatz.
const LOSS = 3.4; // Sekunden je Runde bei 100 % Schaden, mit dem KI-Fahrer gemessen
// Flügeltausch: ab 5 % Schaden vorgesehen, in der Boxengasse abwählbar. Kostet 3 s Standzeit
const WINGMIN = .05, wingPlan = c => c.dmg > WINGMIN && (c.me && !G.demo ? !c.noRep : c.dmg > .15);
function wingPick() { const c = G.me; if (!c || !pickOn(c) || c.dmg <= WINGMIN) return; c.noRep = !c.noRep; boxUI.k = null; boxUI(); }
const pickOn = c => { const P = c.pit; return !!P && !P.srv && c.me && !P.done && (P.st === 'in' || P.st === 'man') && P.d >= T.pit.way.in && P.d < P.b + 4; };
/* Hinweis statt Box-Knopf: warum ein Stopp nötig ist. k = 2 dringend (mit Wegweiser zur Einfahrt), 1 = bloß Erinnerung */
function pitWhy(c) {
  if (!G.race || G.demo || c.pit || c.fin != null || G.laps - curLap(c) < 1) return null; if (c.dt) return { t: 'Strafe antreten', k: 2 }; if (c.burst != null) return { t: 'Reifenplatzer: Box', k: 2 };
  if (needs2(c) && G.w.wet < .2) return curLap(c) >= G.laps - 1 ? { t: 'Letzte Chance: Stopp', k: 2 } : { t: 'Pflichtstopp offen', k: 1 }; return c.wear > .7 ? { t: 'Reifen am Ende', k: 2 } : null;
}
function boxPick(t) { const c = G.me; if (!c || !pickOn(c) || !TY[t]) return; c.box = t; boxUI(); }
function boxCall() { const c = G.me, L = Object.keys(TY); if (c && pickOn(c)) boxPick(L[(L.indexOf(c.box) + 1) % L.length]); }
const ring = t => `<i class="ty" style="border-color:${TYC[t]}">${t}</i>`;
$('boxp').innerHTML = Object.keys(TY).map(t => `<button data-t="${t}" aria-label="${TY[t].n}">${ring(t)}<span>${TY[t].n}</span></button>`).join('') + '<button id="b-wing" hidden></button>';
$('b-wing').onclick = () => { $('b-wing').blur(); wingPick(); };
const lossOf = d => (d * LOSS).toFixed(1).replace('.', ',');
$('boxp').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { b.blur(); boxPick(b.dataset.t); });
const dpc = c => Math.round((c.dmg || 0) * 100);
function boxUI() {
  const p = G.me, b = $('pith'), on = pickOn(p), y = pitWhy(p), k = [p.box, on, on && suggest(p), p.noRep, dpc(p), y?.t].join(); if (boxUI.k === k) return; boxUI.k = k; b.hidden = !y; if (y) { b.className = y.k > 1 ? 'hot' : ''; b.textContent = y.t; }
  $('boxp').hidden = !on; $('btns').classList.toggle('sel', on); if (on) { const s = suggest(p); const wb = $('b-wing'), dm = p.dmg > WINGMIN; wb.hidden = !dm; if (dm) { wb.setAttribute('aria-pressed', !p.noRep); wb.innerHTML = `<small>Flügel ${dpc(p)} %</small><b>${p.noRep ? 'Behalten' : 'Tauschen'}</b><small>${p.noRep ? `+${lossOf(p.dmg)} s je Runde` : '+3 s Standzeit'}</small>`; } $('boxp').querySelectorAll('[data-t]').forEach(e => { e.setAttribute('aria-pressed', e.dataset.t === p.box); e.classList.toggle('tip', e.dataset.t === s); }); }
}
const h0 = (e, h) => { $('msg').className = ''; if (pitUI.h !== h) e.innerHTML = pitUI.h = h; };
// Anzeige während des Stopps
function pitUI() {
  const p = G.me, P = p.pit, e = $('pitst'); e.className = 'num'; e.hidden = !P && !(G.t < (p.pitEnd || 0)); if ((p.box || pitWhy(p)?.k > 1) && !P && G.laps - Math.ceil(Math.max(1, p.dist) / T.L) >= 1) { const r = T.rel(T.pit.way.s[0]) - T.rel(p.s); if (r > -60 && r < 420) { e.hidden = false; h0(e, `${ring(p.ty)}<div><b>${r > 0 ? `Boxeneinfahrt in ${Math.round(r)} m` : 'Jetzt rechts in die Box'}</b><span>Rechts halten, auf 80 bremsen</span></div>`); return; } } if (e.hidden) return; let h;
  if (P && P.srv) { h = `<div><b>${P.srv === 'DT' ? 'Durchfahrtsstrafe' : P.st === 'stop' ? `Stop-and-go ${P.t.toFixed(1).replace('.', ',')} s` : 'Stop-and-go, 10 s'}</b><span>${P.done ? 'Strafe erledigt' : P.d < T.pit.way.in ? `Auf 80 bremsen, Linie in ${Math.round(T.pit.way.in - P.d)} m` : P.srv === 'DT' ? 'Ohne Halt durch die Box' : 'Keine Arbeiten am Auto erlaubt'}</span></div>`; h0(e, h); return; }
  if (!P) h = `${ring(p.ty)}<div><b>Zurück auf der Strecke</b><span>${TY[p.ty].n}, Stopp ${p.lastStop.toFixed(1).replace('.', ',')} s</span></div>`;
  else if (P.st === 'man') {
    const w = T.pit.way, x = P.b - P.d, warn = P.fast ? `${P.fast} km/h an der Linie: 5 s Strafe` : ''; let a, b, hot = 0;
    if (P.d < w.in) { const m = w.in - P.d; hot = p.v ** 2 > 22.2 ** 2 + 2 * 21 * Math.max(0, m - 6); a = hot ? 'Bremsen!' : 'Boxeneinfahrt'; b = `Limit 80 in ${Math.round(m)} m`; }
    else if (!P.done && x > -4) { hot = x < 27 && p.v > 1; a = hot ? 'Rechts anhalten!' : `Deine Box in ${Math.round(x)} m`; b = warn || (!hot && x > 40 ? 'Jetzt Reifen wählen' : hot ? `noch ${Math.max(0, Math.round(x))} m` : 'Limiter aktiv, selbst bremsen'); }
    else if (!P.done) { a = 'Box verpasst'; b = 'Weiterfahren, nächste Runde neuer Versuch'; }
    else { a = `Stopp ${P.full.toFixed(1).replace('.', ',')} s`; b = P.d < w.out ? `Limit 80 noch ${Math.round(w.out - P.d)} m` : 'Limit vorbei, rechts bleiben'; }
    e.className = 'num' + (hot ? ' hot' : ''); h = `${ring(P.done || P.d < w.in ? p.ty : p.box || p.ty)}<div><b>${a}</b><span>${b}</span></div>`;
  } else if (P.st === 'in') { const w = T.pit.way, on = P.d >= w.in, x = Math.max(0, Math.round(P.b - P.d)); h = `${ring(on ? p.box : p.ty)}<div><b>${on ? P.hold ? 'Teamkollege steht noch' : `Deine Box in ${x} m` : 'Boxeneinfahrt'}</b><span>${on ? badBox(p, p.box) ? 'Gleiche Mischung zählt nicht' : 'Jetzt Reifen wählen' : 'Das Auto fährt selbst'}</span></div>`; }
  else if (P.st === 'stop') { const t = P.full - P.t, q = P.pen && t < P.pen; h = `${ring(p.box)}<div><b class="big">${t.toFixed(1).replace('.', ',')} s</b><span>${q ? `Strafe ${P.pen} s, dann ` : ''}${TY[p.box].n}${P.rep ? ', neuer Flügel' : ''}</span></div>`; }
  else h = `${ring(p.ty)}<div><b>Stopp ${P.full.toFixed(1).replace('.', ',')} s</b><span>${TY[p.ty].n} aufgezogen</span></div>`;
  $('msg').className = ''; if (pitUI.h !== h) e.innerHTML = pitUI.h = h;
}
/* Kein Stau in der Boxengasse: Teams stimmen ihre Stopps ab. Ist es voll oder braucht der Spieler den gemeinsamen Platz, kommt ein Gegner eine Runde später.
   Ausnahmen: Schaden, Platzer, falsche Reifen fürs Wetter, letzte Runden. */
const pitFull = c => {
  if (c.me || c.burst != null || c.dmg > .15 || G.laps - Math.ceil(c.dist / T.L) < 3) return false; const wx = /[IW]/.test(c.ty) !== /[IW]/.test(c.box);
  const p = G.me; if (c.tm === p.tm && (p.pit ? !p.pit.done : (p.box || p.pin || needs2(p) || p.wear > .5) && T.rel(c.s - p.s) < 350 && T.rel(c.s - p.s) > -120)) return true; if (G.cars.some(o => o !== c && o.tm === c.tm && o.pit && !o.pit.done)) return true; // nie zwei Autos eines Teams hintereinander: Das wartende würde die Ausfahrt des Nachbarn versperren
  return G.cars.filter(o => o !== c && o.pit && !o.pit.done).length >= (wx ? 11 : 7);
};
function tryPit(c) {
  if (!c.box || c.pit || c.dist <= 0 || c.fin != null || c.me && O.pm && !G.demo) return; const w = T.pit.way, r = T.rel(c.s) - T.rel(w.s[0]); if (r < 0 || r > 22 || G.laps - Math.ceil(c.dist / T.L) < 1) return; if (pitFull(c)) { c.box = null; c.mLap = c.decLap = null; return; }
  const d = r, q = T.way(d); c.pit = { st: 'in', t: 0, d, d0: d, b: boxS(c), ox: c.x - q.x, oz: c.z - q.z, y: q.y, sl: q.sl }; c.drs = false; c.vy = 0; serve(c);
}
/* Selbst gefahrener Stopp */
// Meter ab Beginn der Einfahrt, sobald der Spieler zur Box will oder schon drin ist
const pitWin = c => { const r = T.rel(c.s) - T.rel(T.pit.way.s[0]); return r > -45 && r < 70 ? r : null; };
// Mit Lenkhilfe: Führt zur Box, wenn ein Stopp nötig ist oder der Spieler bewusst gegen die Hilfe zur Box lenkt (c.pin). Gegenlenken bricht ab
function pitLead(c) {
  if (!c.me || !O.pm || !(G.race || G.q)) return null; if (c.pit) return c.pit.d; const r = pitWin(c); if (r == null || G.laps - Math.ceil(Math.max(1, c.dist) / T.L) < 1) { c.pin = c.pno = false; c.want = 0; return null; }
  if (inp.steer * T.pit.side < -.4) { c.pin = false; c.pno = true; } return c.pin || !c.pno && (c.box || pitWhy(c)?.k > 1) ? r : null;
}
const bayAt = (b, d) => 3.1 * smooth(b - 17, b - 4.5, d) * (1 - smooth(b + 2, b + 13, d));
function pitAim(c, d) { const q = T.way(Math.max(0, d)), l = T.pit.side * (c.pit && c.pit.done ? bayAt(c.pit.b, Math.max(d, c.pit.b + 6)) : bayAt(boxS(c), d)); if (d > T.pit.way.len) return T.at(c.s + 12, T.pit.side * 3); q.x -= Math.sin(q.h) * l; q.z += Math.cos(q.h) * l; return q; }
// Durchfahrts- oder Stop-and-go-Strafe: eigener Besuch ohne Reifenwechsel
const serve = c => { if (c.dt && c.pit) { c.pit.srv = c.dt.k; if (c.dt.k === 'DT') c.pit.b = 1e6; } };
function pitDrive(c, dt) {
  const w = T.pit.way, sd = T.pit.side; let P = c.pit;
  if (!P) { // Einfahrt erkannt: rechts neben der Strecke auf dem Asphalt der Boxenstraße
    if (!(G.race || G.q) || c.dist <= 0) return false; const r = T.rel(c.s) - T.rel(w.s[0]); if (r < 8 || r > 125 || c.lat * sd < T.hw + .4) return false;
    // Mit dem halben Auto innen an Kurve 10 vorbei ist noch kein Boxenstopp: Erst wenn alle vier Räder über der Linie sind, außer ein Stopp ist angesagt
    const full = outside(c, T.at(c.s, 0).h); if (!full && !c.box && !(pitWhy(c)?.k > 1)) return false;
    const q = T.wayLocate(c.x, c.z, r), i = Math.round(q.d / w.ds); if (Math.abs(q.l) > 4.2 || w.lat[i] * sd < T.hw + .8) return false;
    const y = T.way(q.d); P = c.pit = { st: 'man', man: 1, t: 0, d: q.d, l: q.l, b: boxS(c), y: y.y, sl: y.sl, ox: 0, oz: 0, d0: -999 }; c.drs = false; c.off = false; c.box ||= suggest(c); serve(c); if (!O.pm) { Object.assign(P, { st: 'in', man: 0, d0: P.d, ox: c.x - y.x, oz: c.z - y.z }); c.vy = 0; return true; }
  }
  const old = P.d, q = T.wayLocate(c.x, c.z, P.d); P.d = q.d; P.l = q.l; const n = T.way(P.d); P.y = n.y; P.sl = n.sl;
  // Vor der Mauer darf man noch zurück auf die Strecke
  P.over ||= outside(c, T.at(c.s, 0).h); // Linie nur dann überfahren, wenn das ganze Auto drüben war
  const j = Math.round(c.s / T.ds) % T.N, wall = T.sep(j) && P.d > 40 && P.d < w.len - 40;
  if (!wall && Math.abs(c.lat) < T.hw - .4 && (P.d < 110 || P.d > w.out && P.l < -4.3)) { if (P.over && P.d > 62 && P.d < w.len - 40) penalty(c, 5, P.d < 110 ? 'Weiße Linie Boxeneinfahrt' : 'Weiße Linie Boxenausfahrt'); c.pit = null; c.box = null; c.off = false; return false; }
  if (wall && P.d < 200 && P.l < -4.6) { c.pit = null; c.box = null; return false; } // an der Mauer links vorbei: auf der Strecke geblieben
  const lo = wall ? -4 : -30, hi = 5.3; if (P.l < lo || P.l > hi) { const l = clamp(P.l, lo, hi), e = Math.sign(P.l), rel = wrapA(c.h - n.h), vn = Math.sin(rel) * c.v * sd * e; c.x -= -Math.sin(n.h) * (P.l - l) * sd; c.z -= Math.cos(n.h) * (P.l - l) * sd; P.l = l; if (vn > 0) { c.v *= Math.max(.3, 1 - vn * .04); c.vy = 0; c.h = wrapA(c.h - rel * .4); if (vn > 3) { snd.hit(vn); shake = Math.min(1, vn * .05); damage(c, vn, 10, 'Harter Einschlag, Flügel beschädigt'); } } }
  if (old < w.in && P.d >= w.in) { c.noRep = false; c.box = suggest(c); boxUI.k = null; boxUI(); }
  // Tempolimit an der Linie, 2 km/h Toleranz
  if (old < w.in && P.d >= w.in) {
    if (c.v > 22.8) { const u = c.v * 3.6 - 80; penalty(c, u < 6 ? 5 : u <= 15 ? 'DT' : 'SG', `${Math.round(c.v * 3.6)} km/h an der Limitlinie`); }
    // Ab hier übernimmt das Auto: Tempo, Anhalten und Ausfahrt
    const y = T.way(P.d); Object.assign(P, { st: 'in', man: 0, d0: P.d, ox: c.x - y.x, oz: c.z - y.z }); c.kr = clamp(c.r / Math.max(8, c.v), -.08, .08); c.krv = 0; c.vy = 0; c.drs = false; boxUI.k = null; boxUI(); return true;
  }
  // Stehende oder langsame Autos in der Gasse
  for (const o of G.cars) if (o !== c && o.pit) { const g = o.pit.d - P.d; if (g > 0 && g < 5.3 && Math.abs((o.pit.l || 0) - P.l) < 1.9) c.v = Math.min(c.v, o.v); }
  // Anhalten am eigenen Standplatz
  if (!P.done && c.v < .6 && Math.abs(P.d - P.b) < 4 && P.l > .7) { const off = Math.abs(P.d - P.b); c.box ||= c.ty; P.st = 'stop'; P.rep = wingPlan(c); P.pen = c.pen; P.t = P.full = 2.05 + Math.random() * .35 + off * .18 + (P.rep ? 3 : 0) + c.pen; P.off = off; c.pen = 0; }
  if (P.d > w.len - 26) { c.pit = null; c.box = null; c.off = false; c.pitEnd = P.done && !P.srv ? G.t + 2.2 : 0; }
  return true;
}
// Punkt und Fahrtrichtung auf dem Weg durch die Boxengasse einschließlich Standplatz
function pitPath(P, d) { const n = T.way(d), k = 1 - smooth(0, 95, d - P.d0), bay = T.pit.side * bayAt(P.b, d); return { x: n.x + P.ox * k - Math.sin(n.h) * bay, z: n.z + P.oz * k + Math.cos(n.h) * bay }; }
function pitHead(P, d) { d = clamp(d, 2, T.pit.way.len - 2); const a = pitPath(P, d - 1.7), b = pitPath(P, d + 1.7); return Math.atan2(b.z - a.z, b.x - a.x); }
// Ruhige Hand: gedämpfte Feder ohne Überschwingen. kr = gelenkte Krümmung, wa = Winkel des Lenkrads
function pitSteer(c, k, dt) { const w = 9; c.kr ??= 0; c.krv ??= 0; c.krv += (w * w * (k - c.kr) - 2 * w * c.krv) * dt; c.kr += c.krv * dt; c.wa = 1.15 * Math.tanh(c.kr * 3.4 * 3.4 / 1.15); }
function stepPit(c, dt) {
  c.tt = mix(c.tt ?? 80, 70, dt / 60); c.e = c.def = null; const P = c.pit, w = T.pit.way, q = T.way(P.d); let tv = q.v;
  if (P.srv === 'DT' && !P.done && P.d > boxS(c) + 14) { P.b = boxS(c); P.done = true; P.st = 'out'; P.full = 0; c.dt = null; c.box = null; if (c.me) msg('Durchfahrtsstrafe erledigt', 1800); }
  if (P.st === 'in') { P.hold = P.b - P.d < 60 && mateIn(c); const d = P.b - P.d - (P.hold ? 7.4 : 0); if (d < 32) tv = Math.min(tv, Math.sqrt(Math.max(0, 2 * 19 * d))); /* spät bremsen: erst beim Einbiegen auf den Platz, die Fahrspur bleibt frei */ if (!P.hold && d < .3) { P.st = 'stop'; P.rep = wingPlan(c); P.pen = c.pen; P.t = P.full = 2.1 + Math.random() * .9 + (P.rep ? 3 : 0) + P.pen; if (P.pen) c.pen = 0; if (P.srv) { P.rep = false; c.pen = P.pen; P.pen = 0; P.t = P.full = 10; } } }
  if (P.st === 'stop') { c.v = 0; c.ax = c.ay = c.r = c.st = 0; pitSteer(c, 0, dt); P.t -= dt; if (P.t <= 0 && P.srv) { P.done = true; P.st = 'out'; c.dt = null; c.box = null; if (c.me) msg('Strafe erledigt', 1500); return; } if (P.t <= 0) { c.ty = c.box; c.box = null; c.used = (c.used || '') + c.ty; c.wear = c.ww = 0; if (P.rep) c.dmg = c.fd = c.rd = 0; c.burst = null; c.core = null; c.tt = TSTART[c.ty] + (G.q ? 10 : 0); c.lapS = curLap(c); c.stops++; c.lastStop = P.full; setTyre(c.o, c.ty); P.st = P.man ? 'man' : 'out'; P.done = true; if (c.me && P.man) msg('Los!', 900); } return; }
  // Nicht auf den Vordermann in der Gasse auffahren
  const me = G.me, inBay = o => (o.pit.l || 0) > 1.75; // schon auf einem Standplatz, nicht mehr in der Fahrspur
  for (const o of G.cars) if (o !== c && o.pit && o.pit.st !== 'stop' && !o.pit.wait) {
    const g = o.pit.d - P.d; if (g <= 0 || g > 14) continue; const same = o.tm === c.tm && P.st === 'in';
    if (!same && inBay(o) && (P.l < 1.75 || P.b - o.pit.b > 1 || P.done) && !(P.done && P.l > .8 && g < 12)) continue; // steht oder rollt auf seinem Platz: vorbeifahren
    if (!same && P.st === 'in' && P.b - P.d < 14 && P.b < o.pit.d - 2) continue; // ich biege vorher ab
    tv = Math.min(tv, Math.max(0, o.v + (g - 6.8) * 1.1));
  }
  // Reißverschluss: Wer losfahren will, wird hineingelassen. Der Spieler hat Vorrang, für ihn wird schon kurz vor Ende des Stopps Platz gemacht
  if (!c.me && P.l < 1.2) for (const o of G.cars) if (o !== c && o.pit && o.pit.b !== P.b && (o.pit.wait && (o.me || o.pit.wt > 1.2) || o.me && o.pit.st === 'stop' && o.pit.t < 1.1)) { const g = o.pit.d - P.d; if (g > 5 && g < 34 && !(P.st === 'in' && P.b < o.pit.d - 3)) tv = Math.min(tv, Math.max(o.me ? 0 : 3, (g - 9) * .9)); }
  // Losfahren, sobald niemand mehr direkt daneben oder knapp dahinter in der Fahrspur ist
  P.wait = P.st === 'out' && P.done && P.d < P.b + 1 && G.cars.some(o => { if (o !== c && o.pit && o.pit.st === 'in' && !o.pit.hold && o.pit.b > P.b && o.pit.b - P.b < 22 && o.pit.d > P.d - 8 && o.pit.b - o.pit.d < 22) return true; /* der Nachbar biegt gerade ein */ if (o !== c && o.pit?.done && o.pit.d > P.d && o.pit.d - P.d < 13 && o.pit.l > .8 && !o.pit.wait) return true; /* der Nachbar fährt gerade los */ if (o === c || !o.pit || o.pit.st === 'stop' || o.pit.wait || o.v < 1.5 || o.pit.b === P.b || inBay(o)) return false; const q = P.d - o.pit.d; return q > -5 && q < 5.5 + o.v * (c.me ? .32 : o.me ? .85 : .6); });
  P.wt = P.wait ? (P.wt || 0) + dt : 0; if (P.wait) tv = 0;
  const a = tv > c.v ? PH.accel(c.v, .9) : -Math.min(42, (c.v - tv) / dt); c.ax = a; c.v = Math.max(P.st === 'in' && P.b - P.d < 6 ? .5 : 0, a > 0 ? Math.min(tv, c.v + a * dt) : c.v + a * dt); { const w0 = T.pit.way.in, o = P.d; P.d += c.v * dt; if (c.me && o < w0 && P.d >= w0) { c.noRep = false; c.box = suggest(c); boxUI.k = null; boxUI(); } } c.br = a < -6 ? 1 : 0;
  const n = T.way(P.d), p0 = pitPath(P, P.d), x = p0.x, z = p0.z; P.l = bayAt(P.b, P.d);
  // Vorder- und Hinterachse stehen auf dem Weg, daraus ergibt sich die Richtung; der Lenkeinschlag folgt der Krümmung mit etwas Vorausblick
  if (c.v > .3) c.h = wrapA(c.h + wrapA(pitHead(P, P.d) - c.h) * Math.min(1, dt * 14));
  const ld = P.d + c.v * .12, kr = wrapA(pitHead(P, ld + 3) - pitHead(P, ld - 3)) / 6, go = smooth(.2, 2.5, c.v); pitSteer(c, kr * go, dt);
  c.r = c.v * c.kr; c.ay = c.r * c.v; c.st = clamp(c.r * 1.1, -1, 1); c.x = x; c.z = z; P.y = n.y; P.sl = n.sl; c.sf = 'road'; c.slide = 0;
  const l = T.locate(x, z, c.s), ds = T.rel(l.s - c.s); c.s = l.s; c.lat = l.lat; advance(c, ds);
  // Ab dem Ende des Tempolimits fährt der Spieler wieder selbst
  if (c.me && !G.demo && c.fin == null && P.done && P.d >= w.out) { Object.assign(P, { st: 'man', man: 1, l: 0 }); c.vy = 0; c.off = false; c.pitEnd = 0; inp.steer = clamp(c.r, -.3, .3); msg('Du fährst!', 1300); return; }
  if (P.d > w.len - 3) { if (c.me) msg('Du fährst wieder selbst', 1500); c.pit = null; c.vy = 0; c.r = 0; c.off = false; c.lat0 = c.lat; c.pitEnd = P.srv ? 0 : G.t + 2.2; }
}
function place(c, l0, dt) { const a = T.at(c.s, c.lat); c.x = a.x; c.z = a.z; const h = a.h + Math.atan2((c.lat - l0) / dt, Math.max(12, c.v)); c.r = wrapA(h - c.h) / dt; c.h = wrapA(h); c.st = (c.st || 0) + (clamp(c.r * 1.2, -1, 1) - (c.st || 0)) * Math.min(1, dt * 9); }

/* ---------- Gegner ---------- */
// Lohnt sich ein Reifenwechsel wegen des Wetters? Manche Teams warten länger als andere.
function aiTyre(c) {
  const left = G.laps - c.laps - 1; if (left < 1) return; const L = lapSec(), look = Math.min(left + .1, 2.4) * L, rest = clamp(left - 2.4, 0, 3) * L, soon = WX.line(WX.at(G.wxa, G.t + 30)), end = WX.line(WX.at(G.wxa, G.t + look));
  // Teams sehen gut zwei Runden voraus, danach rechnen sie mit gleichbleibender Strecke
  const cost = (t, w) => tyreLoss(t, w, look) + rest * (1 / Math.sqrt(TY[t].g * wetGrip(t, end)) - 1), now = cost(c.ty, c.wear); let b = null, l = now;
  for (const t in TY) { if (badBox(c, t) || t === 'S' && left > 5 || t === 'M' && left > 10) continue; const x = cost(t, 0); if (x < l) { l = x; b = t; } }
  if (b && wetGrip(b, soon) > wetGrip(c.ty, soon) + .02 && now - l > 15 + 14 * (c.sk * 7919 % 1)) c.box = b;
}
function stepAI(c, dt) {
  if (c.out) return outStep(c, dt); if (c.spin) return spinStep(c, dt);
  const bu = c.burst != null, v = c.v, wl = lw(c), g = tyreGrip(c, wl) * (1 - .14 * c.dmg) * (bu ? .62 : 1), base = PACE[O.ai] * c.sk, k = c.fin != null ? .72 : base * Math.sqrt(g), line = T.val(T.line, c.s), back = !!G.give && G.give.l.includes(c) && T.rel(G.me.s - c.s) > -4, hold = noPass(c) && !back, cap = back ? 1e3 : scCap(c);
  if (G.race) { aiPlan(c); if (c.fin == null && !noPass(c)) pressStep(c, dt); }
  if (dyn() && !c.pit && !c.box && c.fin == null && c.decLap !== c.laps && c.dist > 0) { const r = T.rel(c.s) - T.rel(T.pit.way.s[0]); if (r > -330 && r < -120) { c.decLap = c.laps; aiTyre(c); } }
  if (G.race && !c.pit && !c.box && c.fin == null && c.dist > 0 && (bu ? G.laps - curLap(c) >= 1 : c.dmg > .15 && G.laps - curLap(c) >= 2)) c.box = suggest(c); // Schaden oder Platzer: an die Box
  if (c.dmg > .85 && !c.pit && c.fin == null) return retire(c, 'Unfallschaden');
  let tl = line, dr = 1, side = false; const zoneV = T.val(T.prof.limit, c.s + v * .05) * k; let tv = Math.min(zoneV, cap); if (bu) { tv = Math.min(tv, 33); tl = T.pit.side * (T.hw - 1.5); }
  const yl = G.race && c.fin == null && cap > 900 ? yellowAt(c.s) : 0; if (yl) tv *= yl > 1 ? .78 : .92;
  const free = T.hw - 1.3; let near = null, nd = 150;
  for (const o of G.cars) if (o !== c && !o.gone && onTrack(o)) { const q = T.rel(o.s - c.s); if (q > -6.5 && q < nd && q < Math.max(40, (v - o.v) * 2.6)) {
      const dl = o.lat - c.lat, stop = o.out || o.spin || o.v < 9 && v > 14;
      if (q < 6.2) { side = true; if (Math.abs(dl) < 2.7) { tl = clamp(c.lat - (Math.sign(dl) || 1) * 1.4, -free, free); if (q > 3.5 && Math.abs(dl) < 1.9) tv = Math.min(tv, o.v - 1); } else if (Math.abs(line - o.lat) < 2.7) tl = o.lat - Math.sign(dl) * 2.8; }
      else if (hold && !stop) { if (q < 90 && cap > 900) tv = Math.min(tv, o.v + Math.max(-4, (q - 9) * .5)); } // Überholverbot: dahinter bleiben
      else if (Math.abs(line - o.lat) < 2.4 || Math.abs(dl) < 2.2) { nd = q; near = o; }
  } }
  if (near) { const cl = v - near.v, q = nd; if (cl > -1.5 && q < Math.max(26, cl * 2.4)) { if (!c.side || c.sideT < G.t) { c.side = attackSide(c, near, free); c.sideT = G.t + 2.5; } const want = near.lat + c.side * 3; if (Math.abs(want) < free) tl = want; else { c.side *= -1; tl = clamp(near.lat + c.side * 3, -free, free); } } if (Math.abs(near.lat - c.lat) < 2.1) tv = Math.min(tv, near.v + Math.max(0, (q - 7.5)) * .55); c.stuck2 = q < 32 ? c.stuck2 + dt : Math.max(0, c.stuck2 - dt); }
  else { c.side = 0; c.stuck2 = Math.max(0, c.stuck2 - dt); if (!side && !hold && !bu && !c.box && G.race && c.fin == null) tl = defend(c, line, free); }
  if (Math.abs(tl - line) > 1.6 && zoneV < 85) tv *= .975;
  if (G.race && !hold && c.fin == null && G.cars.some(o => { const q = T.rel(o.s - c.s); return q < -3 && q > -30 && o.dist - c.dist > T.L * .5 && running(o) && !o.pit; })) { tv *= .94; if (!side) tl = clamp(line > 0 ? line - 3.4 : line + 3.4, -free, free); }
  // Fahrfehler: weiter Bogen oder blockierendes Rad
  let wide = 0; if (c.e) { const e = c.e; e.t -= dt; if (e.k === 'wide') { const n = nextTurn(c.s); if (n && n.d < 60 || e.go) { e.go = true; tl = e.sd * (T.hw + 1.5); wide = 1.9; tv *= .93; } else e.t += dt; } else tv *= .95; if (e.t <= 0 || hold) c.e = null; }
  if (c.box && !c.pit) { const r = T.rel(c.s) - T.rel(T.pit.way.s[0]); if (r > -110 && r < 5) tl = T.pit.side * 4; }
  const lm = Math.max(T.hw + .3 + wide, Math.abs(c.lat) - 2.6 * dt); c.lat += clamp((tl - c.lat) * 1.5, -4.2, 4.2) * dt * Math.min(1, v / 14) + (c.pv || 0) * dt; c.pv = (c.pv || 0) * Math.exp(-dt * 4); c.lat = clamp(c.lat, -lm, lm);
  c.drs = canDrs(c) && zoneV > 70; dr = (c.drs ? .8 : 1) * slip(c);
  const corner = Math.min(1, Math.abs(T.val(T.lineK, c.s)) * v * v / PH.lat(v, g));
  let a = v > tv ? -Math.min((v - tv) / dt * .3, PH.brake(v, g)) : (PH.accel(v, g, (.8 + .2 * base), dr)) * Math.sqrt(1 - corner * corner * .8) * Math.min(1, (tv - v) * .8 + .15) - 9.8 * grade(c); if (G.t < c.react) a = 0;
  const bk = a < -14 && v > 40; if (bk && !c.bk) aiError(c, v); c.bk = bk; if (c.spin) return;
  c.br = a < -6 ? 1 : 0; c.v = Math.max(0, v + a * dt); const l0 = c.lat0 ?? c.lat; const ds = c.v * dt / Math.max(.5, 1 - c.lat * T.val(T.K, c.s)); c.s = mod(c.s + ds, T.L); advance(c, ds); place(c, l0, dt); c.lat0 = c.lat; c.ay = c.r * c.v; c.ax = a;
  tempStep(c, dt, corner, clamp(-a / 40, 0, 1), wl); c.wear = Math.min(1, c.wear + dt * TY[c.ty].w * G.wearF * tempWear(c) / T.prof.time * 1.05); tyreRisk(c, dt);
}
// Nur harte Einschläge beschädigen das Auto, bei Gegnern genauso: imp = Aufprall in m/s, min = ab hier Schaden. Ein Unfall zählt nur einmal.
function damage(c, imp, min, text, rear) {
  if (!O.dm || G.t < (c.hurt || 0)) return; if (O.dm === 2) min *= .55; if (imp < min) return;
  const a = .06 + (imp - min) * .018; c.hurt = G.t + 1.5; c.dmg = Math.min(1, c.dmg + a); if (rear) c.rd = (c.rd || 0) + a; else c.fd = (c.fd || 0) + a; debris(c, rear ? -2.3 : 2.7, Math.min(16, 5 + imp * .4)); if (c.me) msg(text, 1500, 1);
}
/* Reifenplatzer: Ab 72 % Verschleiß wächst das Risiko, ganz abgefahren platzt etwa jeder zweite innerhalb einer Runde */
const WN = ['vorne links', 'vorne rechts', 'hinten links', 'hinten rechts'];
function tyreRisk(c, dt) {
  if (!O.dm || !G.race || c.burst != null || c.pit || c.fin != null || c.dist <= 0) return; const x = (c.wear - .72) / .28; if (x <= 0) { c.ww = 0; return; }
  if (c.me && !c.ww) { c.ww = 1; rc('bw', 'Reifen am Limit', 'Platzergefahr, bald an die Box', 4000); } if (Math.random() < x * x * .7 * dt / T.prof.time) blow(c);
}
function blow(c) {
  const r = Math.random(); c.burst = r < .3 ? 0 : r < .45 ? 1 : r < .8 ? 2 : 3; c.wear = 1; setTyre(c.o, c.ty, c.burst); debris(c, WHEELS[c.burst][0], 12, WHEELS[c.burst][1], '#17181a');
  if (c.me) { snd.hit(14); shake = .9; msg(`Reifenplatzer ${WN[c.burst]}!`, 3200, 1); if (G.laps - curLap(c) >= 1) { c.box ||= suggest(c); boxUI.k = null; } } else if (Math.abs(T.rel(c.s - G.me.s)) < 500) rc('bw', `Reifenplatzer bei ${c.code}`, T.rel(c.s - G.me.s) > 0 ? 'Vorsicht, langsames Auto vor dir' : 'Hinter dir', 3200);
}
/* Genaue Berührungsprüfung zweier gedrehter Rechtecke. Ergebnis: Richtung von a nach b und Eindringtiefe */
const HL = 2.74, HB = .98, OF = .24;
function touching(a, b) {
  const ca = Math.cos(a.h), sa = Math.sin(a.h), cb = Math.cos(b.h), sb = Math.sin(b.h), dx = b.x - a.x + (cb - ca) * OF, dz = b.z - a.z + (sb - sa) * OF; if (dx * dx + dz * dz > 34) return null;
  const co = Math.abs(ca * cb + sa * sb), si = Math.abs(ca * sb - sa * cb), R1 = HL + HL * co + HB * si, R2 = HB + HB * co + HL * si; let d = 1e9, nx = 0, nz = 0;
  for (const [x, z, r] of [[ca, sa, R1], [-sa, ca, R2], [cb, sb, R1], [-sb, cb, R2]]) { const q = dx * x + dz * z, e = r - Math.abs(q); if (e <= 0) return null; if (e < d) { d = e; const k = q < 0 ? -1 : 1; nx = x * k; nz = z * k; } }
  return { nx, nz, d };
}
const human = c => c.me && !G.demo && c.fin == null, onTrack = c => !c.pit || Math.abs(c.lat) < T.hw + 1;
// Auto verschieben: Spieler frei, Gegner entlang der Strecke. Liefert, wie viel davon möglich war
function shove(c, nx, nz, m) {
  if (c.pit) return 0; if (human(c)) { c.x += nx * m; c.z += nz * m; return m; }
  const h = T.at(c.s, 0).h, C = Math.cos(h), S = Math.sin(h), al = nx * C + nz * S, ac = nz * C - nx * S; m = Math.min(m, Math.abs(ac) > .7 ? .045 : .16); const l = clamp(c.lat + ac * m, -T.hw - 1.6, T.hw + 1.6);
  c.lat0 = (c.lat0 ?? c.lat) + l - c.lat; c.lat = l; c.s = mod(c.s + al * m, T.L); c.dist += al * m; const p = T.at(c.s, c.lat); c.x = p.x; c.z = p.z; return m;
}
function kick(c, nx, nz, j) { // Stoß in Längs- und Quertempo aufteilen
  if (c.pit) return; const C = Math.cos(c.h), S = Math.sin(c.h), f = nx * C + nz * S, q = nz * C - nx * S; c.v = clamp(c.v + f * j, 0, 100); if (human(c)) c.vy = clamp(c.vy + q * j, -5, 5); else c.pv = clamp((c.pv || 0) + q * j, -4, 4);
}
function collide() {
  const K = G.cars, p = G.me;
  for (let i = 0; i < K.length; i++) { const a = K[i]; if (a.gone || !onTrack(a)) continue; for (let k = i + 1; k < K.length; k++) {
    const b = K[k]; if (b.gone || !onTrack(b) || a.pit && b.pit || Math.abs(T.rel(b.s - a.s)) > 6.2) continue; const q = touching(a, b); if (!q) continue; const { nx, nz, d } = q;
    // Auseinanderschieben: Was ein Auto nicht schafft, übernimmt das andere
    const half = a.pit || b.pit ? d : d * .5; let r = d; if (human(a)) { r -= shove(b, nx, nz, half); shove(a, -nx, -nz, r); } else { r -= shove(a, -nx, -nz, half); shove(b, nx, nz, r); }
    const va = [Math.cos(a.h) * a.v - Math.sin(a.h) * (a.me ? a.vy : a.pv || 0), Math.sin(a.h) * a.v + Math.cos(a.h) * (a.me ? a.vy : a.pv || 0)], vb = [Math.cos(b.h) * b.v - Math.sin(b.h) * (b.me ? b.vy : b.pv || 0), Math.sin(b.h) * b.v + Math.cos(b.h) * (b.me ? b.vy : b.pv || 0)], vn = (va[0] - vb[0]) * nx + (va[1] - vb[1]) * nz;
    const mine = a === p || b === p, lo = mine ? 13 : 16; if (vn > 0) {
      const j = vn * (a.pit || b.pit ? 1.1 : .57), fa = nx * Math.cos(a.h) + nz * Math.sin(a.h), fb = nx * Math.cos(b.h) + nz * Math.sin(b.h); kick(a, -nx, -nz, j); kick(b, nx, nz, j);
      if (Math.abs(fa) > .6) damage(a, vn, fa > 0 ? lo : 17, fa > 0 ? 'Auffahrunfall, Frontflügel beschädigt' : 'Heck beschädigt', fa < 0); else damage(a, vn, 9, 'Harte Berührung, Auto beschädigt');
      if (Math.abs(fb) > .6) damage(b, vn, fb < 0 ? lo : 17, fb < 0 ? 'Auffahrunfall, Frontflügel beschädigt' : 'Heck beschädigt', fb > 0); else damage(b, vn, 9, 'Harte Berührung, Auto beschädigt');
      if (vn > .8) { if (fa < .6) a.push = G.t; if (fb > -.6) b.push = G.t; } // getroffen, nicht aufgefahren
      if (vn > 5) spark(a, fa > .6 ? 2.6 : fa < -.6 ? -2.3 : 0, 9, 1.2, Math.abs(fa) > .6 ? 0 : (nz * Math.cos(a.h) - nx * Math.sin(a.h)) * .9);
      if (Math.abs(fa) > .6 && Math.abs(fb) > .6) { if (fa > 0 && fb > 0) blame(a, b, vn, b.rd > 0 && b.hurt > G.t + 1.4); else if (fa < 0 && fb < 0) blame(b, a, vn, a.rd > 0 && a.hurt > G.t + 1.4); }
      if (mine && !(p.touch > 0)) { snd.hit(Math.max(3, vn)); shake = Math.max(shake, clamp(vn * .07, .2, 1)); }
    }
    if (mine) { p.touch = .3; p.hitT = G.t; }
  } }
}
function step(dt) {
  G.dt = dt; G.t += G.state === 'go' ? dt : 0; const p = G.me;
  if (G.state === 'lights') {
    G.lt += dt; const n = Math.min(5, Math.floor(G.lt - 1)); if (n > G.lit) { G.lit = n; $('lamps').children[n - 1].className = 'on'; T.lights[n - 1].material.color.set('#ff1424'); snd.beep(420); }
    if (G.lt > 6 + G.hold) { G.state = 'go'; for (const l of $('lamps').children) l.className = ''; for (const l of T.lights) l.material.color.set('#2a0709'); setTimeout(() => $('lamps').hidden = true, 700); snd.beep(880); G.early = inp.thr > .1; for (const c of G.cars) { c.react = c.me ? 0 : G.t + .16 + Math.random() * .2; } G.go = G.t; }
    return;
  }
  if (G.race && !G.early && G.t - G.go < .4 && inp.thr > .1) { G.early = true; G.launch = 2; msg(`Perfekter Start, ${(G.t - G.go).toFixed(2)} s`, 1300); } G.launch -= dt;
  for (const c of G.cars) { if (c.gone) continue; tryPit(c); if (c.pit && c.pit.st === 'man' && c.fin != null) Object.assign(c.pit, { st: 'out', man: 0, d0: c.pit.d, ox: c.x - T.way(c.pit.d).x, oz: c.z - T.way(c.pit.d).z }); if (c.pit && c.pit.st !== 'man') stepPit(c, dt); else if (c.me && c.fin == null && !G.demo) stepPlayer(c, dt); else stepAI(c, dt); }
  stepFlags(dt); stepWx(); if (p.touch > 0) p.touch -= dt; collide(); giveBack();
  G.snapT -= dt; if (G.race && G.snapT <= 0) { G.snapT = .25; G.snaps.push({ t: G.t, tr: G.trace, fl: JSON.stringify(G.fl), rec: 0, c: G.cars.map(c => { const { o, sp, ...r } = c; return { ...r, sec: [...c.sec], secs: [...c.secs], pit: c.pit && { ...c.pit }, spin: c.spin && { ...c.spin }, e: c.e && { ...c.e }, def: c.def && { ...c.def } }; }) }); if (G.snaps.length > 60) G.snaps.shift(); }
  G.recT -= dt; if (!G.race && G.recT <= 0) { G.recT = .1; G.rec.push([+c3(p.s), +c3(p.lat), +c3(p.h)]); }
}
const c3 = x => x.toFixed(2);
function rewind() { if (!G.race || G.state !== 'go' || G.me.fin != null) return; if (!G.rews) return msg('Keine Rückblende mehr übrig', 1300); if (G.snaps.length < 8) return; G.rews--; const s = G.snaps[Math.max(0, G.snaps.length - 21)]; G.t = s.t; if (s.tr) { G.trace = s.tr; if (G.bestTr === s.tr) G.bestTr = null; if (G.lastTr === s.tr) G.lastTr = null; } G.fl = JSON.parse(s.fl); fxReset(); G.snaps.length = Math.max(0, G.snaps.length - 20); G.cars.forEach((c, i) => { const ty = c.ty; const bo = c.burst; const z = s.c[i]; Object.assign(c, z); c.offD = null; c.tH = []; c.pit = z.pit && { ...z.pit }; c.spin = z.spin && { ...z.spin }; c.e = z.e && { ...z.e }; c.hurt = 0; c.offD = null; c.off = false; G.give = null; c.sec = [...c.sec]; if (ty !== c.ty || bo !== c.burst) setTyre(c.o, c.ty, c.burst); }); camS = null; G.freeze = .7; msg(`5 Sekunden zurück, noch ${G.rews}×`, 1400); }
const order = () => [...G.cars].sort((a, b) => !!a.out - !!b.out || (a.fin != null && b.fin != null ? a.fin - b.fin : a.fin != null ? -1 : b.fin != null ? 1 : b.dist - a.dist)); // Ausgefallene immer ganz hinten
/* Zeitabstand: wie lange ist es her, dass a dort war, wo c jetzt ist? Alle 50 m wird je Auto die Uhrzeit gemerkt (c.passT) */
function gapT(a, c) { const x = c.dist / 50, i = Math.floor(x), p = a.passT?.[i], q = a.passT?.[i + 1]; if (a.dist < c.dist) return 0; if (c.dist < 0 || p == null || G.t < p) return (a.dist - c.dist) / Math.max(25, T.L / lapSec()); return Math.max(0, G.t - (q != null && q >= p ? mix(p, q, x - i) : p + (x - i) * 50 / Math.max(15, a.v))); }
const gapS = (a, c) => a.dist - c.dist >= T.L ? `+${Math.floor((a.dist - c.dist) / T.L)} Rd.` : '+' + gapT(a, c).toFixed(1);
function finish() { const p = G.me; if (p.dt) { p.pen += p.dt.k === 'DT' ? 20 : 30; p.dt = null; } msg('Zielflagge', 2500); G.endT = 3.2; }
function results() {
  if (G.q) return qualiDone();
  G.done = G.paused = true; snd.quiet(); const p = G.me, est = c => (c.fin ?? G.t + (G.laps * T.L - c.dist) / (T.L / (T.prof.time / PACE[O.ai]))) + c.pen, R = G.cars.map(c => ({ c, t: est(c), dq: !!c.dsq || needs2(c) && !c.out, out: !!c.out })).sort((a, b) => a.out - b.out || (a.out ? b.c.dist - a.c.dist : 0) || a.dq - b.dq || a.t - b.t), pos = R.findIndex(r => r.c === p) + 1, fl = Math.min(...G.cars.map(c => c.best ?? 1e9));
  over(`<h2>${R[pos - 1].dq ? 'Disqualifiziert' : pos === 1 ? 'Sieg!' : `Platz ${pos}`}</h2><p>${T.d.name}, ${G.laps} Runden${p.pen ? `, inklusive ${p.pen} s Strafe` : ''}. ${R[pos - 1].dq ? p.dsq ? 'Du hast eine Strafe nicht rechtzeitig angetreten.' : 'Du hast keine zweite Trockenmischung verwendet.' : `Du holst ${PTS[pos - 1] || 0} Punkte.`}</p>${fpsSum()}<table class="num"><tr><th></th><th>Fahrer</th><th>Zeit</th><th>Beste Runde</th><th>Pkt.</th></tr>${R.map((r, i) => `<tr class="${r.c === p ? 'me' : ''}"><td>${r.out ? 'Aus' : r.dq ? 'DSQ' : i + 1}</td><td>${esc(r.c.name)}<small class="tmn">${esc(r.c.team)}</small></td><td>${r.out ? esc(r.c.out) : i ? '+' + (r.t - R[0].t).toFixed(1) : fmt(r.t)}</td><td>${fmt(r.c.best)}${r.c.best === fl ? ' ★' : ''}</td><td>${r.dq || r.out ? 0 : PTS[i] || 0}</td></tr>`).join('')}</table>`, [['Nochmal fahren', go], ['Zum Menü', menu]]);
}
function over(h, acts, then) { const o = $('over'); o.innerHTML = `<div class="p">${h}<div class="acts">${acts.map((a, i) => `<button data-i="${i}">${a[0]}</button>`).join('')}</div></div>`; o.hidden = false; o.querySelectorAll('.acts button').forEach(b => b.onclick = acts[b.dataset.i][1]); o.scrollTop = 0; o.querySelector('.acts button').focus({ preventScroll: true }); then?.(); }
function pause() { if (!G.on || G.done || G.red) return; G.paused = true; snd.quiet(); over(`<h2>Pause</h2><p>${T.d.name}${G.q ? ', Qualifying' : ''}</p>${fpsSum()}`, G.q ? [['Weiterfahren', resume], ['Qualifying beenden', qualiDone], ['Neu starten', go], ['Zum Menü', menu]] : [['Weiterfahren', resume], ['Neu starten', start], ['Zum Menü', menu]]); }
function resume() { if (G.red) return; G.paused = false; snd.start(); $('over').hidden = true; for (const k in key) key[k] = 0; document.activeElement?.blur(); }

/* ---------- Anzeige ---------- */
let msgT; function msg(t, ms = 1500, bad) { const m = $('msg'); m.textContent = t; m.className = 'on' + (bad ? ' bad' : ''); clearTimeout(msgT); msgT = setTimeout(() => m.className = '', ms); }
$('rpm').innerHTML = '<i></i>'.repeat(14);
const GEAR = [0, 22, 32, 42, 52, 62, 72, 82], gearOf = v => { let g = 1; for (let i = 1; i < 8; i++) if (v > GEAR[i]) g = i + 1; return g; }, rpmOf = v => { const g = gearOf(v), hi = GEAR[g] || 95, lo = g > 1 ? GEAR[g - 1] * .74 : 0; return clamp((v - lo) / (hi - lo), .12, 1); };
let mp; function mapPath() { const c = $('map'), b = T.box, s = Math.min(320 / (b.x1 - b.x0), 232 / (b.z1 - b.z0)); mp = (x, z) => [172 + (x - b.cx) * s, 128 + (z - b.cz) * s]; T.path = new Path2D(); for (let i = 0; i < T.N; i += 2) T.path.lineTo(...mp(T.X[i], T.Z[i])); T.path.closePath(); T.pitPath = new Path2D(); const w = T.pit.way; for (let i = 0; i <= w.n; i += 2) T.pitPath.lineTo(...mp(w.x[i], w.z[i])); }
let hudT = 0; const set = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
function hud(dt) {
  const p = G.me; set('gear', p.v < .5 ? 'N' : gearOf(p.v) + ''); const kmh = Math.round(p.v * 3.6) + ''; if (kmh !== hud.k) { hud.k = kmh; $('spd').innerHTML = kmh + '<small>km/h</small>'; }
  const n = Math.round(rpmOf(p.v) * 14); [...$('rpm').children].forEach((e, i) => e.style.background = i < n ? (i > 11 ? '#5b8cff' : i > 7 ? '#ff3b30' : '#f5f4ee') : '#34463d'); $('bat').firstChild.style.transform = `scaleX(${1 - p.wear})`; $('bat').firstChild.style.background = TYC[p.ty];
  pitUI(); const run = p.dist > 0; set('lt', run ? fmt(G.t - p.t0) : '0:00.000'); hudT -= dt; if (hudT > 0) return; hudT = .12;
  const ord = order(), me = ord.indexOf(p);
  $('drs').className = p.drs ? 'on' : '';
  const fu = flagUI(); boxUI(); set('b-rew', `Zurück ${G.rews}`);
  $('ty').innerHTML = `<span style="color:${TYC[p.ty]}">${p.ty} ${Math.round(100 - p.wear * 100)} % <b style="color:${tempCol(p)}">${tempTxt(p)}</b></span><span>${p.burst != null ? 'Reifenplatzer' : p.dt ? (p.dt.k === 'DT' ? 'Durchfahrt offen' : 'Stop-and-go') : p.dmg > .05 ? `Flügel ${dpc(p)} %` : p.pen ? `Strafe ${p.pen} s` : p.warn ? `Strikes ${p.warn}` : TY[p.ty].n}</span>`;
  [...$('secs').children].forEach((e, i) => e.style.background = ['#476052', '#54d17a', '#ffd21f', '#ff5a1f'][p.secs[i]]);
  set('ll', fmt(p.lastLap)); $('ll').style.color = p.lastBad ? '#ff8a5c' : ''; set('lll', p.lastBad ? 'Ungültig' : 'Letzte'); set('bl', fmt(G.race || G.q ? p.best : G.sessBest ?? p.best));
  if (G.race) { const a = ord[me - 1], b = ord[me + 1], q = a || b; set('dl', a ? 'Vor dir' : 'Hinter dir'); const g = !q || q.out ? '–' : a ? gapS(a, p).slice(1) : gapS(p, b).slice(1); set('dv', g + (/^[\d.]+$/.test(g) ? ' s' : '')); }
  else { set('dl', 'Zur Bestzeit'); const d = deltaNow(p); set('dv', d != null && run ? (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(2) : '–'); }
  if (G.q) $('tower').innerHTML = qualiTower(SH < 480 ? 5 : SW < 760 ? 7 : 12);
  if (G.race) {
    const max = (SH < 480 ? 5 : SW < 760 ? 7 : 12) - (fu ? 1 : 0), from = clamp(me - (max >> 1), 0, Math.max(0, G.cars.length - max)), L = ord[0];
    $('tower').innerHTML = `<h2>P${me + 1} &nbsp; Runde ${clamp(Math.floor(p.dist / T.L) + 1, 1, G.laps)}/${G.laps}</h2>${fu ? `<p class="fl ${flagUI.k}">${fu}</p>` : ''}` + ord.slice(from, from + max).map((c, i) => `<div class="${c === p ? 'me' : ''}"><span>${from + i + 1}</span><i style="background:${c.sw}"></i><span>${esc(c.code)}</span><em>${c.out ? 'Aus' : c.pit ? 'Box' : c.burst != null ? 'Platt' : c === L ? 'Führt' : c.fin != null && L.fin != null ? '+' + (c.fin - L.fin).toFixed(1) : gapS(L, c)}</em><u style="border-color:${TYC[c.ty]}"></u></div>`).join('');
  }
  if (G.race || G.w.rain > .1) { const q = `${WX.icon(G.cls)}<div><b>${WX.names[G.cls]}</b><span>Strecke ${WX.track(WX.line(G.w))}</span>${dyn() && !G.q ? `<span>${WX.forecast(G.wxa, G.t, lapSec())}</span>` : ''}</div>`; if (hud.w !== q) $('wx').innerHTML = hud.w = q; } $('wx').hidden = !G.race && G.w.rain <= .1;
  { let y; if (SW < SH) { const e = $('wx').hidden || $('wx').parentNode !== $('hud') ? $('map') : $('wx'); y = e.offsetTop + e.offsetHeight + 6; }
    else if (camMode === 3) y = ck.mirY(SH) + 5; // unter dem Rückspiegel
    else { const b = $('btn2'); y = b.offsetTop < SH / 3 ? b.offsetTop + b.offsetHeight + 8 : 14; }
    const l = $('lamps'); if (SW >= SH && !l.hidden) y = Math.max(y, l.offsetTop + l.offsetHeight + 6);
    y = Math.round(Math.min(y, SH - 48)); if (!(Math.abs((hud.y ?? -99) - y) < 3)) { hud.y = y; $('hud').style.setProperty('--my', y + 'px'); } }
  const cf = p.s / T.L, cn = T.d.corners.find(([f]) => cf > f - .035 && cf < f + .02); set('cn', cn ? cn[1] : '');
  const x = $('map').getContext('2d'); x.clearRect(0, 0, 344, 256); x.lineJoin = 'round'; x.strokeStyle = 'rgba(12,24,19,.85)'; x.lineWidth = 13; x.stroke(T.path); x.strokeStyle = '#f5f4ee'; x.lineWidth = 5; x.stroke(T.path); if (G.race && G.fl.y.length) { x.strokeStyle = '#ffd21f'; x.lineWidth = 11; x.lineCap = 'round'; for (const y of G.fl.y) { x.beginPath(); for (let q = -260; q <= 40; q += 20) x.lineTo(...mp(...(a => [a.x, a.z])(T.at(y.s + q, 0)))); x.stroke(); } x.lineCap = 'butt'; } x.strokeStyle = '#7fd4ff'; x.lineWidth = 2.5; x.stroke(T.pitPath); { const S = G.race && G.fl.sc; if (S && /lead|in/.test(S.st)) dot(x, T.at(S.s, S.lat), '#ff8a14', 9); } for (const c of [...G.cars].reverse()) if (c !== p && !c.gone) dot(x, c, c.col, 7); { const [a, b] = mp(p.x, p.z), C = Math.cos(p.h), S = Math.sin(p.h), q = (f, l) => [a + C * f - S * l, b + S * f + C * l]; x.beginPath(); x.moveTo(...q(17, 0)); x.lineTo(...q(-11, -11)); x.lineTo(...q(-6, 0)); x.lineTo(...q(-11, 11)); x.closePath(); x.lineWidth = 6; x.strokeStyle = '#10211b'; x.stroke(); x.fillStyle = '#ffd21f'; x.fill(); } // eigenes Auto: Dreieck in Fahrtrichtung
}
function dot(x, c, f, r) { const [a, b] = mp(c.x, c.z); x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = f; x.fill(); x.lineWidth = 3; x.strokeStyle = '#10211b'; x.stroke(); }

/* ---------- Darstellung ---------- */
let camS = null, shake = 0; const tmp = {}, V = new THREE.Vector3(), cR = new THREE.Color('#ff2d20'), cY = new THREE.Color('#ffd21f'), cG = new THREE.Color('#25d366'), ob = new THREE.Object3D();
// Bodenwellen und Randsteine: Räder folgen dem Untergrund, der Aufbau gedämpft hinterher
const gH = [0, 0, 0, 0];
function ground(c, th, dt) {
  c.gy ??= 0; c.gp ??= 0; c.gr ??= 0; if (c !== G.me && G.me && (c.x - G.me.x) ** 2 + (c.z - G.me.z) ** 2 > 14400) { c.gy = c.gp = c.gr = 0; return null; }
  const e = wrapA(c.h - th), C = Math.cos(e), S = Math.sin(e), k = CALM * Math.min(1, .15 + c.v / 25); for (let i = 0; i < 4; i++) { const [x, , ] = WHEELS[i], z = WHEELS[i][1], s = c.s + x * C - z * S, l = c.lat + x * S + z * C; gH[i] = (c.pit ? T.bump(s, l) * .7 : T.surf(s, l)) * k; }
  const f = Math.min(1, dt * 20), F = (gH[0] + gH[1]) / 2, R = (gH[2] + gH[3]) / 2; c.gy += ((F + R) / 2 - c.gy) * f; c.gp += (Math.atan((F - R) / 3.4) * .8 - c.gp) * f; c.gr += (Math.atan((gH[1] + gH[3] - gH[0] - gH[2]) / 3.2) * .8 - c.gr) * f; return gH;
}
function pose(c, dt) {
  const o = c.o, a = T.at(c.s, 0, tmp), sl = c.pit ? c.pit.sl : T.val(T.slope, c.s) * Math.cos(c.h - a.h); if (c.pit) a.y = c.pit.y; const gr = ground(c, a.h, dt); o.visible = !c.gone; o.position.set(c.x, a.y + .03 + c.gy + pitLift(c.pit), c.z); carFx(c, dt); brakeGlow(c, dt); for (const w of o.userData.wheels) w.m.visible = true;
  o.rotation.order = 'YZX'; const kp = clamp((c.ax || 0) * .0006, -.02, .012), kr = clamp((c.ay || 0) * .0007, -.03, .03); c.pt = (c.pt || 0) + (kp - (c.pt || 0)) * Math.min(1, dt * 9); c.roll += (kr - c.roll) * Math.min(1, dt * 9); const bi = c.pit && c.pit.st === 'stop' ? null : c.burst, br = bi == null ? 0 : bi % 2 ? .03 : -.03, bp = bi == null ? 0 : bi < 2 ? -.009 : .009; o.rotation.set(c.roll - c.gr + br, -c.h, Math.atan(sl) + c.pt + c.gp + bp); { const u = o.userData, f = c.fd || 0; if (u.fw) { u.fw.visible = f < .3 && !u.fwOut || !!(u.fwOut === false && c.pit?.done && !c.fd); u.fw.rotation.x = f > .02 ? .07 : 0; u.fw.position.y = f > .02 ? -.02 : 0; u.flap.visible = (c.rd || 0) < .25; } }
  { const q = c.sf === 'kerb' || c.sf === 'grass' || c.sf === 'gravel' ? 1.7 : 1, f = Math.min(1, dt * 16); o.userData.wheels.forEach((w, i) => { w.sy = (w.sy || 0) + ((gr ? clamp((gr[i] - c.gy) * .6, -.022, .03) * q : 0) - (w.sy || 0)) * f; }); } // gedämpfte Federung: auf der Geraden ruhig, auf Randsteinen und Wiese mehr
  o.userData.wheels.forEach((w, i) => { w.piv.position.y = (bi === i ? .3 : .36) + br * WHEELS[i][1] - bp * WHEELS[i][0] + w.sy; });
  if (o.userData.tyM) tyreLook(o.userData.tyM, c.wear || 0, c.ty, c.v, smooth(.12, .4, G.w?.wet || 0));
  c.ta -= c.v * dt / .36; for (const w of o.userData.wheels) { w.m.rotation.z = c.ta % 6.283; if (w.front) w.piv.rotation.y = c.pit && !c.pit.man && c.pit.st !== 'man' ? -Math.atan(3.4 * (c.kr || 0)) : -(c.st || 0) * clamp(9 / Math.max(9, c.v), .12, .42); } const f = o.userData.flap; f.rotation.z += ((c.drs ? -.02 : -.55) - f.rotation.z) * Math.min(1, dt * 12); spray(c, dt);
}
// Trümmerteile nach Einschlägen und Reifenfetzen nach Platzern
const DB = { m: new THREE.InstancedMesh(new THREE.BoxGeometry(.24, .02, .13), new THREE.MeshStandardMaterial({ roughness: .6 }), 60), l: [], n: 0, c: new THREE.Color() }; DB.m.frustumCulled = false; DB.m.visible = false; for (let i = 0; i < 60; i++) { DB.m.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); DB.m.setColorAt(i, DB.c.set('#fff')); } scene.add(DB.m);
function debris(c, x, n, z = 0, col) {
  if (cam.position.distanceTo(c.o.position) > 220) return; const C = Math.cos(c.h), S = Math.sin(c.h), R = () => Math.random() - .5, y = c.pit ? c.pit.y : T.at(c.s, 0).y;
  for (let i = 0; i < n; i++) { const k = DB.n++ % 60, a = z + R() * (z ? .4 : 1.5), v = c.v * (.35 + Math.random() * .5); DB.l[k] = { x: c.x + C * x - S * a, y: y + .3, z: c.z + S * x + C * a, y0: y + .03, vx: C * v - S * R() * 9, vz: S * v + C * R() * 9, vy: 1.5 + Math.random() * 5, a: R() * 6, b: R() * 6, w: R() * 24, t: 7, s: .5 + Math.random() * .9 }; DB.m.setColorAt(k, DB.c.set(col || (Math.random() < .5 ? '#1a1c1f' : c.col))); } DB.m.instanceColor.needsUpdate = true; DB.m.visible = true;
}
function debrisStep(dt) {
  if (!DB.m.visible) return; let on = false; DB.l.forEach((d, i) => { if (!d) return; d.t -= dt; if (d.t <= 0) { DB.l[i] = null; ob.scale.setScalar(0); } else { on = true; d.vy -= 9.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; const k = Math.exp(-dt * (d.y <= d.y0 ? 3.5 : .5)); d.vx *= k; d.vz *= k; if (d.y < d.y0) { d.y = d.y0; d.vy = Math.abs(d.vy) > 1 ? Math.abs(d.vy) * .3 : 0; d.w *= .5; d.b *= .6; } d.a += d.w * dt; ob.position.set(d.x, d.y, d.z); ob.rotation.set(d.b, d.a, d.y > d.y0 ? d.a * .7 : 0); ob.scale.setScalar(d.s * Math.min(1, d.t)); } ob.updateMatrix(); DB.m.setMatrixAt(i, ob.matrix); }); DB.m.instanceMatrix.needsUpdate = true; if (!on) DB.m.visible = false;
}
// Gischt nach Wassermenge und Tempo, im Kies als Staub; Regenlicht blinkt bei Nässe
/* Vor dem Start alle Regenshader einmal übersetzen, sonst ruckelt es beim ersten Regentropfen */
function warm() {
  if (!(G.race || G.q) || !(dyn() || G.w.wet > 0)) return; const L = [], on = o => { if (o && !o.visible) { L.push(o); o.visible = true; } };
  on(T.refl); on(rain); for (const c of G.cars) { c.sps.forEach(on); on(c.rl); on(c.rr); on(c.mr); } try { rd.compile(scene, cam); rd.setRenderTarget(ck.rt); rd.compile(scene, cam); } finally { rd.setRenderTarget(null); L.forEach(o => o.visible = false); }
}
function spray(c, dt) {
  const o = c.o, d = cam.position.distanceTo(o.position), w = G.w ? lw(c) : 0, dust = c.sf === 'gravel', a = dust ? clamp(c.v / 60, 0, .4) : clamp((c.v - 10) / 48, 0, 1) * smooth(.05, .75, w), n = d > 220 ? 0 : d > (eco ? 60 : 80) ? 1 : eco ? 2 : 3;
  c.sps.forEach((s, k) => { s.visible = k < n && a > .02; if (!s.visible) return; const q = (.75 + .35 * w) * (.8 + c.v / 160), f = 1 + .13 * Math.sin(performance.now() * .013 + k * 2 + c.v); s.scale.set((2.9 + k * 1.9) * q * f, (1.7 + k * 1.25) * q * f, 1); s.position.x = -3 - k * (2.2 + c.v * .022); s.position.y = s.scale.y * .47; s.material.map = sprayTs[(performance.now() * .011 + k * 1.7 + c.s * .05 | 0) & 3]; s.material.opacity = Math.min(.95, a * [.95, .8, .6][k]) * (n === 1 ? 1.15 : 1) * (c.me && camMode !== 3 ? .38 : 1); s.material.color.set(dust ? '#d9c59c' : '#e6ecef'); });
  const wet = G.w && G.w.wet > .12 && G.on, on = wet && d < 420 && performance.now() * .004 % 1 < .55; c.rl.visible = on; c.rr.visible = on && d < 120; c.rr.material.opacity = smooth(.15, .7, w) * .8; c.mr.visible = !!G.w && G.w.wet > .12 && d < (eco ? 55 : 90) && eco < 2 && !c.pit;
}const yAx = new THREE.Vector3(0, 1, 0), xAx = new THREE.Vector3(1, 0, 0), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(); let ckLook = 0;
let ck, ckKey = '';
function mkCk() { const nm = nmOf(0, 0), k = TEAMS[0].join() + nm; if (k === ckKey) return; ckKey = k; ck?.free(); ck = buildCockpit(TEAMS[0][1], TEAMS[0][2], rd, TEAMS[0][3], nm); $('ckd').replaceChildren(ck.cv); } mkCk();
function ckData() {
  const p = G.me, d0 = deltaNow(p), has = d0 != null, d = has ? clamp(d0, -99, 99) : 0;
  return { gear: p.v < .5 ? 'N' : gearOf(p.v) + '', kmh: Math.round(p.v * 3.6) + '', rpm: G.state === 'lights' ? .3 + inp.thr * .6 : rpmOf(p.v), pos: G.race ? 'P' + (order().indexOf(p) + 1) : G.q ? 'P' + qualiPos(qualiList()) : '–', lapN: G.race ? `${clamp(Math.floor(p.dist / T.L) + 1, 1, G.laps)}/${G.laps}` : G.q ? `${clamp(Math.floor(p.dist / T.L) + 1, 1, QN)}/${QN}` : Math.max(1, Math.floor(p.dist / T.L) + 1) + '', lim: !!p.pit && p.pit.d > T.pit.way.in && p.pit.d < T.pit.way.out && p.v > 1, tyre: `${TY[p.ty].n} ${Math.round(100 - p.wear * 100)} %`, tc: TYC[p.ty], tl: p.ty, pct: Math.round(100 - p.wear * 100) + ' %', tp: tempTxt(p), tpc: tempCol(p), nc: flagUI.k === 'ye' ? '#ffd21f' : flagUI.k === 'rd' ? '#ff4038' : '', note: flagUI.k === 'rd' ? 'ROT' : flagUI.k === 'sc' ? (G.fl.sc?.st === 'vsc' ? 'VSC' : 'SC') : flagUI.k === 'ye' ? 'GELB' : p.burst != null ? 'PLATTEN' : p.dmg > .05 ? `FLÜGEL ${dpc(p)}%` : p.pen ? `+${p.pen} s` : p.warn ? `STRIKE ${p.warn}` : '', bad: true, time: p.dist > 0 ? fmt(G.t - p.t0).slice(0, -2) : '0:00.0', delta: has ? (d < 0 ? '−' : '+') + Math.abs(d).toFixed(Math.abs(d) < 10 ? 2 : 1) : '', dc: d < 0 ? '#54d17a' : '#ff7a48', bat: 1 - p.wear, drs: p.drs ? 2 : 0 };
}
const blur = makeBlur(rd), MB = [[0, 0], [.007, .035], [.014, .07]]; // Belichtungszeit in s, größte Verwischung als Anteil der Bildbreite
function motion(ck) { if (O.mb && G.on && G.me && !(G.me.pit && !G.me.pit.man && G.me.v < 6)) blur.draw(G.me, G.cars, cam, ck, ...MB[O.mb]); }
function paintFrame(dt = .016) {
  { const dim = sun.intensity < 1.2 && G.on; sun.shadow.autoUpdate = !dim; if (dim && !(shN = (shN + 1) % 3)) sun.shadow.needsUpdate = true; } // unter dichten Wolken sind Schatten kaum zu sehen: nur jedes dritte Bild neu
  if (O.mb && G.on) blur.mark(G.cars, scene);
  // Volle Einzelheiten nur für die nächsten Autos, im dichten Feld bekommen die übrigen das einfachere Modell
  const LN = G.cars.filter(c => c.o.userData.far).map(c => ({ c, d: cam.position.distanceTo(c.o.position) })).sort((a, b) => (a.d - (a.c.o.userData.near.visible ? 3 : 0)) - (b.d - (b.c.o.userData.near.visible ? 3 : 0))), nMax = eco ? 4 : 6;
  for (const [i, { c, d }] of LN.entries()) { const u = c.o.userData, ld = eco ? LOD * .7 : LOD, f = i >= nMax || d > (u.far.visible ? ld - 4 : ld); u.far.visible = f; u.near.visible = !f; const lo = d > (u.lo ? 13 : 15); if (!f && lo !== !!u.lo) { u.lo = lo; setTyre(c.o, ...(u.ty || [c.ty])); } }
  $('ckd').hidden = !(G.on && G.me && camMode === 3);
  if (G.on && G.me && camMode === 3) { ckData.slope = T.val(T.slope, G.me.s); T.guide.visible = false; ck.update(G.me, cam, dt, rd, scene, ckData, !O.gfx); T.guide.visible = !!O.ln && G.me.fin == null; 
    // Cockpit zuerst und im vordersten Tiefenbereich: Was dahinter liegt, muss der Grafikchip nicht mehr berechnen. Die Scheibe kommt zum Schluss.
    const gl = rd.getContext(), sm = rd.shadowMap; gl.depthRange(0, .02); sm.autoUpdate = !(ckSh = (ckSh + 1) % 3); /* Schatten im Cockpit nur jedes dritte Bild neu */ rd.render(ck.scene, ck.cam); sm.autoUpdate = true; rd.autoClear = false; gl.depthRange(.02, 1); rd.render(scene, cam); gl.depthRange(0, 1); motion(ck);
    gl.depthRange(0, .02); sm.autoUpdate = false; ck.cam.layers.set(1); rd.render(ck.scene, ck.cam); ck.cam.layers.set(0); dropGL.draw(clamp(drT / DRS, 0, 1)); sm.autoUpdate = true; gl.depthRange(0, 1); rd.autoClear = true; ck.fit(SW, SH); }
  else { rd.render(scene, cam); motion(null); }
}
// Tropfen auf dem Visier
/* Zwei fertige Tropfenbilder, die nur noch gestempelt werden. Der große wirkt wie eine kleine Linse: oben dunkel (Boden), unten hell (Himmel), mit Glanzpunkt */
const DROP = (() => {
  const mk = f => { const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d'); x.translate(24, 24); x.scale(24 / 1.12, 24 / 1.12); f(x); return c; }, arc = (x, a, b, r) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); };
  return {
    s: mk(x => { x.fillStyle = 'rgba(228,236,240,.42)'; arc(x, 0, 0, 1); x.fillStyle = 'rgba(20,27,31,.3)'; arc(x, 0, -.35, .6); }),
    b: mk(x => { const g = x.createLinearGradient(0, -1, 0, 1); g.addColorStop(0, 'rgba(26,34,36,.6)'); g.addColorStop(.42, 'rgba(92,110,104,.36)'); g.addColorStop(.62, 'rgba(190,206,214,.42)'); g.addColorStop(1, 'rgba(244,249,251,.72)'); x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, .92, 1.08, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.8)'; arc(x, -.32, -.4, .17); })
  };
})();
/* Visiertropfen: ein einziger Zeichenaufruf im selben Bild, keine eigene Ebene darüber. Je Tropfen ein Rechteck, große ziehen eine Spur */
const dropGL = (() => {
  const N = 380, c = document.createElement('canvas'); c.width = 96; c.height = 48; const x = c.getContext('2d'); x.drawImage(DROP.s, 0, 0); x.drawImage(DROP.b, 48, 0);
  const map = new THREE.CanvasTexture(c); map.generateMipmaps = false; map.minFilter = THREE.LinearFilter; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', A); g.setAttribute('aB', B); g.instanceCount = 0; const U = { map: { value: map }, uB: { value: 0 } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true,
    // aA = Ort und Bewegung je Schritt, aB = Radius, Deckkraft, Art (0 klein, 1 groß, 2 Spur); uB = Anteil bis zum nächsten Schritt
    vertexShader: 'attribute vec4 aA, aB; uniform float uB; varying vec2 vQ; varying vec3 vK;\nvoid main() { vec2 p = aA.xy - aA.zw * uB, o = position.xy; vQ = o; vK = vec3( aB.yz, 1. ); if ( aB.z > 1.5 ) { vec2 d = normalize( aA.zw ); float l = length( aA.zw ) * 3.; vK.z = l / aB.x; p += - d * l + d * o.x * ( l + aB.x ) + vec2( - d.y, d.x ) * o.y * aB.x; } else p += o * aB.x; gl_Position = vec4( p.x / 360. - 1., 1. - p.y / 170., 0., 1. ); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vQ; varying vec3 vK;\nvoid main() { if ( vK.y > 1.5 ) { vec2 q = vec2( max( 0., abs( vQ.x ) * ( vK.z + 1. ) - vK.z ), vQ.y ); float r = dot( q, q ); if ( r > 1. ) discard; gl_FragColor = vec4( .84, .886, .91, .2 * vK.x * ( 1. - smoothstep( .8, 1., r ) ) ); } else { gl_FragColor = texture2D( map, vec2( ( vQ.x * .49 + .5 + vK.y ) * .5, .5 - vQ.y * .49 ) ); gl_FragColor.a *= vK.x; } }' })); m.frustumCulled = false; const S = new THREE.Scene(); S.add(m);
  return { S, fill(l) { let n = 0; const put = (d, r, a, k) => { if (n < N) { A.setXYZW(n, d.x, d.y, d.tx, d.ty); B.setXYZW(n++, r, a, k, 0); } }; for (const d of l) { const big = d.r > 2.8; if (big && Math.hypot(d.tx, d.ty) > .7) put(d, d.r * .575, d.a, 2); put(d, d.r * 1.12, d.a, big ? 1 : 0); } g.instanceCount = n; A.needsUpdate = B.needsUpdate = true; }, draw(b) { if (!g.instanceCount) return; U.uB.value = b; rd.render(S, cam); } };
})();
const DRS = .05, dr = []; let drT = 0; function drops(dt, p) {
  const r = camMode === 3 ? Math.min(1, G.w.rain * .85 + haze * 1.1 * smooth(.1, .7, G.w.wet)) : 0; if (r < .05 && !dr.length || camMode !== 3) { if (dr.length) { dr.length = 0; dropGL.fill(dr); } return; }
  drT -= dt; if (drT > 0) return; const st = DRS, W = 720, H = 340, sp = Math.min(1, p.v / 75); drT = Math.max(0, drT + st);
  // Neue Tropfen: im Regen viele kleine, in der Gischt auch große; das Tempo treibt sie nach außen und oben
  if (r >= .05) for (let i = 0; i < 1 + r * 9; i++) if (dr.length < 26 + 150 * r) { const b = Math.random(); dr.push({ x: Math.random() * W, y: Math.random() * H * (.55 + .45 * Math.random()), r: b < .72 ? 1.3 + Math.random() * 1.8 : 3 + Math.random() * (2.5 + 4.5 * r), a: 1, l: .5 + Math.random() * 1.6, tx: 0, ty: 0 }); }
  for (let i = dr.length - 1; i >= 0; i--) {
    const d = dr[i]; d.l -= st; const big = d.r > 2.8; if (d.l < 0) d.a -= st * (big ? 1.1 : 2.4) * (.5 + sp); const cx = (d.x - W / 2) / W, cy = (d.y - H * .56) / H, run = big ? sp * sp * 9 * d.r / 5 : sp * 1.2; const vx = cx * run * 2.6, vy = cy * run * 1.6 + (big ? (1 - sp) * d.r * .35 * Math.random() : 0); d.tx = mix(d.tx, vx, .4); d.ty = mix(d.ty, vy, .4); d.x += d.tx; d.y += d.ty;
    if (d.a <= 0 || d.x < -14 || d.x > W + 14 || d.y < -14 || d.y > H + 14) dr.splice(i, 1);
  }
  dropGL.fill(dr);
}
/* Annäherungspfeile in der Cockpitsicht: weiß = Auto nahe hinter oder schräg hinter dir, rot = ein Teil des Autos ist auf gleicher Höhe */
const nearE = [0, 1, 2].map(() => { const i = document.createElement('i'); i.innerHTML = '<svg viewBox="0 0 38 38"><path d="M37 19 6 7l6 12-6 12z"/></svg>'; $('near').append(i); return i; }), nearS = nearE.map(() => ({ a: 0, x: 0, y: 0, w: 0, c: null }));
function nearView(dt) {
  const p = G.me, L = [null, null, null]; // links, rechts, hinten
  if (camMode === 3 && G.race && G.state === 'go' && !p.pit && p.fin == null) { const C = Math.cos(p.h), S = Math.sin(p.h); for (const o of G.cars) {
    if (o === p || o.gone || o.pit) continue; const dx = o.x - p.x, dz = o.z - p.z; if (dx * dx + dz * dz > 420) continue; const f = dx * C + dz * S, l = dz * C - dx * S, red = Math.abs(f) < 5.5 && Math.abs(l) > 1.1 && Math.abs(l) < 6.5; // 5,5 m = eine Autolänge
    if (!red && (f > -5.4 || f < -17 || Math.abs(l) > 7)) continue; const k = Math.abs(l) < 1.5 && !red ? 2 : l < 0 ? 0 : 1, d = red ? 0 : -f - 5.4; if (!L[k] || d < L[k].d) L[k] = { d, red, f, l }; } }
  nearS.forEach((n, k) => { const o = L[k], e = nearE[k]; n.a += ((o ? o.red ? .78 : .62 - .03 * o.d : 0) - n.a) * Math.min(1, dt * 12); if (o) { const s = k ? 1 : -1, b = clamp((-o.f - 1) / 9, -.35, 1), X = k === 2 ? .5 : .5 + s * (.2 - .035 * Math.max(0, b)), Y = k === 2 ? .565 : .47 + .1 * b, W = k === 2 ? 90 : s > 0 ? 62 * b : 180 - 62 * b, q = n.a < .08 ? 1 : Math.min(1, dt * 10); n.x += (X - n.x) * q; n.y += (Y - n.y) * q; n.w += (W - n.w) * q; if (n.c !== o.red) { n.c = o.red; e.className = o.red ? 'r' : ''; } }
    const v = n.a < .02 ? 0 : n.a; if (v || n.v) { e.style.opacity = v.toFixed(2); e.style.transform = `translate(${(n.x * SW).toFixed(1)}px,${(n.y * SH).toFixed(1)}px) rotate(${n.w.toFixed(1)}deg)`; } n.v = v; });
}
const V2r = new THREE.Vector3();
function view(dt) {
  debrisStep(dt); fxStep(dt); scView(); nearView(dt);
  const p = G.me, port = SW < SH, a = T.at(p.s, 0, tmp), y = p.pit ? p.pit.y : a.y; shake = Math.max(0, shake - dt * 2.5); const sk = shake * .3, rn = () => (Math.random() - .5) * (sk + (p.v > 60 && camMode ? .008 : 0)), C = Math.cos(p.h), S = Math.sin(p.h), sl = p.pit ? p.pit.sl : T.val(T.slope, p.s);
  let fov; p.o.userData.upper.visible = camMode !== 3;
  if (camMode === 0) { const vh = p.v > 3 ? p.h + Math.atan2(p.vy, p.v) * .7 : p.h; if (!camS) camS = { h: vh, d: 6.6, y }; camS.h += wrapA(vh - camS.h) * Math.min(1, dt * 10); camS.d += (6.1 + p.v * .012 - clamp((p.ax || 0) * .02, -.6, .4) - camS.d) * Math.min(1, dt * 4); const kk = (camS.k || 0) * -.62 * T.pit.side, c = Math.cos(camS.h - kk), s = Math.sin(camS.h - kk), pk = camS.k = (camS.k || 0) + ((p.pit && !p.pit.done && p.pit.d > p.pit.b - 9 ? 1 : 0) - (camS.k || 0)) * Math.min(1, dt * 3.2), d = camS.d + (port ? 1.6 : 0) - pk * .3; cam.position.set(p.x - c * d + rn(), y - sl * d * .8 + (port ? 3 : 2.35) + pk * 1.1 + rn(), p.z - s * d + rn()); { const r = 9 - 8.4 * pk; V.set(p.x + c * r, y + sl * r + mix(port ? .1 : SH < 480 ? .35 : .7, .55, pk), p.z + s * r); } fov = (port ? 72 : 60) + p.v * .13; }
  else if (camMode === 3) { const w = ck.off; ckLook += (clamp((p.r || 0) * .09, -.11, .11) - ckLook) * Math.min(1, dt * 7); cam.position.set(w.x, w.y, 0).applyEuler(p.o.rotation).add(p.o.position); qA.setFromAxisAngle(yAx, -Math.PI / 2 - ckLook); qB.setFromAxisAngle(xAx, -.075); cam.quaternion.copy(p.o.quaternion).multiply(qA).multiply(qB); cam.rotateZ(clamp((p.ay || 0) * -.0006, -.03, .03) * 0); fov = clamp(2 * Math.atan(.8 / cam.aspect) * 57.3, 36, 58) + p.v * .03; } // Vorderreifen sitzen bei jedem Bildformat knapp am Rand
  if (camMode !== 3) cam.lookAt(V); if (Math.abs(cam.fov - fov) > .05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  sky.position.copy(cam.position); sunAt(p.x, y, p.z, p.h, 15); applyWx(G.w); if (rain.visible) { const fall = (performance.now() * .011) % 1.4, tilt = Math.atan2(p.v * .55, 10); rain.quaternion.setFromAxisAngle(yAxR, -p.h).multiply(qR.setFromAxisAngle(zAxR, -tilt)); rain.scale.y = .75 + p.v * .006; V2r.set(0, -fall * 2.2, 0).applyQuaternion(rain.quaternion); rain.position.set(cam.position.x + C * 9 + V2r.x, cam.position.y + V2r.y, cam.position.z + S * 9 + V2r.z); } drops(dt, p);
  // Ideallinie einfärben
  const mk = boxMark, ps = p.pit && p.pit.srv !== 'DT' && !p.pit.done && p.pit.st !== 'out' || !p.pit && (p.box || pitWhy(p)?.k > 1); mk.visible = !!ps && G.race; if (mk.visible) { mk.children[1].visible = !(p.pit && p.pit.b - p.pit.d < 14); mk.children[0].visible = !(p.pit && p.pit.b - p.pit.d < 5); const b = boxS(p), q = T.way(b, tmp), l = T.pit.side * 3.1; mk.position.set(q.x - Math.sin(q.h) * l, q.y, q.z + Math.cos(q.h) * l); mk.rotation.y = -q.h; mk.children[1].position.y = 3.3 + Math.sin(performance.now() * .005) * .18; }
  const gd = T.guide; gd.visible = !!O.ln && !G.demo && p.fin == null; if (gd.visible && p.pit) { const w = T.pit.way, P = p.pit, d0 = Math.ceil((P.d + 7) / 4) * 4; for (let i = 0; i < 46; i++) { const d = d0 + i * 4, q = T.way(d, tmp), x = P.b - d, lm = Math.min(q.v, !P.done && x > -2 ? Math.sqrt(2 * 13 * Math.max(0, x)) : 90), br = p.v - lm, l = T.pit.side * bayAt(P.b, P.done ? Math.max(d, P.b + 5) : d), show = P.man && P.st !== 'stop' && d < w.len - 4 && (P.done || x > -1 || P.d > P.b + 4); ob.position.set(q.x - Math.sin(q.h) * l, q.y + .07, q.z + Math.cos(q.h) * l); ob.rotation.set(0, -q.h, 0); ob.scale.setScalar(show ? 1 : .0001); ob.updateMatrix(); gd.setMatrixAt(i, ob.matrix); gd.setColorAt(i, br > 3 + (d - P.d) * .12 ? cR : br > 1 ? cY : cG); } gd.instanceMatrix.needsUpdate = gd.instanceColor.needsUpdate = true; } else if (gd.visible) { let v = p.v; const g = Math.sqrt(Math.min(1.02, tyreGrip(p, lw(p)))) * .97, s0 = Math.ceil((p.s + 9) / 4) * 4; for (let i = 0; i < 46; i++) { const s = s0 + i * 4, lm = T.val(T.prof.limit, s) * g, d = s - p.s, br = p.v - lm, q = T.at(s, T.val(T.line, s), tmp), show = O.ln === 2 || lm < 84 && T.val(T.prof.v, s) * g > lm - 1.5 && br > -14; ob.position.set(q.x, q.y + .055, q.z); ob.rotation.set(0, -q.h, 0); ob.scale.setScalar(show ? 1 : .0001); ob.updateMatrix(); gd.setMatrixAt(i, ob.matrix); gd.setColorAt(i, br > 3 + d * .02 ? cR : br > -3 ? cY : cG); } gd.instanceMatrix.needsUpdate = gd.instanceColor.needsUpdate = true; }
  const gh = G.ghost; if (gh) { const t = (G.t - p.t0) * 10, i = Math.floor(t), A = gh.d[i], B = gh.d[i + 1]; gh.o.visible = !!B && p.dist > 0; if (gh.o.visible) { const f = t - i, s = A[0] + T.rel(B[0] - A[0]) * f, q = T.at(s, mix(A[1], B[1], f), tmp); gh.o.position.set(q.x, q.y + .03, q.z); gh.o.rotation.y = -(A[2] + wrapA(B[2] - A[2]) * f); } }
}
// Boxencrews: die eigene ab der Einfahrt, dazu die der Gegner in Sichtweite
const crews = [0, 1, 2].map(() => makeCrew(scene, true));
function crewView(dt) {
  const want = G.race || G.q ? G.cars.filter(c => c.pit?.srv ? false : c.me ? c.pit && c.pit.st !== 'man' || c.pit && c.pit.d > 60 : c.pit && !c.pit.hold && (c.x - cam.position.x) ** 2 + (c.z - cam.position.z) ** 2 < 14400).sort((a, b) => !!b.me - !!a.me) : [], seen = new Set();
  const list = want.filter(c => { if (seen.has(c.tm) || !c.me && c.pit.done && c.pit.d > c.pit.b + 45) return false; seen.add(c.tm); return true; }).slice(0, O.gfx ? 3 : 2);
  for (const k of crews) if (k.car && !list.includes(k.car)) k.free();
  for (const c of list) { let k = crews.find(k => k.car === c); if (!k) { k = crews.find(k => !k.car); if (!k) continue; k.take(c, TEAMS[c.tm]); } const q = T.way(boxS(c), {}), l = T.pit.side * 3.1; k.update({ x: q.x - Math.sin(q.h) * l, y: q.y + .03, z: q.z + Math.cos(q.h) * l, h: q.h }, T.pit.side, dt); }
}
// Markierung über dem eigenen Standplatz
const boxMark = (() => { const g = new THREE.Group(), f = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -40, map: tex(256, 120, (x, w, h) => { x.strokeStyle = '#ffd21f'; x.lineWidth = 16; x.strokeRect(8, 8, w - 16, h - 16); }) })); f.rotation.x = -Math.PI / 2; f.position.y = .07; f.renderOrder = 8; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(256, 160, (x, w) => { x.fillStyle = '#ffd21f'; x.beginPath(); x.moveTo(20, 8); x.lineTo(w - 20, 8); x.lineTo(w - 20, 96); x.lineTo(w / 2 + 34, 96); x.lineTo(w / 2, 152); x.lineTo(w / 2 - 34, 96); x.lineTo(20, 96); x.fill(); x.fillStyle = '#10211b'; x.font = '700 62px Arial'; x.textAlign = 'center'; x.fillText('BOX', w / 2, 74); }), fog: false })); s.scale.set(3, 1.9, 1); g.add(f, s); g.visible = false; scene.add(g); return g; })();
let menuA = 2.45;
function viewMenu(dt) {
  menuA += dt * .06; const c = G.cars[0], a = T.at(c.s, c.lat), port = SW < SH, d = port ? 9.5 : 8; cam.position.set(a.x + Math.cos(menuA) * d, a.y + 1.75, a.z + Math.sin(menuA) * d); V.set(a.x, a.y + .9, a.z); cam.lookAt(V); cam.fov = port ? 58 : 46; const w = SW, h = SH; crewView(dt); if (port) cam.setViewOffset(w, h, 0, h * .32, w, h); else cam.setViewOffset(w, h, -Math.min(460, w * .58) / 2, 0, w, h); cam.updateProjectionMatrix(); sky.position.copy(cam.position); sunAt(a.x, a.y, a.z); T.guide.visible = boxMark.visible = false; rain.position.set(a.x, a.y, a.z); pose(c, dt);
}
let last = 0, acc = 0, slow = 0, frames = 0;
// Bildrate: laufende Anzeige und Zusammenfassung fürs ganze Rennen
let shN = 0, ckSh = 0, low2 = 0, grace = 3, good = 0, need = 2, eco = 0, ecoW = 8, cpuW = 0; // Schärfe selbst nachregeln; eco 1 = weniger Gischt und Fernmodelle früher, 2 = zusätzlich ohne Spiegelbilder
const FP = { n: 0, t: 0, w: 0, c: 0, skip: 0, h: new Uint32Array(500), all: 0, ms: 0, ca: 0 };
function fpsReset() { Object.assign(FP, { n: 0, t: 0, w: 0, c: 0, skip: 90, all: 0, ms: 0, ca: 0 }); FP.h.fill(0); $('fps').hidden = !O.fps; $('fps').textContent = 'Bildrate wird gemessen'; }
function fpsAdd(ms, cpu) {
  if (!G.on || !O.fps) return; if (ms > 490 || FP.skip > 0) { FP.skip--; return; } // Start und Unterbrechungen zählen nicht
  FP.n++; FP.t += ms; FP.w = Math.max(FP.w, ms); FP.c += cpu; FP.h[Math.min(499, ms | 0)]++; FP.all++; FP.ms += ms; FP.ca += cpu;
  if (FP.t >= 1000) { $('fps').textContent = `${Math.round(FP.n * 1000 / FP.t)} FPS, tief ${Math.round(1000 / FP.w)}, Schärfe ${sharp()}\u00a0%${shOff ? ', ohne Schatten' : ''}`; FP.n = FP.t = FP.w = FP.c = 0; }
}
const sharp = () => Math.round(ratio / Math.min(devicePixelRatio || 1, O.gfx ? 2 : 1.35) * 100);
// Durchschnitt und die langsamsten 1 % der Bilder
function fpsSum() { if (!O.fps || FP.all < 120) return ''; let k = Math.ceil(FP.all / 100), i = 499; while (i > 0 && (k -= FP.h[i]) > 0) i--; return `<p class="fpss">Bildrate: im Schnitt ${Math.round(FP.all * 1000 / FP.ms)} FPS, in den schwächsten Momenten ${Math.round(1000 / (i + .5))} FPS, Schärfe ${sharp()}\u00a0%${shOff ? ', ohne Schatten' : ''}, Rechenzeit ${(FP.ca / FP.all).toFixed(1)}\u00a0ms</p>`; }
function frame(now) {
  if (!window.__stop) requestAnimationFrame(frame); const raw = now - last; let dt = Math.min(.1, raw / 1000 || .016); last = now; const c0 = performance.now();
  if (G.on && !G.paused) tick(dt); else if (!G.on && T && G.cars[0]) viewMenu(dt); else return;
  paintFrame(dt); const cpu = performance.now() - c0; cpuW += cpu; fpsAdd(raw, cpu);
  // Auflösung senken, wenn das Gerät nicht nachkommt
  if (!G.on) { slow = frames = cpuW = 0; grace = 3; return; } if (grace > 0) { grace -= dt; cpuW = 0; return; } // Laderuckler am Start zählen nicht
  frames++; slow += dt; if (slow > 2) {
    /* Ruckelt es, fallen zuerst kaum sichtbare Details weg (eco), dann sinkt die Schärfe in Stufen. Unter 40 FPS sofort, sonst nach zwei schwachen Abschnitten (ein einzelner Hänger zählt nicht).
       Braucht schon das Rechnen fast die ganze Zeit, hilft weniger Schärfe nicht, dann bleibt sie. */
    const f = frames / slow, top = Math.min(devicePixelRatio || 1, O.gfx ? 2 : 1.35), low = top * .7, set = r => { ratio = r; rd.setPixelRatio(r); }, calc = cpuW / slow / 1000 > .7; good = f >= 53 ? good + 1 : 0; low2 = f < 46 ? low2 + 1 : 0; cpuW = 0;
    if (low2 >= 2 || f < 40) {
      if (eco < (G.w?.wet > .12 && f < 40 ? 2 : 1)) eco++; else if (calc) { /* Schärfe lassen */ } else if (ratio > low + .01) { set(Math.max(low, ratio * (f < 40 ? .88 : .92))); need = Math.min(5, need + 1); if (eco < 2 && G.w?.wet > .12 && ratio < top * .87) eco = 2; } else if (!shOff && f < 38) { shOff = true; sun.castShadow = false; }
      good = low2 = 0;
    } else if (good >= need && ratio < top - .01) { set(Math.min(top, ratio / .92)); good = 0; need = Math.max(2, need - .5); } else if (eco && ratio >= top - .01 && good >= ecoW) { eco--; good = 0; ecoW = Math.min(60, ecoW * 2); }
    slow = frames = 0;
  }
}
function tick(dt) { if (G.freeze > 0) { G.freeze -= dt; } else { acc += dt; const h = 1 / 120; let n = 0; while (acc >= h && n++ < 14) { readInput(h); if (G.paused) return; step(h); acc -= h; } if (n >= 14) acc = 0; } if (G.endT > 0 && (G.endT -= dt) <= 0) return results(); for (const c of G.cars) pose(c, dt); view(dt); crewView(dt); hud(dt); snd.update(G.me); }

/* ---------- Ton: siehe sound.js ---------- */
const snd = makeSound(O, G, inp, GEAR, rpmOf, () => camMode);

/* ---------- Menü ---------- */
function sndInfo() {
  const e = $('sinfo'); e.hidden = !O.snd; if (!O.snd) return;
  e.textContent = snd.fail ? `Dein Gerät blockiert den Ton (${snd.fail}).` : snd.dead ? 'Einfacher Ton aktiv, der volle Klang ist auf diesem Gerät gerade blockiert.' : snd.ctx?.state === 'running' ? 'Hörst du die Probe nicht, prüfe die Medienlautstärke.' : 'Zum Probehören V6 oder V8 antippen.';
}
snd.info = sndInfo;
function segs() {
  for (const k in SEG) { const e = $('o-' + k); e.innerHTML = SEG[k].map(([v, n]) => `<button aria-pressed="${O[k] === v}">${n}</button>`).join(''); [...e.children].forEach((b, i) => b.onclick = () => { O[k] = SEG[k][i][0]; if (k === 'wx' || k === 'laps' || k === 'mode') { if (k === 'laps') G.plan = null; setWx(); O.ty = G.w.wet > .6 ? 'W' : G.w.wet > .2 ? 'I' : 'SMH'.includes(O.ty) ? O.ty : 'M'; setTyre(G.cars[0].o, O.ty); cards(); } store.set('opt', O); segs(); if (k === 'snd') { O.snd ? snd.test() : snd.quiet(); sndInfo(); setTimeout(sndInfo, 1700); } if (k === 'ty') setTyre(G.cars[0].o, O.ty); }); }
  $('o-wx').hidden = dyn(); $('wxdyn').hidden = !dyn(); if (dyn() && G.plan) { $('wxdyn').innerHTML = WX.icon(G.plan.start) + '<div><b></b><span></span></div>'; $('wxdyn').querySelector('b').textContent = `Wechselhaft, Start: ${WX.names[G.plan.start].toLowerCase()}`; $('wxdyn').querySelector('span').textContent = G.plan.start === 'heavy' ? 'Trocknet im Rennen ab' : `Regenrisiko ${G.plan.risk} %`; }
  document.querySelectorAll('.race').forEach(e => e.hidden = O.mode !== 'race'); $('r-ty').hidden = O.mode === 'race' && O.grid === 3; document.querySelectorAll('.tonly').forEach(e => e.hidden = !TOUCH); $('go').textContent = O.mode === 'race' ? O.grid === 3 ? 'Zum Qualifying' : 'Rennen starten' : 'Zeitfahren starten';
}
function cards() {
  $('trk').innerHTML = TRACKS.map((d, i) => { const P = d.points, xs = P.map(p => p[0]), zs = P.map(p => p[1]), x = Math.min(...xs), z = Math.min(...zs), w = Math.max(...xs) - x, h = Math.max(...zs) - z, m = Math.max(w, h) * .07, r = store.get(recKey(d.id)), cu = new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(p[0], 0, p[1])), true, 'centripetal'), km = i === O.track && T ? T.L : cu.getLength(); return `<button aria-pressed="${i === O.track}"><svg viewBox="${x - m} ${z - m} ${w + 2 * m} ${h + 2 * m}"><path d="M${cu.getPoints(160).map(p => p.x.toFixed(0) + ' ' + p.z.toFixed(0)).join('L')}Z" fill="none" stroke="#f5f4ee" stroke-width="${m * .55}" stroke-linejoin="round"/><circle cx="${P[0][0]}" cy="${P[0][1]}" r="${m * .75}" fill="#ff5a1f"/></svg><div><span class="ct"></span><b></b><span>${(km / 1000).toFixed(2).replace('.', ',')} km, ${Math.round(Math.max(...P.map(p => p[2])) - Math.min(...P.map(p => p[2])))} m Höhe</span><span>Bestzeit ${r ? fmt(r.t) : 'noch keine'}</span></div></button>`; }).join('');
  [...$('trk').children].forEach((b, i) => { b.querySelector('b').textContent = TRACKS[i].name; b.querySelector('.ct').textContent = TRACKS[i].country; b.onclick = () => { if (i === O.track) return; O.track = i; store.set('opt', O); later(); }; });
}
function later() { $('load').hidden = false; $('lp').textContent = 'Strecke wird aufgebaut …'; setTimeout(() => { showcase(); $('load').hidden = true; }, 60); }
function showcase() { build(); G.plan = null; G.t = 0; setWx(); if (dyn()) O.ty = G.w.wet > .6 ? 'W' : 'SMH'.includes(O.ty) ? O.ty : 'M'; for (const c of G.cars) drop(c.o); if (G.ghost) { drop(G.ghost.o); G.ghost = null; } G.cars = [makeCar(0, true)]; const c = G.cars[0]; c.s = mod(-13, T.L); c.lat = -1; const a = T.at(c.s, c.lat); c.x = a.x; c.z = a.z; c.h = a.h; c.st = .5; c.ty = O.ty; setTyre(c.o, c.ty); cards(); }
// Namenseditor im Menü; mehrere Zeilen auf einmal einfügen füllt die folgenden Felder
{
  const box = $('nm'); box.innerHTML = NMDEF.map((d, k) => `<fieldset><legend><span>Team ${k + 1}${k ? '' : ' (deines)'}</span>${['Grundfarbe', 'Akzent 1', 'Akzent 2'].map((n, e) => `<input type="color" data-c="${k}" data-f="${e}" aria-label="Team ${k + 1}, ${n}">`).join('')}</legend>${d.map((v, e) => `<input data-k="${k}" data-e="${e}" maxlength="24" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="next" aria-label="${e ? `Team ${k + 1}, Fahrer ${e}` : `Team ${k + 1}, Name`}" placeholder="${esc(v)}">`).join('')}</fieldset>`).join('');
  const all = [...box.querySelectorAll('input[data-e]')], cin = [...box.querySelectorAll('input[data-c]')]; let ct = 0; const recol = () => { store.set('cols', colOwn); setCols(); clearTimeout(ct); ct = setTimeout(() => { if (!G.on) showcase(); }, 150); }, fill = () => { all.forEach(f => { f.value = nmOwn[f.dataset.k][f.dataset.e]; }); cin.forEach(f => { f.value = TEAMS[f.dataset.c][+f.dataset.f + 1]; }); }, put = (f, v) => { f.value = nmOwn[f.dataset.k][f.dataset.e] = v.slice(0, 24); }; fill();
  cin.forEach(f => { f.oninput = () => { (colOwn[f.dataset.c] ||= [])[f.dataset.f] = f.value; recol(); }; });
  all.forEach((f, i) => {
    f.oninput = () => { put(f, f.value); store.set('names', nmOwn); };
    f.onfocus = () => setTimeout(() => f.scrollIntoView({ block: 'center' }), 250);
    f.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); all[i + 1] ? all[i + 1].focus() : f.blur(); } };
    f.onpaste = e => { const l = (e.clipboardData?.getData('text') || '').split(/[\n;\t]+/).map(v => v.trim()).filter(Boolean); if (l.length < 2) return; e.preventDefault(); l.forEach((v, n) => all[i + n] && put(all[i + n], v)); store.set('names', nmOwn); };
  });
  // Ganze Liste übernehmen: der Reihe nach Team, Fahrer 1, Fahrer 2; hinter dem Teamnamen dürfen bis zu drei Farben stehen (#rrggbb)
  $('nm-i').onclick = () => {
    const l = $('nm-t').value.split(/[\n;\t]+/).map(v => v.replace(/^\s*(?:[-*•–]|\d+[.)])\s*/, '').trim()).filter(Boolean), n = Math.min(l.length, all.length); let nc = 0;
    for (let i = 0; i < n; i++) { const h = l[i].match(/#[0-9a-f]{6}\b/gi) || []; if (h.length && i % 3 === 0) { colOwn[i / 3] = h.slice(0, 3); nc++; } put(all[i], l[i].replace(/#[0-9a-f]{6}\b/gi, '').replace(/[\s,|]+$/, '').trim()); }
    if (n) { store.set('names', nmOwn); if (nc) recol(); fill(); }
    $('nm-m').textContent = !n ? 'Bitte zuerst die Liste einfügen.' : `${n} Namen${nc ? ` und Farben für ${nc} ${nc === 1 ? 'Team' : 'Teams'}` : ''} übernommen${n % 3 ? '. Achtung: Die Liste geht nicht genau auf, je Team sollten es drei Zeilen sein.' : '.'}${l.length > n ? ` ${l.length - n} Zeilen waren zu viel.` : ''}`; $('nm-t').blur();
  };
  $('nm-r').onclick = () => { nmOwn = NMDEF.map(() => ['', '', '']); store.set('names', nmOwn); colOwn = []; recol(); fill(); };
}
function menu() { G.on = false; G.paused = G.done = false; snd.quiet(); $('hud').hidden = $('over').hidden = true; $('menu').hidden = false; showcase(); segs(); sndInfo(); }
$('go').onclick = e => { e.currentTarget.blur(); snd.start(); goLandscape(); go(); };
setTimeout(() => { menu(); $('load').hidden = true; requestAnimationFrame(frame); }, 40);
window.__sgp = { get ck() { return ck; }, crews, crewView, rd, boxS, ground, scene, tch, rc, msg, G, O, inp, key, step, tick, start, menu, get T() { return T; }, draw() { paintFrame(); }, setCam(n) { camMode = n; camUI(); }, resize, cam, order, viewMenu, readInput, snd, tyreLoss, suggest, setWx, pickOn, setTyre, touching, blow, damage, suggest, view, retire, deploySC, deployVSC, redFlag, redGo, penalty, stepFlags, yellowAt, scCap, turns, order, results, uDry, puff, spark };
