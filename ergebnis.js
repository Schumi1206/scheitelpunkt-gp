/* Rennende und Auswertung. Ist der Spieler im Ziel, wird der Rest des Rennens im Hintergrund fertig gefahren, erst dann steht das Ergebnis fest.
   Je Auto und Runde merkt sich advance() in c.hist: t = Zeit, p = Platz an der Linie, ty = Reifen, n = Nummer des Reifensatzes, sc = Neutralisierung. */
const racing = c => c.fin == null && !c.out && !c.gone;
function results(now) {
  if (G.q) return qualiDone(); G.done = G.paused = true; snd.quiet(); const run = G.runId = {}, t0 = performance.now();
  const go1 = ms => { const a = performance.now(); let n = 0; while (G.cars.some(racing) && performance.now() - a < ms && n++ < 90000) step(1 / 60); };
  if (now) { go1(1e6); return showResults(); } if (!G.cars.some(racing)) return showResults();
  over('<h2>Zielflagge</h2><p id="wart"></p>', [['Zum Menü', menu]]);
  const loop = () => { if (G.runId !== run || !G.done) return; go1(26); const n = G.cars.filter(racing).length; if (!n || performance.now() - t0 > 9000) return showResults(); $('wart').textContent = `Noch ${n} ${n === 1 ? 'Auto' : 'Autos'} auf der Strecke …`; setTimeout(loop, 0); }; loop();
}
// Endstand: zuerst die Zahl der Runden, dann die Zeit samt Strafen. Nur wer nach 9 s Rechenzeit noch fährt, wird geschätzt
function standings() {
  const v = T.L / (T.prof.time / PACE[O.ai]); return G.cars.map(c => { const open = racing(c), L = open ? Math.max(1, G.laps - lapsDown(c)) : c.finL; return { c, L, t: (c.fin ?? G.t + Math.max(0, L * T.L - c.dist) / v) + c.pen, dq: !!c.dsq || needs2(c) && !c.out, out: !!c.out || c.gone && c.fin == null }; })
    .sort((a, b) => a.out - b.out || (a.out ? b.c.dist - a.c.dist : 0) || a.dq - b.dq || b.L - a.L || a.t - b.t);
}
let resTab = 'erg';
function showResults(tab = 'erg') {
  resTab = tab; const p = G.me, R = standings(), pos = R.findIndex(r => r.c === p) + 1, me = R[pos - 1], d1 = v => v.toFixed(1).replace('.', ',');
  const sub = me.dq ? p.dsq ? 'Du hast eine Strafe nicht rechtzeitig angetreten.' : 'Du hast keine zweite Trockenmischung verwendet.' : `Von Startplatz ${p.p0}, ${PTS[pos - 1] || 0} ${PTS[pos - 1] === 1 ? 'Punkt' : 'Punkte'}${p.pen ? `, inklusive ${p.pen} s Strafe` : ''}.`;
  const tabs = [['erg', 'Ergebnis'], ['pos', 'Positionen'], ['rnd', 'Runden'], ['rei', 'Reifen']], body = { erg: resTable, pos: resPos, rnd: resLaps, rei: resTyres }[tab](R, p, d1);
  over(`<div class="hdx"><div><h2>${me.dq ? 'Disqualifiziert' : pos === 1 ? 'Sieg!' : `Platz ${pos}`}</h2><p>${sub}</p></div><div class="seg">${tabs.map(([k, n]) => `<button data-t="${k}" aria-pressed="${k === tab}">${n}</button>`).join('')}</div></div>${body}`, [['Nochmal fahren', go], ['Zum Menü', menu]], () => {
    const o = $('over'); o.querySelectorAll('.hdx button').forEach(b => b.onclick = () => showResults(b.dataset.t));
    // Liste so weit rollen, dass die eigene Zeile in der Mitte steht
    const r = o.querySelector('tr.me'); if (r && tab !== 'rnd') { let y = r.offsetHeight / 2, e = r; while (e && e !== o) { y += e.offsetTop; e = e.offsetParent; } const top = o.querySelector('.hdx').offsetHeight, bot = o.querySelector('.acts').offsetHeight; o.scrollTop = Math.max(0, y - top - (o.clientHeight - top - bot) / 2); }
  });
}
function resTable(R, p) {
  const fl = Math.min(...G.cars.map(c => c.best ?? 1e9)), W = R[0]; return `<table class="num"><tr><th></th><th>Fahrer</th><th>Zeit</th><th>Beste Runde</th><th>Pkt.</th></tr>${R.map((r, i) => `<tr class="${r.c === p ? 'me' : ''}"><td>${r.out ? 'Aus' : r.dq ? 'DSQ' : i + 1}</td><td>${esc(r.c.name)}<small class="tmn">${esc(r.c.team)}</small></td><td>${r.out ? esc(r.c.out || 'Ausgefallen') : !i ? fmt(r.t) : r.L < W.L ? `+${W.L - r.L} ${W.L - r.L === 1 ? 'Runde' : 'Runden'}` : '+' + (r.t - W.t).toFixed(1)}</td><td>${fmt(r.c.best)}${r.c.best === fl ? ' ★' : ''}</td><td>${r.dq || r.out ? 0 : PTS[i] || 0}</td></tr>`).join('')}</table>`;
}
// Positionsverlauf: eine Linie je Auto, die eigene hervorgehoben
function resPos(R, p) {
  const n = G.cars.length, N = Math.max(1, ...G.cars.map(c => c.hist.length)), W = 640, H = 266, x = l => 34 + l * (W - 88) / N, y = q => 14 + (q - 1) * (H - 34) / (n - 1), line = c => [[0, c.p0], ...c.hist.map((h, i) => h && [i + 1, h.p]).filter(Boolean)];
  const path = c => 'M' + line(c).map(([l, q]) => `${x(l).toFixed(1)} ${y(q).toFixed(1)}`).join('L'), step = N > 12 ? 2 : 1; let g = '';
  for (let l = 0; l <= N; l += step) g += `<path d="M${x(l)} 8V${H - 14}" stroke="#274035" stroke-width="1"/><text x="${x(l)}" y="${H - 1}" text-anchor="middle">${l || 'Start'}</text>`; for (const q of [1, 5, 10, 15, 20]) if (q <= n) g += `<text x="24" y="${y(q) + 4}" text-anchor="end">${q}</text>`;
  for (const { c } of R) if (c !== p) g += `<path d="${path(c)}" fill="none" stroke="#9fb0a6" stroke-opacity=".42" stroke-width="1.6"/>`;
  const L = line(p), tail = c => line(c).at(-1); for (const { c, out } of R) { const [l, q] = tail(c); if (c !== p) g += out ? `<text x="${x(l)}" y="${y(q) + 4}" text-anchor="middle" fill="#ff8a5c">×</text>` : l === N ? `<text x="${x(l) + 7}" y="${y(q) + 4}">${esc(c.code)}</text>` : ''; }
  g += `<path d="${path(p)}" fill="none" stroke="#ffd21f" stroke-width="4" stroke-linejoin="round"/>`; p.hist.forEach((h, i) => { if (h && p.hist[i + 1] ? p.hist[i + 1].n !== h.n : h && p.stn !== h.n) g += `<circle cx="${x(i + 1)}" cy="${y(h.p)}" r="6" fill="#10211b" stroke="#ffd21f" stroke-width="3"/>`; });
  { const [l, q] = tail(p); g += `<text x="${x(l) + 9}" y="${y(q) + 5}" class="mex">${esc(p.code)}</text>`; }
  const best = Math.min(...L.map(a => a[1])); return `<svg class="plot num" viewBox="0 0 ${W} ${H}" role="img" aria-label="Positionsverlauf, Start auf Platz ${p.p0}, bester Platz ${best}">${g}</svg><p>Gelb bist du, ein Kreis ist ein Reifenwechsel. Bester Platz: ${best}.</p>`;
}
function resLaps(R, p, d1) {
  const w = R[0].c, B = p.best; let mx = 0, rows = ''; p.hist.forEach((h, i) => { if (!h) return; const nx = p.hist[i + 1], ch = nx ? nx.n !== h.n : p.stn !== h.n, note = [ch && !h.red ? 'Box' : '', h.sc ? 'Safety-Car' : '', h.red ? 'Rote Flagge' : '', h.bad ? 'ungültig' : ''].filter(Boolean).join(', '), o = w !== p && w.hist[i]?.t; rows += `<tr class="${h.t && h.t === B ? 'me' : ''}"><td>${i + 1}</td><td>${h.t ? fmt(h.t) : '–'}</td><td>${h.t && B ? h.t === B ? 'Beste' : '+' + d1(h.t - B) : '–'}</td><td>${w === p ? '' : o && h.t ? (h.t - o < 0 ? '−' : '+') + d1(Math.abs(h.t - o)) : '–'}</td><td>P${h.p}</td><td>${ring(h.ty)}</td><td>${note}</td></tr>`; mx++; });
  const st = p.stopT.slice(0, p.stops); return `<table class="num lp"><tr><th>Runde</th><th>Zeit</th><th>zur besten</th><th>${w === p ? '' : 'zum Sieger'}</th><th>Platz</th><th>Reifen</th><th></th></tr>${rows}</table><p>${st.length ? `Standzeit an der Box: ${st.map(t => d1(t) + ' s').join(', ')}.` : 'Kein Boxenstopp.'}${p.warn ? ` Streckenlimits: ${p.warn} ${p.warn === 1 ? 'Strike' : 'Strikes'}.` : ''}</p>`;
}
// Reifen: ein Balken je Auto, jede Mischung in ihrer Farbe mit der Zahl der Runden
function resTyres(R, p, d1) {
  return `<table class="num rf">${R.map((r, i) => { const S = []; r.c.hist.forEach(h => { if (!h) return; const l = S.at(-1); if (l && l.n === h.n) l.k++; else S.push({ n: h.n, ty: h.ty, k: 1 }); }); const st = r.c.stopT.slice(0, r.c.stops); return `<tr class="${r.c === p ? 'me' : ''}"><td>${r.out ? 'Aus' : r.dq ? 'DSQ' : i + 1}</td><td>${esc(r.c.code)}</td><td><div class="stb">${S.map(s => `<i style="flex:${s.k};background:${TYC[s.ty]}">${s.ty} ${s.k}</i>`).join('')}<u style="flex:${Math.max(0, G.laps - S.reduce((a, s) => a + s.k, 0))}"></u></div></td><td>${st.map(d1).join(' / ') || '–'}</td></tr>`; }).join('')}</table><p>Balken: Mischung und gefahrene Runden. Rechts die Standzeiten in Sekunden.</p>`;
}
