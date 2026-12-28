'use strict';
/* Rennhandschuhe: Die Hand entsteht aus Knochenstücken, die weich ineinander übergehen (Abstandsfeld), und wird daraus als eine Haut vernetzt.
   Rechte Hand im Lenkradsystem (x außen, y oben, z zum Fahrer), die linke ist gespiegelt. Maße in Metern. */
const gloveGeo = (() => {
  let G; const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nor = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // Skelett
  const WR = [.2085, -.06, .058], MC = [[.1805, .0345, .001], [.1845, .0145, -.005], [.1845, -.0065, -.005], [.181, -.0265, 0]], FR = [.0104, .0107, .0102, .0091], TH = [[.199, -.036, .05], [.1785, -.007, .0425], [.1565, .0145, .0352], [.1385, .0305, .0282]];
  const FI = MC.map((m, i) => { const y = m[1], k = [1, 1.05, 1, .88][i]; return [m, [.1685, y + .001, -.0322 * k], [.1435, y + .0012, -.0292], [.1285, y, -.0185]]; });
  const D = nor(sub([.183, .004, -.003], WR)), BK = nor([.93, .16, .5]), LAT = nor(crs(D, BK));
  // Abstand zu einem Kegelstück
  const cone = (x, y, z, a, b, ra, rb) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2]; let t = (px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz); t = t < 0 ? 0 : t > 1 ? 1 : t; const dx = px - ux * t, dy = py - uy * t, dz = pz - uz * t; return Math.sqrt(dx * dx + dy * dy + dz * dz) - ra - (rb - ra) * t; };
  const sm = (a, b, k) => { const h = k - Math.abs(a - b); return h > 0 ? Math.min(a, b) - h * h / (4 * k) : Math.min(a, b); };
  const wr = q => WR.map((v, i) => v + LAT[i] * q), palm = MC.map((m, i) => [wr((i - 1.5) * .0105), m.map((v, j) => v - D[j] * .004), .0165, [.0122, .0128, .0125, .0118][i]]);
  const thumb = (x, y, z) => sm(sm(cone(x, y, z, TH[0], TH[1], .0165, .0138), cone(x, y, z, TH[1], TH[2], .0132, .0116), .006), cone(x, y, z, TH[2], TH[3], .0118, .0098), .004);
  const grip = (x, y, z) => cone(x, y, z, [.146, .05, .004], [.146, -.055, .004], .0148, .0148);
  // Glatte Grundform
  const base = (x, y, z) => {
    let h = 1; for (const p of palm) h = sm(h, cone(x, y, z, p[0], p[1], p[2], p[3]), .012);
    h = sm(h, cone(x, y, z, wr(-.011), wr(-.011).map((v, i) => v - D[i] * .035), .0172, .0175), .012); h = sm(h, cone(x, y, z, wr(.011), wr(.011).map((v, i) => v - D[i] * .035), .0172, .0175), .012);
    let f = 1; for (let i = 0; i < 4; i++) { const q = FI[i], r = FR[i], a = sm(sm(cone(x, y, z, q[0], q[1], r * 1.1, r), cone(x, y, z, q[1], q[2], r * 1.02, r * .94), .003), cone(x, y, z, q[2], q[3], r * .95, r * .84), .003); f = sm(f, a, .0022); }
    h = sm(h, f, .007); h = sm(h, cone(x, y, z, [.183, .004, .033], [.183, .014, .013], .0105, .0095), .012); // Hautfalte zwischen Daumen und Zeigefinger
    return sm(h, thumb(x, y, z), .0085);
  };
  // Falten an den Gelenken, Polster auf den Knöcheln
  const JO = [[TH[1], nor(sub(TH[2], TH[0])), .0006], [TH[2], nor(sub(TH[3], TH[1])), .00055], [WR.map((v, i) => v - D[i] * .012), D, .0011]]; FI.forEach(q => JO.push([q[1], nor(sub(q[2], q[0])), .0008], [q[0].map((v, i) => i === 2 ? v - .013 : v), [-.2, 0, -.98], .0006]));
  const PAD = MC.map((m, i) => m.map((v, j) => v + BK[j] * (FR[i] + .003) + D[j] * .001));
  const knob = (x, y, z) => { let d = 1; for (let i = 0; i < 4; i++) d = Math.min(d, Math.hypot(x - PAD[i][0], (y - PAD[i][1]) * 1.12, (z - PAD[i][2]) * .72)); return .0072 - d; };
  const full = (x, y, z) => { let h = base(x, y, z); if (h > .012 || h < -.012) return h; for (const [c, d, a] of JO) { const px = x - c[0], py = y - c[1], pz = z - c[2], r2 = px * px + py * py + pz * pz; if (r2 < .0012) { const t = px * d[0] + py * d[1] + pz * d[2]; h += a * Math.exp(-r2 / .00034) * (.65 * Math.sin(t * 1150 + Math.sin(y * 260 + x * 190) * 2.2) + .45 * Math.sin(t * 720 - z * 240 + 1.3)); } } h += .00035 * Math.sin(x * 330 + y * 210) * Math.sin(z * 290 - y * 170); return h - .0014 * smooth(-.0004, .0014, knob(x, y, z)); };
  // Knöchellinie: Lage der Fingergrundgelenke quer über die Hand
  const KN = MC.map(m => { const v = sub(m, WR); return [dot(v, LAT), dot(v, D)]; }).sort((a, b) => a[0] - b[0]), edge = l => { if (l <= KN[0][0]) return KN[0][1]; for (let i = 1; i < 4; i++) if (l < KN[i][0]) return mix(KN[i - 1][1], KN[i][1], (l - KN[i - 1][0]) / (KN[i][0] - KN[i - 1][0])); return KN[3][1]; };
  const make = () => {
    const q = .0017, o = [.108, -.112, -.052], n = [80, 104, 90], [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz).fill(1), id = (i, j, k) => (k * ny + j) * nx + i, B = 5, P = [], ix = [], vi = new Int32Array(nx * ny * nz).fill(-1);
    // Grobe Vorprüfung, damit nur Zellen nahe der Oberfläche gerechnet werden
    for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) { const d = base(o[0] + (i + B / 2) * q, o[1] + (j + B / 2) * q, o[2] + (k + B / 2) * q), far = Math.abs(d) > B * q * .95 + .003; for (let c = k; c < Math.min(nz, k + B); c++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) F[id(a, b, c)] = far ? d : full(o[0] + a * q, o[1] + b * q, o[2] + c * q); }
    const E = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const v = []; let m = 0; for (let c = 0; c < 8; c++) { v[c] = F[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; if (v[c] < 0) m |= 1 << c; } if (!m || m === 255) continue;
      let x = 0, y = 0, z = 0, c = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += mix(a & 1, b & 1, t); y += mix(a >> 1 & 1, b >> 1 & 1, t); z += mix(a >> 2, b >> 2, t); c++; }
      vi[id(i, j, k)] = P.length / 3; P.push(o[0] + (i + x / c) * q, o[1] + (j + y / c) * q, o[2] + (k + z / c) * q);
    }
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s = F[id(i, j, k)] < 0; for (const [e, u, w] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]]]) { if (s === F[id(i + e[0], j + e[1], k + e[2])] < 0) continue; const g = (a, b) => vi[id(i - u[0] * a - w[0] * b, j - u[1] * a - w[1] * b, k - u[2] * a - w[2] * b)], A = g(0, 0), Bq = g(1, 0), C = g(1, 1), Dq = g(0, 1); if (A < 0 || Bq < 0 || C < 0 || Dq < 0) continue; s ? ix.push(A, Bq, C, A, C, Dq) : ix.push(A, C, Bq, A, Dq, C); } }
    const N = [], PN = [], e = .0006, nrm = (f, x, y, z) => nor([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]), tu = nor(sub(TH[2], TH[1])), tv = nor(crs(tu, [.25, .1, .96]));
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2], a = nrm(full, x, y, z), b = nrm(base, x, y, z); N.push(...a);
      // Felder für die Flächen: positiv = innerhalb, Einheit Meter
      const w = [x - WR[0], y - WR[1], z - WR[2]], al = dot(w, D), kn = al - edge(dot(w, LAT)), back = Math.min((dot(b, BK) - .34) * .022, al + .002, -.0115 - kn, cone(x, y, z, TH[1].map((v, i) => v - D[i] * .004), TH[2], .0165, .0165));
      const t = [x - TH[1][0], y - TH[1][1], z - TH[1][2]], len = dot(t, tu), sd = dot(t, tv), dT = thumb(x, y, z), tp = Math.min(.0056 - Math.abs(sd) - Math.max(0, len - .012) * .1, len + .009, .029 - len, dot(b, [.25, .1, .96]) * .02, .004 - dT);
      let ao = 1; for (const h of [.004, .01]) ao *= clamp(.35 + .65 * Math.min(full(x + a[0] * h, y + a[1] * h, z + a[2] * h), grip(x + a[0] * h, y + a[1] * h, z + a[2] * h) + .001) / h, .25, 1); PN.push(back, tp, knob(x, y, z), ao);
    }
    const mk = s => { const g = new THREE.BufferGeometry(), f = a => s > 0 ? a : a.map((v, i) => i % 3 ? v : -v), t = s > 0 ? ix : ix.map((v, i) => i % 3 === 1 ? ix[i + 1] : i % 3 === 2 ? ix[i - 1] : v); g.setAttribute('position', new THREE.Float32BufferAttribute(f(P), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(f(N), 3)); g.setAttribute('pn', new THREE.Float32BufferAttribute(PN, 4)); g.setIndex(t); return g; };
    return { l: mk(-1), r: mk(1), WR, D, LAT, BK };
  };
  return () => G ||= make();
})();
// Stoff, Leder, Nähte und Polster mit Relief
function gloveMat(c1) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .85, envMapIntensity: .9 }), C = c => ({ value: new THREE.Color(c) }), U = { cD: C('#474c53'), cL: C('#efede6'), cR: C(c1) };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 pn; varying vec4 vPn; varying vec3 vOp, vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPn = pn; vOp = position; vOn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 cD, cL, cR; varying vec4 vPn;\n' + PBR_FN.replace('varying vec4 vRg;', '') + `
      float gH, gR; vec3 gC;
      // Naht: Wulst auf der Kante, daneben eine Stichreihe
      float ridge( float f, float w ) { return exp( - f * f / ( w * w ) ); }
      void glove() {
        float px = fwidth( vPn.x ) + 1e-5, py = fwidth( vPn.y ) + 1e-5, pz = fwidth( vPn.z ) + 1e-5, L = smoothstep( - px, px, vPn.x ), T = smoothstep( - py, py, vPn.y ), K = smoothstep( - pz, pz, vPn.z - .0006 );
        vec2 u = flat2( vOp ); float dk = detail( vOp * 900. ), dl = detail( vOp * 620. ), gr = vn3( vOp * 900. ), big = vn3( vOp * 120. );
        float rib = .5 + .5 * sin( ( u.x + u.y ) * 3900. ), rb2 = .5 + .5 * sin( ( u.x - u.y ) * 3900. );
        gC = cD * ( .8 + .35 * big + .3 * ( gr - .5 ) * dk ); gH = gr * .00016 * dk; gR = .78 + .14 * gr;
        gC = mix( gC, cL * ( .86 + .14 * big ) * ( 1. - .16 * dl * ( 1. - rib * rb2 ) ), L ); gH = mix( gH, rib * rb2 * .00022 * dl, L ); gR = mix( gR, .92, L );
        gC = mix( gC, cR * ( .9 + .2 * big ), T ); gH = mix( gH, .0005 + gr * .00008 * dk, T ); gR = mix( gR, .62, T );
        vec2 hx = u * 520.; float dot1 = smoothstep( .32, .2, length( fract( hx + vec2( .5 * mod( floor( hx.y ), 2. ), 0. ) ) - .5 ) ); gC = mix( gC, cD * ( .55 + .5 * dot1 ), K ); gH = mix( gH, .0003 + dot1 * .0002, K ); gR = mix( gR, .42, K );
        float dash = smoothstep( .28, .36, abs( fract( dot( vOp, vec3( .35, 1., - .9 ) ) * 330. ) - .5 ) * 2. ), s1 = ridge( vPn.x, .0008 ), s2 = ridge( vPn.y, .0006 ), st = max( ridge( vPn.x - .0025, .00042 ), ridge( vPn.y - .0019, .00036 ) * T ) * dash;
        gC = mix( gC, cR * .85, s1 * .95 ); gC = mix( gC, cD * .6, s2 * .8 ); gH += .0007 * s1 + .0003 * s2 + .00022 * st; gC = mix( gC, mix( cD, vec3( .9 ), T ), st * .75 ); gR = mix( gR, .55, max( s1, s2 ) );
        gC *= mix( .5, 1., vPn.w );
      }`).replace('#include <map_fragment>', 'glove(); diffuseColor.rgb = gC;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
      .replace('#include <normal_fragment_maps>', '{ vec3 a = dFdx( - vViewPosition ), b = dFdy( - vViewPosition ), r1 = cross( b, normal ), r2 = cross( normal, a ); float dt = dot( a, r1 ); normal = normalize( abs( dt ) * normal - sign( dt ) * ( dFdx( gH ) * r1 + dFdy( gH ) * r2 ) ); }')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vPn.w; reflectedLight.indirectSpecular *= vPn.w * vPn.w;');
  };
  return m;
}
