/* Strecke berechnen, Welt aufbauen, Autos modellieren. Benutzt THREE (UMD). */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrapA = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const mod = (a, n) => ((a % n) + n) % n;
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

/* ---------- Fahrphysik, gemeinsam für Spieler und Gegner ---------- */
const PH = {
  // An echten Pole-Zeiten 2026 ausgerichtet (Spielberg, Silverstone, Suzuka, Monaco): A = mechanischer Grip, B = Abtrieb, BK = Anteil des Abtriebs beim Bremsen
  A: 18, B0: .006, B: .006, BK: .75, power: 930, D0: .00116, drag: .00116,
  // Werte je Strecke: df = Abtrieb (1 = mittlere Flügelstellung). Weniger Abtrieb bringt weniger Luftwiderstand und umgekehrt
  set(car = {}) { const f = car.df ?? 1; this.B = this.B0 * f; this.drag = this.D0 * (.55 + .45 * f); },
  lat(v, g) { return (this.A + this.B * v * v) * g; },
  brake(v, g) { return (this.A * .95 + this.BK * this.B * v * v) * g + this.drag * v * v; },
  accel(v, g, pw = 1, dr = 1) { return Math.min(this.power * pw / Math.max(v, 8), (11 + .0035 * v * v) * g) - this.drag * dr * v * v; }
};

/* ---------- Strecke ---------- */
class Track {
  constructor(d) {
    PH.set(d.car); this.d = d; this.w = d.width; const hw = this.hw = d.width / 2;
    const c = new THREE.CatmullRomCurve3(d.points.map(p => new THREE.Vector3(p[0], p[2], p[1])), true, 'centripetal');
    c.arcLengthDivisions = 3000;
    const N = this.N = Math.round(c.getLength() / 4 / 16) * 16, P = c.getSpacedPoints(N);
    const F = () => new Float32Array(N), X = this.X = F(), Z = this.Z = F(), Y = this.Y = F(), H = this.H = F(), K = this.K = F();
    for (let i = 0; i < N; i++) { X[i] = P[i].x; Z[i] = P[i].z; Y[i] = P[i].y; }
    const I = this.I = i => mod(i, N);
    this.blur(Y, 6);
    let L = 0;
    for (let i = 0; i < N; i++) { const j = I(i + 1); L += Math.hypot(X[j] - X[i], Z[j] - Z[i]); }
    this.L = L; this.ds = L / N; this.det = (d.drs || []).map(([a, , m]) => mod(m ?? a - .03, 1) * L); // DRS-Messpunkte in m ab Startlinie
    for (let i = 0; i < N; i++) { const a = I(i - 1), b = I(i + 1); H[i] = Math.atan2(Z[b] - Z[a], X[b] - X[a]); }
    for (let i = 0; i < N; i++) K[i] = wrapA(H[I(i + 1)] - H[I(i - 1)]) / (2 * this.ds);
    this.blur(K, 2);
    this.slope = F();
    for (let i = 0; i < N; i++) this.slope[i] = (Y[I(i + 1)] - Y[I(i - 1)]) / (2 * this.ds);
    // Boxengasse neben der Zielgeraden, relativ zur Linie in Metern
    this.pit = { side: -1, a: -390, b: -290, c: 225, e: 315, box: -70, limit: 80, ...d.pit }; this.pit.v = this.pit.limit / 3.6; this.pit.off = this.pit.side * (hw + 9.5);
    // Leitplankenabstand links/rechts
    this.bR = F(); this.bL = F(); const room = d.room || 17, vm = Math.max(38, hw + room + 21); this.ex = vm - 38; const li = [F(), F()]; // Platz auf der Kurveninnenseite: [links, rechts]
    for (let i = 0; i < N; i++) {
      let kr = 0, kl = 0, m = 0;
      for (let j = -14; j <= 10; j++) { const k = K[I(i + j)]; if (k > kr) kr = k; if (-k > kl) kl = -k; if (Math.abs(j) < 9) m = Math.max(m, Math.abs(k)); }
      this.bR[i] = hw + 7 + room * smooth(.002, .009, kl); this.bL[i] = hw + 7 + room * smooth(.002, .009, kr);
      li[0][i] = kl > 1e-4 ? .72 / kl : 999; li[1][i] = kr > 1e-4 ? .72 / kr : 999;
    }
    this.blur(this.bR, 6); this.blur(this.bL, 6);
    this.vL = F(); this.vR = F();
    for (let i = 0; i < N; i++) { this.bR[i] = Math.min(this.bR[i], li[1][i]); this.bL[i] = Math.min(this.bL[i], li[0][i]); this.vL[i] = Math.min(Math.max(38, this.bL[i] + 14), li[0][i] * 1.2); this.vR[i] = Math.min(Math.max(38, this.bR[i] + 14), li[1][i] * 1.2); }
    // Asphaltierte Auslaufzonen: [von, bis in m ab Startlinie, Seite, Art]. 'flagge' = rot-weiß-rot bemalt, 'kies' davor = 2,5 m Kiesstreifen hinter dem Randstein, 'asphalt+kies' = 11 m Asphalt, dahinter Kiesbett
    this.ro = [new Uint8Array(N), new Uint8Array(N)]; for (const [a, b, sd, art] of d.runoff || []) for (let i = 0; i < N; i++) { const r = this.rel(i * this.ds); if (r >= a && r <= b) this.ro[sd > 0 ? 1 : 0][i] = art === 'asphalt+kies' ? 4 : art === 'flagge+kies' ? 3 : art === 'flagge' ? 2 : 1; }
    this.optimise(); this.buildPit();
  }
  // Untergrund neben der Strecke für die Fahrphysik
  outside(s, l) { const i = Math.floor(mod(s, this.L) / this.ds) % this.N, al = Math.abs(l), z = this.ro[l > 0 ? 1 : 0][i]; if (z) return z === 3 && al > this.hw + 1.4 && al < this.hw + 3.9 || z === 4 && al > this.hw + 11 ? 'gravel' : 'runoff'; return (l > 0 ? this.bR : this.bL)[i] > this.hw + 12 && al > this.hw + 3 && !this.inPit(s) ? 'gravel' : 'grass'; }
  blur(a, n) { const N = a.length; for (let k = 0; k < n; k++) { const b = a.slice(); for (let i = 0; i < N; i++) a[i] = (b[mod(i - 1, N)] + 2 * b[i] + b[mod(i + 1, N)]) / 4; } }
  rel(s) { s = mod(s, this.L); return s > this.L / 2 ? s - this.L : s; }
  /* Unebenheiten in Metern, für Auto und Kamera. Randsteine: gleiches Rillenprofil wie das sichtbare Modell. */
  static ridge(u) { u -= Math.floor(u); return u < .72 ? u / .72 : (1 - u) / .28; }
  bump(s, l) { const w = 2 * Math.PI * mod(s, this.L) / this.L, k = this.L, a = .55 + .45 * Math.sin(w * 9 + 1.3) * Math.sin(w * 4); return a * (.011 * Math.sin(w * Math.round(k / 17) + l * .21) + .007 * Math.sin(w * Math.round(k / 7.3) - l * .33 + 1) + .003 * Math.sin(w * Math.round(k / 2.9) + l * .9)); }
  surf(s, l) {
    const al = Math.abs(l), hw = this.hw; let h = this.bump(s, l); if (al < hw) return h; const f = mod(s, this.L) / this.ds, i = Math.floor(f) % this.N;
    if (al < hw + 1.17 && (l > 0 ? this.kR : this.kL)?.[i]) return h + mix(.02, .07, (al - hw) / 1.17) + .05 * Track.ridge((f - Math.floor(f)) * 8);
    const o = smooth(hw, hw + 1.5, al); return h + o * (.02 * Math.sin(s * 1.9 + l * .8) + .018 * Math.sin(s * 3.7 - l * 1.7) + .012 * Math.sin(s * 7.1 + l * 2.3));
  }
  // Eigener Weg der Boxengasse: Punkte [Meter ab Startlinie, seitlicher Versatz, 1 = Kurve innen abkürzen]
  buildPit() {
    const p = this.pit, sd = p.side, hw = this.hw, N = this.N, src = p.path || [[p.a - 20, hw - 2], [p.b, hw + 9.5], [p.c, hw + 9.5], [p.e + 20, hw - 2]], V = [];
    src.forEach((q, i) => { const n = src[i + 1], a = this.at(q[0], sd * q[1]); V.push(new THREE.Vector3(a.x, 0, a.z)); if (n && !q[2]) { const m = Math.round((n[0] - q[0]) / 22); for (let k = 1; k < m; k++) { const f = k / m, b = this.at(mix(q[0], n[0], f), sd * mix(q[1], n[1], f * f * (3 - 2 * f))); V.push(new THREE.Vector3(b.x, 0, b.z)); } } });
    const c = new THREE.CatmullRomCurve3(V, false, 'centripetal'); c.arcLengthDivisions = 2000; const len = c.getLength(), n = Math.round(len / 3), P = c.getSpacedPoints(n), o = p.way = { n, len, ds: len / n, x: [], z: [], y: [], h: [], k: [], s: [], lat: [], v: [], vc: [] };
    let s = mod(src[0][0], this.L); for (const q of P) { const l = this.locate(q.x, q.z, s); s = l.s; o.x.push(q.x); o.z.push(q.z); o.s.push(s); o.lat.push(l.lat); }
    // Weite Abkürzung (2): Die Strecke ist dort zu weit weg, deshalb wächst die Position gleichmäßig zwischen den beiden Endpunkten
    src.forEach((q, i) => {
      if (q[2] !== 2) return; const near = r => { const a = this.at(r[0], sd * r[1]); let b = 1e9, k = 0; for (let j = 0; j <= n; j++) { const e = (o.x[j] - a.x) ** 2 + (o.z[j] - a.z) ** 2; if (e < b) { b = e; k = j; } } return k; }, i0 = near(q), i1 = near(src[i + 1]); o.f0 = Math.min(o.f0 ?? 1e9, i0); o.f1 = Math.max(o.f1 || 0, i1);
      for (let j = i0; j <= n; j++) { if (j <= i1) s = mod(q[0] + (src[i + 1][0] - q[0]) * (j - i0) / (i1 - i0), this.L); const a = this.at(s), l = j <= i1 ? { s, lat: -(o.x[j] - a.x) * Math.sin(a.h) + (o.z[j] - a.z) * Math.cos(a.h) } : this.locate(o.x[j], o.z[j], s); s = l.s; o.s[j] = s; o.lat[j] = l.lat; }
    });
    for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 1), b = Math.min(n, i + 1); o.h.push(Math.atan2(o.z[b] - o.z[a], o.x[b] - o.x[a])); }
    for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 2), b = Math.min(n, i + 2); o.k.push(Math.abs(wrapA(o.h[b] - o.h[a])) / ((b - a) * o.ds)); }
    // In den abgekürzten Kurven liegt die Gasse auf eigenem Grund, sonst auf Streckenhöhe
    const bend = this.bend = new Float32Array(N); for (let i = 0; i < N; i++) { const r = this.rel(i * this.ds); if (r < src[0][0] - 5 || r > src.at(-1)[0] + 5) continue; for (let j = -9; j < 10; j++) bend[i] = Math.max(bend[i], smooth(.004, .012, this.K[this.I(i + j)] * sd)); } this.blur(bend, 3);
    o.y = o.x.map((x, i) => this.pitY(x, o.z[i], o.s[i])); for (let r = 0; r < 6; r++) { const b = o.y.slice(); for (let i = 1; i < n; i++) if (this.val(bend, o.s[i]) > .02) o.y[i] = (b[i - 1] + 2 * b[i] + b[i + 1]) / 4; }
    for (let i = 0; i <= n; i++) o.y[i] += .06 * clamp(Math.min(i, n - i) * o.ds / 45, 0, 1); // knapp über dem Gras
    const find = r => { let b = 0, d = 1e9; o.s.forEach((q, i) => { const e = Math.abs(this.rel(q) - r); if (e < d) { d = e; b = i; } }); return b * o.ds; }; o.find = find; o.in = find(p.b); o.out = find(p.c);
    for (let i = 0; i <= n; i++) { const d = i * o.ds; o.v.push(Math.min(d > o.in - 7 && d < o.out + 3 ? p.v : 90, Math.sqrt(19 / Math.max(1e-4, o.k[i])))); } for (let i = n - 1; i >= 0; i--) o.v[i] = Math.min(o.v[i], Math.sqrt(o.v[i + 1] ** 2 + 2 * 24 * o.ds));
    for (let i = 0; i <= n; i++) o.vc.push(Math.min(95, Math.sqrt(19 / Math.max(1e-4, o.k[i])))); for (let i = n - 1; i >= 0; i--) o.vc[i] = Math.min(o.vc[i], Math.sqrt(o.vc[i + 1] ** 2 + 2 * 20 * o.ds)); // nur Kurventempo, ohne Limit
    // Abstand der Gasse je Streckenpunkt, für Mauer und Kollision
    const pl = this.pl = new Float32Array(N); o.s.forEach((q, i) => { const j = Math.round(q / this.ds) % N; pl[j] = Math.max(pl[j], o.lat[i] * sd); }); const g = i => { const r = this.rel(i * this.ds); return r > src[0][0] && r < src.at(-1)[0]; }; for (let i = 0; i < N; i++) if (!pl[i] && g(i)) { let a = 1; while (a < 30 && !pl[this.I(i - a)] && !pl[this.I(i + a)]) a++; pl[i] = Math.max(pl[this.I(i - a)], pl[this.I(i + a)]); }
  }
  pitY(x, z, s) { let a = 0, b = 0; const i0 = Math.round(s / this.ds); for (let k = -40; k <= 40; k++) { const i = this.I(i0 + k), d = (x - this.X[i]) ** 2 + (z - this.Z[i]) ** 2, w = 1 / (d * d + 1); a += w; b += w * this.Y[i]; } return mix(this.val(this.Y, s), b / a, Math.min(1, this.val(this.bend, s) * 1.5)); }
  way(d, o = {}) { const w = this.pit.way, f = clamp(d / w.ds, 0, w.n - .001), i = Math.floor(f), t = f - i; for (const k of ['x', 'z', 'y', 'v', 'vc', 's']) o[k] = k === 's' ? w.s[i] : mix(w[k][i], w[k][i + 1], t); o.h = w.h[i] + wrapA(w.h[i + 1] - w.h[i]) * t; o.sl = (w.y[i + 1] - w.y[i]) / w.ds; return o; }
  // Lage auf dem Weg der Boxengasse: d = Meter entlang, l = seitlich (zur Boxenseite hin positiv)
  wayLocate(x, z, d0) { const w = this.pit.way, i0 = Math.round(d0 / w.ds); let b = 1e9, bi = 0; for (let i = Math.max(0, i0 - 14); i <= Math.min(w.n, i0 + 14); i++) { const q = (x - w.x[i]) ** 2 + (z - w.z[i]) ** 2; if (q < b) { b = q; bi = i; } } const C = Math.cos(w.h[bi]), S = Math.sin(w.h[bi]), dx = x - w.x[bi], dz = z - w.z[bi]; return { d: clamp(bi * w.ds + dx * C + dz * S, 0, w.len), l: (-dx * S + dz * C) * this.pit.side }; }
  // Position eines Autos: auf der weiten Abkürzung der Boxengasse zählt der Weg der Gasse, sonst die nächste Stelle der Strecke
  whereIs(c, x = c.x, z = c.z) { const w = this.pit.way, f = c.pit ? c.pit.d / w.ds : 0; if (!c.pit || w.f0 == null || !(f > w.f0 && f < w.f1)) return this.locate(x, z, c.s); const i = Math.min(w.n - 1, Math.floor(f)); return { s: mod(w.s[i] + this.rel(w.s[i + 1] - w.s[i]) * (f - i), this.L), lat: mix(w.lat[i], w.lat[i + 1], f - i) }; }
  inPit(s) { const r = this.rel(s); return r > this.pit.b && r < this.pit.c; }
  val(a, s) { const f = mod(s, this.L) / this.ds, i = Math.floor(f) % this.N; return mix(a[i], a[(i + 1) % this.N], f - Math.floor(f)); }
  at(s, lat = 0, o = {}) {
    const f = mod(s, this.L) / this.ds, i = Math.floor(f) % this.N, j = (i + 1) % this.N, t = f - Math.floor(f);
    o.h = this.H[i] + wrapA(this.H[j] - this.H[i]) * t;
    o.x = mix(this.X[i], this.X[j], t) - Math.sin(o.h) * lat; o.z = mix(this.Z[i], this.Z[j], t) + Math.cos(o.h) * lat;
    o.y = mix(this.Y[i], this.Y[j], t); return o;
  }
  // Position -> (s, seitlicher Versatz), Suche nur in der Nähe des letzten Wertes
  locate(x, z, s0) {
    let b = 1e9, bi = 0; const i0 = Math.round(s0 / this.ds);
    for (let k = -14; k <= 14; k++) { const i = this.I(i0 + k), d = (x - this.X[i]) ** 2 + (z - this.Z[i]) ** 2; if (d < b) { b = d; bi = i; } }
    const h = this.H[bi], dx = x - this.X[bi], dz = z - this.Z[bi], al = dx * Math.cos(h) + dz * Math.sin(h);
    let lat = -dx * Math.sin(h) + dz * Math.cos(h); const c = 1 - lat * this.K[bi];
    return { s: mod(bi * this.ds + al / Math.max(.3, c), this.L), lat };
  }
  // Linie mit geringster Krümmung, von grob nach fein
  optimise() {
    const N = this.N, M = this.hw - 1.35, o = new Float32Array(N), Rx = i => -Math.sin(this.H[i]), Rz = i => Math.cos(this.H[i]);
    for (const m of [16, 8, 4, 2, 1]) {
      const n = N / m, px = new Float64Array(n), pz = new Float64Array(n);
      for (let i = 0; i < n; i++) { px[i] = this.X[i * m] + Rx(i * m) * o[i * m]; pz[i] = this.Z[i * m] + Rz(i * m) * o[i * m]; }
      const it = m > 2 ? 700 : 120;
      for (let q = 0; q < it; q++) for (let i = 0; i < n; i++) {
        const a = (i + n - 2) % n, b = (i + n - 1) % n, c = (i + 1) % n, e = (i + 2) % n, g = i * m;
        const tx = (4 * (px[b] + px[c]) - px[a] - px[e]) / 6, tz = (4 * (pz[b] + pz[c]) - pz[a] - pz[e]) / 6;
        o[g] = clamp(o[g] + .9 * ((tx - px[i]) * Rx(g) + (tz - pz[i]) * Rz(g)), -M, M);
        px[i] = this.X[g] + Rx(g) * o[g]; pz[i] = this.Z[g] + Rz(g) * o[g];
      }
      if (m > 1) for (let i = 0; i < n; i++) for (let k = 1; k < m; k++) o[i * m + k] = mix(o[i * m], o[((i + 1) % n) * m], k / m);
    }
    this.blur(o, 3); this.line = o;
    const k = this.lineK = new Float32Array(N), q = i => { i = this.I(i); return [this.X[i] + Rx(i) * o[i], this.Z[i] + Rz(i) * o[i]]; };
    for (let i = 0; i < N; i++) { const a = q(i - 2), b = q(i), c = q(i + 2), l = Math.hypot(c[0] - a[0], c[1] - a[1]) / 2; k[i] = wrapA(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])) / l; }
    this.blur(k, 3);
  }
  // Tempo entlang der Ideallinie für einen Grip-Wert
  profile(g) {
    const N = this.N, v = new Float32Array(N), ds = this.ds;
    for (let i = 0; i < N; i++) { const k = Math.abs(this.lineK[i]), B = PH.B * g; v[i] = k > B * 1.001 ? Math.min(95, Math.sqrt(PH.A * g / (k - B))) : 95; }
    const left = (i, u) => Math.sqrt(Math.max(.08, 1 - Math.min(1, Math.abs(this.lineK[i]) * u * u / PH.lat(u, g)) ** 2));
    for (let r = 0; r < 2 * N; r++) { const i = this.I(-r), n = this.I(i + 1), u = v[n], a = PH.brake(u, g) * .88 * left(i, u) + 9.8 * this.slope[i]; v[i] = Math.min(v[i], Math.sqrt(u * u + 2 * a * ds)); }
    const brakeOnly = v.slice();
    for (let r = 0; r < 2 * N; r++) { const i = this.I(r), n = this.I(i + 1), u = v[i], a = PH.accel(u, g) * left(i, u) - 9.8 * this.slope[i]; v[n] = Math.min(v[n], Math.sqrt(Math.max(9, u * u + 2 * a * ds))); }
    let t = 0; for (let i = 0; i < N; i++) t += ds / v[i];
    return { v, limit: brakeOnly, time: t };
  }
  // Tempogrenze für Gegner: g = Haftung (Reifen, Nässe), p = Können. Können wirkt nur in Kurven und auf den Bremspunkt, auf der Geraden zählt allein der Motor
  aiLimit(g, p, s) {
    const M = this.aiL ||= new Map(), get = (gi, pi) => {
      const key = gi * 1000 + pi; let v = M.get(key); if (v) return v; if (M.size > 600) M.clear(); const N = this.N, ds = this.ds, G = gi / 50, P = pi / 200, B = PH.B * G, gb = G * P * P; v = new Float32Array(N);
      for (let i = 0; i < N; i++) { const k = Math.abs(this.lineK[i]); v[i] = k > B * 1.001 ? Math.min(95, Math.sqrt(PH.A * G / (k - B)) * P) : 95; }
      for (let r = 0; r < 2 * N; r++) { const i = this.I(-r), u = v[this.I(i + 1)]; if (v[i] <= u) continue; const q = Math.min(1, Math.abs(this.lineK[i]) * u * u / PH.lat(u, gb)), a = PH.brake(u, gb) * .88 * Math.sqrt(Math.max(.08, 1 - q * q)) + 9.8 * this.slope[i]; v[i] = Math.min(v[i], Math.sqrt(u * u + 2 * a * ds)); }
      M.set(key, v); return v;
    }, x = clamp(g, .2, 1.3) * 50, i = Math.floor(x), pi = Math.round(p * 200); return mix(this.val(get(i, pi), s), this.val(get(i + 1, pi), s), x - i);
  }
}

/* ---------- Weiche Schatten: nahe am Gegenstand scharf, mit dem Abstand breiter und weicher ---------- */
{
  const C = THREE.ShaderChunk, k = 'shadowmap_pars_fragment', i = C[k].indexOf('float getShadow('), fn = `
  float softShadow( sampler2D m, vec2 size, float spread, vec4 c ) {
    float a = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ), sum = 0., cnt = 0.; vec2 px = 1.2 / size; bool fine = size.x > 1200.;
    for ( int i = 0; i < 8; i ++ ) { if ( ! fine && i > 4 ) break; float f = float( i ), r = sqrt( ( f + .5 ) / ( fine ? 8. : 5. ) ) * .0085, t = a + f * 2.3999632, z = unpackRGBAToDepth( texture2D( m, c.xy + r * vec2( cos( t ), sin( t ) ) ) ); if ( z < c.z ) { sum += z; cnt += 1.; } }
    if ( cnt < .5 ) return 1.;
    float rad = clamp( ( c.z - sum / cnt ) * spread, px.x, .0125 ), s = 0.;
    for ( int i = 0; i < 14; i ++ ) { if ( ! fine && i > 7 ) break; float f = float( i ), r = sqrt( ( f + .5 ) / ( fine ? 14. : 8. ) ) * rad, t = a * 1.7 + f * 2.3999632; s += step( c.z, unpackRGBAToDepth( texture2D( m, c.xy + r * vec2( cos( t ), sin( t ) ) ) ) ); }
    vec2 e = abs( c.xy - .5 ); return mix( s / ( fine ? 14. : 8. ), 1., smoothstep( .4, .495, max( e.x, e.y ) ) );
  }
  `;
  if (i > 0 && !C[k].includes('softShadow')) C[k] = C[k].slice(0, i) + fn + C[k].slice(i).replace('#if defined( SHADOWMAP_TYPE_PCF )', '#if defined( SHADOWMAP_TYPE_PCF )\n shadow = softShadow( shadowMap, shadowMapSize, shadowRadius, shadowCoord );\n#elif 0');
}
/* ---------- PBR-Materialien je Bauteil: [Rauheit, wie viel Klarlack fehlt, Metall, Muster] ----------
   Muster: 1 Carbongewebe, 3 Beton und Putz, 4 Reifengummi, 5 gebürstetes Metall. Ohne Eintrag gilt der Lack oder Stoff des Materials. */
