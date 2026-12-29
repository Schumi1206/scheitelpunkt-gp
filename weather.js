const DRYK = .6; // so viel trockener ist die freigefahrene Ideallinie
/* Wetter: rain = Regenstärke, cloud = Bewölkung, wet = Wasser auf der Strecke, dry = wie weit die Ideallinie schon freigefahren ist (alles 0..1).
   Der ganze Verlauf wird vor dem Rennen berechnet. So passen Rückblende, Vorhersage und Gegnerstrategie immer zusammen. */
const WX = {
  names: { sun: 'Sonnig', cloud: 'Bewölkt', light: 'Leichter Regen', heavy: 'Starker Regen' },
  fixed: { sun: { rain: 0, cloud: .08, wet: 0, dry: 1 }, cloud: { rain: 0, cloud: .85, wet: 0, dry: 1 }, light: { rain: .45, cloud: .9, wet: .5, dry: 0 }, heavy: { rain: 1, cloud: 1, wet: .95, dry: 0 } },
  cls: w => w.rain > .68 ? 'heavy' : w.rain > .1 ? 'light' : w.cloud > .5 ? 'cloud' : 'sun',
  track: w => w < .05 ? 'trocken' : w < .22 ? 'feucht' : w < .6 ? 'nass' : 'sehr nass',
  /* Verlauf für ein dynamisches Rennen. lap = Sekunden pro Runde, last = zuletzt gefahrene Verläufe, die nicht gleich wiederkommen.
     Regen dauert mindestens so lange, dass sich der Wechsel auf Inter oder Regenreifen und zurück auszahlt (rund 3 nasse Runden),
     endet aber meist früh genug für einen Schlussabschnitt auf Slicks. Nur Niesel bleibt so schwach, dass Slicks reichen. */
  kinds: {
    kurz: { schauer: 30, steigend: 18, fallend: 16, front: 9, nass: 16, niesel: 11 },
    lang: { schauer: 9, lang: 17, zweikurz: 17, zweilang: 15, gemischt: 17, front: 8, nass: 6, nassneu: 7, niesel: 4 },
  },
  plan(laps, lap, start, last = []) {
    const r = Math.random, L = laps, u = (a, b) => a + r() * (b - a), wetS = k => k.startsWith('nass'), T0 = WX.kinds[L >= 15 ? 'lang' : 'kurz'];
    let P = Object.entries(T0).filter(([k]) => start === 'nass' ? wetS(k) : start === 'trocken' ? !wetS(k) : true); const N = P.filter(([k]) => !last.includes(k)); if (N.length) P = N;
    let x = r() * P.reduce((a, p) => a + p[1], 0), k = P.at(-1)[0]; for (const [n, w] of P) { x -= w; if (x <= 0) { k = n; break; } }
    const E = [], ev = (l, rain, cloud) => E.push({ t: l * lap, rain, cloud });
    // Ein Regen ab Runde l über len Runden, Stärke von h1 nach h2. Danach klart es auf oder bleibt bewölkt
    const wet = (l, len, h1, h2 = h1) => { ev(Math.max(0, l - u(.8, 1.6)), 0, .9); ev(l, h1, 1); if (h2 !== h1) ev(l + len * u(.4, .6), h2, 1); ev(l + len, 0, .6); ev(l + len + u(.8, 2), 0, r() < .7 ? .15 : .7); };
    const weak = () => u(.52, .64), st = () => r() < .45 ? 1 : r() < .3 ? u(.7, .9) : weak(), end = 3.6;
    const two = (a, b) => { const free = Math.max(.3, L - a - b - 3.6 - end - 1), p = r() * free, q = r() * (free - p); wet(1 + p, a, st()); wet(1 + p + a + 3.6 + q, b, st()); };
    if (k === 'schauer') { const h = st(), n = L >= 15 ? u(3, 5) : u(h < .7 ? 2.7 : 2.4, 3.5); wet(u(1.1, L - end - n), n, h); }
    if (k === 'steigend' || k === 'fallend') { const n = u(2.5, 3.4), a = weak(); wet(u(1.1, L - end - n), n, k === 'steigend' ? a : 1, k === 'steigend' ? 1 : a); }
    if (k === 'lang') { const n = u(6.5, 9.5), z = r(); wet(u(1.5, L - end - 1 - n), n, z < .4 ? weak() : 1, z < .4 ? 1 : z < .7 ? weak() : 1); }
    if (k === 'zweikurz') two(u(2.8, 3.5), u(2.8, 3.5));
    if (k === 'zweilang') two(u(4.7, 5.8), u(4.7, 5.8));
    if (k === 'gemischt') { const a = u(2.8, 3.4), b = u(5, 6.8); r() < .5 ? two(a, b) : two(b, a); }
    if (k === 'front') { const a = L >= 15 ? u(9, 14) : u(3, 5.5); ev(a - 1.2, 0, .9); ev(a, weak(), 1); ev(a + u(1.5, 3.5), r() < .7 ? 1 : weak(), 1); }
    if (wetS(k)) { const a = L >= 15 ? u(1.5, 5) : u(.8, 1.9); ev(a, .45, .9); ev(a + u(.7, 1.7), 0, .6); ev(a + 3, 0, .15); if (k === 'nassneu') { const n = u(2.8, 4.5); wet(u(a + 6.5, L - end - n), n, st()); } }
    if (k === 'niesel') { const a = u(1.5, L * .6); ev(Math.max(0, a - 1), 0, .85); ev(a, u(.11, .14), .95); ev(a + u(1.5, L * .3), 0, .7); }
    return { k, laps, lap, start: wetS(k) ? 'heavy' : k === 'niesel' || r() < .5 ? 'cloud' : 'sun', ev: E, risk: wetS(k) ? 100 : 5 * Math.round((k === 'niesel' ? u(35, 65) : u(55, 95)) / 5) };
  },
  simulate(p, sec) {
    let { rain, cloud, wet, dry } = WX.fixed[p.start], tr = rain, tc = cloud, i = 0; const A = [];
    for (let t = 0; t <= sec; t++) { while (i < p.ev.length && p.ev[i].t <= t) { tr = p.ev[i].rain; tc = p.ev[i].cloud; i++; } rain += clamp(tr - rain, -1 / 22, 1 / 28); cloud += clamp(tc - cloud, -1 / 45, 1 / 40);
      const eq = rain > .04 ? rain ** .8 : 0; wet = eq > wet ? wet + (eq - wet) / 34 : rain > .04 ? wet + (eq - wet) / 80 : Math.max(0, wet - .0028 - .0014 * (1 - cloud)); dry = clamp(dry + (rain < .1 ? 1 / 130 : -1 / 12), 0, 1); A.push({ rain, cloud, wet, dry }); }
    return A;
  },
  at(A, t) { if (!Array.isArray(A)) return A; const i = clamp(Math.floor(t), 0, A.length - 1), a = A[i], b = A[Math.min(i + 1, A.length - 1)], f = clamp(t - i, 0, 1); return { rain: mix(a.rain, b.rain, f), cloud: mix(a.cloud, b.cloud, f), wet: mix(a.wet, b.wet, f), dry: mix(a.dry, b.dry, f) }; },
  line: w => w.wet * (1 - DRYK * w.dry), // Wasser auf der Ideallinie
  // Nächste Änderung in Worten
  forecast(A, t, lap) {
    if (!Array.isArray(A)) return A.rain > .1 ? 'Regen hält an' : 'Bleibt trocken'; const c = A[clamp(Math.floor(t), 0, A.length - 1)], r0 = c.rain > .1, h0 = c.rain > .68; const say = s => { const h = Math.round(s / 30); return s < 20 ? 'gleich' : `in ${h > 1 ? h >> 1 : ''}${h % 2 || h < 1 ? '½' : ''} Min.`; };
    for (let s = 1; s < lap * 3.2; s++) { const n = A[Math.floor(t) + s]; if (!n) break; if (!r0 && n.rain > .1) return `${A[Math.min(A.length - 1, Math.floor(t) + s + 40)].rain < .2 ? 'Niesel' : 'Regen'} ${say(s)}`; if (r0 && n.rain <= .1) return `Regen endet ${say(s)}`; if (r0 && !h0 && n.rain > .68) return `Stärker ${say(s)}`; if (h0 && n.rain < .6) return `Schwächer ${say(s)}`; }
    return r0 ? 'Regen hält an' : 'Bleibt trocken';
  },
  icon(k) { const sun = '<circle cx="13" cy="11" r="5.5" fill="#ffd21f"/>', cl = f => `<path d="M8 21a5 5 0 0 1 .6-9.9A7 7 0 0 1 22 12.6 4.3 4.3 0 0 1 22.500 21z" fill="${f}"/>`, d = (x, h) => `<path d="M${x} 23l-1.6 ${h}" stroke="#7fd4ff" stroke-width="2" stroke-linecap="round"/>`; return `<svg viewBox="0 0 30 30" aria-hidden="true">${k === 'sun' ? '<g transform="translate(2 4)">' + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M13 2.200V0" stroke="#ffd21f" stroke-width="2" stroke-linecap="round" transform="rotate(${a} 13 11)"/>`).join('') + sun + '</g>' : k === 'cloud' ? sun + cl('#d5dcd9') : k === 'light' ? cl('#c3ccc9') + d(12, 4) + d(19, 4) : cl('#8c999b') + d(9, 6) + d(14, 6) + d(19, 6) + d(24, 5)}</svg>`; }
};
// Grip je Reifenart über der Wassermenge: Slicks bis etwa 0,2, dann Inter, ab etwa 0,55 Regenreifen.
// Abgestimmt auf die Angaben von Pirelli: Wechsel Slick/Inter bei rund 112 % der trockenen Rundenzeit, Inter/Regenreifen bei 116 bis 118 %
const WETX = [0, .1, .2, .35, .5, .7, 1], WETG = { slick: [1, .9, .77, .62, .53, .46, .4], I: [.84, .805, .77, .73, .695, .61, .49], W: [.74, .73, .715, .7, .687, .667, .635] };
function wetGrip(ty, w) { const y = WETG[ty] || WETG.slick; let i = 0; while (i < 5 && w > WETX[i + 1]) i++; return mix(y[i], y[i + 1], clamp((w - WETX[i]) / (WETX[i + 1] - WETX[i]), 0, 1)); }
