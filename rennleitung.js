/* Rennleitung: Ausfälle, gelbe Flaggen und Safety-Car, angelehnt an das FIA-Reglement 2026 (Abschnitt B).
   G.fl = { y: [Gelbphasen], sc: Safety-Car oder null, last } enthält nur einfache Werte, damit die Rückblende es mitspeichern kann. */
const running = c => !c.gone && !c.out && c.fin == null, leaderCar = () => G.cars.filter(c => running(c)).sort((a, b) => b.dist - a.dist)[0];
function flagsReset() {
  G.fl = { y: [], sc: null, last: -999, fr: null, on: 0 }; if (!G.race) return;
  // Technische Ausfälle: selten, je länger das Rennen, desto eher
  let n = 0; const m = O.laps < 5 ? .15 : O.laps < 10 ? .4 : O.laps < 20 ? .7 : 1.1, r = Math.random(); if (r < m * .75) n++; if (r < m * .3) n++;
  const L = G.cars.filter(c => !c.me); while (n-- > 0 && L.length) { const c = L.splice(Math.random() * L.length | 0, 1)[0]; c.fail = (.5 + Math.random() * Math.max(.5, O.laps - 1.4)) * T.L; }
}
// 0 = frei, 1 = Gelb, 2 = Doppelgelb. Die Zone beginnt 260 m vor der Stelle
function yellowAt(s) { let r = 0; for (const y of G.fl.y) { const q = T.rel(y.s - s); if (q > -35 && q < 260) r = Math.max(r, y.d); } return r; }
// Überrundete, die gerade am Safety-Car und an den Führenden vorbeifahren dürfen
const ul = c => !!G.fl.sc?.u?.length && G.fl.sc.u.includes(G.cars.indexOf(c));
// Solange noch Überrundete vorbei müssen, hält sich die Schlange auf der Boxenseite, die Überrundeten fahren auf der anderen
const ulPass = () => { const S = G.fl.sc; return !!S?.u?.some(i => !S.up.includes(i)); };
const scOn = c => { const S = G.fl.sc; if (ul(c)) return false; if (S && (S.st === 'vsc' || S.st === 'red')) return true; return !!S && !(S.open && c.laps > S.l[G.cars.indexOf(c)]); }; // nach dem Einbiegen des Safety-Cars gilt das Verbot bis zur Ziellinie
const noPass = c => G.race && c.fin == null && (scOn(c) || yellowAt(c.s) > 0);
function warnAt(c, d) { const i = G.cars.indexOf(c), y = G.fl.y.find(y => y.i === i); if (y) { y.d = Math.max(y.d, d); y.e = 0; } else { G.fl.y.push({ i, s: c.s, d, e: 0 }); const cn = T.d.corners.reduce((a, b) => Math.abs(T.rel(b[0] * T.L - c.s)) < Math.abs(T.rel(a[0] * T.L - c.s)) ? b : a); if (!G.fl.sc) rc('ye', d > 1 ? 'Doppelt Gelb' : 'Gelbe Flagge', `${cn[1]}, Überholverbot`, 3000); } }
/* Ausfall: Das Auto rollt aus. Bleibt es an der Strecke stehen, kommt das Safety-Car, in der Auslaufzone reicht Gelb */
function retire(c, why) {
  if (c.out || c.pit || c.me) return; const i = Math.round(c.s / T.ds) % T.N, sd = -T.pit.side, B = (sd > 0 ? T.bR : T.bL)[i], bad = Math.random() < .6;
  c.out = why; c.outAt = G.t; c.outT = 0; c.box = null; c.spin = null; c.e = null; c.bad = bad; c.outL = sd * (bad ? T.hw - .7 : Math.min(T.hw + 4.2, B - 1.5)); rc('bw', `${c.code} fällt aus`, why, 3200);
}
const safe = c => !!c.out && !c.bad && c.outT > 18; // steht neben der Strecke und ist abgesichert: kein Gelb mehr
function outStep(c, dt) {
  const l0 = c.lat0 ?? c.lat; c.v = Math.max(0, c.v - (c.spin ? 14 : 6.5) * dt); c.ax = -6; c.br = 0; c.drs = false; c.lat += clamp((c.outL - c.lat) * 1.2, -3.2, 3.2) * dt * Math.min(1, c.v / 12);
  const ds = c.v * dt; c.s = mod(c.s + ds, T.L); advance(c, ds); if (c.v > .05) { place(c, l0, dt); if (c.yaw) c.h = wrapA(c.h + c.yaw); } c.lat0 = c.lat; c.ay = 0; if (c.v < 22) { if (!safe(c)) warnAt(c, 2); if (c.v < 3) { if (!c.outT) neutralise(c); c.outT += dt; } }
  // Bergung: unter dem Safety-Car zügig, sonst sobald gerade niemand vorbeikommt
  if (c.outT > 45 && Math.abs(T.rel(c.s - G.me.s)) > 160 || c.outT > (G.fl.sc ? 24 : 30) && !G.cars.some(o => o !== c && !o.gone && !o.out && Math.abs(T.rel(o.s - c.s)) < 90)) { c.gone = true; c.v = 0; }
}
/* Wie schwer ist der Vorfall? Auto auf der Strecke: Safety-Car. Auto daneben: meist virtuelles Safety-Car. Massenunfall oder blockierte Strecke: rote Flagge */
function neutralise(c) {
  const n = G.cars.filter(o => o.out && G.t - o.outAt < 25).length, r = Math.random(); if ((n >= 3 || c.out === 'Unfallschaden' && r < .35 || c.bad && r < .12) && redFlag()) return;
  if (c.bad && deploySC()) return; if (c.bad || Math.random() < .65) deployVSC();
}
const canPit = c => toGo(c) >= 1 && !c.pit && c.fin == null && !c.box;
// Unter Neutralisierung kostet ein Stopp weniger Zeit: viele Teams nützen das, der Spieler bekommt einen Hinweis
function cheapStops(q, min) {
  const p = G.me; if (canPit(p) && (needs2(p) || p.wear > .35)) setTimeout(() => { if (G.on && G.fl.sc && !G.me.box && !G.me.pit) rc('sc', 'Günstig für die Box', needs2(p) ? 'Pflichtstopp jetzt mit wenig Zeitverlust' : 'Reifenwechsel jetzt mit wenig Zeitverlust', 4500); }, 5200);
  for (const c of G.cars) if (!c.me && running(c) && canPit(c) && toGo(c) >= min && (needs2(c) && G.w.wet < .15 || c.wear > .34) && Math.random() < q) c.box = suggest(c);
}
function deployVSC() {
  const L = leaderCar(); if (!O.sc || G.fl.sc || !L || toGo(L) < 1) return false; G.fl.sc = { st: 'vsc', s: 0, lat: 0, v: 0, t: 0, open: false, l: [] }; G.give = null; G.fl.fr = null;
  rc('sc', 'Virtuelles Safety-Car', 'Überholverbot, Tempo wird automatisch begrenzt', 4500); snd.beep(520); cheapStops(.45, 2); return true;
}
/* Rote Flagge: Alle fahren langsam zur Box, dann Unterbrechung mit Reifenwahl und stehender Neustart in der aktuellen Reihenfolge */
function redFlag() {
  const L = leaderCar(); if (!O.sc || O.laps < 5 || !L || toGo(L) < 2 || G.fl.sc?.st === 'red' || G.me.fin != null) return false;
  G.fl.sc = { st: 'red', s: 0, lat: 0, v: 0, t: 0, open: false, l: [] }; G.give = null; G.fl.fr = null; rc('rd', 'Rote Flagge', 'Rennen unterbrochen, langsam zur Box', 6000); snd.beep(300); return true;
}
function redStop() {
  const p = G.me; G.red = { ty: suggest(p), n: curLap(leaderCar()) }; if (G.demo) return redGo(); G.paused = true; snd.quiet(); $('rc').hidden = true;
  const O2 = order().filter(running), left = G.laps - G.red.n, draw = () => over(`<h2>Rote Flagge</h2><p>Das Rennen ist unterbrochen. Schäden werden repariert, Reifen dürfen gewechselt werden. Danach stehender Neustart von Platz ${O2.indexOf(p) + 1}, noch ${left} ${left === 1 ? 'Runde' : 'Runden'}.${needs2(p) ? ' Dein Pflichtwechsel ist noch offen, eine andere Trockenmischung zählt auch hier.' : ''}</p><div class="rt">${Object.keys(TY).map(t => `<button data-t="${t}" aria-pressed="${t === G.red.ty}">${ring(t)}<span>${TY[t].n}${t === suggest(p) ? ' ●' : ''}</span></button>`).join('')}</div><p class="num">${O2.map((c, i) => `${i + 1}. ${esc(c.code)}`).join(' &nbsp; ')}</p>`, [['Zum Neustart', redGo], ['Zum Menü', menu]], () => $('over').querySelectorAll('.rt button').forEach(b => b.onclick = () => { G.red.ty = b.dataset.t; draw(); })); draw();
}
function redGo() {
  const R = order().filter(running), n = G.red.n, lead = R[0].laps; crews.forEach(c => c.free());
  G.cars.forEach(c => { if (c.out) { c.gone = true; c.v = 0; } });
  R.forEach((c, g) => {
    const down = Math.max(0, lead - c.laps - 1), t = c.me ? G.red.ty : suggest(c), neu = t !== c.ty || c.wear > .02; if (neu) { c.stn++; c.ty = t; c.used = (c.used || '') + t; c.wear = 0; }
    Object.assign(c, { dist: (n - down) * T.L - 13 - g * 8, laps: n - down - 1, lat: g % 2 ? 2.8 : -2.8, v: 0, vy: 0, r: 0, st: 0, ax: 0, ay: 0, pit: null, box: null, dmg: 0, fd: 0, rd: 0, burst: null, ww: 0, spin: null, yaw: 0, e: null, def: null, pv: 0, off: false, offD: null, inval: true, next: false, rst: true, passT: [], tt: TSTART[c.ty] + 6, stuck: 0, stuck2: 0, drs: false, br: 0 });
    c.s = mod(c.dist, T.L); c.lat0 = c.lat; const a = T.at(c.s, c.lat); c.x = a.x; c.z = a.z; c.h = a.h; setTyre(c.o, c.ty);
  });
  Object.assign(G.fl, { y: [], sc: null, fr: null, on: 0, last: G.t }); Object.assign(G, { red: null, state: 'lights', lt: 0, lit: 0, hold: .6 + Math.random() * 2, snaps: [], give: null, launch: 0, freeze: 0, jump: false, jumpW: false }); inp.steer = inp.thr = inp.brk = 0; camS = null; fxReset();
  $('lamps').hidden = false; for (const l of $('lamps').children) l.className = ''; boxUI.k = null; $('boxp').hidden = $('pitst').hidden = true; $('over').hidden = true; G.paused = false; grace = 3; if (!G.demo) { snd.start(); msg('Stehender Neustart', 2200); } for (const k in key) key[k] = 0; document.activeElement?.blur?.();
}
/* Strafen nach dem FIA-Strafenkatalog 2026: 5 oder 10 s (beim nächsten Stopp, sonst am Ende), DT = Durchfahrtsstrafe, SG = 10 s Stop-and-go */
function penalty(c, k, why) {
  if (c.fin != null) return; if (typeof k === 'number') c.pen += k; else { const o = c.dt; c.dt = o ? { k: 'SG', l: o.l, n: o.n } : { k, l: c.laps, n: 0 }; }
  if (c.me) { rc('pen', k === 'DT' ? 'Durchfahrtsstrafe' : k === 'SG' ? 'Stop-and-go, 10 Sekunden' : `${k} Sekunden Strafe`, why, 4500); snd.beep(300); if (c.dt) setTimeout(() => { if (G.on && G.me.dt && !G.me.pit) rc('pen', c.dt.k === 'DT' ? 'Durch die Box fahren, kein Halt' : 'Eigener Stopp, keine Arbeiten', toGo(c) < 3 ? `Sonst +${c.dt.k === 'DT' ? 20 : 30} s im Ziel` : 'Innerhalb von zwei Runden antreten', 4500); }, 4600); boxUI.k = null; } else rc('pen', `${c.code}: ${k} Sekunden Strafe`, why, 3000);
}
/* Kollision: a fährt b hinten auf, vn = Tempounterschied in m/s. Bestraft wird nur, wer klar allein schuld ist.
   Rennunfall ohne Strafe: selbst angeschoben, nur seitlich versetzt getroffen, der andere zieht herüber, bremst grundlos oder steht fast. */