const RG = { '#15171a': [.5, .55, 0, 1], '#0a0b0c': [.92, 1], '#050505': [.95, 1], '#0b0d10': [.06, 0], '#1b1b1c': [.8, 1, 0, 4], '#3c4045': [.36, 1, .9, 5], '#7d848a': [.27, 1, 1, 5], '#b9bdc2': [.38, 1, .25], '#8f9499': [.4, 1, .3], '#e0402c': [.4, 1], '#5a6066': [.32, 1, .75, 5], '#c9a227': [.26, 1, 1, 5], '#101113': [.7, 1], '#23282c': [.14, 1], '#34434a': [.08, 1], '#2c3b42': [.08, 1], '#33454e': [.1, 1],
  '#a9632f': [.62, 1, .35], '#b5432e': [.5, 1, .25], '#ddd': [.42, 1, .8, 5], '#30363a': [.45, 1, .6, 5], '#e9e7e1': [.82, 1, 0, 3], '#dcd9d1': [.86, 1, 0, 3], '#efe9dc': [.88, 1, 0, 3], '#1d2024': [.62, 1], '#26292d': [.7, 1], '#17191c': [.45, 1], '#fefefe': [.2, 1],
  '#2a452b': [.96, 1], '#335234': [.96, 1], '#3f623c': [.96, 1], '#5b4030': [.95, 1], '#8a5a34': [.85, 1], '#7a3b26': [.8, 1], '#6b4226': [.85, 1] };
