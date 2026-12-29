/* Qualifying: bis zu vier Runden allein auf der Strecke, die beste zählt. Kein Boxenstopp und kein Verschleiß: Es kommt auf die Temperatur an, dazwischen kühlt man die Reifen mit einer langsamen Runde ab. Die Gegnerzeiten kommen aus derselben Fahrphysik wie im Rennen:
   Jeder Gegner fährt vorab unsichtbar eine Runde, dazu kommt die Tagesform. Das Ergebnis ist die Startaufstellung. */
const QN = 4;
let goQ = false;
function go() { G.gridQ = null; goQ = O.mode === 'race' && O.grid === 3; start(); }
function qualiTyre() { const w = WX.line(G.w); return w > .55 ? 'W' : w > .21 ? 'I' : 'S'; }
// Eine fliegende Runde eines Gegners, ohne Spuren im laufenden Spiel zu hinterlassen
function soloLap(c) {
  const keep = {}; for (const k of ['cars', 'race', 't', 'dt', 'give', 'state']) keep[k] = G[k]; Object.assign(G, { cars: [c], race: false, t: 0, give: null, state: 'go' });
  Object.assign(c, { dist: -T.L * .22, laps: 0, lastLap: null, v: 50, react: 0, wear: .02, tt: TW[c.ty].o }); c.s = mod(c.dist, T.L); c.lat = c.lat0 = T.val(T.line, c.s); const h = 1 / 60;
  for (let i = 0; i < 12000 && c.laps < 1; i++) { G.dt = h; G.t += h; stepAI(c, h); } Object.assign(G, keep); return c.lastLap || lapSec();
}
function qualiSetup(p) {
  p.ty = p.used = qualiTyre(); setTyre(p.o, p.ty); p.tt = TW[p.ty].o - 6; const nd = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5, l = [];
  for (let i = 0; i < O.cars - 1; i++) {
    const c = makeCar(i, false); drop(c.o); c.ty = p.ty; const b = soloLap(c), f = () => b * (1 + nd() * (.0035 + .003 * c.err) + (Math.random() < .07 ? .008 + Math.random() * .012 : 0));
    l.push({ i, sk: c.sk, err: c.err, agg: c.agg, name: c.name, code: c.code, team: c.team, sw: c.sw, t1: f() * 1.003, a1: 40 + Math.random() * 90, t2: f(), a2: 150 + Math.random() * 130 });
  }
  G.q = { l, ty: p.ty, me: { me: true, name: p.name, code: p.code, team: p.team, sw: p.sw } };
}
// Stand: laufend oder endgültig. Wer keine gültige Zeit hat, steht hinten
function qualiList(end) {
  const t = G.t, L = G.q.l.map(e => ({ e, t: end || t >= e.a2 ? Math.min(e.t1, e.t2) : t >= e.a1 ? e.t1 : null })); L.push({ e: G.q.me, t: G.me.best ?? null });
  return L.sort((a, b) => (a.t ?? 1e9) - (b.t ?? 1e9) || !!a.e.me - !!b.e.me);
}
const qualiPos = L => L.findIndex(q => q.e.me) + 1;
function qualiLap(c, t) {
  const bad = c.inval, end = c.laps >= QN, left = QN - c.laps, P = qualiPos(qualiList()), slow = c.best != null && t > c.best * 1.06; if (end && !G.endT) G.endT = 2.4;
  msg(bad ? 'Runde ungültig' : slow && !end ? `Noch ${left} ${left === 1 ? 'Runde' : 'Runden'}` : t <= (c.best ?? t) ? `${fmt(t)}, vorläufig Platz ${P}` : `${fmt(t)}, nicht verbessert`, 2600, bad); if (end) return;
  setTimeout(() => { if (!G.on || !G.q || G.done) return; const hot = c.tt > TW[c.ty].o + 9; msg(left === 1 ? 'Letzte Runde' : hot ? `Reifen ${Math.round(c.tt)} °C: Runde zum Abkühlen fahren` : `Noch ${left} Runden`, 2400, hot && left > 1); }, 2800);
}
function qualiTower(max) {
  const L = qualiList(), me = qualiPos(L), from = clamp(me - 1 - (max >> 1), 0, Math.max(0, L.length - max)), b = L[0].t;
  return `<h2>P${me} &nbsp; Quali ${clamp(Math.floor(G.me.dist / T.L) + 1, 1, QN)}/${QN}</h2>` + L.slice(from, from + max).map((q, i) => `<div class="${q.e.me ? 'me' : ''}"><span>${from + i + 1}</span><i style="background:${q.e.sw}"></i><span>${esc(q.e.code)}</span><em style="grid-column:4/6">${q.t == null ? '–' : from + i ? '+' + (q.t - b).toFixed(2) : fmt(q.t)}</em></div>`).join('');
}
function qualiDone() {
  G.done = G.paused = true; snd.quiet(); const L = qualiList(true), P = qualiPos(L), b = L[0].t; G.gridQ = L.map(q => q.e); const w = G.w.wet; O.ty = w > .6 ? 'W' : w > .2 ? 'I' : 'SMH'.includes(O.ty) ? O.ty : 'M';
  const draw = () => over(`<h2>${P === 1 ? 'Pole-Position!' : `Startplatz ${P}`}</h2><p>${G.me.best == null ? 'Keine gültige Runde, daher Start von hinten.' : P === 1 ? `${fmt(b)}, ${(L[1].t - b).toFixed(3)} s vor ${esc(L[1].e.code)}.` : `${fmt(G.me.best)}, ${(G.me.best - b).toFixed(3)} s hinter der Pole.`} Mit welchem Reifen startest du?</p><div class="rt">${Object.keys(TY).map(t => `<button data-t="${t}" aria-pressed="${t === O.ty}">${ring(t)}<span>${TY[t].n}</span></button>`).join('')}</div><table class="num"><tr><th></th><th>Fahrer</th><th>Zeit</th><th>Abstand</th></tr>${L.map((q, i) => `<tr class="${q.e.me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(q.e.name)}<small class="tmn">${esc(q.e.team)}</small></td><td>${fmt(q.t)}</td><td>${q.t == null ? '–' : i ? '+' + (q.t - b).toFixed(3) : 'Pole'}</td></tr>`).join('')}</table>`,
    [['Zum Rennen', () => { store.set('opt', O); start(); }], ['Zum Menü', menu]], () => $('over').querySelectorAll('.rt button').forEach(e => e.onclick = () => { O.ty = e.dataset.t; draw(); })); draw();
}
