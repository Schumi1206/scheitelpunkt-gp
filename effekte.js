/* Effekte: Rauch, Staub, Funken und glühende Bremsen. Zwei Sammelobjekte mit je einem Zeichenaufruf, damit die Bildrate stabil bleibt */
const FX = { n: 0, P: [], S: [], sn: 0, on: false, son: false }, PN = 360, SN = 150;
// Rauchbild: weiche, zerfaserte Wolke aus mehreren Rauschstufen statt eines runden Balls
const smokeTex = (() => {
  const n = 128, d = new Uint8Array(n * n * 4), R = Array.from({ length: 4096 }, () => Math.random()), h = (x, y) => R[(x & 63) + (y & 63) * 64], N = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), v); };
  // Jede Stufe wird gedreht, damit kein Karomuster entsteht; dazu leicht verwirbelt
  const F = (x, y) => { let s = 0, a = .5, k = 0; for (let o = 0; o < 5; o++) { s += N(x + 40, y + 40) * a; k += a; a *= .52; [x, y] = [1.62 * x - 1.18 * y + 3.1, 1.18 * x + 1.62 * y + 7.7]; } return s / k; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) / n * 2 - 1, y = (j + .5) / n * 2 - 1, wx = F(x * 1.3 + 5, y * 1.3) - .5, wy = F(x * 1.3, y * 1.3 + 9) - .5, q = F(x * 1.7 + wx * 1.8, y * 1.7 + wy * 1.8), r = Math.hypot(x, y), a = Math.exp(-r * r * 3.2) * smooth(.22, .72, q + .18 * (1 - r)) * (1 - smooth(.62, .98, r)), k = (i + j * n) * 4; d[k] = d[k + 1] = d[k + 2] = 205 + 50 * smooth(.3, .7, q); d[k + 3] = Math.min(255, a * 290); }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
})();
{
  const g = FX.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PN * 3), 3)); g.setAttribute('q', new THREE.BufferAttribute(new Float32Array(PN * 4), 4)); g.setAttribute('w', new THREE.BufferAttribute(new Float32Array(PN * 2), 2));
  FX.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 400 }, uL: { value: 1 }, uS: { value: smokeTex } },
    vertexShader: 'attribute vec4 q; attribute vec2 w; uniform float uH; varying vec4 vC; varying float vR; void main() { vC = q; vR = w.y; vec4 p = modelViewMatrix * vec4( position, 1. ); gl_Position = projectionMatrix * p; gl_PointSize = !( q.a > .004 ) ? 0. : min( 420., w.x * uH * projectionMatrix[1][1] / max( .3, - p.z ) ); if ( - p.z < 1.2 ) vC.a *= smoothstep( .4, 1.2, - p.z ); }',
    fragmentShader: 'uniform float uL; uniform sampler2D uS; varying vec4 vC; varying float vR; void main() { vec2 p = gl_PointCoord - .5; float c = cos( vR ), s = sin( vR ); vec4 m = texture2D( uS, mat2( c, s, - s, c ) * p + .5 ); float a = m.a * vC.a; if ( !( a > .003 ) || dot( p, p ) > .25 ) discard; gl_FragColor = vec4( vC.rgb * uL * m.r * ( .9 - .3 * p.y ), a );\n#include <colorspace_fragment>\n}' })); FX.m.frustumCulled = false; FX.m.renderOrder = 11; FX.m.visible = false;
  const s = FX.sg = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SN * 6), 3)); s.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SN * 6), 3));
  FX.sm = new THREE.LineSegments(s, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false })); FX.sm.frustumCulled = false; FX.sm.renderOrder = 12; FX.sm.visible = false;
}
const _fc = {}; const fxCol = c => _fc[c] ||= new THREE.Color(c);
function puff(x, y, z, o) { FX.P[FX.n++ % PN] = { x, y, z, vx: o.vx || 0, vy: o.vy ?? .8, vz: o.vz || 0, r: o.r || .6, g: o.g || 2, a: o.a || .4, t: 0, l: o.l || 1.1, c: fxCol(o.c || '#e8eaea'), w: Math.random() * 6, q: (Math.random() - .5) * 1.6, y0: o.low ? y - .18 : null }; FX.on = true; }
function spark(c, x, n, k = 1, z0 = 0) {
  const C = Math.cos(c.h), S = Math.sin(c.h), y = c.o.position.y + .03; for (let i = 0; i < n; i++) { const z = z0 + (Math.random() - .5) * .7, v = c.v * (.35 + Math.random() * .4), q = (Math.random() - .5) * 7 * k; FX.S[FX.sn++ % SN] = { x: c.x + C * x - S * z, y, z: c.z + S * x + C * z, vx: C * v - S * q, vz: S * v + C * q, vy: 1 + Math.random() * 4.5 * k, t: 0, l: .25 + Math.random() * .5, y0: y - .02 }; } FX.son = true;
}
// Rauch oder Staub an einem Rad (0..3) des Autos
function wheelPuff(c, i, o) { const [x, z] = WHEELS[i], C = Math.cos(c.h), S = Math.sin(c.h), k = o.k ?? .25; puff(c.x + C * (x - .2) - S * z, c.o.position.y + .18, c.z + S * (x - .2) + C * z, { vx: C * c.v * k, vz: S * c.v * k, ...o }); }
const every = (c, k, hz, dt) => { const q = 'fx' + k; c[q] = (c[q] || 0) + hz * dt; const n = Math.min(3, c[q] | 0); c[q] -= c[q] | 0; return n; };
function carFx(c, dt) {
  const d = cam.position.distanceTo(c.o.position); if (d > 170 || c.gone) return; const v = c.v, wet = lw(c), dry = wet < .12, own = c.me && camMode === 3; let n;
  // Blockierende Räder und Dreher: dünner Rauch entsteht am Aufstandspunkt, wird vom Auto mitgerissen und bleibt in Bodennähe
  const lk = !c.spin && (c.e?.k === 'lock' && c.e.t > .3 || c.me && c.lockT > 0); if (dry && v > 9 && (c.spin && !c.spin.re || lk)) {
    if (lk && c.lw == null) { const t = nextTurn(c.s); c.lw = t && t.t.sd > 0 ? 1 : 0; } // das entlastete, kurveninnere Vorderrad blockiert
    const C = Math.cos(c.h - (c.yaw || 0)), S = Math.sin(c.h - (c.yaw || 0)), I = c.spin ? [2, 3, 0, 1] : [c.lw], str = clamp(v / 45, .35, 1);
    for (n = every(c, 'r', c.spin ? 150 : 130, dt); n--;) { const i = I[c.spin ? Math.random() * 4 | 0 : 0], [x, z] = WHEELS[i], b = Math.random() * v * dt, H = Math.cos(c.h), J = Math.sin(c.h), k = .35 + Math.random() * .4, w = (Math.random() - .5) * 1.6; puff(c.x + H * (x - .25) - J * z - C * b, c.o.position.y + .1, c.z + J * (x - .25) + H * z - S * b, { vx: C * v * k - S * w, vz: S * v * k + C * w, vy: .25 + Math.random() * .5, r: .3, g: (c.spin ? 3.4 : 2.1) * (.7 + Math.random() * .6), a: (c.spin ? .5 : .6) * str, l: .6 + Math.random() * (c.spin ? 1.5 : .8), c: '#dfe2e4', low: 1 }); }
  } else if (!lk) c.lw = null;
  // Durchdrehende Hinterräder am Start
  if (dry && G.state === 'go' && G.race && G.t - G.go < 2.4 && v > 1 && v < 24) for (n = every(c, 's', 14, dt); n--;) wheelPuff(c, 2 + (Math.random() * 2 | 0), { r: .3, g: 1.8, a: .14, l: .9, vy: .4, low: 1 });
  // Gras: Halme und Erde, Kies: Steinchenstaub, Asphalt neben der Strecke: heller Staub. Gegner haben kein eigenes Untergrundfeld
  const al = Math.abs(c.lat); if (!c.pit && v > 11 && al > T.hw + .5) { const sf = c.me ? c.sf : al > T.hw + 1.1 ? T.outside(c.s, c.lat) : 'kerb'; if (sf === 'grass' || sf === 'gravel' || sf === 'runoff' && dry) for (n = every(c, 'd', sf === 'gravel' ? 30 : 20, dt); n--;) wheelPuff(c, c.lat > 0 ? (Math.random() < .5 ? 1 : 3) : (Math.random() < .5 ? 0 : 2), sf === 'gravel' ? { r: .6, g: 3.2, a: .4, l: 1.5, c: '#d3bd92', vy: 1.4 } : sf === 'grass' ? { r: .3, g: 1.7, a: wet > .2 ? .2 : .34, l: .8, c: wet > .2 ? '#6d6a4c' : '#a3966a', vy: 1.8 } : { r: .4, g: 2.2, a: .16, l: 1, c: '#cfc9bc', vy: .8 }); }
  // Defektes Auto: Qualm aus dem Heck
  if (c.out && c.outT < 14 && c.out !== 'Nach Dreher gestrandet') for (n = every(c, 'q', v > 4 ? 26 : 9, dt); n--;) { const C = Math.cos(c.h), S = Math.sin(c.h); puff(c.x - C * 2, c.o.position.y + .6, c.z - S * 2, { vx: C * v * .2, vz: S * v * .2, vy: 1.6, r: .6, g: 3.4, a: .36, l: 2, c: '#8d9294' }); }
  // Funken: Der Unterboden setzt in Senken und bei Topspeed auf
  if (dry && v > 58 && !own && !c.pit) { const q = T.val(T.slope, c.s + 14) - T.val(T.slope, c.s - 14); if (q > .009) c.bot = Math.max(c.bot || 0, .12); else if (Math.random() < dt * (v > 78 ? .5 : .12)) c.bot = .1 + Math.random() * .25; if (c.bot > 0) { c.bot -= dt; spark(c, -1.9, every(c, 'k', 110, dt), .7); } }
  // Reifen auf der Felge
  if (c.burst != null && v > 8 && dry && !own) spark(c, WHEELS[c.burst][0], every(c, 'b', 26, dt), .6, WHEELS[c.burst][1]);
}
/* Bremsscheiben glühen beim harten Verzögern und kühlen auf der Geraden ab */
const GLOWG = [1, -1].map(s => new THREE.RingGeometry(.072, .168, 24).rotateY(s < 0 ? Math.PI : 0));
function brakeGlow(c, dt) {
  const b = c.br || (c.ax < -8 ? .8 : 0); c.bt = clamp((c.bt || 0) + (b * Math.max(0, c.v - 12) / 60 * 1.5 - (c.bt || 0) * .55) * dt, 0, 1); const u = c.o.userData, k = smooth(.1, .75, c.bt), on = k > .03 && u.near.visible && cam.position.distanceTo(c.o.position) < 30; if (!on) { if (u.gl?.[0].visible) u.gl.forEach(m => m.visible = false); return; }
  if (!u.gl) { u.gm = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }); u.gl = u.wheels.map(w => { const m = new THREE.Mesh(GLOWG[w.s > 0 ? 0 : 1], u.gm); m.position.z = w.s * (w.w / 2 - .088); m.castShadow = false; w.m.add(m); return m; }); }
  u.gl.forEach(m => m.visible = true); u.gm.color.setRGB(1.1 * k, .16 * k * k, .006 * k);
}
function fxStep(dt) {
  if (FX.on) { const p = FX.g.attributes.position, q = FX.g.attributes.q, w = FX.g.attributes.w; let on = false; for (let i = 0; i < PN; i++) { const o = FX.P[i]; if (!o || o.t > o.l) { q.array[i * 4 + 3] = 0; continue; } on = true; o.t += dt; const k = Math.exp(-dt * 2.2), f = o.t / o.l; o.vx *= k; o.vz *= k; o.vy *= Math.exp(-dt * 1.2); o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.w += o.q * dt; const sz = o.r + o.g * Math.sqrt(f); if (o.y0 != null) o.y = Math.max(o.y, o.y0 + sz * .3); p.setXYZ(i, o.x, o.y, o.z); q.setXYZW(i, o.c.r, o.c.g, o.c.b, o.a * Math.min(1, o.t * 14) * Math.max(0, 1 - f) ** 1.3 /* nie negativ: sonst ungültige Deckkraft, am iPhone eine volle Scheibe */); w.setXY(i, sz, o.w); } p.needsUpdate = q.needsUpdate = w.needsUpdate = true; FX.m.visible = FX.on = on; FX.m.material.uniforms.uH.value = rd.domElement.height * .5; FX.m.material.uniforms.uL.value = mix(.95, .62, clamp(G.w.cloud * .8, 0, 1)); if (!FX.m.parent) scene.add(FX.m); }
  if (FX.son) { const p = FX.sg.attributes.position, c = FX.sg.attributes.color; let on = false; for (let i = 0; i < SN; i++) { const o = FX.S[i]; if (!o || o.t > o.l) { for (let k = 0; k < 6; k++) { c.array[i * 6 + k] = 0; p.array[i * 6 + k] = 0; } continue; } on = true; o.t += dt; o.vy -= 9.8 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.y < o.y0) { o.y = o.y0; o.vy = Math.abs(o.vy) * .45; } const f = 1 - o.t / o.l, l = .016; p.setXYZ(i * 2, o.x, o.y, o.z); p.setXYZ(i * 2 + 1, o.x - o.vx * l, o.y - o.vy * l, o.z - o.vz * l); c.setXYZ(i * 2, 3 * f, 1.7 * f, .6 * f * f); c.setXYZ(i * 2 + 1, 1.1 * f * f, .3 * f * f, 0); } p.needsUpdate = c.needsUpdate = true; FX.sm.visible = FX.son = on; if (!FX.sm.parent) scene.add(FX.sm); }
}
function fxReset() { FX.P.length = FX.S.length = 0; FX.on = FX.son = true; }