const PBR_FN = `
varying vec4 vRg; varying vec3 vOp, vOn;
float hs3( vec3 p ) { p = fract( p * .1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float vn3( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( mix( hs3( i ), hs3( i + vec3( 1, 0, 0 ) ), f.x ), mix( hs3( i + vec3( 0, 1, 0 ) ), hs3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( hs3( i + vec3( 0, 0, 1 ) ), hs3( i + vec3( 1, 0, 1 ) ), f.x ), mix( hs3( i + vec3( 0, 1, 1 ) ), hs3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
// Muster ausblenden, sobald es feiner als ein Bildpunkt wird
float detail( vec3 p ) { vec3 w = fwidth( p ); return 1. - smoothstep( .3, .9, max( w.x, max( w.y, w.z ) ) ); }
vec2 flat2( vec3 p ) { vec3 n = abs( vOn ); return n.y > n.x && n.y > n.z ? p.xz : n.z > n.x ? p.xy : p.zy; }
`;
const PBR_SURF = `#include <metalnessmap_fragment>
{
  float kd = vRg.x > .01 ? vRg.w : 0.; if ( vRg.x > .01 ) { roughnessFactor = vRg.x; metalnessFactor = vRg.z; }
  if ( kd > .5 && kd < 1.5 ) { vec3 q = vOp * 62.; float f = detail( q ); vec2 c = floor( flat2( q ) ), u = fract( flat2( q ) ); float tw = step( 2., mod( c.x + c.y, 4. ) ), rd = sin( 3.14159 * ( tw > .5 ? u.x : u.y ) ); diffuseColor.rgb *= mix( 1., mix( .55, 1.75, tw ) * ( .6 + .5 * rd ), f ); roughnessFactor = mix( .5, mix( .34, .6, tw ), f ); }
  else if ( kd > 2.5 && kd < 3.5 ) { float n = vn3( vOp * vec3( .7, .35, .7 ) ) * .6 + vn3( vOp * 5. ) * .4, st = vn3( vOp * vec3( 2.6, .12, 2.6 ) ); diffuseColor.rgb *= .84 + .2 * n - .1 * smoothstep( .6, .9, st ); roughnessFactor = .74 + .22 * n; }
  else if ( kd > 3.5 && kd < 4.5 ) { float r = length( vOp.xy ), tr = smoothstep( .345, .357, r ), g = vn3( vec3( atan( vOp.y, vOp.x ) * 9., vOp.z * 46., r * 20. ) ), f = detail( vOp * 46. ); diffuseColor.rgb *= mix( .85, 1.5 + ( g - .5 ) * .7 * f, tr ); roughnessFactor = mix( .58, .9 - g * .16 * f, tr ); }
  else if ( kd > 4.5 ) { vec3 q = vOp * vec3( 14., 140., 14. ); roughnessFactor += ( vn3( q ) - .5 ) * .2 * detail( q * .5 ); diffuseColor.rgb = min( diffuseColor.rgb * 2.4, vec3( .95 ) ); }
  #ifdef PBR_PAINT
  if ( vRg.x < .01 ) { float hi = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ), lo = min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) ), sat = ( hi - lo ) / ( hi + .02 ); vec3 q = vOp * 420.; float f = detail( q ), sp = hs3( floor( q ) ); metalnessFactor = .3 * sat * sat; diffuseColor.rgb *= 1. + sat * f * ( sp - .5 ) * .55; roughnessFactor = .36 + f * ( sp - .5 ) * .22 * sat; }
  #endif
  #ifdef PBR_CLOTH
  if ( vRg.x < .01 ) { vec3 q = vOp * 260.; float f = detail( q ), n = vn3( vOp * 13. ); vec2 c = fract( flat2( q ) * .5 ); diffuseColor.rgb *= ( .84 + .26 * n ) * ( 1. - f * .22 * ( c.x + c.y - .8 ) ); roughnessFactor = .82 + .14 * n; }
  #endif
  #ifdef PBR_KERB
  { float n = vn3( vOp * 1.1 ) * .6 + vn3( vOp * 6.3 ) * .4, w = smoothstep( .42, .72, n ); diffuseColor.rgb *= 1. - .3 * w; roughnessFactor *= mix( .8, 1.45, w ); }
  #endif
}`;
const rgPatch = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 rg; varying vec4 vRg; varying vec3 vOp, vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRg = rg; vOp = position; vOn = normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PBR_FN).replace('#include <metalnessmap_fragment>', PBR_SURF).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1. - vRg.y;\n#endif')
    // Umgebungsverdeckung am Auto: wenig Himmelslicht am Unterboden und unter den Flügeln
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n#ifdef PBR_PAINT\n{ float ao = mix( .3, 1., smoothstep( .02, .5, vOp.y + .16 * vOn.y ) ); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao; }\n#endif');
};
/* Landschaft: Die Form kommt aus der Geometrie, die feine Struktur rechnet der Grafikchip aus der Wasserkarte (uPud), jeweils passend zu Höhe und Steilheit */
const NONFLIP = 'float faceDirection = 1.; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;';
const uLnd = { value: null }, landMat = (def, U = {}) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.defines = { [def]: '' }; m.onBeforeCompile = s => { uPud.value ||= pudTex(); if (!uLnd.value) { const t = uLnd.value = uPud.value.clone(); t.anisotropy = 1; t.minFilter = THREE.LinearMipmapNearestFilter; t.needsUpdate = true; } Object.assign(s.uniforms, { uPud: uLnd }, U);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp, vWn;').replace('#include <project_vertex>', '#include <project_vertex>\nvWp = ( modelMatrix * vec4( transformed, 1. ) ).xyz; vWn = normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp, vWn; uniform sampler2D uPud;\n#ifdef L_BERG\nuniform vec2 uBg;\n#endif\nvec2 lnG = vec2( 0. );').replace('#include <color_fragment>', `#include <color_fragment>
#ifdef L_BERG
{ vec2 q = vWp.xz; float hh = vWp.y - uBg.x; vec3 n = normalize( vWn ), an = abs( n ); vec2 qs = an.y > .72 ? q : an.x > an.z ? vec2( vWp.z, vWp.y * .8 ) : vec2( vWp.x, vWp.y * .8 ); // steile Wände von der Seite bemustern, sonst entstehen Streifen
  vec2 a = diffuseColor.rg; vec4 b = texture2D( uPud, qs.yx * .0072 + .3 ), c = texture2D( uPud, qs * .021 );
  float sl = n.y + ( b.r - .5 ) * .16 + ( c.g - .5 ) * .12, st = .5 + .5 * sin( hh * .085 + b.g * 7. + a.r * 9. ); // Gesteinsschichten
  vec3 rock = mix( vec3( .105, .1, .102 ), vec3( .3, .285, .265 ), st * .35 + c.r * .65 ); rock = mix( rock, vec3( .34, .325, .3 ), smoothstep( .62, .78, sl ) * .6 ); // Geröll auf flacheren Stellen
  float tl = uBg.y * .34 + ( a.r - .5 ) * 95. + ( c.g - .5 ) * 34.; // Baumgrenze
  vec3 wood = vec3( .022, .045, .02 ) * ( .55 + 1.1 * c.r ), alm = mix( vec3( .085, .135, .042 ), vec3( .15, .17, .07 ), b.g ) * ( .8 + .4 * c.g );
  vec3 col = mix( rock, alm, smoothstep( .6, .74, sl ) * ( 1. - smoothstep( tl + 70., tl + 150., hh ) ) ); col = mix( col, wood, ( 1. - smoothstep( tl - 12., tl + 12., hh ) ) * smoothstep( .38, .5, sl ) * smoothstep( .2, .34, a.g + .18 * b.r ) );
  float sn = smoothstep( -34., 46., hh - uBg.y * .7 + ( b.r - .5 ) * 130. + ( c.r - .5 ) * 50. ) * smoothstep( .5, .66, sl ); // Schnee hält sich nur, wo es nicht zu steil ist
  col = mix( col, vec3( .74, .79, .87 ), sn ); diffuseColor.rgb = col; lnG = ( ( b.rg - .5 ) * .7 + ( c.rg - .5 ) * .6 ) * ( 1. - .7 * sn ); }
#else
{ vec2 q = vWp.xz; float ds = length( vViewPosition ), nf = 1. - smoothstep( 60., 260., ds ); vec4 b = texture2D( uPud, vec2( q.y - q.x * .4, q.x + q.y * .4 ) * .0083 + .17 ), c = texture2D( uPud, q * .061 ); vec2 a = vec2( clamp( ( diffuseColor.g - .1 ) * 4.2, 0., 1. ), c.g * .35 + b.g * .65 );
  #ifdef L_FELD
  float fm = diffuseColor.b; diffuseColor.b = diffuseColor.g * .42;
  #endif
  vec3 col = diffuseColor.rgb; float fo = smoothstep( .62, .5, col.g / max( .001, col.g + col.r ) + col.g * 2.1 ); // im Farbwert steckt, wie waldig die Stelle ist
  vec3 mw = mix( vec3( .1, .165, .045 ), vec3( .2, .235, .085 ), smoothstep( .25, .75, a.r * .6 + b.r * .4 ) ); mw = mix( mw, vec3( .235, .22, .1 ), smoothstep( .72, .9, a.g ) * .55 ); // Wiese, trockene Stellen
  float mow = smoothstep( .35, .65, abs( fract( dot( q, vec2( .06, .025 ) ) ) - .5 ) * 2. ) * smoothstep( .52, .6, a.r ) * ( 1. - smoothstep( 200., 700., ds ) ); mw *= 1. - .13 * mow; // gemähte Bahnen
  mw *= ( .74 + .5 * b.g ) * ( .82 + .36 * c.r ) ; col = mix( col * ( .7 + .6 * b.g ), mw, .78 );
  float cl = smoothstep( .55, .6, b.g * .55 + c.r * .45 ) * smoothstep( .3, .75, a.r + ( c.b - .5 ) * .5 ); vec3 bush = vec3( .035, .06, .022 ) * ( .6 + .9 * c.g ); col = mix( col, bush, .5 * cl ); // Buschwerk und Waldränder
  #ifdef L_FELD
  { vec2 fq = vec2( dot( q, vec2( .0056, .0021 ) ), dot( q, vec2( -.0029, .0078 ) ) ), fi = floor( fq ), fr = fract( fq ); float fh = fract( sin( dot( fi, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); // Felder: jedes mit eigener Farbe und Fahrspuren
    vec3 fc = fh < .34 ? vec3( .1, .17, .045 ) : fh < .58 ? vec3( .15, .2, .06 ) : fh < .78 ? vec3( .34, .28, .12 ) : fh < .9 ? vec3( .075, .14, .04 ) : vec3( .2, .145, .095 );
    float row = smoothstep( .8, .95, abs( fract( ( fh < .5 ? fr.x : fr.y ) * 9. ) - .5 ) * 2. ) * ( 1. - smoothstep( 160., 520., ds ) ); fc *= ( .78 + .44 * b.g ) * ( .9 + .2 * c.r ) * ( 1. - .16 * row );
    vec2 e = min( fr, 1. - fr ) / vec2( .006, .0083 ); float hd = 1. - smoothstep( 1.6, 3.2, min( e.x, e.y ) + ( c.g - .5 ) * 2. ); fc = mix( fc, vec3( .03, .055, .02 ), hd ); col = mix( col, fc, fm ); }
  #endif
  diffuseColor.rgb = col; lnG = ( b.rg - .5 ) * .25 + ( c.rg - .5 ) * .5 * nf; }
#endif`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( normal + ( viewMatrix * vec4( - lnG.x, 0., - lnG.y, 0. ) ).xyz );'); }; m.customProgramCacheKey = () => 'land' + def; return m; };
/* Reifen: uTy = [Abnutzung 0..1, Profil (0 Slick, 1 Inter, 2 Regen), Drehzahl-Unschärfe, Nässe].
   Neu: tiefschwarz und glänzend. Angefahren: matt mit feinen Schlieren. Abgefahren: Körnung, Blasen und helle, durchgescheuerte Bänder. */
let _tyT; const tyreText = () => _tyT ||= (() => { const t = tex(1024, 32, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '800 27px Arial'; x.textBaseline = 'middle'; for (let i = 0; i < 2; i++) { x.fillText('ALPGRIP', i * 512 + 20, 17); x.font = '700 17px Arial'; x.fillText('18 ZOLL  RACING', i * 512 + 300, 17); x.font = '800 27px Arial'; } }, 1); return t; })();
const tyrePatch = function (s) {
  rgPatch(s); s.uniforms.uTy = this.userData.uTy; s.uniforms.uTt = { value: tyreText() };
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uTy; uniform sampler2D uTt;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if ( vRg.w > 3.5 && vRg.w < 4.5 ) {
    float r = length( vOp.xy ), w = uTy.x, an = atan( vOp.y, vOp.x ), z = vOp.z, spin = uTy.z, sh = smoothstep( .25, .8, abs( vOn.z ) ), tr = smoothstep( .338, .35, r );
    float used = smoothstep( .0, .13, w ), f = detail( vec3( vOp.xy * 26., z * 60. ) );
    float ring = vn3( vec3( 3.1, 7.7, z * 95. ) ), gr = f > .05 ? mix( vn3( vec3( vOp.xy * 24., z * 70. ) ), ring, spin * .8 ) : ring, big = mix( vn3( vec3( vOp.xy * 9., z * 26. ) ), vn3( vec3( 1.3, 4.1, z * 26. ) ), spin * .8 );
    vec3 col = mix( vec3( .0075 ), vec3( .04, .0385, .036 ) * ( .72 + .56 * mix( .5, gr, f ) ), used ); float ro = mix( .27, .8 - .12 * gr * f, used );
    float worn = smoothstep( .3, .85, w ), band = smoothstep( .5 - .2 * worn, .8, big + .22 * worn - .25 * sh ) * worn; // ungleichmäßig abgetragene Bänder
    col = mix( col, vec3( .115, .107, .096 ) * ( .7 + .6 * gr ), band * .75 ); ro = mix( ro, .95, band );
    float bl = w > .45 && spin < .95 && f > .05 ? smoothstep( .72, .8, vn3( vec3( vOp.xy * 34., z * 38. ) ) ) * smoothstep( .45, .8, w ) * ( 1. - spin * .75 ) * f : 0.; col *= 1. - .75 * bl; // Blasen
    col = mix( col, vec3( .24, .215, .18 ), smoothstep( .86, 1., w ) * smoothstep( .55, .75, big ) * .7 ); // Gewebe scheint durch
    float nw = 1. - used; col += nw * ( 1. - spin ) * .012 * smoothstep( .0022, .0012, abs( z ) ) * f; // Trennnaht des neuen Reifens
    if ( uTy.y > .5 ) { // Profilrillen für Inter und Regen
      float rn = uTy.y > 1.5 ? 1. : 0., a = an * .36 + abs( z ) * mix( .75, 1.1, rn ), p = mix( .058, .0471, rn ), u = abs( fract( a / p + ( z > 0. ? .5 : 0. ) ) - .5 ) * 2., gv = smoothstep( mix( .74, .6, rn ), mix( .84, .72, rn ), u ) * smoothstep( .012, .02, abs( z ) );
      gv = mix( gv, mix( .2, .34, rn ), spin ); gv = max( gv, rn * smoothstep( .009, .006, abs( abs( z ) - .055 ) ) ); gv *= 1. - .75 * smoothstep( .3, 1., w ); col *= 1. - .82 * gv; ro = mix( ro, .95, gv * .6 ); }
    ro = mix( ro, ro * .45, uTy.w );
    // Flanke: glatter Gummi, Rippen und erhabene Schrift
    float rib = .5 + .5 * sin( ( r - .262 ) * 720. ), t = 0.; { float v = ( r - .3175 ) / .0165; if ( v > 0. && v < 1. ) t = texture2D( uTt, vec2( an / 6.28318 * ( gl_FrontFacing ? 1. : 1. ) * sign( z ) * -1., v ) ).r * ( 1. - spin ); }
    vec3 sc = vec3( .0135 ) * ( .8 + .35 * rib * detail( vec3( r * 300. ) ) * step( r, .286 ) ) + t * .13 * ( 1. - .5 * w ); sc = mix( sc, vec3( .05, .046, .041 ), .5 * smoothstep( .1, .8, w ) * ( .4 + .6 * big ) ); float sr = mix( .36, .62, used );
    diffuseColor.rgb = mix( sc, col, tr ); roughnessFactor = mix( sr, ro, tr );
    if ( tr > .5 && f > .05 ) { vec3 b = vec3( dFdx( gr * .5 + big ), dFdy( gr * .5 + big ), 0. ); normal = normalize( normal - b * ( .18 * used + .55 * worn ) * f * ( 1. - spin * .7 ) ); }
  }`);
};
const tyreMat = () => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86, envMapIntensity: .75 }); m.userData.uTy = { value: new THREE.Vector4() }; m.onBeforeCompile = tyrePatch; m.customProgramCacheKey = () => 'reifen'; return m; };
const tyreLook = (m, w, t, v, wet) => m.userData.uTy.value.set(w, t === 'I' ? 1 : t === 'W' ? 2 : 0, smooth(4, 24, v), wet);
const rgMat = (m, def) => { if (def) m.defines = { ...m.defines, [def]: '' }; m.onBeforeCompile = rgPatch; return m; };
/* ---------- Asphalt: Körner, Flicken und Nässe mit eigenem Glanz; Pfützen bilden sich zuerst in den Senken ---------- */
const uDry = { value: 0 }, uRain = { value: 0 }, uTime = { value: 0 }, uRoadY = { value: 0 }, uWet = { value: 0 }, uPud = { value: null };
/* Wasserkarte (kachelbar): r und g = Höhe der Fahrbahn in zwei Mustern, gleichmäßig verteilt; b und a = Neigung kleiner Wellen */
function pudTex() {
  const n = 256, H = seed => { const r = (x, y, p) => { const q = Math.sin(((x % p + p) % p) * 127.1 + ((y % p + p) % p) * 311.7 + seed * 74.7 + p) * 43758.5453; return q - Math.floor(q); }, o = new Float32Array(n * n); for (const [p, a] of [[4, 1], [8, .62], [16, .36], [32, .2], [64, .1]]) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n * p, y = j / n * p, X = Math.floor(x), Y = Math.floor(y), u = smooth(0, 1, x - X), v = smooth(0, 1, y - Y); o[i + j * n] += a * mix(mix(r(X, Y, p), r(X + 1, Y, p), u), mix(r(X, Y + 1, p), r(X + 1, Y + 1, p), u), v); } return o; };
  const eq = o => { const ix = Array.from(o.keys()).sort((a, b) => o[a] - o[b]), q = new Float32Array(o.length); ix.forEach((k, i) => q[k] = i / o.length); return q; }, A = eq(H(1)), B = eq(H(2)), W = H(3), d = new Uint8Array(n * n * 4), f = (i, j) => { let s = 0; for (const [a, b, p] of [[7, 3, 0], [-5, 8, 1], [11, -6, 2], [4, 13, 4], [-14, -5, 5], [17, 9, 3]]) s += Math.sin((i * a + j * b) / n * 2 * Math.PI + p) / Math.hypot(a, b); return s * 6 + W[(i & 255) + (j & 255) * n] * 1.6; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = i + j * n; d[k * 4] = A[k] * 255; d[k * 4 + 1] = B[k] * 255; d[k * 4 + 2] = clamp(128 + (f(i + 1, j) - f(i - 1, j)) * 150, 0, 255); d[k * 4 + 3] = clamp(128 + (f(i, j + 1) - f(i, j - 1)) * 150, 0, 255); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t;
}
// Gemeinsame Wasserformel für Fahrbahn und Spiegelbilder: Senkentiefe 0..1 und Schwelle, ab der Wasser steht
const PUD = `uniform sampler2D uPud;
float pudH( vec2 q ) { return texture2D( uPud, q * .0125 ).r * .55 + texture2D( uPud, vec2( q.y - q.x * .6, q.x + q.y * .6 ) * .046 ).g * .45; }
float pudT( float w ) { return mix( .92, .47, w ); }
`;
const wetPatch = s => {
  uPud.value ||= pudTex(); Object.assign(s.uniforms, { uWet, uRain, uTime, uPud });
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\nvWp = ( modelMatrix * vec4( transformed, 1. ) ).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uWet, uRain, uTime; float wq = 0., wst = 0., wdp = 0., wL = -1., wA = 0.;\n' + PUD)
    // Feucht: nur dunklere Flecken. Nass: glänzender Film. Sehr nass: stehendes Wasser in den Senken
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{ if ( wL < 0. ) wL = uWet; if ( wL > .01 ) {
  float ph = pudH( vWp.xz ) + wA, t = pudT( wL ), gr = texelRoughness.b - .5; // gr = Körnung: macht die Ränder unruhig
  float damp = smoothstep( ph * -.3 + .02, ph * -.3 + .34, wL * 1.5 - .3 + gr * .3 ); // feucht: dunkle Flecken
  wq = smoothstep( .16, .5, wL + ( ph - .5 ) * .3 ); // Wasserfilm, die Körnung schaut noch heraus
  wst = smoothstep( t - .012, t + .05, ph + gr * .05 ) * smoothstep( .16, .34, wL ); // stehendes Wasser
  wdp = smoothstep( t + .02, t + .26, ph ) * wst; // Wasserstand: seicht am Rand, tief in der Mitte
  roughnessFactor = mix( roughnessFactor, .3 + .34 * texelRoughness.g, wq ); roughnessFactor = mix( roughnessFactor, mix( .13, .03, wdp ), wst );
  diffuseColor.rgb *= 1. - .22 * damp - .08 * wq; diffuseColor.rgb *= mix( vec3( 1. ), mix( vec3( .74, .76, .78 ), vec3( .3, .33, .34 ), wdp ), wst ); } }`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if ( wq > .01 ) { normal = normalize( mix( normal, nonPerturbedNormal, .25 * wq + .75 * wst ) );
  float dst = length( vViewPosition ); if ( wst > .02 && dst < 60. ) { // Wind kräuselt tieferes Wasser
    vec2 wv = texture2D( uPud, vWp.xz * .11 + uTime * vec2( .035, .021 ) ).ba + texture2D( uPud, vWp.zx * .17 - uTime * vec2( .027, .04 ) ).ba - 1.; normal = normalize( normal + ( viewMatrix * vec4( wv.x, 0., wv.y, 0. ) ).xyz * ( .035 + .05 * uRain ) * wst * ( 1. - smoothstep( 25., 60., dst ) ) ); }
   if ( uRain > .02 && dst < 13. ) { // Ringe der Regentropfen
    vec2 rp = vec2( 0. ); for ( int e = 0; e < 1; e ++ ) { vec2 g = vWp.xz * ( e == 0 ? 2.3 : 3.7 ) + float( e ) * 7.3, c = floor( g ), f = fract( g ) - .5; float h = fract( sin( dot( c, vec2( 127.1, 311.7 ) ) ) * 43758.5 ), tm = fract( uTime * ( 1.1 + h ) + h * 7. ), sd = fract( h * 91.7 + floor( uTime * ( 1.1 + h ) + h * 7. ) * .37 ); if ( sd < .25 + .7 * uRain ) { vec2 o = f - ( vec2( h, fract( h * 17. ) ) - .5 ) * .5; float r = length( o ), w = r - tm * .42; rp += o / max( r, .02 ) * sin( clamp( w * 38., -3.14, 3.14 ) ) * exp( - w * w * 260. ) * ( 1. - tm ); } }
    normal = normalize( normal + ( viewMatrix * vec4( rp.x, 0., rp.y, 0. ) ).xyz * .34 * max( wst, .35 * wq ) * ( 1. - smoothstep( 4., 13., dst ) ) * smoothstep( .05, .3, abs( dot( normalize( vViewPosition ), nonPerturbedNormal ) ) ) ); } }`)
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= mix( texelRoughness.r, 1., wst ); if ( wq > .01 ) { float nv = abs( dot( normalize( vViewPosition ), normal ) ), fw = .02 + .98 * pow( 1. - min( 1., nv ), 5. );\nreflectedLight.indirectSpecular *= mix( 1., mix( .7, .42 * ( 1. - fw ), wst ), wq ); // Pfütze: entweder Himmel aus der Umgebungskarte oder Dunst am Horizont, nie beides\n#ifdef USE_FOG\n  // Himmel über dem dunstigen Horizont spiegelt sich, flacher Blick = stärker\n  reflectedLight.indirectSpecular += fogColor * ( wst * fw * mix( .5, .72, wdp ) + ( 1. - wst ) * wq * .2 * pow( 1. - min( 1., nv ), 3. ) * ( .55 + .9 * texelRoughness.b ) );\n#endif\n}'); };

/* Spiegelungen auf nasser Fahrbahn: gespiegelte Gegenstände liegen unter der Straße und werden nur dort gezeichnet, wo Asphalt zu sehen ist.
   Die Straße markiert ihre sichtbaren Bildpunkte (Stencil), die Spiegelbilder bestehen den umgekehrten Tiefentest. */
const onRoad = m => Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
const _rm = new WeakMap(); function reflMat(src) {
  if (_rm.has(src)) return _rm.get(src); const m = new THREE.MeshLambertMaterial({ map: src?.map || null, vertexColors: !!src?.vertexColors, color: src?.map || src?.vertexColors ? '#ffffff' : src?.color || '#ffffff', side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc });
  m.onBeforeCompile = s => {
    uPud.value ||= pudTex(); Object.assign(s.uniforms, { uWet, uRain, uTime, uRoadY, uDry, uPud }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\nvWp = ( modelMatrix * vec4( transformed, 1. ) ).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uWet, uRain, uTime, uRoadY, uDry;\n' + PUD)
      // Deckkraft zuerst: Was kaum zu sehen ist, wird gar nicht erst beleuchtet
      .replace('#include <map_fragment>', `{ vec3 d = normalize( vWp - cameraPosition ); float t = ( cameraPosition.y - uRoadY ) / max( .004, - d.y ); vec2 q = cameraPosition.xz + d.xz * t; // Punkt auf der Straße
  float pt = pudT( uWet ), st = smoothstep( pt - .012, pt + .05, pudH( q ) ), fr = mix( .22, 1., pow( 1. - min( 1., abs( d.y ) ), 5. ) ), rip = 1. - uRain * .45 * texture2D( uPud, q * .14 + uTime * vec2( .11, .08 ) ).g;
  diffuseColor.a = smoothstep( .1, .5, uWet ) * ( 1. - .45 * uDry ) * mix( .13, .8, st ) * fr * rip * ( 1. - smoothstep( 90., 240., t ) ); if ( diffuseColor.a < .02 ) discard; }\n#include <map_fragment>`);
  }; _rm.set(src, m); return m;
}
function reflMesh(g, src) { const m = new THREE.Mesh(g, reflMat(src)); m.renderOrder = 6.5; m.layers.set(2); m.userData.keep = 1; return m; }
/* Rennspuren im Asphalt: vLn = [Abstand zur Ideallinie in m, Meter entlang der Strecke, Bremsen, Kurvenlast], vGr = Startaufstellung.
   Alles im Material des Asphalts, ohne zusätzliche Schicht. */
const roadPatch = s => {
  wetPatch(s); Object.assign(s.uniforms, { uDry });
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 ln; attribute float gr; varying vec4 vLn; varying float vGr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLn = ln; vGr = gr;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLn; varying float vGr; uniform float uDry; float rub = 0.;').replace('#include <map_fragment>', `#include <map_fragment>
{
  float d = vLn.x, ad = abs( d ), wh = exp( - ( ad - .82 ) * ( ad - .82 ) * 6.5 ), la = abs( abs( vMapUv.x * 8. ) - 2.8 );
  vec2 q = texture2D( roughnessMap, vec2( d * .19, vLn.y * .0045 ) ).gb; float n1 = q.y, n2 = texture2D( roughnessMap, vec2( d * .62 + .37, vLn.y * .013 ) ).b; // lange Schlieren in Fahrtrichtung
  float base = ( .4 + .3 * max( vLn.z, vLn.w ) ) * ( exp( - d * d * .3 ) * .75 + wh * .6 ) * ( .55 + .75 * n1 );
  float mark = vLn.z * smoothstep( .5, .78, n2 * .6 + n1 * .45 ) * exp( - max( 0., ad - 1.1 ) * max( 0., ad - 1.1 ) * 1.6 ) * .5; // blockierte Räder vor den Kurven
  // Abtrocknende Ideallinie: zuerst zwei Reifenspuren, dann ein breiter werdendes Band mit unruhigem Rand
  { float rg = ( n1 - .5 ) * .9 + ( n2 - .5 ) * .7, tr = smoothstep( .35, .9, wh + rg * .5 ) * smoothstep( .08, .45, uDry ), bd = 1. - smoothstep( .5 + 1.5 * uDry, 1.1 + 2.1 * uDry, ad + rg ); wL = uWet * ( 1. - .88 * max( tr, bd * smoothstep( .3, .85, uDry ) ) ); }
  { float la = abs( vMapUv.x * 8. ); wA = .2 * smoothstep( 3.6, 6.4, la ) - .13 * exp( - d * d * .16 ) + .07 * wh * ( 1. - uDry ) - .04; } // Wasser läuft zum Rand, die Ideallinie wird von den Reifen leer gefahren, in den Spurrillen steht etwas
  float grid = vGr * exp( - ( la - .8 ) * ( la - .8 ) * 22. ) * ( .3 + .6 * n2 ) * .62; // durchdrehende Räder am Start
  rub = clamp( base + mark + grid, 0., .85 );
  float off = smoothstep( 2.2, 3.4, ad ), near = 1. - smoothstep( 8., 34., vViewPosition.z ), mb = off * ( 1. - smoothstep( 4.4, 6.2, ad ) ) * vLn.w;
  float speck = mb * near > .01 ? smoothstep( .74, .86, texture2D( roughnessMap, vMapUv * 7.3 ).b ) * mb * near : 0.;
  { // Fertigerbahnen mit Längs- und Quernähten, ausgebesserte Stellen, vergossene Risse
    float lat = vMapUv.x * 8., s = vLn.y, zz = vViewPosition.z, nr = 1. - smoothstep( 22., 75., zz ), ln = floor( lat / 4.3 + .5 ), sm = abs( fract( lat / 4.3 ) - .5 ) * 4.3, w0 = .02 + zz * .0012;
    float tone = fract( sin( ln * 12.7 + floor( ( s + ln * 37. ) / 96. + .5 ) * 4.1 ) * 437.5 ) - .5, st = n1 - .5, gr = n2 - .5;
    diffuseColor.rgb *= ( 1. + .24 * tone + .13 * st + .1 * gr ) * ( 1. - .42 * smoothstep( w0 + .02, w0 * .4, sm ) * ( 1. - smoothstep( 40., 140., zz ) ) );
    float qj = ( fract( ( s + ln * 37. ) / 96. ) - .5 ) * 96.; diffuseColor.rgb *= 1. - .35 * smoothstep( .06 + zz * .004, .01, abs( qj ) ) * nr;
    vec2 pc = vec2( floor( ( lat + 1.3 ) / 2.6 ), floor( s / 11. ) ), pf = vec2( fract( ( lat + 1.3 ) / 2.6 ), fract( s / 11. ) ); float ph = fract( sin( dot( pc, vec2( 12.99, 78.23 ) ) ) * 43758.5 ), pe = min( min( pf.x, 1. - pf.x ) * 2.6, min( pf.y, 1. - pf.y ) * 11. );
    if ( ph > .955 ) diffuseColor.rgb *= mix( .5, .8, smoothstep( .05, .09 + zz * .002, pe - .12 ) ) * step( .12, pe ) + step( pe, .12 ); // Flicken mit Bitumenrand
  }
  float dr = uWet > .01 ? clamp( 1. - wL / uWet, 0., 1. ) * smoothstep( .05, .35, uWet ) : 0.; // trockener Asphalt ist heller als nasser
  diffuseColor.rgb *= ( 1. + 2.1 * dr ) * ( 1. - .72 * rub * ( 1. - .55 * dr ) ) * ( 1. + .1 * off * ( 1. - uWet ) ) * ( 1. - .1 * mb ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .012 ), .75 * speck ); // Reifenabrieb neben der Linie
}`).replace('#include <normal_fragment_begin>', 'roughnessFactor -= .2 * rub * ( 1. - uWet );\n#include <normal_fragment_begin>');
};
/* ---------- Geometrie-Helfer ---------- */
class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.r = []; }
  add(g, col, o = {}) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...(o.p || [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r || [0, 0, 0]))), new THREE.Vector3(...(o.s || [1, 1, 1])));
    if (g.index) g = g.toNonIndexed(); g = g.clone().applyMatrix4(m);
    const c = new THREE.Color(col), rg = RG[col] || [0, 0, 0, 0]; for (let i = 0; i < g.attributes.position.count; i++) this.r.push(rg[0], rg[1], rg[2] || 0, rg[3] || 0); this.p.push(...g.attributes.position.array); this.n.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) this.c.push(c.r, c.g, c.b);
    return this;
  }
  box(w, h, d, col, p, r) { return this.add(new THREE.BoxGeometry(w, h, d), col, { p, r }); }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('rg', new THREE.Float32BufferAttribute(this.r, 4)); return g;
  }
}
// Querschnitte [x, yMitte, zMitte, Breite, Höhe] zu einem runden Körper verbinden
function loft(S, seg = 14, pw = .62) {
  const p = [], ix = [], f = a => Math.sign(a) * Math.abs(a) ** pw;
  S.forEach(([x, y, z, w, h]) => { for (let i = 0; i < seg; i++) { const a = i / seg * 2 * Math.PI; p.push(x, y + f(Math.sin(a)) * h / 2, z + f(Math.cos(a)) * w / 2); } });
  for (let j = 0; j < S.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg, c = a + seg, d = b + seg; ix.push(a, b, c, b, d, c); }
  for (const j of [0, S.length - 1]) { const q = p.length / 3; p.push(S[j][0], S[j][1], S[j][2]); for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg; j ? ix.push(a, b, q) : ix.push(b, a, q); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}

/* ---------- Auto: eigenes Design, Blickrichtung +x ---------- */
const PITB = 16; // Abstand der Standplätze, einer je Team
const WHEELS = [[1.78, -.8, .3], [1.78, .8, .3], [-1.62, -.775, .39], [-1.62, .775, .39]];
// Eigene Lackaufteilung für alle Teams: c1 Grundfarbe, c2 und c3 Akzente
/* Bausteine: weiche Körper, Flügelprofile, Streben, Platten */
function sloft(S, sub = 4, seg = 18, pw = .62) { // Querschnitte weich verbinden
  const R = [], n = S.length; for (let i = 0; i < n - 1; i++) { const a = S[Math.max(0, i - 1)], b = S[i], c = S[i + 1], d = S[Math.min(n - 1, i + 2)]; for (let k = 0; k < sub; k++) { const t = k / sub; R.push(b.map((_, q) => q ? .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3) : mix(b[0], c[0], t))); } }
  R.push(S[n - 1]); return loft(R, seg, pw);
}
function foil(St, th = .1, cam = .06) { // Stationen [z, x vorne, y, Tiefe, Anstellung], Wölbung nach unten für Abtrieb
  const U = [0, .06, .2, .45, .75, 1], P = [...U.map(u => [u, 1]), ...U.slice(1, -1).reverse().map(u => [u, -1])], m = P.length, p = [], ix = [], t = u => th * 5 * (.2969 * Math.sqrt(u) - .126 * u - .3516 * u * u + .2843 * u ** 3 - .1015 * u ** 4) + .004;
  St.forEach(([z, x, y, c, a]) => P.forEach(([u, s]) => { const h = (s * t(u) - cam * 4 * u * (1 - u)) * c, w = u * c; p.push(x - w * Math.cos(a) + h * Math.sin(a), y + w * Math.sin(a) + h * Math.cos(a), z); }));
  for (let j = 0; j < St.length - 1; j++) for (let i = 0; i < m; i++) { const a = j * m + i, b = j * m + (i + 1) % m, c = a + m, d = b + m; ix.push(a, b, c, b, d, c); }
  for (const j of [0, St.length - 1]) for (let i = 1; i < m - 1; i++) { const a = j * m; j ? ix.push(a, a + i, a + i + 1) : ix.push(a, a + i + 1, a + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const span = (z, f, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const q = -z + 2 * z * i / n; return [q, ...f(Math.abs(q) / z)]; });
function rod(a, b, w, h) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length(), y = d.normalize(), x = new THREE.Vector3(1, 0, 0).addScaledVector(y, -y.x).normalize(), z = new THREE.Vector3().crossVectors(x, y); return new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).applyMatrix4(new THREE.Matrix4().makeBasis(x.multiplyScalar(w), y.multiplyScalar(l), z.multiplyScalar(h)).setPosition(A.add(B).multiplyScalar(.5))); }
function plate(P, d, bev) { const s = new THREE.Shape(P.map(q => new THREE.Vector2(...q))), g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: !!bev, bevelSize: bev, bevelThickness: bev, bevelSegments: 2 }); g.translate(0, 0, -d / 2); return g; }
const pipe = (P, r, n = 24, k = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(q => new THREE.Vector3(...q)), false, 'centripetal'), n, r, k);
/* Dünne geformte Fläche mit Vorder- und Rückseite: f(u, v) liefert [x, y, z] */
function sheet(f, nu, nv, th = .008) {
  const p = [], ix = [], n = (nu + 1) * (nv + 1), q = (a, b) => b * (nu + 1) + a; for (const s of [0, 1]) for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) { const w = f(a / nu, b / nv); p.push(w[0], w[1], w[2] + (s ? th : 0)); }
  for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) { const i = q(a, b), j = i + nu + 1; ix.push(i, j, i + 1, i + 1, j, j + 1, i + n, i + 1 + n, j + n, i + 1 + n, j + 1 + n, j + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const _car = new Map();
/* Karosserie nach den Proportionen der Autos ab 2026: schmaler, löffelförmiger Frontflügel mit drei Elementen, tief unterschnittene Seitenkästen,
   dreiteiliger Heckflügel auf zwei Stützen mit verjüngten Endplatten. Je Farbsatz einmal gebaut: nah in voller Feinheit, fern als einfaches Modell in einem Stück. */
function carGeo(c1, c2, c3) {
  const key = c1 + c2 + c3; if (_car.has(key)) return _car.get(key); if (_car.size > 40) _car.clear();
  const K = '#15171a', N = '#050505', g = new Geo(), up = new Geo(), fp = new Geo(), far = new Geo(), fw = new Geo(); // fw: Frontflügel, kann bei Schaden abfallen
  // Nase und Zelle: flache, breite Spitze, die auf dem Frontflügel sitzt
  const mono = [[2.985, .245, 0, .17, .07], [2.9, .262, 0, .225, .115], [2.6, .315, 0, .26, .175], [2.2, .38, 0, .31, .235], [1.7, .445, 0, .38, .31], [1.2, .485, 0, .46, .38], [.7, .49, 0, .58, .45], [.2, .485, 0, .7, .47], [-.3, .5, 0, .7, .5], [-.8, .46, 0, .56, .46]];
  g.add(sloft(mono, 2, 16, .5), c1); g.add(sloft([[2.99, .245, 0, .178, .078], [2.9, .262, 0, .233, .123], [2.6, .315, 0, .268, .183], [2.42, .345, 0, .292, .21]], 2, 16, .5), c3);
  for (const z of [-1, 1]) g.add(plate([[2.93, .09], [2.6, .11], [2.62, .26], [2.88, .23]], .014, .003), K, { p: [0, 0, z * .088] }); // zwei Stützen zum Flügel
  // Unterer Rumpf: tief eingezogen
  g.add(sloft([[.72, .24, 0, .5, .3], [.2, .24, 0, .66, .32], [-.5, .235, 0, .66, .3], [-1.1, .235, 0, .46, .28], [-1.75, .25, 0, .3, .22]], 2, 12, .5), K);
  // Frontflügel: Vorderkante in der Mitte vorn und tief, zu den Endplatten nach hinten und oben geschwungen
  const FZ = .645, lx = q => 2.985 - .25 * q ** 1.7, ly = q => .078 + .115 * smooth(.16, .66, q) - .012 * smooth(.78, 1, q), half = (a, b, f, s, n = 7) => { const r = Array.from({ length: n + 1 }, (_, i) => { const z = mix(a, b, i / n); return [z * s, ...f(z / FZ)]; }); return s > 0 ? r : r.reverse(); };
  fw.add(foil(span(FZ, q => [lx(q), ly(q), .175 + .035 * smooth(.55, 1, q), .1 + .12 * q], 14), .1, .06), c1);
  for (const s of [-1, 1]) {
    fw.add(foil(half(.125, .628, q => [lx(q) - .15 - .03 * smooth(.55, 1, q), ly(q) + .042 + .012 * q, .15 + .02 * q, .3 + .1 * q], s), .1, .07), c2);
    fw.add(foil(half(.12, .585, q => [lx(q) - .275 - .035 * smooth(.55, 1, q), ly(q) + .105 + .022 * q, .13 + .085 * smooth(.15, .7, q), .46 + .14 * q], s), .09, .08), K);
    // Endplatte: unten außen, oben nach innen geneigt
    const lean = y => s * (.66 - .3 * Math.max(0, y - .1) - .12 * Math.max(0, y - .3));
    fw.add(sheet((u, v) => { const x = mix(2.77, 2.2, u), top = .15 + .335 * smooth(-.05, .95, u), y = mix(.085, top, v); return [x, y, lean(y)]; }, 7, 4), c1);
    fw.add(sheet((u, v) => { const x = mix(2.6, 2.2, u), top = .15 + .335 * smooth(-.05, .95, mix(.3, 1, u)), y = mix(top - .05, top + .006, v); return [x, y, lean(y) + s * .006 - (s < 0 ? .004 : -.004)]; }, 6, 1, .01), c3);
    // Fußplatte mit hochgezogener Außenkante, kleines Zusatzflügelchen außen
    fw.add(sheet((u, v) => [mix(mix(2.74, 2.6, v), mix(2.2, 2.16, v), u), .088 - .03 * Math.sin(v * 3.1) + .1 * v ** 2.4 + .02 * u, s * mix(.655, .87, v)], 5, 6, .001).toNonIndexed(), K);
    fw.add(foil(half(.61, .755, () => [2.42, .29, .19, .5], s, 2), .08, .07), K);
  }
  const pods = [[.735, .612, .425, .44, .12], [.6, .585, .43, .48, .23], [.33, .545, .42, .5, .32], [0, .525, .4, .5, .34], [-.4, .495, .34, .45, .34], [-.8, .455, .245, .37, .32], [-1.15, .43, .165, .27, .27], [-1.55, .42, .1, .2, .2]];
  for (const z of [-1, 1]) {
    const pod = pods.map(([x, y, c, w, h]) => [x, y, z * c, w, h]); g.add(sloft(pod, 2, 16, .62), c1);
    // Kühleinlass mit vorstehender Oberlippe
    g.add(loft([[.742, .6, z * .425, .385, .078], [.7, .6, z * .425, .385, .078]], 16, .55), N); g.add(sloft([[.83, .672, z * .425, .3, .012], [.74, .676, z * .425, .43, .024], [.55, .698, z * .425, .46, .03]], 2, 12), c1);
    for (let i = 0; i < 5; i++) g.box(.014, .01, .16 - i * .012, K, [-.5 - i * .085, .668 - i * .014, z * (.29 - i * .017)]); // Kühlschlitze
    // Leitwerk vor dem Unterboden: senkrechtes Blatt und drei Lamellen
    g.add(sheet((u, v) => [mix(1.12, 1.0, u), mix(.07, .36 - .05 * u, v), z * mix(.835, .85, u)], 1, 3), K); g.add(plate([[1.16, .055], [.55, .055], [.55, .075], [1.12, .075]], .13), K, { p: [0, 0, z * .82] });
    for (let i = 0; i < 3; i++) g.add(sheet((u, v) => [mix(1.0, .52, u), .12 + i * .08 + mix(0, .052, v) + .025 * u, z * (.85 - .13 * u * u)], 4, 1), K);
    // Unterbodenkante mit 45-Grad-Schlitzen vor dem Hinterrad
    g.add(plate([[.55, .07], [-1.0, .07], [-1.0, .11], [-.3, .1], [.5, .125]], .012), K, { p: [0, 0, z * .725] }); for (let i = 0; i < 4; i++) g.add(new THREE.BoxGeometry(.16, .035, .01), K, { p: [-.82 - i * .085, .1, z * .655], r: [0, z * .8, 0] });
    // Heckflügel-Endplatte: oben abgerundet, nach unten schmaler und nach innen gezogen
    const ez = y => z * (.585 - .028 * smooth(.9, .985, y) - .085 * smooth(.86, .5, y)), ep = (v0, v1, o = 0) => sheet((u, v) => { const t = mix(v0, v1, v), y = mix(.47, .985, t), a = mix(-2.0, -1.87, smooth(0, .6, t)) - .05 * smooth(.9, 1, t), b = mix(-2.2, -2.45, smooth(0, .62, t)); return [mix(a, b, u), y, ez(y) + (o ? z * o : 0) - .004]; }, 4, Math.max(2, Math.round((v1 - v0) * 9)));
    g.add(ep(0, 1), c1); g.add(ep(.8, 1, .005), c3);
    g.add(plate([[-1.66, .44], [-1.84, .44], [-2.0, .7], [-2.1, .822], [-1.95, .815], [-1.86, .7]], .018, .004), K, { p: [0, 0, z * .12] }); // zwei Stützen
    // Querlenker, Druckstrebe, Spurstange
    const fz = z * .66, rz = z * .58; for (const [a, b, w, h] of [[[2.1, .5, z * .15], [1.8, .52, fz], .035, .01], [[1.4, .53, z * .2], [1.76, .52, fz], .035, .01], [[2.08, .3, z * .13], [1.8, .24, fz], .035, .01], [[1.35, .3, z * .2], [1.76, .24, fz], .035, .01], [[1.7, .56, z * .17], [1.8, .28, fz], .022, .013], [[2.0, .4, z * .14], [1.95, .4, fz], .022, .009],
      [[-1.2, .5, z * .2], [-1.56, .5, rz], .035, .01], [[-1.95, .46, z * .08], [-1.66, .5, rz], .035, .01], [[-1.2, .26, z * .22], [-1.56, .23, rz], .035, .01], [[-2.0, .27, z * .1], [-1.66, .23, rz], .035, .01], [[-1.45, .56, z * .15], [-1.58, .28, rz], .022, .013], [[-1.62, .36, z * .1], [-1.62, .36, z * .66], .03, .03]]) g.add(rod(a, b, w, h), K);
    // Bremstrommeln mit Belüftung
    g.add(new THREE.CylinderGeometry(.2, .215, .1, 14), K, { p: [1.78, .36, z * .635], r: [Math.PI / 2, 0, 0] }).add(new THREE.CylinderGeometry(.2, .215, .1, 14), K, { p: [-1.62, .36, z * .565], r: [Math.PI / 2, 0, 0] }); g.box(.14, .17, .05, N, [1.96, .37, z * .61]);
    // Spiegel: flach und breit, weit außen
    up.add(sloft([[.79, .825, z * .56, .19, .035], [.74, .825, z * .56, .24, .07], [.67, .825, z * .56, .245, .075]], 2, 12, .5), K); up.box(.006, .055, .2, '#33454e', [.666, .825, z * .56]); up.add(rod([.74, .79, z * .6], [.7, .69, z * .56], .035, .006), K); up.add(rod([.74, .82, z * .46], [.72, .7, z * .28], .025, .007), K);
    up.add(sheet((u, v) => [mix(.1, -.12, u), .9 + .045 * v + .012 * u, z * mix(.33, .39, v)], 1, 1), K); // Leitblech an der Halo-Schulter
  }
  // Motorabdeckung: hoher Einlass, breit auslaufendes Heck, Finne
  g.add(sloft([[-.1, .925, 0, .235, .235], [-.3, .895, 0, .3, .36], [-.75, .79, 0, .37, .5], [-1.2, .665, 0, .37, .46], [-1.55, .56, 0, .36, .32], [-1.74, .51, 0, .33, .23]], 3, 16, .68), c1);
  g.add(sloft([[-.096, .928, 0, .245, .243], [-.3, .895, 0, .309, .368], [-.46, .867, 0, .335, .42]], 2, 16, .68), c3); g.add(loft([[-.09, .945, 0, .165, .165], [-.2, .945, 0, .165, .165]], 16, .8), N); g.box(.02, .16, .012, K, [-.086, .945, 0]);
  g.add(sloft([[-.55, 1.052, 0, .1, .02], [-.8, 1.028, 0, .15, .03], [-1.2, .9, 0, .16, .03], [-1.6, .713, 0, .14, .026]], 2, 10), c2); g.add(plate([[-.72, 1.04], [-1.1, 1.02], [-1.72, .965], [-1.8, .93], [-1.76, .62], [-1.5, .72], [-1.15, .87]], .012, .003), c2);
  g.add(new THREE.CylinderGeometry(.062, .062, .12, 14), N, { p: [-1.78, .53, 0], r: [0, 0, Math.PI / 2] });
  up.add(sloft([[-.17, 1.115, 0, .2, .014], [-.24, 1.12, 0, .3, .035], [-.36, 1.12, 0, .26, .02]], 2, 10), K); up.box(.06, .08, .03, K, [-.26, 1.075, 0]); // Kamera
  // Cockpit: Öffnung, Polster
  g.add(new THREE.CylinderGeometry(1, 1, .03, 24), N, { p: [.16, .725, 0], s: [.4, 1, .215] }); g.add(new THREE.TorusGeometry(1, .13, 6, 22), '#1d2024', { p: [.16, .735, 0], r: [Math.PI / 2, 0, 0], s: [.4, .225, .32] }); g.add(sloft([[-.02, .8, 0, .36, .12], [-.1, .84, 0, .34, .2], [-.2, .86, 0, .28, .22]], 2, 14), '#1d2024');
  // Flacher Unterboden, großer Diffusor
  const fl = [[1.0, .3], [.92, .7], [.55, .72], [-1.05, .72], [-1.2, .58], [-1.72, .5]]; g.add(plate([...fl, ...fl.map(([x, z]) => [x, -z]).reverse()], .025, .006).rotateX(Math.PI / 2), K, { p: [0, .065, 0] });
  g.add(new THREE.BoxGeometry(.78, .02, .98), K, { p: [-2.03, .21, 0], r: [0, 0, -.37] }); for (const z of [-.49, -.25, .25, .49]) g.add(plate([[-1.7, .07], [-2.05, .15], [-2.38, .28], [-2.4, .355], [-1.7, .09]], .012), K, { p: [0, 0, z] });
  g.add(sloft([[-1.7, .4, 0, .24, .24], [-2.1, .4, 0, .15, .16], [-2.5, .4, 0, .1, .11]], 2, 12), K); g.box(.012, .075, .08, '#ff2020', [-2.507, .4, 0]);
  // Heckflügel: drei Elemente, das oberste ist die bewegliche Klappe
  g.add(foil(span(.566, () => [-1.87, .805, .25, .1], 4), .1, .08), K); g.add(foil(span(.566, () => [-2.06, .85, .18, .38], 4), .09, .08), K);
  // Halo
  up.add(pipe([[.92, .69, 0], [.8, .83, 0], [.66, .915, 0]], .03, 8, 8), K); up.add(pipe([[-.24, .83, -.3], [-.05, .89, -.32], [.25, .925, -.28], [.54, .925, -.16], [.67, .92, 0], [.54, .925, .16], [.25, .925, .28], [-.05, .89, .32], [-.24, .83, .3]], .034, 28, 6), K);
  up.add(new THREE.CylinderGeometry(.13, .13, .02, 14, 1, false), K, { p: [.5, .74, 0], r: [0, 0, 1.25] }); // Lenkrad
  fp.add(foil(span(.557, () => [.02, 0, .21, 0], 4), .09, .07), c2);
  // Fernmodell
  far.add(loft([mono[0], mono[2], mono[4], mono[7], mono[9]], 8, .5), c1).add(loft([[2.99, .245, 0, .19, .09], [2.42, .345, 0, .3, .216]], 8, .5), c3).add(loft([[-.1, .925, 0, .235, .235], [-.75, .79, 0, .37, .5], [-1.74, .51, 0, .33, .23]], 8), c1).add(loft([[-.09, .93, 0, .25, .25], [-.44, .87, 0, .34, .42]], 8), c3).box(2.6, .04, 1.4, K, [-.35, .07, 0]).box(.26, .02, 1.28, c1, [2.76, .14, 0], [0, 0, -.2]).box(.18, .02, 1.28, c2, [2.58, .22, 0], [0, 0, -.4]).box(.2, .02, 1.28, K, [2.42, .32, 0], [0, 0, -.6]).box(.4, .025, 1.15, K, [-2.05, .83, 0], [0, 0, -.2]).box(.2, .02, 1.15, c2, [-2.28, .95, 0], [0, 0, -.55]).box(.75, .16, .9, K, [-2.0, .2, 0], [0, 0, -.28]).box(.02, .075, .1, '#ff2020', [-2.51, .4, 0]).box(1, .1, .012, c2, [-1.25, .95, 0], [0, 0, .08]).box(.16, .4, .26, K, [-1.95, .62, 0]);
  for (const z of [-1, 1]) far.add(loft([[.74, .6, z * .425, .44, .16], [.2, .535, z * .41, .5, .33], [-.8, .455, z * .245, .37, .32], [-1.55, .42, z * .1, .2, .2]], 8), c1).box(.5, .28, .02, c1, [2.45, .22, z * .63]).box(.5, .025, .2, K, [2.45, .08, z * .76]).box(.55, .3, .02, c1, [-2.16, .82, z * .58]).box(.5, .1, .03, c3, [-2.16, .94, z * .58]).box(.05, .03, .9, K, [1.8, .42, z * .4]).box(.05, .03, .9, K, [-1.6, .42, z * .35]).box(.5, .24, .02, K, [.8, .2, z * .8]).box(.08, .06, .22, K, [.72, .825, z * .56]);
  for (const [x, z, w] of WHEELS) far.add(new THREE.CylinderGeometry(.36, .36, w, 12), '#1b1b1c', { p: [x, .36, z], r: [Math.PI / 2, 0, 0] }).add(new THREE.CircleGeometry(.2, 10), '#30363a', { p: [x, .36, z + Math.sign(z) * (w / 2 + .004)], r: [z < 0 ? Math.PI : 0, 0, 0] });
  far.add(new THREE.TorusGeometry(.3, .035, 4, 8), K, { p: [.25, .92, 0], r: [Math.PI / 2, 0, 0], s: [1.35, 1, 1] }).add(new THREE.SphereGeometry(.15, 8, 6), c3, { p: [.02, .87, 0] });
  const r = { body: g.done(), fw: fw.done(), up, flap: fp.done(), far: far.done() }; _car.set(key, r); return r;
}
/* Startnummer und Teamname als Aufkleber, der Form der Karosserie angepasst; einmal berechnet, für alle Autos gleich */
let _dec; function decalGeo(body) {
  if (_dec) return _dec; const m = new THREE.Mesh(body, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster(), p = [], uv = [], ix = [];
  const put = (o, u, v, dir, n, k, U) => { const b = p.length / 3, hit = [], H = []; for (let j = 0; j <= k; j++) for (let i = 0; i <= n; i++) { const s = i / n - .5, t = j / k - .5, q = new THREE.Vector3(...o).addScaledVector(u, s).addScaledVector(v, t); rc.set(q, dir); const h = rc.intersectObject(m)[0]; H.push(q); hit.push(h ? h.distance : null); uv.push(mix(U[0], U[2], i / n), mix(U[1], U[3], j / k)); }
    const ok = hit.filter(h => h != null).sort((a, b) => a - b), md = ok[ok.length >> 1]; H.forEach((q, i) => { const d = hit[i] == null || Math.abs(hit[i] - md) > .16 ? md : hit[i]; q.addScaledVector(dir, d - .006); p.push(q.x, q.y, q.z); }); for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { const a = b + j * (n + 1) + i, c = a + n + 1; ix.push(a, a + 1, c, a + 1, c + 1, c); } };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), NU = [0, .5, .5, 1], TX = [0, 0, 1, .5];
  put([1.52, 2, 0], V(0, 0, -.25), V(-.5, .0, 0), V(0, -1, 0), 8, 6, NU);
  for (const z of [1, -1]) { const d = V(0, 0, -z); put([-.12, .53, z * 2], V(z * .84, z * .05, 0), V(0, .185, 0), d, 12, 4, TX); put([-2.16, .8, z * 2], V(z * .34, 0, 0), V(0, .17, 0), d, 2, 4, NU); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return _dec = g;
}
const _dt = new Map(); function decalTex(num, name, c1, c2) {
  const f = document.fonts?.check?.('800 40px "Saira Condensed"') ?? true, k = [num, name, c1, c2, f].join('|'); if (_dt.has(k)) return _dt.get(k); if (_dt.size > 80) { _dt.forEach(t => t.dispose()); _dt.clear(); }
  const lum = c => { const q = new THREE.Color(c); return .3 * q.r + .59 * q.g + .11 * q.b; }, ink = lum(c1) > .22 ? '#101215' : '#ffffff', rim = lum(c1) > .22 ? '#ffffff' : '#101215';
  const t = tex(512, 256, x => { x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.font = 'italic 800 128px "Saira Condensed","Arial Narrow",Arial,sans-serif'; x.lineWidth = 9; x.strokeStyle = rim; x.fillStyle = ink; x.strokeText(num, 124, 68); x.fillText(num, 124, 68);
    let s = 92; do { x.font = `700 ${s}px "Saira Condensed","Arial Narrow",Arial,sans-serif`; s -= 4; } while (s > 26 && x.measureText(name).width > 490); x.fillText(name, 256, 194); });
  _dt.set(k, t); return t;
}
let _ct; const contact = () => _ct ||= tex(384, 160, (x, w, h) => { const d = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const X = (i / w - .5) * 6 + .2, Z = Math.abs((j / h - .5) * 2.5), hw = X > 2.2 ? .7 : X > 1.05 ? .24 : X > -1.2 ? .72 : .5, body = smooth(3.15, 2.75, X) * smooth(-2.65, -2.1, X) * smooth(hw + .2, hw - .16, Z) * (X > 1.05 && X < 2.2 ? .4 : .62); let a = body; for (const [wx, wz, ww] of [WHEELS[1], WHEELS[3]]) { const u = Math.abs(X - wx), v = Math.max(0, Math.abs(Z - wz) - ww / 2 + .02); a = Math.max(a, smooth(.42, .05, u) * smooth(.15, 0, v) * .97); a = 1 - (1 - a) * (1 - .4 * smooth(.62, .2, u) * smooth(.3, .02, v)); } d.data[(j * w + i) * 4 + 3] = a * 255; } x.putImageData(d, 0, 0); });
const SHM = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), LOD = 45; // ab dieser Entfernung reicht das einfache Modell
function buildCar(c1, c2, helmet, ghost, c3 = c2, num = '', name = '', rim = 0) {
  const G = carGeo(c1, c2, c3), root = new THREE.Group(), near = new THREE.Group(), K = '#15171a'; root.add(near);
  const mat = ghost ? new THREE.MeshBasicMaterial({ color: '#bfe9ff', transparent: true, opacity: .28, depthWrite: false }) : rgMat(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .36, metalness: 0, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1 }), 'PBR_PAINT'), tyM = ghost ? mat : tyreMat();
  const add = (g, m, p = near) => { const o = new THREE.Mesh(g, m); o.receiveShadow = !ghost; p.add(o); return o; }, body = add(G.body, mat);
  // Helm: Schale mit Kinnpartie, dunkles Visier, Streifen
  const hg = new Geo(); hg.p = G.up.p.slice(); hg.n = G.up.n.slice(); hg.c = G.up.c.slice(); hg.r = G.up.r.slice();
  hg.add(sloft([[.175, .85, 0, .1, .1], [.14, .86, 0, .2, .2], [.06, .872, 0, .25, .26], [-.04, .875, 0, .255, .265], [-.12, .87, 0, .2, .21], [-.155, .865, 0, .1, .1]], 3, 16, .9), helmet).add(sloft([[.178, .88, 0, .13, .055], [.15, .884, 0, .212, .08], [.08, .889, 0, .262, .085], [.02, .89, 0, .262, .06]], 3, 14, .85), '#0b0d10').add(sloft([[.12, .982, 0, .05, .01], [.02, 1.005, 0, .06, .012], [-.1, .972, 0, .05, .012]], 3, 8), c1).add(sloft([[.06, .74, 0, .3, .14], [-.12, .75, 0, .34, .16]], 2, 12), c1);
  const upper = add(hg.done(), mat), flap = add(G.flap, mat); flap.position.set(-2.215, .925, 0); flap.rotation.z = -.55;
  if (!ghost && num !== '') {
    const dm = new THREE.MeshStandardMaterial({ map: decalTex(String(num), name, c1, c2), transparent: true, depthWrite: false, roughness: .42, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), d = new THREE.Mesh(decalGeo(G.body), dm); d.receiveShadow = true; near.add(d);
    const fm = new THREE.MeshStandardMaterial({ map: decalTex(String(num), name, c2, c1), transparent: true, depthWrite: false, roughness: .42 }), fg = new THREE.PlaneGeometry(.86, .165), q = fg.attributes.uv; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) * .5); const f = new THREE.Mesh(fg, fm); f.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0))); f.position.set(-.095, -.032, 0); flap.add(f); // Teamname am Heckflügel, von hinten lesbar
  }
  const fw = add(G.fw, mat); root.userData = { body, upper, flap, fw, near, rim, wheels: [], tyres: {}, tyM: ghost ? null : tyM };
  WHEELS.forEach(([x, z, w], i) => { const piv = new THREE.Group(); piv.position.set(x, .36, z); const s = Math.sign(z), m = add(wheelGeo(w, 'M', rim, s), tyM, piv); near.add(piv); root.userData.wheels.push({ piv, m, w, s, front: i < 2 }); });
  if (!ghost) { const f = root.userData.far = new THREE.Mesh(G.far, mat); f.visible = false; root.add(f); /* Schatten wirft immer das einfache Modell, das spart den Großteil der Arbeit */ const s = new THREE.Mesh(G.far, SHM); s.castShadow = true; root.add(s); root.userData.shade = s; }
  // Schatten am Boden: weich unter dem Wagen, kräftig direkt an den Reifen, damit das Auto satt auf der Straße steht
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.5), new THREE.MeshBasicMaterial({ map: contact(), transparent: true, depthWrite: false, opacity: ghost ? 0 : .92, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = .012; sh.position.x = .2; root.add(sh);
  return root;
}
const TYC = { S: '#ff3b30', M: '#ffd21f', H: '#f4f4f4', I: '#36c25a', W: '#2f8cff' }, _wg = {}, _rim = {};
/* Räder nach dem Aufbau der Autos ab 2026: flacher Carbonring außen, dahinter versenkt die Magnesiumfelge.
   Drei Bauarten: 0 = zehn breite Speichen, 1 = geschlossene Scheibe mit Rippen, 2 = sieben Doppelspeichen. s: Außenseite (+1 rechts, -1 links) */
function rimGeo(kind, lo) {
  const id = kind + (lo ? 'l' : ''); if (_rim[id]) return _rim[id]; const RO = .19, sh = new THREE.Shape(Array.from({ length: lo ? 20 : 40 }, (_, k) => new THREE.Vector2(RO * Math.cos(k * Math.PI / (lo ? 10 : 20)), RO * Math.sin(k * Math.PI / (lo ? 10 : 20)))));
  const H = kind === 0 ? Array.from({ length: 10 }, (_, k) => [k * .62832, .31416]) : kind === 2 ? Array.from({ length: 7 }, (_, k) => [[k * .89760, .285], [k * .89760 + .4488, .1638]]).flat() : [];
  for (const [m, a] of H) { // Fenster zwischen den Speichen: außen breit, zur Nabe schmal, Ecken gerundet
    const w0 = kind ? .0085 : .0125, w1 = kind ? .0075 : .0105, r0 = a < .2 ? .112 : .076, r1 = .174, P = (r, t) => [r * Math.cos(m + t), r * Math.sin(m + t)], b0 = a - w0 / r0, b1 = a - w1 / r1, C = [P(r0, -b0), P(r1, -b1), P(r1, 0), P(r1, b1), P(r0, b0)], n = C.length, h = new THREE.Path(), L = (p, q, t) => [mix(p[0], q[0], t), mix(p[1], q[1], t)];
    C.forEach((c, k) => { if (lo) return k ? h.lineTo(...c) : h.moveTo(...c); const p = C[(k + n - 1) % n], q = C[(k + 1) % n], d = k === 2 ? .3 : .011, f = z => Math.min(.45, d / Math.hypot(z[0] - c[0], z[1] - c[1])), A = L(c, p, k === 2 ? .3 : f(p)), B = L(c, q, k === 2 ? .3 : f(q)); k ? h.lineTo(...A) : h.moveTo(...A); h.quadraticCurveTo(...(k === 2 ? P(r1 * 1.012, 0) : c), ...B); });
    h.closePath(); sh.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(sh, { depth: .017, bevelEnabled: !lo, bevelThickness: .0035, bevelSize: .003, bevelOffset: -.003, bevelSegments: 1, curveSegments: 2 }), p = g.attributes.position, keep = [];
  for (let k = 0; k < p.count; k += 3) if (!(p.getZ(k) < -.003 && p.getZ(k + 1) < -.003 && p.getZ(k + 2) < -.003)) for (let q = 0; q < 3; q++) { const x = p.getX(k + q), y = p.getY(k + q), r = Math.hypot(x, y); keep.push(x, y, p.getZ(k + q) - .017 + .026 * (1 - smooth(.04, RO, r))); } // Rückseite weg, zur Nabe hin gewölbt
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); o.computeVertexNormals(); return _rim[id] = o;
}
function wheelGeo(w, t, kind = 0, s = 1, flat = false, lo = false) {
  return _wg[[w, t, kind, s, flat, lo]] ||= (() => {
    const g = new Geo(), h = w / 2, R = [s * Math.PI / 2, 0, 0], V = P => P.map(q => new THREE.Vector2(...q)), lathe = (P, c, n) => g.add(new THREE.LatheGeometry(V(P), n), c, { r: R }), ro = [s < 0 ? Math.PI : 0, 0, 0], K = '#15171a', D = '#101113';
    /* y der Profile zeigt nach außen */
    if (!flat) lathe([[.2, -h + .03], [.262, -h + .002], [.3, -h], [.335, -h + .008], [.352, -h + .028], [.36, -h + .06], [.36, h - .06], [.352, h - .028], [.335, h - .008], [.3, h], [.262, h - .002], [.252, h - .012]].filter((_, k) => !lo || ![1, 4, 7].includes(k)), '#1b1b1c', lo ? 24 : 72);
    else { // Geplatzter Reifen: zusammengefallen, ausgefranst, einzelne Fetzen
      const L = new THREE.LatheGeometry(V([[.2, -h + .03], [.262, -h + .004], [.292, -h + .01], [.302, -h + .05], [.285, 0], [.3, h - .05], [.29, h - .012], [.262, h - .004], [.252, h - .012]]), 26), p = L.attributes.position;
      for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k), r = Math.hypot(x, z); if (r < .27) continue; const a = Math.atan2(z, x), f = 1 + .045 * Math.sin(a * 5) * Math.sin(a * 3 + 1) - .02 * Math.abs(Math.sin(a * 11)); p.setXYZ(k, x * f, p.getY(k) + .014 * Math.sin(a * 7), z * f); } L.computeVertexNormals(); g.add(L, '#1b1b1c', { r: R });
      for (let k = 0; k < 9; k++) { const a = k * .698 + Math.sin(k * 5) * .2, r = .3 + .02 * (k % 3); g.box(.11 + .03 * (k % 2), .012, w * (.2 + .12 * (k % 3)), '#1b1b1c', [Math.cos(a) * r, Math.sin(a) * r, (k % 3 - 1) * w * .28], [0, 0, a + .9 + .3 * Math.sin(k * 3)]); }
    }
    lathe([[.264, h - .006], [.262, h + .002], [.252, h + .006], [.23, h + .003], [.206, h - .012], [.193, h - .03], [.19, h - .046], [.19, h - .1]].filter((_, k) => !lo || ![0, 3, 5].includes(k)), K, lo ? 20 : 36); // Carbonring mit Übergang in das Felgenbett
    g.add(new THREE.CircleGeometry(.2, 16), D, { p: [0, 0, s * (h - .098)], r: ro }); g.add(new THREE.RingGeometry(.075, .15, 24), '#30363a', { p: [0, 0, s * (h - .094)], r: ro }); // Bremstrommel und Scheibe dahinter
    if (kind === 1) lathe([[.192, h - .042], [.17, h - .034], [.12, h - .024], [.06, h - .017], [.03, h - .015]], '#b9bdc2', lo ? 20 : 36); else g.add(rimGeo(kind, lo), kind === 2 ? '#3c4045' : '#5a6066', { p: [0, 0, s * (h - .036)], r: ro });
    if (kind === 1 && !lo) for (let k = 0; k < 10; k++) { const a = k * .62832; for (const [r, z] of [[.085, .0195], [.145, .0285]]) g.box(.062, .004, .006, '#8f9499', [Math.cos(a) * r, Math.sin(a) * r, s * (h - z)], [0, 0, a]); }
    // Nabe und Zentralmutter
    lathe([[.05, h - .016], [.047, h + .002], [.036, h + .01], [.034, h + .03], [.02, h + .036], [0, h + .036]], '#17191c', lo ? 8 : 16); g.add(new THREE.CylinderGeometry(.0395, .042, .014, 6), '#ddd', { p: [0, 0, s * (h + .013)], r: R }); g.add(new THREE.CircleGeometry(.013, 8), '#e0402c', { p: [0, 0, s * (h + .0368)], r: ro });
    g.add(new THREE.CircleGeometry(.21, 20), '#0a0b0c', { p: [0, 0, -s * (h - .035)], r: [s < 0 ? 0 : Math.PI, 0, 0] }); // Innenseite
    if (!flat) for (const q of [0, Math.PI]) { // Mischungsfarbe: zwei Bögen, die in ein Karomuster auslaufen
      const arc = (r0, r1, a, l, n) => g.add(new THREE.RingGeometry(r0, r1, n, 1, a + q, l), TYC[t], { p: [0, 0, s * (h + .0012)], r: ro }); arc(.288, .312, .5, 1.55, lo ? 8 : 14); if (lo) continue; for (let k = 0; k < 4; k++) { arc(k % 2 ? .288 : .3, k % 2 ? .3 : .312, 2.05 + k * .07, .07, 1); arc(k % 2 ? .3 : .288, k % 2 ? .312 : .3, .43 - k * .07, .07, 1); }
      arc(.286, .316, 2.78, .035, 1); arc(.286, .294, 2.815, .22, 3); arc(.308, .316, 2.815, .22, 3); arc(.286, .316, 3.035, .035, 1);
    }
    return g.done();
  })();
}
function setTyre(car, t, burst = null) { car.userData.ty = [t, burst]; car.userData.wheels.forEach((w, i) => w.m.geometry = wheelGeo(w.w, t, car.userData.rim, w.s, burst === i, !!car.userData.lo)); }
function tex(w, h, fn, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
let _blob; const blob = () => _blob ||= tex(128, 64, (x, w, h) => { x.translate(w / 2, h / 2); x.scale(2, 1); const g = x.createRadialGradient(0, 0, 6, 0, 0, 31); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(-32, -32, 64, 64); });

/* ---------- Oberflächen: aus einem Höhenbild entstehen Farbe und Relief ---------- */
// Nahtlos kachelbares Rauschen
function tileNoise(n, cells, seed) { const r = rng(seed), g = Float32Array.from({ length: cells * cells }, r), o = new Float32Array(n * n), q = cells / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x * q, v = y * q, i = u | 0, j = v | 0, a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), I = (i + 1) % cells, J = (j + 1) % cells; o[y * n + x] = mix(mix(g[j * cells + i], g[j * cells + I], s), mix(g[J * cells + i], g[J * cells + I], s), t); } return o; }
// Höhenbild -> Relieftextur (Normal Map) und Farbtextur
function relief(n, H, strength, color, rough) {
  const nm = tex(n, n, x => { const d = x.createImageData(n, n), p = d.data; for (let y = 0; y < n; y++) for (let i = 0; i < n; i++) { const k = y * n + i, dx = (H[y * n + (i + 1) % n] - H[y * n + (i + n - 1) % n]) * strength, dy = (H[((y + 1) % n) * n + i] - H[((y + n - 1) % n) * n + i]) * strength, l = Math.hypot(dx, dy, 1); p[k * 4] = 127.5 - dx / l * 127.5; p[k * 4 + 1] = 127.5 + dy / l * 127.5; p[k * 4 + 2] = 127.5 + 127.5 / l; p[k * 4 + 3] = 255; } x.putImageData(d, 0, 0); }, 1); nm.colorSpace = THREE.NoColorSpace;
  const cm = tex(n, n, x => { const d = x.createImageData(n, n), p = d.data; for (let k = 0; k < n * n; k++) { const c = color(H[k], k); p[k * 4] = c[0]; p[k * 4 + 1] = c[1]; p[k * 4 + 2] = c[2]; p[k * 4 + 3] = 255; } x.putImageData(d, 0, 0); }, 1);
  // Rot = Umgebungsverdeckung, Grün = Rauheit, Blau = Senken für Pfützen
  const rm = rough && tex(n, n, x => { const d = x.createImageData(n, n), p = d.data; for (let k = 0; k < n * n; k++) { const [g, b, a = 1] = rough(k); p[k * 4] = 255 * a; p[k * 4 + 1] = 255 * g; p[k * 4 + 2] = 255 * (b || 0); p[k * 4 + 3] = 255; } x.putImageData(d, 0, 0); }, 1); if (rm) rm.colorSpace = THREE.NoColorSpace; return { nm, cm, rm };
}
const hsh = n => { const v = Math.sin(n * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
let _surf; function surfaces() {
  if (_surf) return _surf; const n = 512, lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  // Asphalt: Splittkörnung, dazu feine Risse und Flicken
  const a1 = tileNoise(n, 256, 3), a2 = tileNoise(n, 128, 5), a3 = tileNoise(n, 9, 8), cr = new Float32Array(n * n), r = rng(21); for (let q = 0; q < 7; q++) { let x = r() * n, y = r() * n, a = r() * 6.3; for (let i = 0; i < 230; i++) { a += (r() - .5) * .75; x += Math.cos(a); y += Math.sin(a); cr[mod(Math.round(y), n) * n + mod(Math.round(x), n)] = 1; } }
  const A = a1.map((v, k) => v * .55 + a2[k] * .45 - cr[k] * .3), as = relief(n, A, 1.15, (h, k) => { const v = 88 + (a1[k] * .55 + a2[k] * .45) * 26 + (a3[k] - .5) * 13 - cr[k] * 4; return [v * 1.03, v, v * .955]; }, k => [clamp(.98 - a1[k] * .2 - smooth(.55, .85, a3[k]) * .06 - cr[k] * .35, 0, 1), clamp(a3[k] * .75 + a2[k] * .25, 0, 1), clamp(.62 + a1[k] * .4 + a2[k] * .2 - cr[k] * .5, 0, 1)]);
  // Wiese: Büschel
  const g1 = tileNoise(n, 170, 11), g2 = tileNoise(n, 46, 13), g3 = tileNoise(n, 8, 17), gr = relief(n, g1.map((v, k) => v * .6 + g2[k] * 1.1), 2.6, (h, k) => { const c = lerp3([72, 98, 38], [132, 156, 76], clamp(g1[k] * .5 + g2[k] * .6 - .05, 0, 1)), m = .9 + g3[k] * .2; return c.map(v => v * m); }, k => [clamp(1.02 - g1[k] * .2 - g2[k] * .16, 0, 1), 0, clamp(.45 + g1[k] * .4 + g2[k] * .5, 0, 1)]);
  // Kies: Steine und Harkspuren
  const k1 = tileNoise(n, 150, 23), k2 = tileNoise(n, 75, 29), rk = k1.map((_, k) => Math.sin((k % n) / n * Math.PI * 2 * 22) * .5 + .5), ki = relief(n, k1.map((v, k) => v * .9 + k2[k] * .6 + rk[k] * .75), 2.4, (h, k) => { const v = .74 + (k1[k] * .5 + k2[k] * .3 + rk[k] * .12) * .42; return [214 * v, 194 * v, 152 * v]; }, k => [clamp(1 - k2[k] * .3, 0, 1), 0, clamp(.4 + k1[k] * .4 + k2[k] * .3 + rk[k] * .3, 0, 1)]);
  // Leitplanke: verzinktes Stahlprofil mit zwei Wellen, Stoß alle 4 m, Schleifspuren
  const m = 256, l1 = tileNoise(m, 32, 41), l2 = tileNoise(m, 128, 43), pf = y => y < .14 || y > .97 ? 0 : .5 - .5 * Math.cos((y - .14) / .83 * Math.PI * 4), st = Float32Array.from({ length: m }, (_, y) => hsh(y)), ls = relief(m, l1.map((v, k) => { const x = k % m, y = 1 - (k / m | 0) / m; return pf(y) + v * .012 + (x < 5 ? .06 : 0); }), 11, (h, k) => { const x = k % m, y = 1 - (k / m | 0) / m, v = (184 + l1[k] * 34 + (st[k / m | 0] - .5) * 16) * (.8 + .28 * pf(y)) * (x < 2 ? .5 : 1) * (y < .14 ? .45 : 1); return [v * .985, v, v * 1.01]; }, k => [clamp(.34 + l1[k] * .3 + (st[k / m | 0] - .5) * .12 + l2[k] * .08, 0, 1), 0, 1]);
  // Beton: Lunker, Wolken, Schalungsfugen
  const c1 = tileNoise(m, 6, 51), c2 = tileNoise(m, 40, 53), c3 = tileNoise(m, 128, 57), fu = k => k % m < 2 || (k / m | 0) < 2 ? 1 : 0, co = relief(m, c3.map((v, k) => c2[k] * .5 + v * .2 - smooth(.86, .95, v) * .9 - fu(k) * 1.4), 1.6, (h, k) => { const v = 176 + c1[k] * 34 + c2[k] * 18 - smooth(.86, .95, c3[k]) * 40 - fu(k) * 60; return [v, v * .99, v * .965]; }, k => [clamp(.7 + c1[k] * .2 + c2[k] * .12, 0, 1), 0, clamp(1 - fu(k) * .6, 0, 1)]);
  return _surf = { as, gr, ki, ls, co };
}

/* ---------- Welt ---------- */
const BRANDS = [['EDELWERK', '#b3122b', '#fff'], ['GLETSCHERQUELL', '#0e5fa8', '#fff'], ['NORDKAMM', '#f2f2ee', '#14251e'], ['TAURUN', '#f39a12', '#1a1a1a'], ['ZIRBE & CO', '#1d5b3a', '#fff'], ['BERGFUNK', '#1b1c22', '#ffe45c']];
function buildWorld(T) {
  const W = new THREE.Group(), N = T.N, hw = T.hw, sc = T.d.scenery || {}, R = rng(sc.seed || 1), PS = T.pit.side, bP = PS > 0 ? T.bR : T.bL, EN = sc.look === 'england', HA = sc.hill ?? 1, XG = T.ex;
  const M = (o) => new THREE.MeshStandardMaterial({ roughness: .95, ...o });
  // Band entlang der Strecke: cols = [[Versatz(i), Höhe(i)], ...]
  const strip = (cols, mat, o = {}) => {
    const p = [], uv = [], ix = [], col = [], m = cols.length, inc = o.on || (() => true);
    for (let i = 0; i <= N; i++) { const j = i % N, sx = -Math.sin(T.H[j]), sz = Math.cos(T.H[j]); cols.forEach((c, q) => { const l = c[0](j); p.push(T.X[j] + sx * l, T.Y[j] + c[1](j), T.Z[j] + sz * l); uv.push(o.u ? o.u[q] : l / 8, i * T.ds / (o.v || 8)); if (o.col) { const k = o.col(j, q); col.push(k.r, k.g, k.b); } }); }
    for (let i = 0; i < N; i++) if (inc(i)) for (let q = 0; q < m - 1; q++) { const a = i * m + q, b = a + 1, c = a + m, d = c + 1; ix.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (o.col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(ix); g.computeVertexNormals();
    if (o.flatUp) { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
    mat.side = THREE.DoubleSide; if (o.off) { mat.polygonOffset = true; mat.polygonOffsetFactor = -o.off; mat.polygonOffsetUnits = -4 * o.off; }
    const me = new THREE.Mesh(g, mat); me.receiveShadow = !o.ns; me.renderOrder = o.off || 0; if (o.k) me.userData = { k: o.k, n: o.n }; if (!o.cut) { W.add(me); return me; }
    // Lange Bänder in Abschnitte zu rund 300 m teilen, damit nur gezeichnet wird, was im Blickfeld liegt
    const per = Math.ceil(300 / T.ds), pa = g.attributes.position, v = new THREE.Vector3(); for (let a = 0; a < N; a += per) { const jx = [], bx = new THREE.Box3(); for (let i = a; i < Math.min(N, a + per); i++) if (inc(i)) for (let q = 0; q < m - 1; q++) { const A = i * m + q, B = A + 1, C = A + m, D = C + 1; jx.push(A, B, C, B, D, C); for (const e of [A, B, C, D]) bx.expandByPoint(v.fromBufferAttribute(pa, e)); } if (!jx.length) continue; const t = new THREE.BufferGeometry(); for (const n in g.attributes) t.setAttribute(n, g.attributes[n]); t.setIndex(jx); t.boundingBox = bx; t.boundingSphere = bx.getBoundingSphere(new THREE.Sphere()); const c = new THREE.Mesh(t, mat); c.receiveShadow = me.receiveShadow; c.renderOrder = me.renderOrder; c.userData = me.userData; W.add(c); } return me;
  };
  const k = v => () => v, noise = (base, vr, n) => (x, w, h) => { x.fillStyle = base; x.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { x.fillStyle = vr[i % vr.length]; x.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); } };
  const SF = surfaces(), grassT = SF.gr.cm, asT = SF.as.cm, V2 = v => new THREE.Vector2(v, v), grassM = {};
  // Mähstreifen im Gras
  const gC = new THREE.Color(), gN = (x, y) => { const h = (a, b) => hsh(a * 3.1 + b * 17.7), i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), v); };
  // Mähbahnen im Schachbrett, dazu trockene und saftige Flecken; direkt an der Strecke ist die Wiese abgefahren
  const mow = (i, q, sd) => { const a = (Math.floor(i / 5) + q) % 2, m = gN(i * .045 + sd * 40, q * .8), d = smooth(.56, .85, m), f = smooth(.42, .15, m), e = q === 0 ? .5 + .5 * gN(i * .21, 9 + sd) : 0, l = a ? 1.1 : .84; gC.setRGB(l * (1 + .2 * d - .16 * f), l * (1 + .04 * d - .02 * f), l * (.92 - .2 * d - .1 * f)); if (e) gC.lerp(gE, e * .55); return gC; }, gE = new THREE.Color(1.12, .92, .66);
  // Zwei Streifen links und rechts, die am Asphaltrand beginnen, damit unter der Fahrbahn nichts durchstoßen kann
  const vg = (i, s) => { const v = (s > 0 ? T.vR : T.vL)[i]; return s === PS && T.bend[i] > .05 ? Math.min(v, Math.max(hw + 3.2, T.pl[i] - 6)) : v; }, step = (i, s, f) => s * mix(hw - .35, vg(i, s), f);
  for (const sd of [-1, 1]) { const F = [0, .07, .16, .3, .46, .64, .82, 1], c = F.map(f => [i => step(i, sd, f), k(-.03)]); c.push([i => sd * (vg(i, sd) + 9), k(-9)]); if (sd < 0) c.reverse(); strip(c, M({ map: grassT, vertexColors: true, ...grassM }), { flatUp: 1, cut: 1, k: 'green', n: 'Grünstreifen', col: (i, q) => mow(i, sd < 0 ? F.length - q : q, sd) }); }
  // Kiesbett außen
  const gravM = () => M({ map: SF.ki.cm, normalMap: SF.ki.nm, normalScale: V2(1.1), roughnessMap: SF.ki.rm }), pitz = i => T.rel(i * T.ds) > T.pit.a - 40 && T.rel(i * T.ds) < T.pit.e + 40;
  const g0 = q => i => T.ro[q][i] === 4 && T.ro[q][T.I(i + 1)] === 4 ? hw + 10.8 : hw + 3;
  strip([[g0(1), k(0)], [i => Math.max(hw + 3.1, T.bR[i] - 1), k(0)]], gravM(), { flatUp: 1, off: 1, on: i => T.bR[i] > hw + 12 && !(PS > 0 && pitz(i)) && !(T.ro[1][i] % 4) });
  strip([[i => -Math.max(hw + 3.1, T.bL[i] - 1), k(0)], [i => -g0(0)(i), k(0)]], gravM(), { flatUp: 1, off: 1, on: i => T.bL[i] > hw + 12 && !(PS < 0 && pitz(i)) && !(T.ro[0][i] % 4) });
  // Asphaltierte Auslaufzonen, in den Landesfarben bemalt
  {
    const ra = M({ map: asT, color: '#b9bcbf', roughness: .9, normalMap: SF.as.nm, normalScale: V2(.7), roughnessMap: SF.as.rm }), fl = M({ map: asT, vertexColors: true, roughness: .8, normalMap: SF.as.nm, normalScale: V2(.45), roughnessMap: SF.as.rm }), Rd = new THREE.Color(3.5, .16, .22), Wt = new THREE.Color(4.9, 4.85, 4.7); ra.onBeforeCompile = fl.onBeforeCompile = wetPatch; onRoad(ra); onRoad(fl); (T.mats ||= {}).ro = [ra, fl];
    for (const q of [0, 1]) {
      const sd = q ? 1 : -1, z = T.ro[q], B = q ? T.bR : T.bL, on = f => i => f(z[i]) && f(z[T.I(i + 1)]), out = i => z[i] === 4 ? Math.min(hw + 11, B[i] - .5) : Math.max(hw + 4, B[i] - .5), inn = i => hw + (z[i] === 3 ? 3.9 : 2.6), C = c => sd < 0 ? c.reverse() : c; if (!z.some(v => v)) continue;
      strip(C([[i => sd * (hw - .1), k(.012)], [i => sd * out(i), k(.012)]]), ra, { flatUp: 1, off: 1.5, on: on(v => v), k: 'road', n: 'Auslaufzone' });
      const e = i => { let a = 0; while (a < 9 && z[T.I(i - a)] > 1 && z[T.I(i + a + 1)] > 1) a++; return a / 9; }, w = f => i => sd * mix(inn(i), out(i), .5 + (f - .5) * smooth(-.1, 1, e(i))), cols = C([[w(0), k(.02)], [w(1 / 3), k(.02)], [w(1 / 3), k(.02)], [w(2 / 3), k(.02)], [w(2 / 3), k(.02)], [w(1), k(.02)]]);
      if (z.some(v => v === 2 || v === 3)) strip(cols, fl, { flatUp: 1, off: 1.8, on: on(v => v === 2 || v === 3), col: (i, c) => c > 1 && c < 4 ? Wt : Rd, k: 'road', n: 'Bemalung' });
      strip(C([[k(sd * (hw + 1.36)), k(.026)], [k(sd * (hw + 3.86)), k(.026)]]), gravM(), { flatUp: 1, off: 2.2, on: on(v => v === 3), k: 'road', n: 'Kiesstreifen' });
      // Gelbe Schwellen hinter dem Randstein
      const sg = i => { const r = T.rel(i * T.ds); return (T.d.sausage || []).some(([a, b, c]) => c === sd && r >= a && r <= b); }; strip(C([[k(sd * (hw + 1.45)), k(0)], [k(sd * (hw + 1.62)), k(.09)], [k(sd * (hw + 1.88)), k(.1)], [k(sd * (hw + 2.05)), k(0)]]), M({ color: '#f2c21c', roughness: .6 }), { flatUp: 1, off: 3, on: sg });
    }
  }
  // Asphalt, Gummispur, Linien
  const as = M({ map: asT, roughness: .9, normalMap: SF.as.nm, normalScale: V2(.75), roughnessMap: SF.as.rm }); as.onBeforeCompile = roadPatch; onRoad(as); (T.mats ||= {}).as = as;
{
    const g = strip([[k(-hw), k(.02)], [k(0), k(.02)], [k(hw), k(.02)]], as, { flatUp: 1, off: 2, k: 'road', n: 'Strecke' }).geometry, pv = T.profile(1).v, br = new Float32Array(N), lo = new Float32Array(N), ln = [], gr = [];
    for (let i = 0; i < N; i++) { const a = pv[i], b = pv[T.I(i + 1)]; br[i] = smooth(9, 26, (a * a - b * b) / (2 * T.ds)); lo[i] = smooth(8, 26, a * a * Math.abs(T.lineK[i])); }
    T.blur(br, 5); T.blur(lo, 5);
    for (let i = 0; i <= N; i++) { const j = i % N, r = T.rel(j * T.ds), st = smooth(-13 - 22 * 8 - 8, -13 - 21 * 8, r) * (1 - smooth(-6, 22, r)); for (const l of [-hw, 0, hw]) { ln.push(l - T.line[j], i * T.ds, br[j], lo[j]); gr.push(st); } }
    g.setAttribute('ln', new THREE.Float32BufferAttribute(ln, 4)); g.setAttribute('gr', new THREE.Float32BufferAttribute(gr, 1));
  }
  // Abtrocknende Ideallinie, nur bei nasser Strecke sichtbar
  T.mats.dry = new THREE.MeshStandardMaterial({ color: '#8d8a86', roughness: .95, transparent: true, opacity: 0, depthWrite: false, map: tex(64, 4, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(110,108,105,0)'); g.addColorStop(.28, 'rgb(110,108,105)'); g.addColorStop(.72, 'rgb(110,108,105)'); g.addColorStop(1, 'rgba(110,108,105,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }) });
  T.mats.dryMesh = strip([[i => T.line[i] - 2.3, k(.032)], [i => T.line[i] + 2.3, k(.032)]], T.mats.dry, { off: 3.4, u: [0, 1], flatUp: 1 }); T.mats.dryMesh.visible = false;
  const wh = () => M({ color: '#f1f1ec', roughness: .6 });
  strip([[k(-hw), k(.04)], [k(-hw + .22), k(.04)]], wh(), { flatUp: 1, off: 4 }); strip([[k(hw - .22), k(.04)], [k(hw), k(.04)]], wh(), { flatUp: 1, off: 4 });
  // Kerbs
  {
    const g = new Geo(), p = [], c = [], red = new THREE.Color('#c81e2c'), w = new THREE.Color('#f2f2ee');
    const need = sd => { const a = new Uint8Array(N); for (let i = 0; i < N; i++) { const q = T.K[i] * sd; if (q > .0045) for (let j = -2; j < 3; j++) a[T.I(i + j)] = 1; if (-T.K[T.I(i - 7)] * sd > .0045 && -q < .008) a[i] = 1; } return a; };
    const nr = [], quad = (A, B, C, D, sd, co, s0 = 1, s1 = 1) => { const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]]; let n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]]; const l = Math.hypot(...n) * (n[1] < 0 ? -1 : 1) || 1; n = n.map(q => q / l); p.push(...(sd > 0 ? [...A, ...C, ...B, ...B, ...C, ...D] : [...A, ...B, ...C, ...B, ...D, ...C])); for (const z of sd > 0 ? [s0, s0, s1, s1, s0, s1] : [s0, s1, s0, s1, s1, s0]) { c.push(co.r * z, co.g * z, co.b * z); nr.push(...n); } };
    // je Farbfeld (rund 2 m) vier Rillen: lange Rampe, kurze Kante
    const cuts = [0], per = Math.ceil(300 / T.ds);
    for (const sd of [-1, 1]) { const a = need(sd); for (let i = 0; i < N; i++) { if (i % per === 0 && p.length > cuts.at(-1)) cuts.push(p.length); if (a[i]) for (let h = 0; h < 2; h++) {
      const co = h ? red : w, q = (f, l, y) => { const o = T.at((i + f) * T.ds, sd * l); return [o.x, o.y + y, o.z]; };
      for (let e = 0; e < 4; e++) for (const [u0, u1] of [[0, .72], [.72, 1]]) { const f0 = h / 2 + (e + u0) / 8, f1 = h / 2 + (e + u1) / 8, r0 = u0 ? 1 : 0, r1 = u0 ? 0 : 1, o0 = .06 + .06 * r0, o1 = .06 + .06 * r1, C = q(f0, hw + 1.15, o0), D = q(f1, hw + 1.15, o1); quad(q(f0, hw - .02, .04 + .012 * r0), q(f1, hw - .02, .04 + .012 * r1), C, D, sd, co, u0 ? .5 : .42, u0 ? .4 : 1); quad(C, D, q(f0, hw + 1.34, -.08), q(f1, hw + 1.34, -.08), sd, co); }
    } } T[sd > 0 ? 'kR' : 'kL'] = a; }
    T.kerbTris = p.length / 9; T.mats.kerb = M({ vertexColors: true, roughness: .55, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -20 }); rgMat(T.mats.kerb, 'PBR_KERB'); cuts.push(p.length);
    for (let k = 0; k < cuts.length - 1; k++) { const i = cuts[k], j = cuts[k + 1]; if (i === j) continue; const b = new THREE.BufferGeometry(); for (const [n, a] of [['position', p], ['color', c], ['normal', nr]]) b.setAttribute(n, new THREE.Float32BufferAttribute(a.slice(i, j), 3)); const m = new THREE.Mesh(b, T.mats.kerb); m.receiveShadow = true; m.renderOrder = 5; W.add(m); }
  }
  // Leitplanken und Banden
  const steel = () => M({ map: SF.ls.cm, normalMap: SF.ls.nm, normalScale: V2(.8), roughnessMap: SF.ls.rm, roughness: 1, metalness: .6, envMapIntensity: 1.25 });
  const wall = (f, on) => strip([[f, k(-.1)], [f, k(1.05)]], steel(), { u: [0, 1], v: 4, on, ns: 1 });
  const gap = i => { const r = T.rel(i * T.ds); return r > T.pit.a - 20 && r < T.pit.e + 20; };
  // Trennmauer zwischen Strecke und Boxengasse, zugleich Kollisionsgrenze
  const sep = T.sep = i => gap(i) && T.pl[i] > hw + 6.5, old = bP.slice(); for (let i = 0; i < N; i++) if (gap(i)) bP[i] = sep(i) ? clamp(T.pl[i] - 5.4, hw + 1.9, Math.max(hw + 2, T.bend[i] > .3 ? old[i] : hw + 3.1)) : hw + 14;
  for (let r = 0; r < 14; r++) { const c = bP.slice(); for (let i = 0; i < N; i++) if (T.bend[i] > .02 && sep(i) && sep(T.I(i - 1)) && sep(T.I(i + 1))) bP[i] = (c[T.I(i - 1)] + 2 * c[i] + c[T.I(i + 1)]) / 4; }
  wall(i => T.bR[i], i => PS < 0 || !gap(i) || sep(i) && sep(T.I(i + 1))); wall(i => -T.bL[i], i => PS > 0 || !gap(i) || sep(i) && sep(T.I(i + 1))); wall(k(0), () => false);
  for (const g of W.children.slice(-3)) { const u = g.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), u.getX(i)); }
  // Boxengasse: Asphalt, Linien, Grund und äußere Planke folgen dem eigenen Weg
  {
    const w = T.pit.way, ribbon = (l, y, mat, o = {}) => { const p = [], uv = [], ix = [], m = l.length; for (let i = 0; i <= w.n; i++) { const X = -Math.sin(w.h[i]) * PS, Z = Math.cos(w.h[i]) * PS; l.forEach((q, j) => { const v = typeof q === 'function' ? q(i * w.ds) : q; p.push(w.x[i] + X * v, w.y[i] + y[j], w.z[i] + Z * v); uv.push(o.u ? i * w.ds / 4 : v / 4, o.u ? o.u[j] : i * w.ds / 4); }); if (i < w.n && (!o.on || o.on(i * w.ds))) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, c = a + m, d = c + 1; PS > 0 ? ix.push(a, b, c, b, d, c) : ix.push(a, c, b, b, c, d); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); mat.side = THREE.DoubleSide; if (o.off) { mat.polygonOffset = true; mat.polygonOffsetFactor = -o.off; mat.polygonOffsetUnits = -4 * o.off; } const me = new THREE.Mesh(g, mat); me.receiveShadow = true; me.renderOrder = o.off || 0; if (o.k) me.userData = { k: o.k, n: o.n }; W.add(me); };
    const bd = d => T.val(T.bend, w.s[Math.min(w.n, Math.round(d / w.ds))]) > .02, half = d => 3.6 + 1.6 * smooth(w.in - 10, w.in + 30, d) * (1 - smooth(w.out - 40, w.out, d)), taper = d => Math.min(1, d / 26, (w.len - d) / 26);
    ribbon([-24, -5, 5, 26], [-1.4, -.14, -.14, -1.8], M({ map: grassT, ...grassM }), { on: bd, k: 'green', n: 'Boxengrund' });
    ribbon([d => -3.6 * taper(d), 0, d => half(d) * taper(d)], [.03, .03, .03], T.mats.pit = M({ map: asT, color: '#c9cdd0', roughness: .9, normalMap: SF.as.nm, normalScale: V2(.6), roughnessMap: SF.as.rm }), { off: 2.5, k: 'road', n: 'Boxengasse' });
    T.mats.pit.onBeforeCompile = wetPatch; onRoad(T.mats.pit);
    const L = (a, b, on, c = '#f1f1ec') => ribbon([a, b], [.05, .05], M({ color: c, roughness: .6 }), { off: 4.5, on });
    L(-3.6, -3.35, d => d > 26 && d < w.len - 26); L(3.3, 3.5, d => d > 26 && d < w.in - 6 || d > w.out && d < w.len - 26); L(1.2, 1.4, d => d > w.in + 25 && d < w.out - 45, '#ffd21f');
    ribbon([d => half(d) + 2.6, d => half(d) + 2.6], [-.1, 1.05], steel(), { u: [0, 1], on: d => d > 60 && d < w.in + 90 || d > w.out - 30 && d < w.len - 70 });
    // Weiße Linie vor der Einfahrt, beginnt vor der letzten Kurve davor
    if (T.pit.line) strip([[k(PS * (hw - 3.1)), k(.045)], [k(PS * (hw - 2.88)), k(.045)]], M({ color: '#f1f1ec' }), { flatUp: 1, off: 4.5, on: i => { const r = T.rel(i * T.ds); return r > T.pit.line && r < T.rel(w.s[0]) + 14; } });
    // Querlinien und Schilder für das Tempolimit, Tafel an der Einfahrt, Standplätze
    const cross = (d, len, a, b, c) => { const q = T.way(d), m = new THREE.Mesh(new THREE.PlaneGeometry(len, b - a), M({ color: c, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -24 })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; m.renderOrder = 6; const g = new THREE.Group(); g.add(m); m.position.set(0, .05, PS * (a + b) / 2); g.position.set(q.x, q.y, q.z); g.rotation.y = -q.h; W.add(g); return m; };
    const lim = String(T.pit.limit), sign = (d, l, t, bg, fg, sz = 1.5, wd = 1) => { const q = T.way(d), m = new THREE.Mesh(new THREE.PlaneGeometry(sz * wd, sz), M({ side: THREE.DoubleSide, map: tex(128 * wd, 128, (x, a, b) => { x.fillStyle = bg; x.fillRect(0, 0, a, b); if (t === lim) { x.fillStyle = '#c81e2c'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 44, 0, 7); x.fill(); } x.fillStyle = fg; x.font = '700 62px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, a / 2, 68); }) })); m.position.set(q.x - Math.sin(q.h) * PS * l, q.y + 2, q.z + Math.cos(q.h) * PS * l); m.rotation.y = -q.h - Math.PI / 2; W.add(m); };
    cross(w.in, .5, -3.5, 5, '#f1f1ec'); cross(w.out, .5, -3.5, 5, '#f1f1ec'); sign(w.in, 5.9, lim, '#f4f4f0', '#111'); sign(w.in, -4.3, lim, '#f4f4f0', '#111'); sign(w.out, 5.9, 'ENDE', '#f4f4f0', '#111', 1.2, 2); for (const m of [100, 50]) sign(w.in - m, 5.6, m + ' m', '#f4f4f0', '#111', 1.1, 2); sign(34, 5.6, PS > 0 ? 'BOX →' : '← BOX', '#0e5fa8', '#fff', 1.7, 2);
    T.boxM = []; for (let i = 0; i < 11; i++) T.boxM[i] = cross(w.find(T.pit.box + (i - 5) * PITB), 5.6, 2, 4.6, ['#c9252d', '#f28c13', '#cfd4d4', '#1c62b8', '#1f6b45', '#5b2a86', '#8fd3e8', '#4b5158', '#ec7fae', '#f2cf2e', '#1a2140'][i]);
  }
  // Spiegelbilder für die nasse Strecke, nur bei Nässe sichtbar
  T.refl = new THREE.Group(); T.refl.visible = false; W.add(T.refl);
  for (const [sd, f, on] of [[1, i => T.bR[i], i => PS < 0 || !gap(i) || sep(i) && sep(T.I(i + 1))], [-1, i => -T.bL[i], i => PS > 0 || !gap(i) || sep(i) && sep(T.I(i + 1))]]) { const m = strip([[f, k(.1)], [f, k(-1.05)]], steel(), { u: [0, 1], v: 4, on, ns: 1 }), u = m.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), u.getX(i)); W.remove(m); T.refl.add(reflMesh(m.geometry, m.material)); }
  const put = (o, s, lat, y = 0, ry = 0) => { const a = T.at(s, lat); o.position.set(a.x, a.y + y, a.z); o.rotation.y = -a.h + ry; W.add(o); return o; };
  const std = rgMat(M({ vertexColors: true, roughness: .7 })); T.mirror = [];
  if (EN) pitWing(); else {
    const g = new Geo(), n = 8, TC = ['#c9252d', '#f28c13', '#cfd4d4', '#1c62b8', '#1f6b45', '#5b2a86', '#8fd3e8', '#4b5158', '#ec7fae', '#f2cf2e', '#1a2140', '#b3122b', '#0e5fa8', '#1d5b3a', '#f39a12', '#c9252d']; // Boxengebäude
    for (let i = 0; i < n; i++) {
      const x = (i - n / 2 + .5) * 22; g.box(22, 5, 6, '#e9e7e1', [x, 2.5, -3]); g.box(22, .9, 6, '#e9e7e1', [x, 4.55, 3]);
      for (const e of [-1, 1]) { const a = x + e * 5.5, c = TC[(i * 2 + (e > 0 ? 1 : 0)) % 16]; g.box(9.4, 4.1, .1, '#dfe3e4', [a, 2.05, .06]); g.box(9.4, 1.1, .06, c, [a, 3.3, .14]); g.box(2.2, 1.3, .06, '#23282c', [a - 2.6, 1.7, .16]); g.box(3.2, 1.0, .7, c, [a + 2.7, .5, .5]); g.box(1.1, 1.7, .6, '#30363a', [a - .2, .85, .5]); g.box(8.4, .07, .5, '#ffffff', [a, 4.03, 2.4]); g.box(8.4, .07, .5, '#ffffff', [a, 4.03, 4.4]); g.box(9.4, .02, 6, '#5a6066', [a, .02, 3]); g.box(9.4, .45, .12, c, [a, 4.35, 6.07]); }
      for (const e of [-11, 0, 11]) g.box(1.5, 4.2, 6, '#e9e7e1', [x + e, 2.1, 3]);
      g.box(22, .22, 13.4, '#c9ccc9', [x, 5.1, .2]); g.box(21.8, 2.7, 9, '#23282c', [x, 6.6, -1]); for (let q = -5; q <= 5; q++) g.box(.12, 2.7, .12, '#ddd', [x + q * 2, 6.6, 3.56]); g.box(22, .06, .06, '#ddd', [x, 6.25, 6.6]); g.box(22, .06, .06, '#ddd', [x, 5.8, 6.6]); for (let q = -4; q <= 4; q += 2) g.box(.06, 1.1, .06, '#ddd', [x + q * 2.4, 5.7, 6.6]);
    }
    g.box(22 * n + 4, .5, 14.5, '#a9632f', [0, 8.3, .3]); g.box(22 * n + 4, .18, .3, '#fefefe', [0, 8.02, 7.3]);
    { const x = 22 * n / 2 + 9; g.box(12, 14, 9, '#dcd9d1', [x, 7, 0]); for (let y = 0; y < 3; y++) for (let q = -2; q <= 2; q++) g.box(1.7, 2.2, .1, '#2c3b42', [x + q * 2.2, 3 + y * 3.4, 4.55]); g.box(13, 3, 10, '#2c3b42', [x, 13, 0]); for (let q = -3; q <= 3; q++) g.box(.12, 3, .12, '#ddd', [x + q * 2, 13, 5.05]); g.box(14, .5, 11, '#a9632f', [x, 15, 0]); g.box(.12, 7, .12, '#ddd', [x + 4, 18, 0]); g.box(.04, .45, 2.4, '#c81e2c', [x + 4, 20.9, 1.25]); g.box(.04, .45, 2.4, '#fefefe', [x + 4, 20.45, 1.25]); g.box(.04, .45, 2.4, '#c81e2c', [x + 4, 20, 1.25]); }
    const m = put(new THREE.Mesh(g.done(), std), -40, T.pit.off + PS * 11.5, 0, PS > 0 ? Math.PI : 0); m.castShadow = m.receiveShadow = true; T.mirror.push([m, T.at(-40, 0).y]);
  }
  // Langes Boxengebäude mit geknicktem, silbernem Dach und dunkler Glasfront, dazu Turm mit Flagge. Steht schräg zur Strecke wie die Boxengasse
  function pitWing() {
    const g = new Geo(), n = 12, B = 22, TC = ['#c9252d', '#f28c13', '#cfd4d4', '#1c62b8', '#1f6b45', '#5b2a86', '#8fd3e8', '#4b5158', '#ec7fae', '#f2cf2e', '#1a2140', '#b3122b'], top = i => 10.2 + 5.2 * (i / n) + (i % 2 ? 1.5 : -.6);
    for (let i = 0; i < n; i++) {
      const x = (i - n / 2 + .5) * B; g.box(B, 5, 6, '#dfe2e4', [x, 2.5, -3]).box(B, .9, 6, '#dfe2e4', [x, 4.55, 3]).box(B, .02, 6, '#5a6066', [x, .02, 3]);
      for (const e of [-1, 1]) { const a = x + e * 5.5, c = TC[(i * 2 + (e > 0 ? 1 : 0)) % 12]; g.box(9.4, 4.1, .1, '#d3d8db', [a, 2.05, .06]).box(9.4, 1.1, .06, c, [a, 3.3, .14]).box(2.2, 1.3, .06, '#23282c', [a - 2.6, 1.7, .16]).box(3.2, 1, .7, c, [a + 2.7, .5, .5]).box(1.1, 1.7, .6, '#30363a', [a - .2, .85, .5]).box(8.4, .07, .5, '#ffffff', [a, 4.03, 2.4]).box(8.4, .07, .5, '#ffffff', [a, 4.03, 4.4]).box(9.4, .45, .12, c, [a, 4.35, 6.07]); }
      for (const e of [-11, 0, 11]) g.box(1, 4.2, 6, '#dfe2e4', [x + e, 2.1, 3]);
      const h0 = top(i), h1 = top(i + 1), hm = (h0 + h1) / 2, gh = Math.min(h0, h1) - 5.6; g.box(B, .3, 14.6, '#eceff0', [x, 5.15, .4]).box(B - .4, gh, 10.5, '#1f2a31', [x, 5.3 + gh / 2, -1.2]); for (let y = 6.6; y < 5.1 + gh; y += 1.9) g.box(B - .3, .12, .1, '#aeb7bc', [x, y, 4.1]); for (let q = -4; q <= 4; q++) g.box(.1, gh, .12, '#aeb7bc', [x + q * 2.4, 5.3 + gh / 2, 4.08]);
      g.box(B, .07, .07, '#c9ced1', [x, 6.3, 7.4]).box(B, .07, .07, '#c9ced1', [x, 5.85, 7.4]); g.box(Math.hypot(B, h1 - h0) + .3, .55, 17.5, i % 2 ? '#c3cacf' : '#dbe0e3', [x, hm, .6], [0, 0, Math.atan2(h1 - h0, B)]).box(Math.hypot(B, h1 - h0) + .3, .8, .3, '#f4f6f7', [x, hm, 9.4], [0, 0, Math.atan2(h1 - h0, B)]);
    }
    { const x = n * B / 2 + 9; g.box(13, 15, 10, '#dfe2e4', [x, 7.5, 0]).box(14, 4, 11.5, '#1f2a31', [x, 16.5, .3]).box(15, .6, 13, '#dbe0e3', [x, 18.8, .3]); for (let y = 0; y < 3; y++) g.box(11, 1.5, .1, '#2c3b42', [x, 3 + y * 3.8, 5.05]); g.box(.14, 8, .14, '#ddd', [x + 4, 23, 0]); }
    const q = T.way(T.pit.way.find(T.pit.box + 10)), m = new THREE.Mesh(g.done(), std), l = PS * 11.5; m.position.set(q.x - Math.sin(q.h) * l, q.y - .06, q.z + Math.cos(q.h) * l); m.rotation.y = -q.h + (PS > 0 ? Math.PI : 0); m.castShadow = m.receiveShadow = true; W.add(m); T.mirror.push([m, q.y]);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.8), M({ side: THREE.DoubleSide, map: tex(256, 128, x => { x.fillStyle = '#1b2f6b'; x.fillRect(0, 0, 256, 128); const X = (c, w) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(0, 0); x.lineTo(256, 128); x.moveTo(256, 0); x.lineTo(0, 128); x.stroke(); }; X('#fff', 25); X('#c8102e', 9); x.fillStyle = '#fff'; x.fillRect(107, 0, 42, 128); x.fillRect(0, 43, 256, 42); x.fillStyle = '#c8102e'; x.fillRect(115, 0, 26, 128); x.fillRect(0, 51, 256, 26); }) })); fl.position.set(n * B / 2 + 14.9, 26, 0); fl.userData.nm = 1; m.add(fl);
  }
  // Überdachte Fußgängerbrücken über die Strecke, dazu ein Hotel gegenüber den Boxen
  if (sc.bridges) for (const r of sc.bridges) {
    const s = mod(r, T.L), i = Math.round(s / T.ds) % N, pitside = r > T.pit.b && r < T.pit.c, a = -(T.bL[i] + 3.2), b = pitside ? PS * (T.pl[i] + 12) : T.bR[i] + 3.2, lo = Math.min(a, b), hi = Math.max(a, b), g = new Geo(), w = hi - lo, c = (hi + lo) / 2; g.box(4.6, .5, w, '#c3cacf', [0, 7.6, c]).box(4.4, 2.5, w, '#22303a', [0, 9.1, c]).box(4.9, .35, w + .6, '#eceff0', [0, 10.5, c]); for (let z = lo + 1.5; z < hi; z += 3) g.box(4.55, 2.5, .14, '#aeb7bc', [0, 9.1, z]); for (const z of pitside ? [lo + .8] : [lo + .8, hi - .8]) g.box(1.2, 7.6, 1.2, '#9aa3a8', [-1.4, 3.8, z]).box(1.2, 7.6, 1.2, '#9aa3a8', [1.4, 3.8, z]).box(5, 10.4, 2.6, '#dfe2e4', [0, 5.2, z + (z < c ? -2 : 2)]); if (pitside) g.box(.9, 7.6, .9, '#9aa3a8', [0, 3.8, PS * (T.pl[i] - 5.4)]); const m = put(new THREE.Mesh(g.done(), std), s, 0); m.castShadow = true; T.mirror.push([m, T.at(s, 0).y]);
  }
  if (sc.hotel) { const s = sc.hotel, i = Math.round(s / T.ds) % N, g = new Geo().box(66, 17, 15, '#e4e6e6', [0, 8.5, 0]).box(66.6, .5, 15.8, '#5a6066', [0, 17.2, 0]).box(66, 3.6, .5, '#22303a', [0, 1.9, 7.6]).box(40, 2.4, 11, '#22303a', [6, 18.6, 0]).box(42, .4, 13, '#eceff0', [6, 20, 0]); for (let y = 0; y < 4; y++) for (let q = -10; q <= 10; q++) g.box(1.9, 1.9, .12, (q + y) % 5 ? '#2c3b42' : '#c9b48a', [q * 3.1, 5.6 + y * 3.05, 7.55]); const m = put(new THREE.Mesh(g.done(), std), s, -PS * ((PS > 0 ? T.bL : T.bR)[i] + 13.5), 0, PS > 0 ? 0 : Math.PI); m.castShadow = m.receiveShadow = true; T.mirror.push([m, T.at(s, 0).y]); (T.block ||= []).push([m.position.x, m.position.z, 48]); }
  // Tribünen
  // Zuschauerreihe: Kopf, Oberkörper, Arme, dazwischen freie Sitze
  // Publikum: vier gemalte Reihen mit eigenen Personen, dahinter Schalensitze. Ein Teil der Leute springt und winkt
  const crowd = tex(2048, 512, (x, w, h) => { x.clearRect(0, 0, w, h); const c = ['#c23528', '#ece9e0', '#e3a51f', '#285f9e', '#27426b', '#2c7a45', '#1d1f22', '#d9601a', '#6f7f8e', '#a81d33', '#8d9aa5', '#f2f1ec'], sk = ['#e6b893', '#cf9870', '#a8714c', '#efc9aa', '#7c5238'], hr = ['#2f2218', '#15110d', '#7d5c33', '#b08a4e', '#8a8378'], P = a => a[R() * a.length | 0], rr = (a, b, d, e, r) => { x.beginPath(); x.roundRect ? x.roundRect(a, b, d, e, r) : x.rect(a, b, d, e); x.fill(); };
    for (let r = 0; r < 4; r++) for (let k = 0; k < 34; k++) { if (R() < .06) continue; const y0 = r * 128, a = k * 60.2 + 30 + (R() - .5) * 7, up = R() < .16 ? 12 : 0, y = y0 + 34 - up + R() * 9, s = P(sk), t = P(c), W0 = 38 + R() * 7;
      x.save(); x.beginPath(); x.rect(a - 42, y0 + 1, 84, 126); x.clip(); x.fillStyle = t; rr(a - W0 / 2, y + 19, W0, 118, 12); const gd = x.createLinearGradient(a - W0 / 2, 0, a + W0 / 2, 0); gd.addColorStop(0, 'rgba(255,255,255,.14)'); gd.addColorStop(.55, 'rgba(0,0,0,0)'); gd.addColorStop(1, 'rgba(0,0,0,.38)'); x.fillStyle = gd; rr(a - W0 / 2, y + 19, W0, 118, 12);
      const v = R(); x.lineCap = 'round'; x.lineWidth = 9; if (v < .2) { x.strokeStyle = s; for (const q of [-1, 1]) { x.beginPath(); x.moveTo(a + q * W0 * .44, y + 30); x.lineTo(a + q * (W0 * .6), y + 4 - R() * 10); x.stroke(); } } else if (v < .32) { x.strokeStyle = s; x.beginPath(); x.moveTo(a + W0 * .42, y + 34); x.lineTo(a + W0 * .62, y + 6); x.stroke(); x.fillStyle = P(c); x.fillRect(a + W0 * .5, y - 18, 22, 15); } else { x.strokeStyle = 'rgba(0,0,0,.24)'; x.lineWidth = 3; for (const q of [-1, 1]) { x.beginPath(); x.moveTo(a + q * W0 * .3, y + 38); x.lineTo(a + q * W0 * .27, y + 92); x.stroke(); } x.fillStyle = s; x.fillRect(a - 12, y + 78, 24, 9); }
      if (R() < .3) { x.fillStyle = P(c); x.fillRect(a - W0 * .3, y + 42, W0 * .6, 13); } x.fillStyle = s; x.fillRect(a - 5, y + 11, 10, 12); x.beginPath(); x.ellipse(a, y + 4, 10.5, 12.5, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(0,0,0,.2)'; x.beginPath(); x.ellipse(a + 5, y + 5, 5.5, 11, 0, 0, 7); x.fill();
      const cap = R() < .5; x.fillStyle = cap ? P(c) : P(hr); x.beginPath(); x.ellipse(a, y - 1, 12, 11, 0, Math.PI, 0); x.fill(); if (cap) x.fillRect(a - 13, y - 3, 22, 4); else if (R() < .4) { x.fillRect(a - 12, y - 2, 5, 20); x.fillRect(a + 7, y - 2, 5, 20); } if (R() < .45) { x.fillStyle = '#15171a'; x.fillRect(a - 9, y + 2, 18, 4); } x.restore(); } }, 1);
  const seatT = tex(512, 64, (x, w, h) => { x.fillStyle = '#3d4043'; x.fillRect(0, 0, w, h); for (let a = 0; a < 16; a++) { x.fillStyle = a < 8 ? EN ? '#24508c' : '#a5252c' : '#c9ccce'; x.beginPath(); x.roundRect ? x.roundRect(a * 32 + 3, 6, 26, 52, 7) : x.rect(a * 32 + 3, 6, 26, 52); x.fill(); x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(a * 32 + 3, 42, 26, 16); } }, 1);
  const rep = t => { const c = t.clone(); c.repeat.set(.25, .25); c.needsUpdate = true; return c; }, conc = M({ map: rep(SF.co.cm), normalMap: rep(SF.co.nm), roughnessMap: rep(SF.co.rm), roughness: 1 });
  const crowdM = new THREE.MeshLambertMaterial({ map: crowd, alphaTest: .4, side: THREE.DoubleSide }), seatM = new THREE.MeshLambertMaterial({ map: seatT, side: THREE.DoubleSide }), SG = [];
  crowdM.onBeforeCompile = s => { s.uniforms.uTime = uTime; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <normal_fragment_begin>', NONFLIP).replace('#include <map_fragment>', `vec2 cu = vMapUv; { float id = floor( cu.x * 34. ), rw = floor( cu.y * 4. ), hh = fract( sin( id * 12.9898 + rw * 78.233 ) * 43758.5 ), b = step( .5, hh ) * max( 0., sin( uTime * ( 3.5 + 5. * hh ) + hh * 40. ) ) * .02; cu.y = max( rw * .25 + .002, cu.y - b ); } diffuseColor *= texture2D( map, cu );`); }; crowdM.customProgramCacheKey = () => 'publikum';
  const stand = (s, side, len = 60) => {
    T.stands.push([s, side, len]); const G = new THREE.Group(), sh = new THREE.Shape([[0, 0], [0, 1.4], [13, 8.5], [13, 0]].map(a => new THREE.Vector2(...a))); SG.push([G, len]);
    const b = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }), conc); b.position.z = -len / 2; b.receiveShadow = true; G.add(b);
    const rows = 12, strip2 = (x, y, H, x2, um, vr, m) => { const p = [], uv = [], ix = [], nm = []; for (let q = 0; q < rows; q++) { const X = 1 + q + x, Y = 1.95 + q * .546 + y, o = p.length / 3, u = R(), [v0, v1] = vr(q); for (const [a, t] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { p.push(X + x2 * t, Y + H * t, a * len / 2); uv.push(u + (a + 1) / 2 * len / um, t ? v1 : v0); nm.push(-.62, .78, 0); } ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); const o = new THREE.Mesh(g, m); o.receiveShadow = false; G.add(o); return o; };
    strip2(.5, -.02, .5, .1, 7.7, () => [0, 1], seatM); strip2(.2, -.06, 1.06, .1, 16.8, q => [((q * 7 + 3) % 4) / 4 + .002, ((q * 7 + 3) % 4) / 4 + .248], crowdM).userData.nm = 1;
    const r = new Geo().box(16, .28, len + 1, EN ? '#cfd6da' : '#b5432e', [7, 13, 0], [0, 0, .1]).box(.25, .5, len + 1, '#fefefe', [-.9, 12.15, 0]); for (let z = -len / 2; z <= len / 2; z += 12.4) r.box(.3, 13, .3, '#ddd', [13, 6.5, z]).box(12.5, .16, .16, '#ddd', [7.2, 12.5, z], [0, 0, .1]).box(6, .14, .14, '#ddd', [10.6, 10.8, z], [0, 0, -.62]); for (const z of [-len / 2 - .15, len / 2 + .15]) r.box(13, .1, .1, '#ddd', [6.6, 6.2, z], [0, 0, .5]); for (let z = -len / 2 + 9; z < len / 2; z += 15) r.box(13.6, .1, 1.1, '#e9e7e1', [6.8, 5.62, z], [0, 0, .5]);
    for (let q = 0; q < rows; q++) r.box(1, .16, len, q % 2 ? '#dcd9d1' : '#e9e7e1', [1.45 + q, 1.86 + q * .546, 0]); // Betonstufen
    for (let z = -len / 2; z <= len / 2; z += 12.4) r.box(.07, 2.6, .07, '#ddd', [-.7, 14, z]).box(.03, .75, 1.25, (EN ? ['#c8102e', '#fefefe', '#1b3f8b'] : ['#c81e2c', '#fefefe', '#c9a227'])[Math.round(z / 12.4 + 40) % 3], [-.7, 14.85, z + .66]); r.box(.2, 4.2, len, '#5a6066', [13.1, 10.4, 0]); // Fahnen am Dach, Rückwand
    r.box(.06, .06, len, '#ddd', [.35, 2.5, 0]).box(.06, .06, len, '#ddd', [.35, 2.1, 0]); const rm = new THREE.Mesh(r.done(), std); rm.castShadow = true; G.add(rm);
    const i = Math.round(mod(s, T.L) / T.ds) % N, d = (side > 0 ? T.bR[i] : T.bL[i]) + 5; put(G, s, side * d, -.2, side > 0 ? -Math.PI / 2 : Math.PI / 2); (T.block ||= []).push([G.position.x, G.position.z, len / 2 + 14]); T.mirror.push([G, T.at(s, 0).y]);
  };
  T.block ||= []; T.stands = [];
  for (const s of EN ? [-240, -170, -100, -30, 134] : [-170, -100, -30, 40, 110]) stand(s, -PS, 62);
  T.d.corners.forEach(([f], n) => { if (n % 2 === 0) { const s = f * T.L, kk = T.val(T.K, s); stand(s, kk > 0 ? -1 : 1, 45); } });
  // Werbebanden an der Außenseite
  const bt = BRANDS.map(([n, a, b]) => M({ map: tex(512, 64, (x, w, h) => { x.fillStyle = a; x.fillRect(0, 0, w, h); x.fillStyle = b; x.font = '700 44px Saira, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, w / 2, h / 2 + 3); }), roughness: .32, side: THREE.DoubleSide })), bg = new THREE.PlaneGeometry(10.5, 1.3);
  SG.forEach(([G, len], q) => { const n = Math.floor(len / 10.5), by = bt.map(() => [[], [], []]); for (let k = 0; k < n; k++) { const [p, uv, ix] = by[(q * 2 + (k / 2 | 0)) % bt.length], z = (k - n / 2) * 10.5, o = p.length / 3; p.push(-1.08, 11.65, z, -1.08, 11.65, z + 10.5, -1.08, 12.75, z, -1.08, 12.75, z + 10.5); uv.push(0, 0, 1, 0, 0, 1, 1, 1); ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } by.forEach(([p, uv, ix], b) => { if (!p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, bt[b]); m.userData.nm = 1; G.add(m); }); }); // Werbung an der Dachkante
{
    const A = bt.map(() => []); for (let s = 0, n = 0; s < T.L; s += 12) { const kk = T.val(T.K, s + 6), r = T.rel(s); if (Math.abs(kk) < .003 && !(r > -230 && r < 260)) continue; const sd = Math.abs(kk) >= .003 ? (kk > 0 ? -1 : 1) : -PS, i = Math.round((s + 6) / T.ds) % N; if (sd === PS && gap(i)) continue; const a = T.at(s + 6, sd * ((sd > 0 ? T.bR : T.bL)[i] - .25)), m = new THREE.Object3D(); m.position.set(a.x, a.y + .75, a.z); m.rotation.y = -a.h + (sd > 0 ? Math.PI : 0); m.updateMatrix(); A[(n++ / 4 | 0) % 6].push([m.matrix, a.y]); }
    A.forEach((L, b) => { for (const mir of [0, 1]) { const p = [], uv = [], ix = [], v = new THREE.Vector3(); for (const [mt, y] of L) { const o = p.length / 3; for (let e = 0; e < 4; e++) { v.fromBufferAttribute(bg.attributes.position, e).applyMatrix4(mt); p.push(v.x, mir ? 2 * y - v.y : v.y, v.z); uv.push(bg.attributes.uv.getX(e), bg.attributes.uv.getY(e)); } ix.push(o, o + 2, o + 1, o + 2, o + 3, o + 1); } if (!p.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); if (mir) T.refl.add(reflMesh(g, bt[b])); else W.add(new THREE.Mesh(g, bt[b])); } });
  }
  // Startampel-Brücke, Linie, Startplätze
  {
    const g = new Geo(); for (const z of [-hw - 2.4, hw + 2.4]) g.box(.5, 7, .5, '#30363a', [0, 3.5, z]); g.box(1.1, 1.3, hw * 2 + 5.4, '#b3122b', [0, 7, 0]); put(new THREE.Mesh(g.done(), std), 14, 0).castShadow = true;
    T.lights = []; for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(.42, 18), new THREE.MeshBasicMaterial({ color: '#2a0709' })); put(m, 13.4, (i - 2) * 1.5, 7, -Math.PI / 2); T.lights.push(m); }
    const ch = tex(128, 32, (x) => { for (let a = 0; a < 16; a++) for (let b = 0; b < 4; b++) { x.fillStyle = (a + b) % 2 ? '#111' : '#f4f4f0'; x.fillRect(a * 8, b * 8, 8, 8); } });
    const flat = (w, d, mat, s, l) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; const q = new THREE.Group(); q.add(m); put(q, s, l, .05); mat.polygonOffset = true; mat.polygonOffsetFactor = -6; mat.polygonOffsetUnits = -24; m.renderOrder = 6; m.rotation.z = Math.PI / 2; return m; };
    flat(hw * 2, 1.6, M({ map: ch }), 0, 0); const wm = wh(); for (let i = 0; i < 22; i++) { const s = -10 - i * 8, l = i % 2 ? 2.8 : -2.8; flat(2.7, .18, wm, s + 3.4, l); flat(.14, 1.6, wm, s + 2.7, l - 1.3); flat(.14, 1.6, wm, s + 2.7, l + 1.3); }
  }
  // Bremstafeln vor engen Kurven
  {
    const prof = T.profile(1).limit, bd = {}; for (const n of [150, 100, 50]) bd[n] = M({ map: tex(64, 64, x => { const b = n === 100; x.fillStyle = b ? '#1257c4' : '#f4f4f0'; x.fillRect(0, 0, 64, 64); x.fillStyle = b ? '#fff' : '#111'; x.font = '700 32px Arial'; x.textAlign = 'center'; x.fillText(n, 32, 43); }), side: THREE.DoubleSide });
    T.brakes = []; for (let i = 0; i < N; i++) if (prof[i] > prof[T.I(i + 1)] && prof[T.I(i - 1)] >= 90 && prof[i] < 90 && prof[T.I(i + 22)] < 66) T.brakes.push(i * T.ds);
    for (const s of T.brakes) { const e = s + 110; for (const n of [150, 100, 50]) for (const sd of [-1, 1]) { const i = Math.round(mod(e - n, T.L) / T.ds) % N, B = (sd > 0 ? T.bR : T.bL)[i]; if (sd === PS && gap(i) && !sep(i)) continue; /* dort zweigt die Boxengasse ab */ const l = Math.min(hw + 4, B - 1); if (l > hw + 1.6) put(new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), bd[n]), e - n, sd * l, 1.3, -Math.PI / 2); } } // beide Seiten: Links verdeckt sie sonst die Rangliste
  }
  // Gelände
  const Pn = []; for (let i = 0; i < N; i += 6) Pn.push([T.X[i], T.Z[i], T.Y[i]]); { const w = T.pit.way; for (let i = 0; w.f0 != null && i <= w.n; i += 7) if (Math.abs(w.lat[i]) > 28) Pn.push([w.x[i], w.z[i], w.y[i]]); } // weit abgekürzte Boxengasse gehört zum freigehaltenen Bereich
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of Pn) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, half = Math.max(x1 - x0, z1 - z0) / 2; T.box = { x0, x1, z0, z1, cx, cz, half };
  const hill = (x, z) => Math.sin(x * .0061 + 1.3) * Math.cos(z * .0053) * 22 + Math.sin(x * .013 + z * .011) * 9 + Math.sin(z * .021 - x * .017) * 4;
  const ground = (x, z) => { let d = 1e12, a = 0, b = 0; for (const p of Pn) { const q = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (q < d) d = q; const w = 1 / (q * q + 1); a += w; b += w * p[2]; } d = Math.sqrt(d); const o = Math.max(0, Math.hypot(x - cx, z - cz) - half * .9); return [b / a - 2.6 * (1 - smooth(62 + XG, 92 + XG, d)) + smooth(70 + XG, 250 + XG, d) * (hill(x, z) + 8) * HA + smooth(90, 330, d) * (o * o * .00011 + o * .06) * HA * HA, d]; };
  {
    const R2 = rng(77), S = half * 2 + 1700, q = 210, g = new THREE.PlaneGeometry(S, S, q, q); g.rotateX(-Math.PI / 2); const p = g.attributes.position, c = [], a = new THREE.Color('#537a35'), b = new THREE.Color('#7d994b'), f = new THREE.Color('#3d5a31'), wd = new THREE.Color('#2c4424'), t = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + cx, z = p.getZ(i) + cz, h = ground(x, z); p.setXYZ(i, x, h[0], z); t.copy(a).lerp(b, .5 + .5 * Math.sin(x * .013) * Math.cos(z * .016)).lerp(f, smooth(160, 700, h[1])).lerp(wd, .55 * smooth(.1, .75, Math.sin(x * .017 + 2) * Math.cos(z * .019 + 1)) * smooth(45, 80, h[1])).multiplyScalar(.93 + .14 * R2()); c.push(t.r, t.g, EN ? smooth(70 + XG, 105 + XG, h[1]) : t.b); } // England: Im Blauwert steckt, ab wo Felder liegen
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals();
    // In Kacheln, damit nur das Gelände im Blickfeld gezeichnet wird
    const mt = landMat(EN ? 'L_FELD' : 'L_WIESE'), old = g.index.array, K = 7, st = q / K;
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) {
      const ix = []; for (let y = a * st; y < (a + 1) * st; y++) for (let x = b * st; x < (b + 1) * st; x++) { const o = (y * q + x) * 6; for (let e = 0; e < 6; e++) ix.push(old[o + e]); }
      const t = new THREE.BufferGeometry(), bx = new THREE.Box3(), v = new THREE.Vector3(); for (const n of ['position', 'normal', 'color']) t.setAttribute(n, g.attributes[n]); t.setIndex(ix); for (const i of ix) bx.expandByPoint(v.fromBufferAttribute(p, i)); t.boundingBox = bx; t.boundingSphere = bx.getBoundingSphere(new THREE.Sphere());
      const land = new THREE.Mesh(t, mt); land.userData = { k: 'green', n: 'Gelände' }; W.add(land);
    }
  }
  // Bergkette: Grate und Täler aus mehreren Lagen Rauschen, dahinter eine zweite, höhere Kette
  {
    const base = T.Y.reduce((a, b) => a + b) / N, pk = sc.peaks || 0, hs = (i, j) => { const q = Math.sin(i * 127.1 + j * 311.7 + (sc.seed || 0)) * 43758.5453; return q - Math.floor(q); }, vn = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = smooth(0, 1, x - i), v = smooth(0, 1, z - j); return mix(mix(hs(i, j), hs(i + 1, j), u), mix(hs(i, j + 1), hs(i + 1, j + 1), u), v); };
    const ridge = (x, z) => { let s = 0, a = .56, w = 1, k = 0; for (let o = 0; o < 6; o++) { let r = 1 - Math.abs(2 * vn(x + o * 17.3, z - o * 9.1) - 1); r *= r; s += r * a * w; k += a; w = clamp(r * 1.7, .25, 1); a *= .5; [x, z] = [1.62 * x + 1.21 * z, -1.21 * x + 1.62 * z]; } return s / k; };
    const mat = landMat('L_BERG', { uBg: { value: new THREE.Vector2(base, EN ? 900 : pk * 1.3) } }), r0 = half + 700, na = 320, nr = 24, SC = 8, st = na / SC, P = new Float32Array((na + 1) * (nr + 1) * 3), C = new Float32Array(P.length).fill(1);
    for (let j = 0; j <= nr; j++) for (let i = 0; i <= na; i++) { const a = (i % na) / na * 2 * Math.PI, u = (j / nr) ** 1.25, r = r0 + u * 1750, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, wx = x + 160 * vn(x * .003, z * .003), wz = z + 160 * vn(x * .003 + 40, z * .003), A = .5 + .75 * vn(Math.cos(a) * 2.3 + 9, Math.sin(a) * 2.3 + 4), m = ridge(wx * .00135, wz * .00135), E = .62 * smooth(.02, .42, u) + .75 * smooth(.45, .85, u);
      const o = (j * (na + 1) + i) * 3; P[o] = x; P[o + 1] = base - 45 * (1 - smooth(0, .06, u)) + 18 * u + pk * 1.55 * A * E * (.24 + .92 * Math.tanh(m * 1.45)) + (vn(x * .02, z * .02) - .5) * 16 * E; P[o + 2] = z; C[o] = vn(x * .0036 + 7, z * .0036); C[o + 1] = vn(x * .0041, z * .0041 + 30); }
    const g = new THREE.BufferGeometry(), all = []; for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { const a = j * (na + 1) + i, b = a + na + 1; (j + i) % 2 ? all.push(a, a + 1, b, a + 1, b + 1, b) : all.push(a, b + 1, b, a, a + 1, b + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(all); g.computeVertexNormals(); if (g.attributes.normal.getY(5) < 0) { const q = g.attributes.normal.array; for (let i = 0; i < q.length; i++) q[i] *= -1; } mat.side = THREE.DoubleSide;
    { const q = g.attributes.normal.array; for (let j = 0; j <= nr; j++) for (let c = 0; c < 3; c++) { const a = (j * (na + 1)) * 3 + c, b = a + na * 3, m = (q[a] + q[b]) / 2; q[a] = q[b] = m; } } // Naht schließen
    for (let k = 0; k < SC; k++) { const ix = [], bx = new THREE.Box3(), v = new THREE.Vector3(); for (let j = 0; j < nr; j++) for (let i = k * st; i < (k + 1) * st; i++) { const o = (j * na + i) * 6; for (let c = 0; c < 6; c++) ix.push(all[o + c]); } const t = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'color']) t.setAttribute(n, g.attributes[n]); t.setIndex(ix); for (const i of ix) bx.expandByPoint(v.fromBufferAttribute(g.attributes.position, i)); t.boundingBox = bx; t.boundingSphere = bx.getBoundingSphere(new THREE.Sphere()); W.add(new THREE.Mesh(t, mat)); }
  }
  // Fichten und Almhütten
  {
    // Gemalte Bäume auf zwei gekreuzten Flächen: aus der Entfernung viel feiner als Kegel und sparsamer
    const rl = rng(41), wrapT = (w, h, f) => { const t = tex(w, h, f); t.generateMipmaps = true; t.anisotropy = 1; t.minFilter = THREE.LinearMipmapNearestFilter; return t; };
    const firT = wrapT(512, 512, x => { x.clearRect(0, 0, 512, 512); for (const ox of [0, 256]) { x.fillStyle = '#33261a'; x.fillRect(ox + 123, 440, 10, 72); for (let y = 500; y > 14; y -= 5) { const t = 1 - y / 500, w = (1 - t) ** .86 * 108 * (.8 + .32 * Math.abs(Math.sin(y * .125 + ox))) + 3; if (y > 478) continue; for (let k = 0; k < 15; k++) { const s = rl() * 2 - 1, L = w * Math.abs(s) ** .55 * Math.sign(s), q = .5 + .5 * rl(), li = clamp(.42 + .36 * (s * -.55 + .5) + .22 * rl() - .16 * (1 - q), 0, 1); x.strokeStyle = `rgb(${18 + 52 * li | 0},${34 + 74 * li | 0},${20 + 34 * li | 0})`; x.lineWidth = 1.6 + rl() * 2.6; const bx = ox + 128 + L * .12, by = y - 9 * (1 - t); x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo(ox + 128 + L * .6, by + 5, ox + 128 + L, y + 10 * (1 - t) + 5 + rl() * 6); x.stroke(); } } } });
    const leafT = wrapT(512, 512, x => { x.clearRect(0, 0, 512, 512); for (const ox of [0, 256]) { x.strokeStyle = '#4a3a2a'; x.lineCap = 'round'; for (const [a, b, c, d, w] of [[128, 512, 126, 330, 15], [126, 380, 82, 270, 8], [127, 360, 176, 262, 8], [126, 340, 130, 210, 8]]) { x.lineWidth = w; x.beginPath(); x.moveTo(ox + a, b); x.lineTo(ox + c, d); x.stroke(); } const B = Array.from({ length: 11 }, () => { const a = rl() * 6.28, r = rl() ** .6; return [128 + Math.cos(a) * r * 62, 190 + Math.sin(a) * r * 104, 38 + rl() * 26]; }); for (let k = 0; k < 2600; k++) { const [a, b, r] = B[k % 11], t = rl() * 6.28, q = Math.sqrt(rl()) * r, X = a + Math.cos(t) * q, Y = b + Math.sin(t) * q, li = clamp(.5 - (Y - b) / r * .3 - (X - a) / r * .16 - (Y - 190) / 420 + rl() * .3 - .1, 0, 1); x.fillStyle = `rgb(${34 + 86 * li | 0},${52 + 92 * li | 0},${22 + 36 * li | 0})`; x.beginPath(); x.ellipse(ox + X, Y, 2.4 + rl() * 3, 1.6 + rl() * 2, rl() * 3, 0, 7); x.fill(); } } });
    const card = (w, h) => { const p = [], uv = [], nm = [], ix = []; for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2, C = Math.cos(a) * w / 2, S = Math.sin(a) * w / 2, u0 = k % 2 ? .5 : 0, o = p.length / 3; for (const [s, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { p.push(C * s, y * h, S * s); uv.push(u0 + (s + 1) * .25, y); const l = Math.hypot(.55, .8); nm.push(Math.cos(a) * s * .55 / l, .8 / l, Math.sin(a) * s * .55 / l); } ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(nm, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(ix); return q; };
    const treeM = t => { const m = new THREE.MeshLambertMaterial({ map: t, alphaTest: .42, side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', NONFLIP); }; m.customProgramCacheKey = () => 'baum'; return m; }, firM = treeM(firT), leafM = treeM(leafT), g = card(6.6, 13), gl = card(8.6, 9.6);
    const n = (sc.trees || 0) * .8 | 0, CL = new Map(), cw = 260, d = new THREE.Object3D(); let q = 0, tr = 0;
    while (q < n && tr++ < n * 12) { const x = cx + (R() - .5) * (half * 2 + 900), z = cz + (R() - .5) * (half * 2 + 700), h = ground(x, z), cl = Math.sin(x * .017 + 2) * Math.cos(z * .019 + 1) + R() * .9; if (h[1] < 47 + XG || cl < (EN ? .55 : .25) || T.block.some(b => Math.hypot(b[0] - x, b[1] - z) < b[2] + 8)) continue; d.position.set(x, h[0] - .4, z); d.rotation.y = R() * 6; const lf = EN ? R() > (sc.fir || 0) : Math.sin(x * .009 + 4) * Math.cos(z * .011) + R() * .8 > .75; d.scale.setScalar((1 + R() * 1.1) * (EN ? .95 : lf ? .8 : 1)); d.updateMatrix(); const ck = (lf ? 'L' : 'F') + Math.floor(x / cw) + ',' + Math.floor(z / cw); CL.has(ck) || CL.set(ck, []); CL.get(ck).push(d.matrix.clone()); q++; }
    // Hecken und einzelne Bäume entlang der Feldgrenzen, dieselbe Aufteilung wie im Gelände-Material
    if (EN) { const Rh = rng(63), A = .0056, B = .0021, C = -.0029, D = .0078, det = A * D - B * C, S = half + 420, near = (x, z) => T.block.some(b => Math.hypot(b[0] - x, b[1] - z) < b[2] + 6), add = (x, z, big) => { if (Math.abs(x - cx) > S || Math.abs(z - cz) > S) return; const h = ground(x, z); if (h[1] < 74 + XG || near(x, z)) return; d.position.set(x, h[0] - (big ? .3 : .9), z); d.rotation.y = Rh() * 6; big ? d.scale.setScalar(1 + Rh() * .7) : d.scale.set(.75 + Rh() * .35, .3 + Rh() * .14, .75 + Rh() * .35); d.updateMatrix(); const ck = 'L' + Math.floor(x / cw) + ',' + Math.floor(z / cw); CL.has(ck) || CL.set(ck, []); CL.get(ck).push(d.matrix.clone()); };
      const c0 = [A * cx + B * cz, C * cx + D * cz], M0 = Math.ceil(S * .012); for (const dir of [0, 1]) { const st = dir ? .045 : .062; for (let l = -M0; l <= M0; l++) for (let t = -M0; t <= M0; t += st) { const u = dir ? Math.floor(c0[0]) + l : c0[0] + t, v = dir ? c0[1] + t : Math.floor(c0[1]) + l, x = (D * u - B * v) / det, z = (A * v - C * u) / det; if (hsh(Math.floor(t * 1.7) * 3.3 + l * 7.7 + dir) < .22) continue; Rh() < .9 ? add(x + Rh() - .5, z + Rh() - .5, false) : add(x, z, true); } } }
    const tc = new THREE.Color(), R3 = rng(5); for (const [ck, l] of CL) { const m = new THREE.InstancedMesh(ck[0] === 'L' ? gl : g, ck[0] === 'L' ? leafM : firM, l.length); l.forEach((x, i) => { m.setMatrixAt(i, x); const v = 1.15 + R3() * .6; m.setColorAt(i, tc.setRGB(v * (.92 + R3() * .22), v, v * .95)); }); m.computeBoundingSphere(); W.add(m); } // je Waldstück eine Gruppe, außerhalb des Blickfelds entfällt sie
    const c = EN ? new Geo().box(13, 5.4, 7, '#8d4c39', [0, 2.7, 0]).box(13.6, .35, 5, '#4b5158', [0, 6.6, 1.9], [.62, 0, 0]).box(13.6, .35, 5, '#4b5158', [0, 6.6, -1.9], [-.62, 0, 0]).box(12.9, 1.2, 3.4, '#8d4c39', [0, 5.8, 0]).box(1, 2.4, 1, '#7a4030', [-5, 8.4, 0]).box(1, 2.4, 1, '#7a4030', [5, 8.4, 0]).box(18, 4.6, 9, '#5d6a62', [21, 2.3, -3]).box(18.6, .3, 5.2, '#3f4a45', [21, 5.4, -.6], [.35, 0, 0]).box(18.6, .3, 5.2, '#3f4a45', [21, 5.4, -5.4], [-.35, 0, 0]) : new Geo().box(12, 3.4, 9, '#efe9dc', [0, 1.7, 0]).box(12, 3, 9, '#8a5a34', [0, 4.8, 0]).box(13.4, .4, 7, '#7a3b26', [0, 7.6, 2.7], [.55, 0, 0]).box(13.4, .4, 7, '#7a3b26', [0, 7.6, -2.7], [-.55, 0, 0]).box(12.2, .2, 1, '#6b4226', [0, 3.6, 5]).box(12, .5, .4, '#d23b3b', [0, 4.1, 5.4]); for (const x of [-4, 0, 4]) EN ? c.box(1.2, 1.4, .1, '#e9e7e1', [x, 4, 3.52]).box(1.2, 1.4, .1, '#e9e7e1', [x, 1.6, 3.52]) : c.box(1.3, 1.3, .1, '#33454e', [x, 5.2, 4.55]).box(1.3, 1.3, .1, '#33454e', [x, 2, 4.55]); const cg = c.done();
    for (let i = 0, t2 = 0; i < (EN ? 9 : 16) && t2 < 900; t2++) { const x = cx + (R() - .5) * half * 2.1, z = cz + (R() - .5) * half * 1.6, h = ground(x, z); if (h[1] < 70 + XG * 2.5 || h[1] > (EN ? 420 : 260)) continue; const o = new THREE.Mesh(cg, std); o.position.set(x, h[0] - 1, z); o.rotation.y = R() * 6; o.scale.setScalar(1.3); W.add(o); i++; }
  }
  // Reifenstapel vor den Planken der schnellen Auslaufzonen, Fangzäune vor den Tribünen
  {
    const tt = tex(256, 64, (x, w, h) => { x.fillStyle = '#0c0d0e'; x.fillRect(0, 0, w, h); for (let a = 0; a < 8; a++) for (let b = 0; b < 4; b++) { const g = x.createLinearGradient(0, b * 16, 0, b * 16 + 16); g.addColorStop(0, '#34373a'); g.addColorStop(.5, '#1d1f21'); g.addColorStop(1, '#08090a'); x.fillStyle = g; x.fillRect(a * 32 + 1, b * 16 + 1, 30, 14); } for (let a = 0; a < 2; a++) { x.fillStyle = a ? '#f1f1ec' : '#c81e2c'; x.fillRect(a * 128, 20, 128, 22); } }, 1), tm = M({ map: tt, roughness: .9 });
    for (const q of [0, 1]) { const sd = q ? 1 : -1, B = q ? T.bR : T.bL, on = i => T.ro[q][i] && T.ro[q][T.I(i + 1)], f = o => i => sd * (B[i] - o); const m = strip(sd > 0 ? [[f(.95), k(0)], [f(.95), k(.98)], [f(.1), k(.98)]] : [[f(.1), k(.98)], [f(.95), k(.98)], [f(.95), k(0)]], tm, { u: sd > 0 ? [0, 1, 1.05] : [1.05, 1, 0], v: 4, on, ns: 1 }), u = m.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), u.getX(i)); }
    const ft = tex(256, 128, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = 'rgba(190,198,202,.6)'; x.lineWidth = 1.4; for (let a = -h; a < w + h; a += 11) { x.beginPath(); x.moveTo(a, 0); x.lineTo(a + h, h); x.moveTo(a + h, 0); x.lineTo(a, h); x.stroke(); } x.fillStyle = 'rgba(214,220,222,.95)'; x.fillRect(0, 0, 7, h); for (const y of [2, 62, 122]) x.fillRect(0, y, w, 3); }, 1), fm = new THREE.MeshLambertMaterial({ map: ft, transparent: true, depthWrite: false, side: THREE.DoubleSide }), near = [new Uint8Array(N), new Uint8Array(N)];
    for (const [s, sd, len] of T.stands) for (let i = 0; i < N; i++) if (Math.abs(T.rel(i * T.ds - s)) < len / 2 + 12) near[sd > 0 ? 1 : 0][i] = 1;
    for (const q of [0, 1]) { const f = i => (q ? 1 : -1) * ((q ? T.bR : T.bL)[i] + .35), m = strip([[f, k(1)], [f, k(3.9)]], fm, { u: [0, 1], v: 6, on: i => near[q][i] && near[q][T.I(i + 1)], ns: 1 }), u = m.geometry.attributes.uv; m.renderOrder = 9; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), u.getX(i)); }
  }
  // Streckenposten mit Hütte, Leuchttafel und zwei Helfern in Orange; Kameratürme, Einsatzfahrzeuge, Betriebsweg und Fans auf der Wiese
  {
    const free = (s, sd, m) => !T.stands.some(([a, b, l]) => b === sd && Math.abs(T.rel(s - a)) < l / 2 + m) && !(sd === PS && T.rel(s) > T.pit.a - 60 && T.rel(s) < T.pit.e + 60), Bi = (s, sd) => (sd > 0 ? T.bR : T.bL)[Math.round(mod(s, T.L) / T.ds) % N], Vi = (s, sd) => vg(Math.round(mod(s, T.L) / T.ds) % N, sd);
    const many = (g, L, sh) => { if (!L.length) return; const m = new THREE.InstancedMesh(g, std, L.length), o = new THREE.Object3D(); L.forEach(([s, l, ry, y = -.1], i) => { const a = T.at(s, l); o.position.set(a.x, a.y + y, a.z); o.rotation.y = -a.h + ry; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.computeBoundingSphere(); m.castShadow = !!sh; W.add(m); };
    const man = (g, x, z, y = 0, c = '#f07a1c', h = '#f3f1ea') => g.add(new THREE.CylinderGeometry(.17, .15, .8, 7), '#e86a1f', { p: [x, y + .45, z] }).add(new THREE.CylinderGeometry(.24, .2, .72, 8), c, { p: [x, y + 1.18, z] }).box(.42, .07, .3, '#f3f1ea', [x, y + 1.1, z]).add(new THREE.SphereGeometry(.14, 8, 6), h, { p: [x, y + 1.68, z] });
    const post = new Geo().box(2.2, 2.3, 1.8, '#e9e7e1', [0, 1.35, 1.6]).box(2.6, .14, 2.3, '#c81e2c', [0, 2.6, 1.5]).box(1.5, .9, .06, '#2c3b42', [0, 1.7, .68]).box(.1, 2.6, .1, '#ddd', [-2, 1.3, .1]).box(1.1, .8, .12, '#0b0d10', [-2, 2.7, .05]).box(.95, .65, .02, '#30363a', [-2, 2.7, -.02]); man(post, 1.7, .4); man(post, 2.5, .4, 0, '#f07a1c', '#e8bd98');
    const P = []; for (let s = 130; s < T.L - 120; s += 236) { const kk = T.val(T.K, s), sd = kk > .001 ? -1 : kk < -.001 ? 1 : -PS; if (free(s, sd, 8)) P.push([s, sd * (Bi(s, sd) + .8), sd > 0 ? 0 : Math.PI]); } many(post.done(), P);
    // Kameratürme an den Kurven: Gerüst, Plattform, Kamera mit Bediener
    const tw = new Geo(); for (const [x, z] of [[-.9, -.9], [.9, -.9], [-.9, .9], [.9, .9]]) tw.box(.09, 5.2, .09, '#ddd', [x, 2.6, z]); for (const y of [1.3, 2.6, 3.9]) for (const e of [-.9, .9]) tw.box(1.8, .06, .06, '#ddd', [0, y, e]).box(.06, .06, 1.8, '#ddd', [e, y, 0]); tw.box(2.1, .12, 2.1, '#5a6066', [0, 4.1, 0]).box(2, .75, .04, '#0e5fa8', [0, 4.75, -1]).box(.04, .75, 2, '#0e5fa8', [1, 4.75, 0]).box(.04, .75, 2, '#0e5fa8', [-1, 4.75, 0]).box(.36, .34, .8, '#17191c', [0, 5.75, -.55]).box(.24, .24, .4, '#30363a', [0, 5.75, -1.1]).box(.06, 1.4, .06, '#30363a', [0, 4.9, -.5]); man(tw, 0, .25, 4.15, '#1d2024', '#e8bd98');
    const C = []; for (const [f] of T.d.corners) for (const ds of [55, 90, -70]) { const s = f * T.L + ds, sd = T.val(T.K, f * T.L) > 0 ? -1 : 1; if (free(s, sd, 6) && Vi(s, sd) > Bi(s, sd) + 4) { C.push([s, sd * (Bi(s, sd) + 2.4), sd > 0 ? 0 : Math.PI]); break; } } many(tw.done(), C, 1);
    // Bergekran und Rettungswagen, bereit hinter der Planke
    const wh = (g, X, r, w) => { for (const x of X) for (const z of [-1, 1]) g.add(new THREE.CylinderGeometry(r, r, w, 14), '#17191c', { p: [x, r, z * .95], r: [Math.PI / 2, 0, 0] }).add(new THREE.CylinderGeometry(r * .5, r * .5, w + .02, 10), '#b9bdc2', { p: [x, r, z * .95], r: [Math.PI / 2, 0, 0] }); return g; };
    const lift = wh(new Geo().box(4.4, .9, 1.7, '#f0b429', [0, 1.15, 0]).box(1.5, 1.5, 1.2, '#2c3b42', [-.3, 2.2, -.3]).box(1.6, .1, 1.3, '#f0b429', [-.3, 3, -.3]).box(6.2, .36, .36, '#f0b429', [1.6, 2.75, .62], [0, 0, .3]).box(.1, 1.1, .1, '#30363a', [4.5, 3.1, .62]).box(.3, .3, .3, '#c81e2c', [4.5, 2.5, .62]), [-1.4, 1.4], .62, .42);
    const amb = wh(new Geo().box(5.4, 1.75, 2, '#fefefe', [0, 1.45, 0]).box(5.42, .28, 2.02, '#c81e2c', [0, 1.35, 0]).box(1.1, .7, 1.9, '#2c3b42', [2.2, 1.95, 0]).box(.9, .5, 2.03, '#2c3b42', [1.5, 1.95, 0]).box(.5, .16, 1.5, '#1c62b8', [1.6, 2.42, 0]), [-1.7, 1.7], .4, .3);
    const E = [[], []]; for (let s = 260, k = 0; s < T.L - 200; s += 330) { const kk = T.val(T.K, s), sd = kk > 0 ? 1 : -1; for (const q of [sd, -sd]) if (free(s, q, 12) && Vi(s, q) > Bi(s, q) + 6.5) { E[k++ % 2].push([s, q * (Bi(s, q) + 4.1), q > 0 ? 0 : Math.PI, 0]); break; } } many(lift.done(), E[0], 1); many(amb.done(), E[1], 1);
    // Betriebsweg hinter der Planke
    for (const sd of [-1, 1]) { const B = i => (sd > 0 ? T.bR : T.bL)[i], ok = i => vg(i, sd) > B(i) + 7 && free(i * T.ds, sd, 5), c = [[i => sd * (B(i) + 2.6), k(.01)], [i => sd * (B(i) + 5.8), k(.01)]]; strip(sd < 0 ? c.reverse() : c, M({ map: SF.ki.cm, color: '#b3aca0', roughness: 1 }), { flatUp: 1, off: 1.2, ns: 1, on: i => ok(i) && ok(T.I(i + 1)) }); }
    // Fans auf grasbewachsenen Wällen hinter der Planke: Reihen gemalter Zuschauer, dazu Sonnenschirme und Fahnen. Je 400 m ein Block, außerhalb des Blickfelds entfällt er
    const Rf = rng(33), Ch = new Map(), uc = ['#d8412f', '#f0b429', '#2c6fb7', '#2f8a4e', '#f1f1ec', '#e86a1f'], D0 = 6.6, D1 = 14.6, HB = 3.5, away = (s, l) => { const a = T.at(s, l), i0 = Math.round(mod(s, T.L) / T.ds); for (let i = 0; i < N; i += 3) { const q = Math.abs(i - i0), w = Math.min(q, N - q) * T.ds; if (w > 90 && (T.X[i] - a.x) ** 2 + (T.Z[i] - a.z) ** 2 < 1000) return false; } return true; };
    for (const sd of [-1, 1]) {
      const hf = new Float32Array(N); for (let i = 0; i < N; i++) { const s = i * T.ds, kk = T.K[i] * sd; if (gN(s * .011 + sd * 7, 3) + (kk < -.002 ? .2 : 0) > .54 && kk < .006 && free(s, sd, 24) && away(s, sd * (Bi(s, sd) + D1))) hf[i] = 1; } T.blur(hf, 26);
      const B = i => (sd > 0 ? T.bR : T.bL)[i], on = i => hf[i] > .03, c = [[i => sd * (B(i) + D0), k(-.04)], [i => sd * (B(i) + (D0 + D1) / 2), i => HB * .52 * hf[i]], [i => sd * (B(i) + D1), i => HB * hf[i]], [i => sd * (B(i) + D1 + 3), i => HB * .96 * hf[i]], [i => sd * (B(i) + D1 + 12), k(-5)]];
      strip(sd < 0 ? c.reverse() : c, M({ map: grassT, vertexColors: true }), { flatUp: 1, on: i => on(i) || on(T.I(i + 1)), col: (i, q) => mow(i, q + 1, sd + 5), cut: 1, k: 'green', n: 'Zuschauerwall' });
      for (let s = 0; s < T.L; s += 7) {
        const i = Math.round(s / T.ds) % N; if (hf[i] < .8) continue; const b = Bi(s, sd), key = sd * (1 + Math.floor(s / 400)), up = l => HB * hf[i] * clamp((l - b - D0) / (D1 - D0), 0, 1); Ch.has(key) || Ch.set(key, { p: [], uv: [], nm: [], ix: [], g: new Geo(), n: 0 }); const H = Ch.get(key);
        for (let r = 0; r < 5; r++) { const l = b + D0 + 1.2 + r * 1.75 + Rf() * .5; if (Rf() < .14) continue; const w = 4.6 + Rf() * 2.6, a = T.at(s + Rf() * 2 - w / 2, sd * l), e = T.at(s + w / 2, sd * l), y = up(l) + .06, h = 1.12, u = Rf(), q = Rf() * 4 | 0, o = H.p.length / 3, nx = Math.sin(a.h) * sd, nz = -Math.cos(a.h) * sd; H.p.push(a.x, a.y + y, a.z, e.x, e.y + y, e.z, a.x, a.y + y + h, a.z, e.x, e.y + y + h, e.z); H.uv.push(u, q / 4 + .002, u + w / 16.8, q / 4 + .002, u, q / 4 + .248, u + w / 16.8, q / 4 + .248); for (let j = 0; j < 4; j++) H.nm.push(nx * .6, .8, nz * .6); H.ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
        if (Rf() < .4) { const l = b + D0 + 2 + Rf() * 6, a = T.at(s + Rf() * 4, sd * l), Y = a.y + up(l), c = uc[Rf() * 6 | 0]; H.n++; if (Rf() < .6) H.g.add(new THREE.ConeGeometry(1.25, .55, 8), c, { p: [a.x, Y + 2.2, a.z] }).add(new THREE.CylinderGeometry(.03, .03, 2, 5), '#ddd', { p: [a.x, Y + 1, a.z] }); else H.g.add(new THREE.CylinderGeometry(.035, .035, 4.2, 5), '#ddd', { p: [a.x, Y + 2.1, a.z] }).box(1.5, .3, .04, c, [a.x + .76, Y + 4, a.z]).box(1.5, .3, .04, '#fefefe', [a.x + .76, Y + 3.7, a.z]).box(1.5, .3, .04, c, [a.x + .76, Y + 3.4, a.z]); }
      }
    }
    T.leben = { posten: P.length, kameras: C.length, fahrzeuge: E[0].length + E[1].length, bloecke: Ch.size, fans: [...Ch.values()].reduce((a, h) => a + h.ix.length / 6, 0) };
    for (const H of Ch.values()) { if (!H.ix.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(H.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(H.nm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(H.uv, 2)); g.setIndex(H.ix); W.add(new THREE.Mesh(g, crowdM)); if (H.n) W.add(new THREE.Mesh(H.g.done(), std)); }
  }
  // Campingplätze der Fans auf den Wiesen
  {
    const tent = new Geo().add(new THREE.ConeGeometry(1.9, 1.7, 4), '#ffffff', { p: [0, .85, 0], r: [0, .78, 0], s: [1.25, 1, .85] }).done(), van = new Geo().box(5.2, 2, 2.2, '#ffffff', [0, 1.5, 0]).box(5.3, .3, 2.25, '#7a8a99', [0, 1.25, 0]).box(1.5, .7, 2.24, '#2c3b42', [1.2, 1.95, 0]).box(.7, .7, 2, '#17191c', [-1.2, .35, 0]).done(), Rc = rng(19), TL = [], VL = [], d = new THREE.Object3D(), col = ['#d8412f', '#f0b429', '#2c6fb7', '#2f8a4e', '#e86a1f', '#d9dde0', '#5b2a86', '#c7203a'], tc = new THREE.Color();
    for (let q = 0, t = 0; q < 5 && t < 600; t++) { const x = cx + (Rc() - .5) * half * 1.9, z = cz + (Rc() - .5) * half * 1.5, h = ground(x, z); if (h[1] < 85 + XG * 2 || h[1] > 230 + XG || Math.sin(x * .017 + 2) * Math.cos(z * .019 + 1) > .1) continue; q++; for (let a = 0; a < 34; a++) { const X = x + (a % 7 - 3) * 8 + Rc() * 3, Z = z + ((a / 7 | 0) - 2) * 9 + Rc() * 3, g = ground(X, Z); if (g[1] < 60) continue; d.position.set(X, g[0], Z); d.rotation.y = Rc() * 6; d.scale.setScalar(.85 + Rc() * .5); d.updateMatrix(); (Rc() < .3 ? VL : TL).push(d.matrix.clone()); } }
    for (const [g, L, w] of [[tent, TL, 0], [van, VL, 1]]) { if (!L.length) continue; const m = new THREE.InstancedMesh(g, std, L.length); L.forEach((x, i) => { m.setMatrixAt(i, x); m.setColorAt(i, w ? tc.set(Rc() < .7 ? '#eef0ee' : '#d9d2c0') : tc.set(col[Rc() * 8 | 0])); }); m.computeBoundingSphere(); W.add(m); }
  }
  // Spiegelbilder von Gebäuden und Tribünen
  W.updateMatrixWorld(true); for (const [o, y] of T.mirror) o.traverse(m => { if (m.isMesh && !m.userData.nm) { const r = reflMesh(m.geometry, m.material); r.matrixAutoUpdate = false; r.matrix.makeScale(1, -1, 1).setPosition(0, 2 * y, 0).multiply(m.matrixWorld); T.refl.add(r); } });
  return W;
}
const SUN = new THREE.Vector3(78, 82, 52).normalize(); // Nachmittagssonne
function buildSky(wet) {
  const t = tex(16, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); (wet ? [[0, '#5d6973'], [.5, '#a3adb4'], [1, '#a3adb4']] : [[0, '#1c5fae'], [.25, '#3f86cb'], [.41, '#86b9e2'], [.475, '#c4dcec'], [.5, '#e9e6da'], [1, '#d8dfe0']]).forEach(a => g.addColorStop(...a)); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const G = new THREE.Group(); G.add(new THREE.Mesh(new THREE.SphereGeometry(5200, 24, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false })));
  if (!wet) {
    // Haufenwolken: helle Kuppen, flache graublaue Unterseite
    const cl = k => tex(256, 128, x => { const r = rng(k), P = []; for (let i = 0; i < 60; i++) { const u = r() * 2 - 1, h = (1 - u * u) * (.55 + .45 * Math.sin(u * 5 + k)); P.push([128 + u * 96, 92 - r() * 58 * Math.max(.12, h), 9 + r() * 17]); } P.sort((a, b) => b[1] - a[1]); for (const [a, y, s] of P) { const q = clamp((92 - y) / 55, 0, 1), g = x.createRadialGradient(a - s * .15, y - s * .25, 0, a, y, s), c = [mix(176, 255, q), mix(190, 252, q), mix(208, 246, q)].map(v => v | 0).join(); g.addColorStop(0, `rgba(${c},.75)`); g.addColorStop(.55, `rgba(${c},.42)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(0, 0, 256, 128); } }), CT = [3, 8, 14].map(cl), r = rng(9);
    for (let i = 0; i < 17; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: CT[i % 3], fog: false, depthWrite: false, opacity: .9 })), a = i / 17 * 6.283 + r() * .3, k = r(); s.position.set(Math.cos(a) * 4300, 620 + k * 1300, Math.sin(a) * 4300); s.scale.set(1100 + k * 1200, 430 + k * 420, 1); G.add(s); }
    // Sonne mit warmem Hof
    const su = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(128, 128, x => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [a, v] of [[0, 1], [.05, 1], [.075, .5], [.2, .24], [.5, .07], [1, 0]]) g.addColorStop(a, `rgba(255,240,208,${v})`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }), fog: false, depthWrite: false, blending: THREE.AdditiveBlending })); su.position.copy(SUN).multiplyScalar(4500); su.scale.set(3400, 3400, 1); su.userData.sun = 1; G.add(su);
  }
  return G;
}
