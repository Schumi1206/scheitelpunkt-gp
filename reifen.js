/* Reifentemperatur: ein Wert je Auto. Jede Mischung hat ihr Fenster, darunter und darüber fehlt Haftung.
   Die Zahlen sind für das Spiel abgestimmt, keine Messwerte echter Reifen. */
const TW = { S: { o: 92, k: 1.06 }, M: { o: 98, k: 1 }, H: { o: 104, k: .95 }, I: { o: 72, k: .98 }, W: { o: 60, k: 1 } }, TSTART = { S: 74, M: 74, H: 74, I: 58, W: 50 };
function tempGrip(c) { if (c.tt == null) return 1; const d = c.tt - TW[c.ty].o; return d < 0 ? 1 - .06 * smooth(9, 40, -d) : 1 - .06 * smooth(9, 34, d); }
const tempWear = c => { const d = (c.tt ?? 90) - TW[c.ty].o; return 1 + 1.1 * smooth(10, 34, d) + .25 * smooth(16, 40, -d); };
function tempStep(c, dt, use, br, wl) {
  if (G.solo) { c.tt = TW[c.ty].o; return; } // Zeitfahren: immer im idealen Fenster
  c.tt ??= TSTART[c.ty]; const q = TW[c.ty], v = c.v, E = .78 * use ** 1.4 * Math.min(1, v / 42) + .42 * br * Math.min(1, v / 45) + .16 * v / 80 + (c.slide > 1 ? .2 : 0);
  c.eAvg = (c.eAvg ?? .4) + (E - (c.eAvg ?? .4)) * dt / 60; let e = q.o + 58 * (E / EM * q.k - 1); // bei mittlerer Belastung genau im Fenster
  e -= (/[IW]/.test(c.ty) ? 12 * (wl - .6) : 46 * Math.min(1, wl * 1.6)); if (G.w.cloud > .5) e -= 3;
  // Qualifying: Hitze staut sich über mehrere schnelle Runden im Reifenkern. Eine langsame Runde kühlt ihn wieder ab
  if (G.q && c.me) { c.core = (c.core ?? q.o - 6) + (c.tt - (c.core ?? q.o - 6)) * dt / 50; e += 1.25 * Math.max(0, c.core - q.o + 2); }
  c.tt += (clamp(e, 25, 150) - c.tt) * dt / 17;
}
const EM = .325; // mittlere Belastung einer normalen Runde
const tempCol = c => { const d = (c.tt ?? 90) - TW[c.ty].o; return d < -13 ? '#6fb7ff' : d > 13 ? '#ff5a3c' : '#54d17a'; }, tempTxt = c => `${Math.round(c.tt ?? 0)} °C`;
