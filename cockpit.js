/* Cockpit aus Fahrersicht, eigener Entwurf. Eigene kleine Szene, wird über das Hauptbild gezeichnet.
   Ursprung = Auge des Fahrers, -z = nach vorne, x = rechts, Maße in Metern. */
function buildCockpit(c1, c2, renderer, c3 = c2, name = '') {
  // Handschuhnähte in der kräftigsten Teamfarbe, Ärmel in der Grundfarbe
  const viv = [c2, c3, c1].map(c => { const h = new THREE.Color(c).getHSL({}); return [h.s * (1 - Math.abs(h.l * 2 - 1)), c]; }).sort((a, b) => b[0] - a[0])[0][1], slv = '#' + new THREE.Color(c1).lerp(new THREE.Color('#000'), .3).getHexString();
  const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 2, .03, 6), V3 = (x, y, z) => new THREE.Vector3(x, y, z), R = rng(4);
  const key = new THREE.DirectionalLight('#ffe9c6', 2.6), amb = new THREE.HemisphereLight('#cfe4f5', '#2c2f2b', .7); S.add(key, key.target, amb, cam); key.layers.enable(1); amb.layers.enable(1); key.target.position.set(0, -.2, -.4);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -.75, right: .75, top: .75, bottom: -.75, near: .5, far: 4 }); key.shadow.bias = -.0008; key.shadow.normalBias = .004; key.shadow.radius = .25;
  // Oberflächen: Kohlefaser, Stoff, Gummi, Lack
  const carbonT = tex(64, 64, x => { for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { const w = (a + b) % 4 < 2, g = w ? x.createLinearGradient(a * 8, 0, a * 8 + 8, 0) : x.createLinearGradient(0, b * 8, 0, b * 8 + 8); g.addColorStop(0, w ? '#44484c' : '#2b2e31'); g.addColorStop(.5, w ? '#585d62' : '#363a3e'); g.addColorStop(1, w ? '#44484c' : '#2b2e31'); x.fillStyle = g; x.fillRect(a * 8, b * 8, 8, 8); } }, 1);
  const clothT = tex(64, 64, x => { x.fillStyle = '#b9b9b9'; x.fillRect(0, 0, 64, 64); for (let a = 0; a < 32; a++) for (let b = 0; b < 32; b++) { const v = 150 + ((a + b) % 2) * 50 + R() * 40 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(a * 2, b * 2, 2, 2); } }, 1);
  const dotT = tex(64, 64, x => { x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#e8e8e8'; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { x.beginPath(); x.arc(a * 16 + (b % 2) * 8 + 4, b * 16 + 8, 4.5, 0, 7); x.fill(); } }, 1);
  const Phy = o => new THREE.MeshPhysicalMaterial({ vertexColors: true, ...o }), Std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const carbon = Phy({ map: carbonT, roughness: .42, metalness: .2, clearcoat: .8, clearcoatRoughness: .2, envMapIntensity: .55 }), dull = Std({ map: carbonT, roughness: .75, envMapIntensity: .35 }), paint = Phy({ roughness: .4, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: .8 }), cloth = Std({ map: clothT, bumpMap: clothT, bumpScale: .6, roughness: .95, envMapIntensity: .3 }), rubber = Std({ map: dotT, bumpMap: dotT, bumpScale: 1, roughness: .88, envMapIntensity: .3 }), foam = Std({ roughness: 1, envMapIntensity: .2 }), metal = Std({ roughness: .32, metalness: .85 });
  // Gleichmäßige Texturgröße unabhängig von der Form
  const boxUV = (g, k) => { const p = g.attributes.position.array, n = g.attributes.normal.array, u = []; for (let i = 0; i < p.length; i += 9) { const a = Math.abs(n[i] + n[i + 3] + n[i + 6]), b = Math.abs(n[i + 1] + n[i + 4] + n[i + 7]), c = Math.abs(n[i + 2] + n[i + 5] + n[i + 8]); for (let j = 0; j < 9; j += 3) { const X = p[i + j], Y = p[i + j + 1], Z = p[i + j + 2]; a > b && a > c ? u.push(Z * k, Y * k) : b > c ? u.push(X * k, Z * k) : u.push(X * k, Y * k); } } g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); return g; };
  const add = (g, m, p = S, k = 58) => { const o = new THREE.Mesh(boxUV(g.done(), k), m); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const curve = P => new THREE.CatmullRomCurve3(P.map(p => V3(...p)));
  // Schlauch mit veränderlichem Radius und runden Enden
  const tube = (P, r, n = 40, s = 12, f) => { const c = curve(P), g = new THREE.TubeGeometry(c, n, r, s); if (f) { const p = g.attributes.position, q = V3(), v = V3(); for (let i = 0; i <= n; i++) { c.getPointAt(i / n, q); const k = f(i / n); for (let j = 0; j <= s; j++) { const h = i * (s + 1) + j; v.fromBufferAttribute(p, h).sub(q).multiplyScalar(k).add(q); p.setXYZ(h, v.x, v.y, v.z); } } g.computeVertexNormals(); } return g; };
  const cap = t => Math.sqrt(Math.max(.0004, 1 - Math.max(0, (.16 - t) / .16, (t - .84) / .16) ** 2));
  const band = (A, B, m) => { const n = 60, a = curve(A).getPoints(n), b = curve(B).getPoints(n), p = [], ix = []; a.forEach((q, i) => { p.push(q.x, q.y, q.z, b[i].x, b[i].y, b[i].z); if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }); let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const G2 = new Geo().add(g, m.col); m.mat.side = THREE.DoubleSide; const o = add(G2, m.mat, S, 58); return o; };

  // Cockpitöffnung: lackierte Außenhaut, Kante aus Kohlefaser, Polster, dunkle Innenwand
  const rim = [[-.36, -.2, .3], [-.36, -.205, -.08], [-.335, -.215, -.38], [-.255, -.225, -.62], [-.13, -.225, -.755], [0, -.222, -.785], [.13, -.225, -.755], [.255, -.225, -.62], [.335, -.215, -.38], [.36, -.205, -.08], [.36, -.2, .3]];
  const off = (k, y, z = 1) => rim.map(q => [q[0] * k, q[1] + y, q[2] * z]);
  band(rim.map(q => [q[0] * 1.42, q[1] - .1, q[2] * (q[2] < 0 ? 1.13 : 1)]), off(1.02, .004), { mat: paint, col: c1 });
  add(new Geo().add(tube(off(1, .002), .013, 90, 10), '#ffffff'), carbon);
  add(new Geo().add(tube([[-.335, -.2, .3], [-.335, -.2, -.05], [-.315, -.212, -.3]], .034, 30, 12, t => t > .8 ? cap(t) : 1), '#1c1e21').add(tube([[.335, -.2, .3], [.335, -.2, -.05], [.315, -.212, -.3]], .034, 30, 12, t => t > .8 ? cap(t) : 1), '#1c1e21'), foam);
  band(off(.97, -.004, .985), rim.map(q => [q[0] * .8, -.72, q[2] * .92]), { mat: dull, col: '#55595e' });
  { const f = new THREE.Mesh(new THREE.PlaneGeometry(.9, 1.4), new THREE.MeshStandardMaterial({ color: '#0b0c0d', roughness: 1 })); f.rotation.x = -Math.PI / 2; f.position.set(0, -.6, -.2); S.add(f); }
  band(rim.slice(2, 9).map(q => [q[0] * .82, -.315 - .05 * Math.abs(q[0]), Math.min(-.95, q[2] * 1.95)]), off(1.01, .006, 1.01).slice(2, 9), { mat: paint, col: c1 });
  /* Fahrzeugnase: wölbt sich vor dem Lenkrad in Teamfarbe nach vorne, dazu die Schultern links und rechts */
  { const grid = (f, u0, u1, nu, nv) => { const p = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...f(mix(u0, u1, i / nu), j / nv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; ix.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
    const Z = [-.62, -.78, -.95, -1.15, -1.4, -1.75, -2.2], Y = [-.172, -.139, -.133, -.149, -.187, -.26, -.38], X = [.285, .3, .285, .25, .205, .155, .12], at = (A, v) => { const t = v * (A.length - 1), i = Math.min(A.length - 2, t | 0), q = t - i, P = n => A[clamp(n, 0, A.length - 1)], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2); return b + .5 * q * (c - a + q * (2 * a - 5 * b + 4 * c - d + q * (3 * (b - c) + d - a))); };
    const nose = (u, v) => { const s = Math.abs(u); return [Math.sign(u) * at(X, v) * Math.min(1, s) ** .92, at(Y, v) - .028 * s * s - .19 * Math.max(0, s - .72) ** 1.5 * 3.2, at(Z, v)]; }, N = new Geo(), np = Phy({ roughness: .46, clearcoat: .55, clearcoatRoughness: .16, envMapIntensity: .42, side: THREE.DoubleSide });
    for (const [a, b, c, n] of [[-1.25, -.8, c2, 8], [-.8, -.74, c3, 2], [-.74, .74, c1, 26], [.74, .8, c3, 2], [.8, 1.25, c2, 8]]) N.add(grid(nose, a, b, n, 30), c);
    for (const s of [-1, 1]) N.add(grid((u, v) => { const x = mix(.27, .74, u), z = mix(-1.02, -.16, v); return [s * (x + .1 * v), -.215 - .11 * u ** 1.6 - .03 * (1 - v) - .05 * u * v, z + .1 * u]; }, 0, 1, 12, 14), c1);
    add(N, np); add(new Geo().box(.012, .045, .02, '#17191b', [0, -.112, -.93]).add(new THREE.SphereGeometry(.0125, 14, 10), '#17191b', { p: [0, -.088, -.932], s: [1, 1, 1.5] }), dull); // Kamerahalter auf der Nase
    if (name) { const T = tex(1024, 160, (x, w, h) => { x.clearRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle'; let z = 128; do x.font = `italic 800 ${z}px "Saira Condensed","Arial Narrow",sans-serif`; while (x.measureText(name).width > w - 30 && (z -= 6) > 30); x.fillStyle = c2; x.fillText(name, w / 2, h / 2 + 6); }), q = grid((u, v) => { const p = nose(u, mix(.11, .34, v)); p[1] += .0025; return p; }, -.62, .62, 24, 8), uv = []; for (let j = 0; j <= 8; j++) for (let i = 0; i <= 24; i++) uv.push(i / 24, j / 8); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const m = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ map: T, transparent: true, depthWrite: false, roughness: .4, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); m.receiveShadow = true; S.add(m); } // Teamname, vom Fahrer aus lesbar
  }
  // Kleine Windabweiser-Scheibe
  { const o = band(rim.slice(3, 8), rim.slice(3, 8).map(q => [q[0] * .94, q[1] + .034, q[2] + .035]), { mat: new THREE.MeshPhysicalMaterial({ color: '#9fb4bd', transparent: true, opacity: .1, roughness: .08, clearcoat: 1, depthWrite: false }), col: '#fff' }); o.castShadow = false; o.layers.set(1); } // Scheibe: eigene Ebene, wird nach der Strecke gezeichnet
  // Lenksäule und Träger
  add(new Geo().add(loft([[0, 0, 0, .34, .09], [.1, .012, 0, .24, .05]], 18), '#ffffff', { p: [0, -.285, -.6], r: [0, Math.PI / 2, 0] }).add(new THREE.CylinderGeometry(.021, .026, .13, 18), '#8a8f95', { p: [0, -.232, -.525], r: [1.25, 0, 0] }), dull);

  // Schutzbügel: breites Band am oberen Bildrand, das zur Mittelstrebe hin tiefer wird
  const lowE = [[-.5, .115, .3], [-.47, .15, .02], [-.4, .168, -.26], [-.27, .172, -.5], [-.13, .142, -.62], [-.045, .098, -.665], [0, .084, -.675], [.045, .098, -.665], [.13, .142, -.62], [.27, .172, -.5], [.4, .168, -.26], [.47, .15, .02], [.5, .115, .3]].map(q => [q[0], q[1] * .69, q[2]]);
  const upE = lowE.map(q => [q[0] * .93, Math.max(.4, q[1] + .24), q[2] + (q[2] < 0 ? .05 : 0)]), outE = lowE.map(q => [q[0] * 1.06, q[1] + .03, q[2] - (q[2] < 0 ? .045 : 0)]);
  band(lowE, upE, { mat: dull, col: '#5d6267' }); band(lowE, outE, { mat: dull, col: '#3b3f43' }); add(new Geo().add(tube(lowE, .0075, 110, 10), '#74797e'), dull);
  add(new Geo().add(tube(lowE.slice(1, 12).map(q => [q[0] * .985, q[1] + .021, q[2] + .012]), .0022, 90, 6), viv), paint);
  const pyl = tube([[0, -.225, -.9], [0, -.08, -.865], [0, .01, -.765], [0, .066, -.675]], .0085, 26, 12, t => 1 + 1.6 * smooth(.66, 1, t) + .7 * smooth(.25, 0, t)); add(new Geo().add(pyl, '#80858a'), dull);
  // Befestigungsschrauben und Kamerakapsel am Knoten
  { const g = new Geo(); for (const x of [-.2, .2, -.33, .33]) g.add(new THREE.CylinderGeometry(.005, .005, .004, 6), '#9aa0a5', { p: [x, .16, Math.abs(x) > .3 ? -.37 : -.545], r: [1.35, 0, 0] }); add(g, metal); }

  // Rückspiegel: mittig im Bügel
  const rt = new THREE.WebGLRenderTarget(512, 144), rear = new THREE.PerspectiveCamera(22, 512 / 144, .5, 1800), glass = new THREE.MeshBasicMaterial({ map: rt.texture, color: '#dfe6ea' });
  { const g = new THREE.Group(); g.position.set(0, .0865, -.5); g.rotation.x = .14; g.scale.setScalar(.78); const shp = (w, h, r) => { const p = new THREE.Shape(), x = w / 2, y = h / 2; p.moveTo(-x + r, -y); p.lineTo(x - r, -y); p.absarc(x - r, 0, y, -Math.PI / 2, Math.PI / 2); p.lineTo(-x + r, y); p.absarc(-x + r, 0, y, Math.PI / 2, Math.PI * 1.5); return p; };
    add(new Geo().add(new THREE.ExtrudeGeometry(shp(.262, .056, .028), { depth: .008, bevelSize: .003, bevelThickness: .003, bevelSegments: 3, curveSegments: 20 }), '#ffffff', { p: [0, 0, -.012] }), carbon, g);
    const m = new THREE.ShapeGeometry(shp(.252, .046, .023), 24), p = m.attributes.position, u = m.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, 1 - (p.getX(i) / .252 + .5), .5 + p.getY(i) / .252 * 3.55 * .98); const q = new THREE.Mesh(m, glass); q.position.z = .0005; g.add(q); S.add(g); }

  // Lenkrad: Kohlefaserplatte, Gummigriffe, Schaltwippen, Knöpfe mit Beschriftung
  const W = new THREE.Group(), tilt = new THREE.Group(); tilt.position.set(0, -.155, -.42); tilt.rotation.x = -.32; tilt.add(W); S.add(tilt);
  const sh = new THREE.Shape(); sh.moveTo(-.1, .064); sh.lineTo(.1, .064); sh.quadraticCurveTo(.13, .063, .134, .04); sh.lineTo(.124, -.008); sh.lineTo(.13, -.045); sh.quadraticCurveTo(.126, -.066, .1, -.07); sh.lineTo(.052, -.088); sh.lineTo(-.052, -.088); sh.lineTo(-.1, -.07); sh.quadraticCurveTo(-.126, -.066, -.13, -.045); sh.lineTo(-.124, -.008); sh.lineTo(-.134, .04); sh.quadraticCurveTo(-.13, .063, -.1, .064);
  add(new Geo().add(new THREE.ExtrudeGeometry(sh, { depth: .012, bevelSize: .0045, bevelThickness: .0045, bevelSegments: 4, curveSegments: 10 }), '#ffffff', { p: [0, 0, -.01] }), carbon, W, 64);
  add(new Geo().add(loft([[0, 0, 0, .176, .106], [.007, 0, 0, .168, .098]], 40, .3), '#ffffff', { p: [0, .003, .006], r: [0, -Math.PI / 2, 0] }), new THREE.MeshStandardMaterial({ color: '#0d0e10', roughness: .5 }), W);
  const grip = new Geo(); for (const s of [-1, 1]) grip.add(tube([[s * .124, .058, .002], [s * .144, .047, .004], [s * .153, .015, .005], [s * .15, -.03, .005], [s * .138, -.064, .003], [s * .12, -.066, .001]], .0148, 40, 16, t => (.82 + .2 * Math.sin(t * Math.PI) + .035 * Math.cos(t * 44)) * Math.sqrt(Math.max(.0004, 1 - Math.max(0, (.09 - t) / .09, (t - .91) / .09) ** 2))), '#2b2d30'); add(grip, rubber, W, 90);
  const pad = new Geo(); for (const s of [-1, 1]) pad.box(.052, .044, .003, '#d5d8da', [s * .117, .02, -.034], [0, s * .22, 0]).box(.044, .02, .003, '#9aa0a5', [s * .1, -.05, -.034], [0, s * .2, 0]); add(pad, metal, W);
  const btn = new Geo(), met = new Geo(), B = [[-.108, .043, '#e23a2e'], [-.108, .017, '#f2f1ea'], [-.108, -.012, '#1f7fd0'], [.108, .043, '#f0b71f'], [.108, .017, '#2fa65a'], [.108, -.012, '#e06a1c'], [-.036, -.064, '#7a4fc0'], [.036, -.064, '#f2f1ea']];
  for (const [x, y, c] of B) { met.add(new THREE.TorusGeometry(.0088, .0016, 8, 24), '#5a5f64', { p: [x, y, .0072] }); btn.add(new THREE.CylinderGeometry(.0066, .0074, .0062, 22), c, { p: [x, y, .0098], r: [Math.PI / 2, 0, 0] }).add(new THREE.SphereGeometry(.0066, 18, 8, 0, 7, 0, 1.1), c, { p: [x, y, .0104], r: [Math.PI / 2, 0, 0], s: [1, .5, 1] }); }
  for (const x of [-.076, 0, .076]) { met.add(new THREE.CylinderGeometry(.0112, .0128, .011, 20), '#3a3e43', { p: [x, -.066 + (x ? .004 : -.004), .0115], r: [Math.PI / 2, 0, 0] }); for (let k = 0; k < 12; k++) met.box(.0016, .0016, .01, '#6a7076', [x + Math.cos(k * .5236) * .0119, -.066 + (x ? .004 : -.004) + Math.sin(k * .5236) * .0119, .0115]); btn.box(.0016, .0085, .001, '#ffffff', [x, -.061 + (x ? .004 : -.004), .0174], [0, 0, 0]); }
  for (const [x, y] of [[-.118, .056], [.118, .056], [-.094, -.036], [.094, -.036]]) met.add(new THREE.CylinderGeometry(.0026, .0026, .002, 6), '#9aa0a5', { p: [x, y, .0078], r: [Math.PI / 2, 0, 0] });
  add(btn, Std({ roughness: .38, envMapIntensity: .6 }), W); add(met, metal, W);
  { const l = tex(1160, 640, (x, w, h) => { x.clearRect(0, 0, w, h); x.font = '700 21px "Saira Condensed",Arial,sans-serif'; x.textAlign = 'center'; x.fillStyle = '#e9ebec'; const at = (t, a, b) => x.fillText(t, w / 2 + a * 4000, h / 2 - b * 4000); at('FUNK', -.108, .0275); at('MARKE', -.108, .0005); at('TRINK', -.108, -.0275); at('LIMIT', .108, .0275); at('OK', .108, .0005); at('BOX', .108, -.0275); at('SEITE', -.036, -.0795); at('LICHT', .036, -.0795); x.font = '700 19px "Saira Condensed",Arial,sans-serif'; x.fillStyle = '#ffcf3a'; at('DIFF', -.076, -.0855); at('BREMSE', .076, -.0855); }), m = new THREE.Mesh(new THREE.PlaneGeometry(.29, .16), new THREE.MeshBasicMaterial({ map: l, transparent: true, depthWrite: false, color: '#cfd2d4' })); m.position.z = .0068; W.add(m); }
  // Anzeige und Schaltlichter
  const cv = document.createElement('canvas'); cv.width = 960; cv.height = 510; const x = cv.getContext('2d'); x.scale(1.5, 1.5); // wird als eigene Ebene in voller Handyauflösung über das 3D-Bild gelegt, siehe fit()
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.158, .084), new THREE.MeshBasicMaterial({ color: '#050708', toneMapped: false })); scr.position.set(0, .0005, .0135); W.add(scr);
  const leds = [], lg = new THREE.SphereGeometry(.0037, 12, 8); for (let i = 0; i < 15; i++) { const m = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ toneMapped: false })); m.position.set((i - 7) * .0104, .0512, .0135); m.scale.z = .5; W.add(m); leds.push(m); }
  const LC = i => i < 5 ? '#26e06a' : i < 10 ? '#ff2f26' : '#4a7dff', DARK = new THREE.Color('#15181a'), LCOL = leds.map((_, i) => new THREE.Color(LC(i)));

  // Hände: Handrücken außen, Daumen vorne auf dem Lenkrad, Finger greifen nach hinten
  const HG = gloveGeo(), hm = gloveMat(viv), GP = [.146, 0, .012], hands = [];
  for (const s of [-1, 1]) {
    // Drehpunkt am Griff, damit die Hand beim Einlenken nachgeben kann
    const piv = new THREE.Group(), H = new THREE.Group(); piv.position.set(s * GP[0], GP[1], GP[2]); H.position.set(-s * GP[0], -GP[1], -GP[2]); piv.add(H); W.add(piv); piv.userData.s = s; hands.push(piv);
    const h = new THREE.Mesh(s > 0 ? HG.r : HG.l, hm); h.castShadow = h.receiveShadow = true; H.add(h);
    // Bund mit gestricktem Bündchen und Klettriegel; oval im Querschnitt
    const o = k => HG.WR.map((v, i) => v - HG.D[i] * k), M4 = new THREE.Matrix4().makeBasis(V3(...HG.D), V3(...HG.BK), V3(...HG.LAT)).setPosition(V3(...HG.WR)), put = g => { g.applyMatrix4(M4); if (s < 0) { g.scale(-1, 1, 1); const x = g.index; for (let i = 0; i < x.count; i += 3) { const q = x.getX(i); x.setX(i, x.getX(i + 1)); x.setX(i + 1, q); } g.computeVertexNormals(); } return g; };
    const kn = new Geo(), sec = []; for (let i = 0; i <= 26; i++) { const t = i / 26, r = i % 2 ? .0012 : 0; sec.push([-.022 - t * .032, 0, 0, .0605 + t * .006 + r, .0405 + t * .012 + r]); } sec.push([-.0535, 0, 0, .052, .042]); kn.add(put(loft(sec, 40, .9)), '#24272b'); add(kn, cloth, H, 170);
    const st = new Geo().add(put(loft([[-.0155, 0, 0, .061, .043], [-.017, 0, 0, .0685, .0485], [-.0345, 0, 0, .0695, .0505], [-.036, 0, 0, .064, .0455]], 40, .9)), viv), tab = new THREE.BoxGeometry(.0125, .0022, .021, 1, 1, 6); { const p = tab.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) + .005; p.setXYZ(i, p.getX(i) - .0275, p.getY(i) + .0262 - z * z * 22, z); } } st.add(put(tab), '#e4e2db'); add(st, cloth, H, 170);
  }
  const pr = []; for (let i = 0; i <= 26; i++) { const t = i / 26; pr.push(new THREE.Vector2(mix(.05, .0275, t) * (1 + .055 * Math.sin(t * 41) * (1 - t * .4) + .03 * Math.sin(t * 17 + 1)), t - .5)); }
  const arms = [-1, 1].map(s => { const L = new THREE.LatheGeometry(pr, 22); L.computeVertexNormals(); const o = add(new Geo().add(L, slv).add(new THREE.CylinderGeometry(.0415, .0428, .03, 22), '#d9d6cd', { p: [0, -.06, 0] }), cloth, S, 60); o.material = cloth; o.userData.s = s; return o; });

  const a = V3(), b = V3(), fd = V3(), up = V3(0, 1, 0); let hs = 0, auto = false, soft = 0, rot = 0, look = 0, bx = 0, bz = 0, n = 0, dt2 = 0, blink = 0;
  function screen(d) {
    const F = (z, w = 700) => `${w} ${z}px "Saira Condensed","Arial Narrow",sans-serif`, t = (s, px, py, z, c = '#f3f5f4', al = 'center') => { x.font = F(z); x.textAlign = al; x.fillStyle = c; x.fillText(s, px, py); }, GR = '#8b979c'; blink++;
    const inv = d.lim && blink % 8 < 5; x.fillStyle = inv ? '#ffd21f' : '#050708'; x.fillRect(0, 0, 640, 340);
    if (d.lim) { const c = inv ? '#111' : '#ffd21f'; t('LIMITER', 320, 78, 72, c); t(d.kmh, 320, 214, 150, c); t('km/h', 320, 252, 34, c); t(d.tyre, 320, 314, 56, c); }
    else {
      x.strokeStyle = '#2c3438'; x.lineWidth = 3; x.beginPath(); for (const [q, w, e, r] of [[214, 8, 214, 236], [426, 8, 426, 236], [8, 236, 632, 236], [214, 144, 426, 144], [8, 118, 214, 118], [426, 118, 632, 118]]) { x.moveTo(q, w); x.lineTo(e, r); } x.stroke();
      t(d.gear, 320, 130, 158); t('REIFEN', 320, 168, 21, GR); t(d.tp, 320, 224, 62, d.tpc); t('KM/H', 18, 30, 21, GR, 'left'); t(d.kmh, 200, 102, 82, '#f3f5f4', 'right'); t('POSITION', 440, 30, 21, GR, 'left'); t(d.pos, 622, 102, 82, '#f3f5f4', 'right');
      t(d.lapT || 'RUNDE', 18, 148, 21, GR, 'left'); t(d.lapN, 200, 216, 66, '#f3f5f4', 'right'); t('DELTA', 440, 148, 21, GR, 'left'); t(d.delta || '–', 622, 214, 58, d.delta ? d.dc : GR, 'right');
      t(d.time, 18, 288, 42, '#f3f5f4', 'left'); t(d.pct, 626, 296, 58, d.tc, 'right'); { const q = 626 - x.measureText(d.pct).width - 42; x.lineWidth = 8; x.strokeStyle = d.tc; x.beginPath(); x.arc(q, 275, 25, 0, 7); x.stroke(); t(d.tl, q, 288, 36); } if (d.note) { x.fillStyle = d.nc || '#ff5a1f'; x.fillRect(214, 250, 166, 44); t(d.note, 297, 283, d.note.length > 9 ? 25 : d.note.length > 6 ? 29 : 32, '#190800'); } else if (d.drs) { x.fillStyle = '#26e06a'; x.fillRect(236, 250, 108, 44); t('DRS', 290, 285, 38, '#06210f'); }
      x.fillStyle = '#20272a'; x.fillRect(18, 312, 604, 16); x.fillStyle = d.tc; x.fillRect(18, 312, 604 * d.bat, 16);
    }
    const lit = Math.round(d.rpm * 15), fl = d.rpm > .985 && blink % 2; leds.forEach((m, i) => m.material.color.copy(d.lim ? (blink % 4 < 2 === i % 2 < 1 ? LCOL[12] : DARK) : i < lit && !fl ? LCOL[i] : DARK));
  }
  return {
    scene: S, cam, W, cv,
    // Unterkante des Rückspiegels am Bildschirm, darunter stehen die Mitteilungen
    mirY(h) { a.set(0, .0865 - .0315 * .78, -.5).project(cam); return (1 - a.y) / 2 * h; },
    // Anzeige perspektivisch genau auf den Bildschirm im Lenkrad legen
    fit(w, h) {
      const q = [[-.079, .042], [.079, .042], [.079, -.042], [-.079, -.042]].map(([px, py]) => { a.set(px, py + .0005, .0137).applyMatrix4(W.matrixWorld).project(cam); return [(a.x + 1) / 2 * w, (1 - a.y) / 2 * h]; }), [p0, p1, p2, p3] = q;
      const dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0], dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1], sx = p0[0] - p1[0] + p2[0] - p3[0], sy = p0[1] - p1[1] + p2[1] - p3[1], D = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / D, k = (dx1 * sy - sx * dy1) / D, U = 320, V = 170;
      const m = [(p1[0] - p0[0] + g * p1[0]) / U, (p1[1] - p0[1] + g * p1[1]) / U, 0, g / U, (p3[0] - p0[0] + k * p3[0]) / V, (p3[1] - p0[1] + k * p3[1]) / V, 0, k / V, 0, 0, 1, 0, p0[0], p0[1], 0, 1]; cv.style.transform = `matrix3d(${m.map(v => +v.toFixed(7)).join()})`;
    }, free() { rt.dispose(); key.shadow.map?.dispose(); S.traverse(m => { m.geometry?.dispose(); if (m.material) { m.material.map?.dispose(); m.material.dispose(); } }); }, off: { x: .42, y: .93 },
    update(p, main, dt, rd, scene, data, quick) {
      const au = !!(p.pit && !p.pit.man && p.pit.st !== 'man'); if (au !== auto) { auto = au; soft = 1; } soft = Math.max(0, soft - dt * 1.6); // beim Wechsel zwischen Fahrer und Automatik weich überblenden
      rot += ((au ? p.wa || 0 : clamp(p.st || 0, -1, 1) * clamp(26 / Math.max(14, p.v), .42, 1.12)) - rot) * Math.min(1, dt * mix(26, 5, soft)); W.rotation.z = -rot;
      look += (clamp((p.r || 0) * .09, -.11, .11) - look) * Math.min(1, dt * 7); bx += (clamp((p.ay || 0) * -.0006, -.022, .022) - bx) * Math.min(1, dt * 7); bz += (clamp((p.ax || 0) * .0006, -.03, .012) - bz) * Math.min(1, dt * 7);
      hs += ((p.gy || 0) - hs) * Math.min(1, dt * 5); const j = p.v > 5 ? .0005 * Math.min(1, p.v / 40) : 0; cam.position.set(bx, clamp((hs - (p.gy || 0)) * .45, -.012, .012) + (Math.random() - .5) * j, bz); // Kopf bleibt träge, das Cockpit hebt und senkt sich
      cam.rotation.set(-.075, -look, 0, 'YXZ'); cam.fov = 44 + p.v * .025; // eigener Bildwinkel, unabhängig von der Strecke
      cam.aspect = main.aspect; cam.updateProjectionMatrix();
      const Ch = Math.cos(p.h), Sh = Math.sin(p.h); key.position.set((-78 * Sh + 52 * Ch) / 80, 1.12, -.4 - (78 * Ch + 52 * Sh) / 80); // Sonne dreht sich mit der Fahrtrichtung
      W.updateWorldMatrix(true, false); arms.forEach((m, i) => { const s = m.userData.s, P = hands[i], hi = Math.max(0, rot * -s), lo = Math.max(0, rot * s); // hi: diese Hand geht nach oben
        P.rotation.set(0, 0, rot * (hi > 0 ? .62 : .3)); P.updateWorldMatrix(false, true); const M = P.children[0].matrixWorld;
        a.set(s * (HG.WR[0] - HG.D[0] * .046), HG.WR[1] - HG.D[1] * .046, HG.WR[2] - HG.D[2] * .046).applyMatrix4(M); fd.set(-s * HG.D[0], -HG.D[1], -HG.D[2]).transformDirection(M);
        b.set(s * (.34 + .1 * hi), -.58 + .12 * hi, .06 + .1 * hi).sub(a); const l = b.length(); b.normalize().lerp(fd, Math.min(.6, .5 * hi + .3 * lo)).normalize().multiplyScalar(l).add(a); // Unterarm möglichst in einer Linie mit der Hand
        m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(up, a.clone().sub(b).normalize()); m.scale.set(1, l, 1); });
      dt2 -= dt; if (dt2 <= 0) { dt2 = .07; screen(data()); }
      if (n++ % (quick ? 5 : 3) === 0) { const y = p.o.position.y; rear.position.set(p.x - Ch * 2.9, y + 1.15, p.z - Sh * 2.9); rear.lookAt(p.x - Ch * 40, y + .2 - 37 * data.slope, p.z - Sh * 40); const au = rd.shadowMap.autoUpdate; rd.shadowMap.autoUpdate = false; rd.setRenderTarget(rt); rd.clear(); rd.render(scene, rear); rd.setRenderTarget(null); rd.shadowMap.autoUpdate = au; }
    },
    light(g, env) { key.intensity = mix(3.1, .45, g); amb.intensity = mix(.7, .85, g); if (env) S.environment = env; }, screen
  };
}