function blame(a, b, vn, hurt) {
  if (!G.race || G.t < (a.blT || 0) || b.out || b.spin || b.burst != null || a.burst != null || vn < (a.me ? 14 : 11)) return; const first = G.t - (G.go || 0) < 25; if (first && vn < 20 || !a.me && first) return; a.blT = G.t + 6;
  const why = G.t - (a.push ?? -9) < 2.5 ? 'Du wurdest angeschoben' : Math.abs(b.lat - a.lat) > 1.15 ? 'Nur seitlich berührt' : Math.abs((b.latS ?? b.lat) - b.lat) > 1.3 && Math.abs(b.lat - a.lat) < Math.abs((b.latS ?? b.lat) - a.lat) ? 'Der andere ist herübergezogen' : b.v < T.val(T.prof.limit, b.s) * .55 && !noPass(a) ? 'Der andere war ungewöhnlich langsam' : a.me && (a.brT || 0) > .45 && vn < 22 ? 'Du hast schon voll gebremst' : '';
  if (why) { if (a.me) rc('', 'Rennunfall, keine Strafe', why, 3200); return; }
  if (a.me && !hurt && vn < 20 && !a.warnC) { a.warnC = 1; return rc('bw', 'Verwarnung', `Auffahrunfall mit ${b.code}, beim nächsten Mal 5 s`, 4000); }
  penalty(a, vn > 33 && a.me && !first ? 'SG' : vn < 20 && !hurt ? 5 : 10, `Kollision mit ${b.me ? 'dir' : b.code} verursacht`);
}
// Wer wurde zuletzt von hinten oder von der Seite getroffen? Und wo fuhr jeder vor einer Sekunde?
function contactWatch(dt) { const p = G.me; p.brT = inp.brk > .6 ? (p.brT || 0) + dt : 0; for (const c of G.cars) c.latS = c.latS == null ? c.lat : c.latS + (c.lat - c.latS) * Math.min(1, dt * 1.3); }
// Blaue Flagge: Wer überrundet wird, muss Platz machen
function blueFlag(dt) {
  const p = G.me; if (p.fin != null || p.pit || noPass(p) || ul(p)) { p.bl = 0; return; } const o = G.cars.find(o => { const q = T.rel(o.s - p.s); return o !== p && running(o) && !o.pit && q < -2 && q > -p.v * 1.1 - 4 && o.dist - p.dist > T.L * .5; });
  if (!o) { p.bl = Math.max(0, (p.bl || 0) - dt * .5); return; } p.bl = (p.bl || 0) + dt; if (p.bl > 1.2) rc('give', 'Blaue Flagge', `${o.code} überrundet dich, mach Platz`, 500); if (p.bl > 22) { p.bl = 0; penalty(p, 5, 'Blaue Flaggen missachtet'); }
}
// Durchfahrts- und Stop-and-go-Strafen: zwei Überfahrten der Linie sind erlaubt, danach Schwarz
function penaltyWatch() {
  const p = G.me, D = p.dt; if (!D || p.pit || p.fin != null) return; let n = p.laps - D.l; if (n <= D.n) return; if (noServe()) { D.l++; return; } /* unter dem Safety-Car steht die Frist still */ D.n = n; if (G.laps - p.laps < 1) return;
  if (n > 2 && !D.late) { p.dsq = 'Strafe nicht angetreten'; p.finL = p.laps; rc('bw', 'Schwarze Flagge', 'Strafe nicht angetreten, disqualifiziert', 6000); p.fin = G.t; G.endT = 3.5; } else rc('pen', D.k === 'DT' ? 'Durchfahrtsstrafe offen' : 'Stop-and-go offen', n === 2 ? 'Letzte Gelegenheit in dieser Runde' : 'Noch zwei Runden Zeit', 4500);
}
function deploySC() {
  const L = leaderCar(); if (!O.sc || G.fl.sc && G.fl.sc.st !== 'vsc' || !L || O.laps < 5 || toGo(L) < 2 || G.t - G.fl.last < 60) return false;
  G.fl.sc = { st: 'wait', s: T.pit.way.s[T.pit.way.n], lat: T.pit.side * 5.5, v: 0, t: 0, open: false, l: [] }; G.give = null; G.fl.fr = null;
  rc('sc', 'Safety-Car', 'Überholverbot, Tempo wird automatisch begrenzt', 5000); snd.beep(520); cheapStops(.72, 2); return true;
}
// Höchsttempo hinter dem Safety-Car: Mindestzeit beim Aufschließen, danach Abstand zum Vordermann
function scCap(c) {
  const S = G.fl.sc; if (S && ul(c)) return c.me ? 1e3 : T.val(T.prof.limit, c.s + c.v * .05) * .9; if (!S || !scOn(c) || c.pit || c.out || human(c) && (S.st === 'in' || S.open)) return 1e3; /* Sobald das Safety-Car abgemeldet ist, fährt der Spieler selbst */ const lim = T.val(T.prof.limit, c.s + c.v * .05), first = leaderCar() === c; let v = lim * (S.st === 'red' ? .42 : S.st === 'vsc' ? .66 : S.open && S.go ? .97 : S.st === 'in' || S.open ? (first ? .56 : .9) : first ? .6 : .82);
  if (S.st === 'lead' || S.st === 'in' && T.rel(S.s - c.s) < 40) { const q = T.rel(S.s - c.s); if (q > 0 && q < 400) v = Math.min(v, S.v + (q - 20) * .32); }
  let q = 300, o = null; for (const a of G.cars) if (a !== c && !a.gone && !a.out && !a.spin && !a.pit && !ul(a) && a.v > 5 && !(a.me && G.give?.l.includes(c))) { const x = T.rel(a.s - c.s); if (x > 0 && x < q) { q = x; o = a; } } if (o) v = Math.min(v, o.v + (q - (S.open ? 9.5 : S.st === 'vsc' ? 11 : 13)) * .35);
  return Math.max(v, 6);
}
const ahead400 = p => G.cars.map((o, i) => { const q = T.rel(o.s - p.s); return o !== p && running(o) && !o.pit && !o.spin && q > 0 && q < 400 ? i : -1; }).filter(i => i >= 0);
function stepFlags(dt) {
  const F = G.fl; if (!F || !G.race) return; contactWatch(dt); penaltyWatch(); blueFlag(dt);
  for (const c of G.cars) if (c.fail && c.dist > c.fail && !c.pit && c.fin == null && !c.out) { c.fail = null; retire(c, ['Motorschaden', 'Getriebeschaden', 'Hydraulikdefekt', 'Elektronikproblem'][Math.random() * 4 | 0]); }
  F.y = F.y.filter(y => { const c = G.cars[y.i]; y.s = c.s; y.a = (y.a || 0) + dt; if (c.gone || c.pit || safe(c) || !c.out && y.a > 25) return false; if ( !c.out && !c.spin && c.v > 14) y.e += dt; else y.e = 0; return y.e < 1.6; });
  const S = F.sc, p = G.me; if (S) {
    S.t += dt; const L = leaderCar(), w = T.pit.way;
    if (S.st === 'red') { if (S.t > 6.5) redStop(); return; }
    if (S.st === 'vsc') { if (!S.end && !F.y.some(y => y.d > 1) && S.t > 12) { S.end = S.t + 10 + Math.random() * 5; rc('sc', 'VSC endet', 'Gleich wieder freie Fahrt', 4000); } if (S.end && S.t > S.end) { F.sc = null; F.last = G.t; F.gr = G.t + 3; rc('gr', 'Grüne Flagge', 'Rennen frei', 2600); snd.beep(880); } }
    if (S.st === 'wait') { const d = L ? mod(S.s - L.s, T.L) : 0; if (d < 300 || d > T.L - 60) { S.st = 'lead'; S.tl = S.t; if (d > T.L - 60 || d < 110) S.s = mod(L.s + 110, T.L); S.v = Math.min(24, L.v); } }
    // Zurückrunden: zuerst am Safety-Car vorbei (S.up), dann freie Fahrt bis ans Ende der Schlange
    if (S.u?.length) S.u = S.open ? [] : S.u.filter(i => {
      const c = G.cars[i], q = T.rel(S.s - c.s); if (!running(c) || c.pit) return false;
      if (!S.up.includes(i)) { if (S.t - S.ut > 80) return false; if (q > -25) return true; S.up.push(i); if (c.me) rc('sc', 'Zurückgerundet', 'Fahr weiter und schließ hinten an', 4500); }
      return !G.cars.some((o, k) => k !== i && running(o) && !o.pit && !S.up.includes(k) && T.rel(o.s - c.s) > 0 && T.rel(o.s - c.s) < 100);
    });
    if (S.st === 'lead' || S.st === 'in') {
      const q = L ? mod(S.s - L.s, T.L) : 0, tv = Math.min(50, T.val(T.prof.limit, S.s + S.v * .4) * (S.st === 'in' ? .74 : .6)) * (S.st === 'lead' && q > 70 && q < 2500 ? .72 : 1); S.v += clamp(tv - S.v, -9 * dt, 6 * dt); S.s = mod(S.s + S.v * dt, T.L); S.lat += ((ulPass() ? T.pit.side * 3 : T.val(T.line, S.s) * .8) - S.lat) * dt * .5;
      const e = T.rel(w.s[0] - S.s); // Meter bis zur Boxeneinfahrt
      if (S.st === 'lead' && e > 500 && e < 2400) { const Q = G.cars.filter((c, i) => running(c) && !c.pit && !S.uo?.includes(i)).map(c => mod(S.s - c.s, T.L)).sort((a, b) => a - b), tight = Q.every((x, i) => !i || x - Q[i - 1] < 130), clear = !F.y.some(y => y.d > 1); if (clear && (tight || S.t - S.tl > 40) && !S.ud && L && toGo(L) >= 2) { // einmal je Phase: Überrundete dürfen sich zurückrunden
          S.ud = true; S.ut = S.t; S.u = G.cars.map((c, i) => running(c) && !c.pit && L.dist - c.dist > T.L * .5 ? i : -1).filter(i => i >= 0); S.uo = [...S.u]; S.up = [];
          if (S.u.length) { if (ul(p)) rc('gr', 'Du darfst dich zurückrunden', 'Fahr am Safety-Car vorbei und schließ hinten an', 6000); else rc('sc', 'Überrundete dürfen vorbei', 'Du bleibst hinter dem Safety-Car', 4500); } }
        if (S.u?.some(i => !S.up.includes(i))) { /* zuerst müssen die Überrundeten vorbei sein */ } else if (clear && (tight || S.t - S.tl > 60) || L && curLap(L) >= G.laps) { S.st = 'in'; F.fr = ahead400(p); S.gp = 60 + Math.random() * 260; rc('sc', 'Safety-Car kommt rein', 'Du fährst selbst. Überholen erst ab der Ziellinie', 5500); snd.beep(660); } }
      if (S.st === 'in') { S.lat += (T.pit.side * 3.5 * (e < 120 ? 1 : 0) + (e < 120 ? 0 : S.lat) - S.lat) * dt * 1.2; if (e < 4 && e > -40) { S.st = 'pit'; S.d = 4; S.open = true; S.l = G.cars.map(c => c.laps); } }
    } else if (S.st === 'pit') { S.v += clamp(Math.min(T.way(Math.min(S.d, w.len)).v, S.d > w.in - 40 ? T.pit.v : 40) - S.v, -14 * dt, 5 * dt); S.d = Math.min(w.len * .62, S.d + S.v * dt); }
    if (S.open && !S.go && (!L || L.laps > S.l[G.cars.indexOf(L)] || T.rel(-L.s) > 0 && T.rel(-L.s) < S.gp || L.me && L.v > T.val(T.prof.limit, L.s) * .8)) S.go = true; // Der Führende bestimmt, wann es losgeht
    if (S.st === 'lead' || S.st === 'in') { const q = T.rel(S.s - p.s); if (!S.uo?.includes(G.cars.indexOf(p)) && !p.pit && p.fin == null && S.pq > 0 && S.pq < 60 && q < -2.5 && !S.px) { S.px = true; penalty(p, 10, 'Safety-Car überholt'); } if (Math.abs(q) > 2.5) S.pq = q; }
    if (S.open && !scOn(p) && !S.g) { S.g = true; F.gr = G.t + 3; rc('gr', 'Grüne Flagge', 'Rennen frei', 2600); snd.beep(880); }
    if (S.open && G.cars.every(c => !running(c) || c.pit || !scOn(c))) { F.sc = null; F.last = G.t; }
  }
  // Überholt der Spieler unter Gelb, muss er den Platz zurückgeben
  const sc = scOn(p), y = p.fin == null && !p.pit ? sc && S?.st !== 'red' ? 3 : yellowAt(p.s) : 0; F.mx = y ? Math.max(F.on ? F.mx || 0 : 0, y) : 0; if (y && !F.on) F.fr = G.cars.map((o, i) => { const q = T.rel(o.s - p.s); return o !== p && running(o) && !o.pit && !o.spin && q > 0 && q < 90 ? i : -1; }).filter(i => i >= 0); F.on = y;
  if (F.fr) F.fr = F.fr.filter(i => { const o = G.cars[i]; return !o.pit && !o.spin && o.burst == null && running(o); }); // wer an die Box geht oder ausrollt, zählt nicht als überholt
  if (y && F.fr && !G.give) { const l = F.fr.map(i => G.cars[i]).filter(o => !o.pit && running(o) && !o.spin && o.burst == null && o.v > p.v * .55 && T.rel(o.s - p.s) < -3); if (l.length) { const m = l.length; G.give = { l, t: G.t + 14, why: y === 3 ? 'Überholen hinter dem Safety-Car' : F.mx > 1 ? 'Überholen unter Doppelgelb' : 'Überholen unter Gelb', k: y === 3 ? (m > 2 ? 'SG' : m > 1 ? 'DT' : 10) : F.mx > 1 ? 'SG' : 10 }; F.fr = null; } } if (!y) F.fr = null;
}
/* Safety-Car: eigener Entwurf eines Sportcoupés in Dunkelrot, mit langer Haube, Fließheck und Leuchtbalken */
let _sc; function scModel() {
  if (_sc) return _sc; const g = new Geo(), K = '#131416', c1 = '#560810', GL = '#0a0c0f', AL = '#8b9096', root = new THREE.Group(), cy = (a, b, l, n) => new THREE.CylinderGeometry(a, b, l, n);
  g.add(sloft([[2.34, .4, 0, 1.24, .22], [2.26, .45, 0, 1.62, .38], [2.0, .5, 0, 1.84, .5], [1.45, .55, 0, 1.96, .6], [.8, .57, 0, 1.92, .64], [.1, .57, 0, 1.88, .64], [-.7, .59, 0, 1.94, .68], [-1.4, .63, 0, 2.03, .74], [-1.95, .66, 0, 1.94, .64], [-2.24, .67, 0, 1.7, .44], [-2.3, .66, 0, 1.5, .3]], 4, 24, .5), c1);
  g.add(sloft([[.72, .84, 0, 1.36, .08], [.2, .98, 0, 1.42, .4], [-.3, 1.05, 0, 1.38, .52], [-.85, 1.03, 0, 1.3, .48], [-1.45, .95, 0, 1.2, .3], [-2.0, .88, 0, 1.06, .08]], 4, 20, .55), GL); // Kanzel
  g.add(sloft([[.0, 1.235, 0, 1.0, .03], [-.35, 1.3, 0, 1.08, .045], [-.8, 1.27, 0, 1.02, .04], [-1.15, 1.17, 0, .94, .03]], 4, 12, .5), c1); // Dach
  for (const s of [-1, 1]) {
    for (const x of [1.42, -1.42]) { const w = x < 0 ? .33 : .29; g.add(new THREE.TorusGeometry(.385, .05, 8, 22, Math.PI), c1, { p: [x, .37, s * .97] }).add(cy(.355, .355, w, 28), '#17181a', { p: [x, .355, s * .86], r: [Math.PI / 2, 0, 0] }).add(cy(.262, .262, .02, 24), '#0d0e0f', { p: [x, .355, s * (.865 + w / 2)], r: [Math.PI / 2, 0, 0] }).add(new THREE.TorusGeometry(.258, .014, 6, 28), AL, { p: [x, .355, s * (.875 + w / 2)] }); for (let k = 0; k < 7; k++) { const a = k / 7 * 2 * Math.PI; g.box(.235, .03, .022, AL, [x + Math.cos(a) * .135, .355 + Math.sin(a) * .135, s * (.875 + w / 2)], [0, 0, a]); } g.add(cy(.045, .045, .03, 10), K, { p: [x, .355, s * (.885 + w / 2)], r: [Math.PI / 2, 0, 0] }); }
    g.box(2.1, .08, .12, K, [0, .3, s * .88]).box(.44, .05, .16, '#eef3f6', [2.1, .63, s * .67], [0, s * .42, -.16]).box(.4, .02, .17, K, [2.12, .6, s * .67], [0, s * .42, -.16]).box(.05, .05, .6, '#d3121c', [-2.27, .77, s * .5], [0, s * -.16, 0]).box(.3, .12, .03, K, [.92, .56, s * .965], [0, 0, .1]).box(.2, .1, .13, c1, [.32, .98, s * .98]).box(.06, .03, .16, K, [.34, .94, s * .87]).box(1.0, .012, .01, K, [-.2, .8, s * .955]).box(.16, .025, .012, AL, [-.5, .73, s * .972]);
    g.box(.5, .015, .09, K, [1.35, .862, s * .42], [0, s * .06, -.05]).box(.05, .2, .035, K, [-1.95, 1.02, s * .52], [0, 0, .25]).add(cy(.05, .05, .1, 10), AL, { p: [-2.2, .4, s * .5], r: [0, 0, Math.PI / 2] }).add(cy(.05, .05, .1, 10), AL, { p: [-2.2, .4, s * .63], r: [0, 0, Math.PI / 2] });
  }
  g.box(.08, .16, 1.02, K, [2.31, .4, 0]).box(.08, .012, 1.0, AL, [2.318, .435, 0]).box(.08, .012, 1.0, AL, [2.318, .375, 0]).box(.36, .03, 1.42, K, [2.1, .235, 0]).box(.2, .16, 1.24, K, [-2.12, .36, 0]).box(.3, .035, 1.62, K, [-2.02, 1.13, 0], [0, 0, -.09]); // Kühleröffnung, Splitter, Diffusor, Flügel
  g.box(.2, .09, 1.02, K, [-.42, 1.375, 0]).box(.21, .05, .3, '#ff9a1f', [-.42, 1.385, .34]).box(.21, .05, .3, '#ff9a1f', [-.42, 1.385, -.34]); // Leuchtbalken
  const m = new THREE.Mesh(g.done(), rgMat(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .3, clearcoat: 1, clearcoatRoughness: .06 }), 'PBR_PAINT')); m.castShadow = true; root.add(m); root.userData.l = [-.36, .36].map(z => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: '#ff8a14', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.position.set(-.35, 1.5, z); s.scale.set(1.5, 1.5, 1); root.add(s); return s; });
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.6), new THREE.MeshBasicMaterial({ map: contact(), transparent: true, depthWrite: false, opacity: .8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 })); sh.rotation.x = -Math.PI / 2; sh.position.y = .012; root.add(sh); scene.add(root); return _sc = root;
}
function scView() {
  const S = G.on && G.fl?.sc, on = S && /lead|in|pit/.test(S.st) && !(S.st === 'pit' && S.d >= T.pit.way.len * .6); if (!on) { if (_sc) _sc.visible = false; return; } const m = scModel(), q = S.st === 'pit' ? T.way(S.d) : T.at(S.s, S.lat), sl = S.st === 'pit' ? q.sl || 0 : T.val(T.slope, S.s); m.visible = true; m.position.set(q.x, q.y + .03, q.z); m.rotation.order = 'YZX'; m.rotation.set(0, -q.h, Math.atan(sl)); const b = performance.now() * .006 % 2; m.userData.l.forEach((l, i) => l.visible = S.st === 'lead' && (b < 1) === (i === 0));
}
// Balken am oberen Bildrand und Zeile in der Rangliste
function flagUI() { const p = G.me, S = G.race && G.fl?.sc, y = G.race && p.fin == null && !p.pit ? yellowAt(p.s) : 0, k = S && (scOn(p) || ul(p)) ? S.st === 'red' ? 'rd' : 'sc' : G.race && G.fl.gr > G.t ? 'gr' : y ? 'ye' : ''; if (flagUI.k !== k) { flagUI.k = k; $('flag').className = k; } return k === 'rd' ? 'Rote Flagge' : k === 'gr' ? 'Grüne Flagge' : k === 'sc' ? S.st === 'vsc' ? S.end ? 'VSC endet' : 'Virtuelles SC' : S.st === 'in' || S.open ? 'Safety-Car kommt rein' : ul(p) ? 'Zurückrunden' : 'Safety-Car' : y ? y > 1 ? 'Doppelt Gelb' : 'Gelbe Flagge' : G.race && p.fin == null && !p.pit && G.fl.y.some(y => { const q = T.rel(y.s - p.s); return q > 0 && q < 900; }) ? 'Gelb voraus' : ''; }
