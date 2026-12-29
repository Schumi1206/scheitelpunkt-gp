/* Gegner-Verstand: Kurven vorausdenken, angreifen, einmal verteidigen, Fehler machen, eigene Boxenstrategie */
function turns() { // Liste der Bremskurven: Beginn, Scheitel, Innenseite (+1 rechts)
  if (T.tn) return T.tn; const R = []; let a = null; for (let i = 0; i < T.N; i++) { const k = T.K[i], on = Math.abs(k) > .0085; if (on && a && Math.sign(k) === a.sd) { a.s1 = i * T.ds; if (Math.abs(k) > a.m) { a.m = Math.abs(k); a.ap = i * T.ds; } } else if (on) { a = { s0: i * T.ds, s1: i * T.ds, ap: i * T.ds, m: Math.abs(k), sd: Math.sign(k) }; R.push(a); } else a = null; }
  return T.tn = R.filter(q => q.s1 - q.s0 > 14 && T.val(T.prof.limit, q.ap) < 78);
}
function nextTurn(s) { const L = turns(); let b = null, d = 1e9; for (let i = 0; i < L.length; i++) { const q = mod(L[i].s0 - s, T.L); if (q < d) { d = q; b = L[i]; b.i = i; } } return b && { t: b, d, id: b.i }; }
// Lohnende Seite: innen, wenn dort Platz ist, sonst außen
function attackSide(c, near, free) { const n = nextTurn(c.s); if (!n || n.d > 300) return near.lat > 0 ? -1 : 1; return near.lat * n.t.sd < free - 3.1 ? n.t.sd : -n.t.sd; }
/* Verteidigen: auf der Geraden genau einmal nach innen ziehen und dort bleiben, vor der Kurve zurück zur Linie */
function defend(c, line, free) {
  const n = nextTurn(c.s); if (!n || n.d > 340 || n.d < 30 || G.t < 12) { if (!n || n.d > 340) c.def = null; return line; }
  if (c.def?.k === n.id) return c.def.on ? c.def.l : line;
  let b = null, d = -24; for (const o of G.cars) if (o !== c && running(o) && !o.pit) { const q = T.rel(o.s - c.s); if (q < -4.5 && q > d) { d = q; b = o; } }
  if (!b || b.v < c.v - 1.2 || n.d < 70) return line; const on = Math.random() < .35 + .2 * O.ai * .8 + .3 * c.agg && b.lat * n.t.sd < free - 1; c.def = { k: n.id, on, l: n.t.sd * (free - 1) }; return on ? c.def.l : line;
}
/* Fehler beim Anbremsen: verbremst (weiter Bogen), blockierendes Rad, selten ein Dreher. Druck, Nässe und schlechte Reifen erhöhen das Risiko */
/* Druck: Bleibt ein Verfolger dicht dran, steigt er binnen etwa einer halben Runde von 0 auf 1, freie Fahrt baut ihn ab.
   Nervöse Fahrer (hohes err) spüren ihn stärker. pressM merkt sich, ob der Spieler dahintersteckt */
