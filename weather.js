const DRYK = .6; // so viel trockener ist die freigefahrene Ideallinie
/* Wetter: rain = Regenstärke, cloud = Bewölkung, wet = Wasser auf der Strecke, dry = wie weit die Ideallinie schon freigefahren ist (alles 0..1).
   Der ganze Verlauf wird vor dem Rennen berechnet. So passen Rückblende, Vorhersage und Gegnerstrategie immer zusammen. */
const WX = {
  names: { sun: 'Sonnig', cloud: 'Bewölkt', light: 'Leichter Regen', heavy: 'Starker Regen' },
  fixed: { sun: { rain: 0, cloud: .08, wet: 0, dry: 1 }, cloud: { rain: 0, cloud: .85, wet: 0, dry: 1 }, light: { rain: .45, cloud: .9, wet: .5, dry: 0 }, heavy: { rain: 1, cloud: 1, wet: .95, dry: 0 } },
  cls: w => w.rain > .68 ? 'heavy' : w.rain > .1 ? 'light' : w.cloud > .5 ? 'cloud' : 'sun',
  track: w => w < .05 ? 'trocken' : w < .22 ? 'feucht' : w < .6 ? 'nass' : 'sehr nass',
  // Verlauf für ein dynamisches Rennen. lap = Sekunden pro Runde
  plan(laps, lap, start) {
    const r = Math.random, pick = () => { const x = r(); return laps >= 15 ? (x < .3 ? 'schauer' : x < .55 ? 'zwei' : x < .75 ? 'front' : x < .9 ? 'nass' : 'niesel') : x < .45 ? 'schauer' : x < .68 ? 'front' : x < .87 ? 'nass' : 'niesel'; };
    let k = pick(); while (start === 'nass' && k !== 'nass' || start === 'trocken' && k === 'nass') k = pick(); const L = laps, E = [], ev = (l, rain, cloud) => E.push({ t: l * lap, rain, cloud }), S = r() < .5 ? 'sun' : 'cloud';
    // Regen dauert so lange, dass sich der Wechsel auf Inter oder Regenreifen und zurück auszahlt. Nur Niesel bleibt so schwach, dass Slicks reichen
    const shower = (l, len, h) => { ev(l - 1.2, 0, .9); ev(l, h, 1); ev(l + len, 0, .6); ev(l + len + 1.5, 0, .15); }, hard = p => r() < p ? 1 : .42 + r() * .16;
    if (k === 'schauer') shower(L * (.16 + r() * .16), clamp(L * (.38 + r() * .14), 3.8, 7), hard(.5));
    if (k === 'zwei') { shower(L * (.1 + r() * .08), 4 + r() * 1.6, hard(.45)); shower(L * (.56 + r() * .08), 4 + r() * 2, hard(.5)); }
    if (k === 'front') { const a = L * (.25 + r() * .22); ev(a - 1.2, 0, .9); ev(a, .45, 1); ev(a + 2 + r() * 1.5, 1, 1); if (L >= 15) ev(a + 7 + r() * 2, 0, .5); }
    if (k === 'nass') { const a = L * (.16 + r() * .1); ev(a, .45, .9); ev(a + 1.5 + r(), 0, .6); ev(a + 4, 0, .15); }
    if (k === 'niesel') { const a = L * (.25 + r() * .3); ev(a - 1, 0, .85); ev(a, .12, .95); ev(a + 1.5 + r() * 1.5, 0, .7); }
    return { k, laps, lap, start: k === 'nass' ? 'heavy' : k === 'niesel' ? 'cloud' : S, ev: E, risk: { schauer: 80, zwei: 90, front: 80, nass: 100, niesel: 40 }[k] };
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