function pressStep(c, dt) {
  let q = -1e3, b = null; for (const o of G.cars) if (o !== c && running(o) && !o.pit) { const d = T.rel(o.s - c.s); if (d < -3 && d > q) { q = d; b = o; } } const g = b ? -q / Math.max(15, c.v) : 9;
  c.press = clamp((c.press || 0) + dt * (g < .5 ? 1 / 24 : g < 1 ? 1 / 40 : -1 / 14), 0, 1); c.pressM = !!b?.me && g < 1.2;
}
function aiError(c, v) {
  if (!G.race || c.fin != null || noPass(c) || c.box) return; const n = nextTurn(c.s), w = lw(c); if (!n || n.d > 190) return; const id = c.laps * 100 + n.id; if (c.erK === id) return; c.erK = id; // je Kurve nur einmal würfeln, auch wenn im Pulk mehrfach gebremst wird
 
  const pr = c.press || 0, P = [.055, .036, .024, .015][O.ai] * (.5 + c.err) * (1 + pr * (1.6 + 2.2 * c.err)) * (1 + 1.3 * w) * (c.wear > .6 ? 1.5 : 1) * (tempGrip(c) < .975 ? 1.4 : 1); if (Math.random() > P) return;
  if (pr > .4) { c.press *= .35; if (c.pressM) rc('', `${c.code} macht einen Fehler`, 'Dein Druck wirkt, jetzt angreifen', 2200); }
  const r = Math.random(); if (r < .045) { c.spin = { d: -n.t.sd, w: 1 + Math.random() * 2, dead: Math.random() < .12 }; c.yaw ||= 0; c.e = null; } else if (r < .62) { c.e = { k: 'wide', t: 2.6, sd: -n.t.sd, d: n.d }; } else { c.e = { k: 'lock', t: .9 }; c.wear = Math.min(1, c.wear + .03); c.tt += 9; }
}
function spinStep(c, dt) {
  const S = c.spin, i = Math.round(c.s / T.ds) % T.N, l0 = c.lat0 ?? c.lat, lim = Math.min(T.hw + 4.5, (S.d > 0 ? T.bR : T.bL)[i] - 1.7); c.drs = false;
  if (!S.re) { c.v = Math.max(0, c.v - 15 * dt); c.yaw += S.d * Math.min(4.6, c.v * .13) * dt; c.lat += (S.d * lim - c.lat) * dt * .5 * Math.min(1, c.v / 14); c.ax = -14; c.br = 1; warnAt(c, 1);
    if (c.v < .3) { c.v = 0; S.w -= dt; if (S.dead) { c.spin = null; retire(c, 'Nach Dreher gestrandet'); if (c.out) { c.outL = c.lat; c.bad = Math.abs(c.lat) < T.hw + 2.5; } return; } if (S.w < 0 && (S.w < -9 || !G.cars.some(o => { const q = T.rel(o.s - c.s); return o !== c && !o.gone && o.v > 8 && q < 8 && q > -110; }))) S.re = 1; } }
  else { c.br = 0; c.ax = 4; c.v = Math.min(11, c.v + 5 * dt); c.yaw = wrapA(c.yaw) * Math.exp(-dt * 2.2); if (Math.abs(c.yaw) < .04) { c.yaw = 0; c.spin = null; } }
  const ds = c.v * dt * Math.max(.2, Math.cos(S.re ? c.yaw : 0)); c.s = mod(c.s + ds, T.L); advance(c, ds); place(c, l0, dt); c.h = wrapA(c.h + c.yaw); c.r = 0; c.ay = 0; c.lat0 = c.lat;
}
/* Strategie, einmal je Runde kurz vor der Boxeneinfahrt: geplanter Stopp, Undercut, Antwort auf den Verfolger, kein Doppelstopp */
function aiPlan(c) {
  if (c.box || c.pit || c.fin != null || c.out || c.dist <= 0 || c.mLap === curLap(c)) return; const r = T.rel(c.s) - T.rel(T.pit.way.s[0]); if (r < -330 || r > -120) return;
  const n = c.mLap = curLap(c), left = G.laps - n, dry = G.w.wet < .15; if (left < 1) return; const last = left === 1, need = needs2(c) && dry, on = G.cars.some(o => o !== c && o.tm === c.tm && (o.pit && !o.pit.done || o.box && T.rel(o.s - c.s) > 0 && T.rel(o.s - c.s) < 400)); let go = false;
  if (need) {
    go = n >= c.plan || c.wear > .62; const near = o => o !== c && running(o) && !o.pit;
    if (!go && c.stuck2 > lapSec() * .55 && n >= c.plan - 2 && c.wear > .15) go = true; // festgefahren hinter einem Auto: Undercut
    if (!go && n >= 2 && G.cars.some(o => o !== c && o.stops > 0 && o.lapS === n - 1 && c.dist - o.dist > 0 && c.dist - o.dist < T.L * .34 && T.rel(c.s - o.s) < 1500) && Math.random() < .5) go = true; // Verfolger war schon stehen: antworten
  } else if (dry && !'IW'.includes(c.ty) && O.laps >= 8 && left > 2 && c.wear > .55 + c.err * .13) go = true;
  if (go && on && !last && c.wear < .7) go = false; if (go) c.box = need ? dryAlt(c) : suggest(c); c.stuck2 = 0;
}
