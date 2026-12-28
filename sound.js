/* Ton: vollständig berechnet, keine Aufnahmen.
   Motor: hochdrehender V8-Sauger (2,4 l, bis 18.000/min) aus einzelnen Zündimpulsen mit Auspuffresonanz, als Klangschleifen bei mehreren Drehzahlen
   (mit und ohne Gas), zwischen denen überblendet wird. */
const ENG = { SR: 44100, R: [5500, 8500, 11500, 14500, 17500], loops: {} }, V8 = q => 10200 + 7800 * Math.max(0, q) ** .8; // Drehzahl aus der Lage im Gang
function engineLoop(rpm, load, sec = 1.3) {
  const SR = ENG.SR, cyc = Math.max(4, Math.round(sec * rpm / 120)), N = Math.round(cyc * 120 / rpm * SR), a = new Float32Array(N), b = new Float32Array(N), r = rng(rpm + load * 77 + 5), per = N / cyc;
  const cyl = [1, .9, 1.06, .94, 1.08, .92, 1.03, .96], off = [0, .008, -.006, .005, -.009, .007, -.004, .006]; // kein Zylinder klingt wie der andere
  for (let c = 0; c < cyc; c++) for (let k = 0; k < 8; k++) {
    const t0 = (c + (k + off[k]) / 8) * per + (r() - .5) * per * .006, amp = cyl[k] * (.9 + r() * .2) * (load ? 1 : .5), out = k % 2 ? b : a, len = Math.min(per * .9 | 0, SR * .005 | 0), i0 = Math.ceil(t0);
    for (let j = 0; j < len; j++) { const t = (i0 + j - t0) / SR, e = Math.exp(-t / (load ? .00034 : .0007)) - Math.exp(-t / (load ? .00004 : .00014)); out[(i0 + j + N) % N] += amp * (e - .3 * Math.exp(-(((t - .0012) / .00045) ** 2)) + e * (r() - .5) * (load ? .34 : .22)); }
  }
  // Zwei Auspuffbänke mit unterschiedlicher Laufzeit, danach Rohrresonanzen
  const x = new Float32Array(N), d1 = Math.round(.00012 * SR), d2 = Math.round(.0017 * SR); for (let i = 0; i < N; i++) x[i] = a[i] + .88 * b[(i - d1 + N) % N] - .3 * a[(i - d2 + N) % N];
  const y = new Float32Array(N); for (let i = 0; i < N; i++) y[i] = x[i] * .3;
  for (const [f, q, g] of load ? [[320, 1, .35], [640, 1.3, .8], [1150, 1.6, 1], [2100, 1.6, 1.7], [3500, 1.8, 1.7], [5400, 1.9, 1.1], [8000, 1.8, .5]] : [[260, 1.1, .8], [560, 1.5, .8], [1050, 1.8, .5], [2000, 2, .2]]) {
    const w = 2 * Math.PI * f / SR, al = Math.sin(w) / (2 * q), n = 1 + al, b0 = al / n, a1 = -2 * Math.cos(w) / n, a2 = (1 - al) / n; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let p = 0; p < 2; p++) for (let i = 0; i < N; i++) { const o = b0 * (x[i] - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = o; if (p) y[i] += o * g * 1.9; }
  }
  let m = 0, s = 0; for (const v of y) m += v; m /= N; for (let i = 0; i < N; i++) { y[i] -= m; s += y[i] * y[i]; } s = Math.sqrt(s / N); // gleiche Lautheit, weich begrenzt
  for (let i = 0; i < N; i++) y[i] = Math.tanh(y[i] / s * (load ? .85 : .55)) * (load ? .5 : .62); return y;
}
function engineLoops() { if (!ENG.loops.on) ENG.loops = { on: ENG.R.map(r => engineLoop(r, 1)), off: ENG.R.map(r => engineLoop(r, 0)) }; return ENG.loops; }

// Klanggraph für einen AudioContext. set() bekommt den Zustand des Autos.
function soundGraph(A, dest) {
  const gn = (v, to) => { const g = A.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, flt = (t, f, q, to) => { const b = A.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const buf = (d, sr) => { const b = A.createBuffer(1, d.length, sr); b.copyToChannel(d, 0); return b; }, play = (b, to, loop = true) => { const s = A.createBufferSource(); s.buffer = b; s.loop = loop; s.connect(to); s.start(); return s; };
  const master = gn(0), cp = A.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 5; cp.attack.value = .004; cp.release.value = .16; master.connect(cp); cp.connect(dest);
  // Kurzer Nachhall von Strecke und Mauern
  const ir = A.createBuffer(2, A.sampleRate * .42 | 0, A.sampleRate), R = rng(9); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (R() * 2 - 1) * Math.exp(-i / A.sampleRate / .085) * (i < A.sampleRate * .006 ? 0 : 1); }
  const rev = A.createConvolver(); rev.buffer = ir; const wet = gn(.16, master); rev.connect(wet);
  const body = flt('lowshelf', 180, .7, master); body.gain.value = 1.5; const tone = flt('lowpass', 7000, .5, body), eng = gn(1, tone), send = gn(1, rev); tone.connect(send);
  const L = engineLoops(), B = { on: L.on.map(d => buf(d, ENG.SR)), off: L.off.map(d => buf(d, ENG.SR)) }, V = [];
  for (const k of ['on', 'off']) B[k].forEach((b, i) => { const g = gn(0, eng); V.push({ k, i, g, s: play(b, g) }); });
  const nd = new Float32Array(A.sampleRate * 2); for (let i = 0; i < nd.length; i++) nd[i] = R() * 2 - 1; const noise = buf(nd, A.sampleRate), src = play(noise, gn(0));
  const nz = (t, f, q, to = master) => { const g = gn(0, to), b = flt(t, f, q, g); src.connect(b); return { g, b }; };
  const wind = nz('lowpass', 500, .3), sq1 = nz('bandpass', 980, 9), sq2 = nz('bandpass', 1490, 11), dirt = nz('lowpass', 420, .6), kerbA = gn(0, master), kerb = nz('lowpass', 260, 1, kerbA), hiss = nz('bandpass', 5200, 1.6), rn = nz('highpass', 1900, .4), rl = nz('bandpass', 700, .5);
  const lfo = A.createOscillator(), lg = gn(0, kerbA.gain); lfo.type = 'square'; lfo.connect(lg); lfo.start();
  const tg = gn(0, master), t1 = A.createOscillator(), t2 = A.createOscillator(); t1.type = t2.type = 'sine'; t1.connect(tg); const t2g = gn(.45, tg); t2.connect(t2g); t1.start(); t2.start();
  // Nächster Gegner, mit Richtung
  const op = A.createStereoPanner ? A.createStereoPanner() : gn(1); op.connect(master); op.connect(send); const og = gn(0, op), of = flt('lowpass', 3000, .5, og), os = play(B.on[3], of);
  const st = { rpm: 5200, gear: 1, cut: 0, th: 0, pop: 0, shift: -1 };
  const sv = (p, v, t, tc) => p.setTargetAtTime(v, t, tc);
  const pop = (t, a) => { const s = A.createBufferSource(), g = gn(0), b = flt('bandpass', 240 + R() * 420, .9, g); s.buffer = noise; s.connect(b); g.connect(master); g.connect(send); g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(.001, t + .05 + R() * .05); s.start(t, R() * 1.5, .12); };
  return {
    master, st, pop,
    set(d, dt, t = A.currentTime) {
      const G = d.gears, v = d.v; let g = st.gear;
      if (d.idle) g = 1; else if (t - st.shift > .11) { if (g < 8 && v > G[g] + .25) g++; else if (g > 1 && v < G[g - 1] - 1.6) g--; }
      if (Math.abs(v - (st.v ?? v)) > 12) { g = 1; for (let i = 1; i < 8; i++) if (v > G[i]) g = i + 1; } st.v = v;
      const up = g > st.gear, down = g < st.gear; if (g !== st.gear) { st.shift = t; st.gear = g; if (up) { st.cut = .035; if (d.th > .5 && v > 25) pop(t + .02, .5); } if (down) { st.blip = .13; pop(t + .03, .3); } }
      const hi = G[g] || 95, lo = g > 1 ? G[g - 1] * .74 : 0, q = clamp((v - lo) / (hi - lo), 0, 1.03);
      let aim = d.idle ? 5200 + d.th * 8300 + (d.th > .8 ? Math.sin(t * 38) * 500 : 0) : V8(q) + (d.slide > 1 ? 250 : 0); st.rpm += (aim - st.rpm) * Math.min(1, dt * (d.idle ? 9 : up || t - st.shift < .1 ? 38 : 26)); st.cut -= dt; st.blip = (st.blip || 0) - dt;
      const th = st.cut > 0 ? .08 : st.blip > 0 ? .75 : d.th; st.th += (th - st.th) * Math.min(1, dt * 30);
      const rpm = st.rpm * (1 + Math.sin(t * 13.7) * .0016 + Math.sin(t * 5.1) * .002), n = clamp((rpm - 5200) / 12800, 0, 1); let i = 0; while (i < 3 && rpm > ENG.R[i + 1]) i++; const f = clamp((rpm - ENG.R[i]) / (ENG.R[i + 1] - ENG.R[i]), 0, 1);
      for (const o of V) { const w = o.i === i ? Math.cos(f * Math.PI / 2) : o.i === i + 1 ? Math.sin(f * Math.PI / 2) : 0, l = o.k === 'on' ? Math.sqrt(st.th) : Math.sqrt(1 - st.th) * .62; sv(o.g.gain, w * l, t, .012); if (w) sv(o.s.playbackRate, rpm / ENG.R[o.i], t, .01); }
      sv(eng.gain, .62 + .3 * n * st.th, t, .03); sv(tone.frequency, (d.cockpit ? 4200 : 5600) + st.th * (d.cockpit ? 3600 : 5600) * (.5 + n * .5), t, .03); sv(wet.gain, d.cockpit ? .11 : .22, t, .2);
      sv(t1.frequency, 900 + v * 41, t, .06); sv(t2.frequency, 1750 + v * 24, t, .06); sv(tg.gain, (d.cockpit ? .004 : .0015) * (.25 + st.th * n) + (d.br > .2 && v > 15 ? .004 : 0), t, .12); sv(hiss.g.gain, st.th * n * .012, t, .1); sv(rn.g.gain, (d.rain || 0) * .085 + (d.wet || 0) * Math.min(1, v / 70) * .06, t, .3); sv(rl.g.gain, (d.rain || 0) * (d.cockpit ? .16 : .07), t, .3);
      const k = Math.min(1, v / 85); sv(wind.b.frequency, 260 + k * 1000, t, .1); sv(wind.g.gain, k * k * .34, t, .1);
      const s = d.pit ? 0 : clamp((d.slide - .9) * .3, 0, .8) * Math.min(1, v / 14); sv(sq1.g.gain, s * 1.1, t, .05); sv(sq2.g.gain, s * .6, t, .05); sv(sq1.b.frequency, 900 + v * 3 + Math.sin(t * 21) * 45, t, .03);
      const off = d.sf === 'grass' || d.sf === 'gravel', m = Math.min(1, v / 22); sv(dirt.g.gain, off ? m * (d.sf === 'gravel' ? 1.5 : .9) : 0, t, .04); sv(dirt.b.frequency, d.sf === 'gravel' ? 1500 : 380, t, .04); sv(kerb.g.gain, d.sf === 'kerb' ? 1.7 * m : 0, t, .02); sv(lfo.frequency, clamp(v * .9, 6, 70), t, .02); kerbA.gain.value = .5; lg.gain.value = .5;
      // Knallen im Schubbetrieb
      if (d.th < .12 && !d.idle && st.rpm > 12000 && !d.pit && (st.pop -= dt) < 0) { pop(t, .1 + R() * .26); st.pop = .04 + R() * .22; }
      const o = d.opp; if (o) { const a = 1 / (1 + (o.d / 9) ** 1.6); sv(og.gain, a * .5, t, .06); sv(of.frequency, 1100 + a * 5200, t, .06); sv(os.playbackRate, clamp(o.rpm / ENG.R[3] * (1 - o.dv / 340), .4, 1.5), t, .04); if (op.pan) sv(op.pan, clamp(o.side, -.85, .85), t, .06); } else sv(og.gain, 0, t, .1);
    }
  };
}

function makeSound(O, G, inp, GEAR, rpmOf, getCam) {
  let A, S, sil, eng, bp, altOn = false, altT = 0, last = 0;
  const wav = (d, SR) => { const n = d.length, b = new DataView(new ArrayBuffer(44 + n * 2)), s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, SR, true); b.setUint32(28, SR * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, clamp(d[i], -1, 1) * 32000, true); return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' })); };
  const el = (src, loop) => { const e = document.createElement('audio'); e.src = src; e.loop = loop; e.preload = 'auto'; e.playsInline = true; e.preservesPitch = e.webkitPreservesPitch = false; e.setAttribute('x-webkit-airplay', 'deny'); return e; };
  const tone = t => { const i = Math.min(2, t / .18 | 0), q = t - i * .18; return .7 * Math.sin(2 * Math.PI * [523, 659, 784][i] * t) * Math.min(1, q * 60) * Math.exp(-q * 7); };
  const alt = () => O.snd === 2 || api.dead;
  // Variante 2: Klangschleife über die normale Medienwiedergabe, ohne Web Audio
  const mkAlt = () => { if (eng) return; eng = el(wav(engineLoop(13500, 1, 4).map(v => v * 1.3), ENG.SR), true); bp = el(wav(Float32Array.from({ length: 12000 }, (_, i) => tone(i / 22050)), 22050), false); };
  const ok = p => p?.then?.(() => { api.fail = ''; }, e => { if (e.name !== 'AbortError') api.fail = e.name; });
  const init = () => { A = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); const an = api.an = A.createAnalyser(); an.connect(A.destination); S = soundGraph(A, an); };
  // Ton erst nach einem Tippen erlaubt. Ein lautloses <audio> schaltet das iPhone auf Medienwiedergabe (Stummschalter).
  const wake = () => {
    if (!O.snd) return; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { }
    if (!sil) sil = el(wav(new Float32Array(22050), 22050), true); if (sil.paused) ok(sil.play());
    if (api.dead && O.snd === 1 && A) back();
    if (alt()) { mkAlt(); if (G.on && !G.paused && eng.paused) { altOn = true; eng.volume = .5; ok(eng.play()); } return; }
    try { if (!A || A.state === 'closed') init(); if (A.state !== 'running') A.resume().catch(() => { }); } catch { A = null; api.dead = true; }
  };
  // War der volle Klang nur kurz unterbrochen (Anruf, App-Wechsel), beim nächsten Tippen dorthin zurück
  let backT = 0; const back = () => { const now = performance.now(); if (now - backT < 1000) return; backT = now; A.resume?.()?.catch?.(() => { }); const t0 = A.currentTime; setTimeout(() => { if (api.dead && A.state === 'running' && A.currentTime > t0) { api.dead = false; altOn = false; eng?.pause(); if (G.on && !G.paused) vol(.95, .1); api.info?.(); } }, 500); };
  for (const n of ['touchend', 'click', 'keydown']) document.addEventListener(n, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { sil?.pause(); eng?.pause(); } });
  // Läuft die Uhr des Tonsystems wirklich? Sonst automatisch Variante 2.
  const watch = (n = 0) => { const t0 = A?.currentTime; clearTimeout(api.w); api.w = setTimeout(() => { if (!O.snd || alt()) return; if (!A || A.state !== 'running' || A.currentTime <= t0) { if (n < 1 && A) { A.resume?.()?.catch?.(() => { }); return watch(n + 1); } api.dead = true; wake(); } api.info?.(); }, 1500); };
  const vol = (v, tc) => { if (A) S.master.gain.setTargetAtTime(v, A.currentTime, tc); };
  const api = {
    fail: '', dead: false, get ctx() { return A; },
    start() { if (!O.snd) { vol(0, .03); sil?.pause(); eng?.pause(); return; } wake(); if (alt()) { vol(0, .03); return; } if (A) { watch(); vol(.95, .2); } },
    quiet() { eng?.pause(); vol(0, .05); },
    // Zustand des Autos in Klangwerte übersetzen
    state(p) {
      let o = null, bd = 90; for (const c of G.cars) if (c !== p && !c.gone) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; o = c; } }
      const C = Math.cos(p.h), Z = Math.sin(p.h), opp = o && G.state === 'go' ? { d: bd, rpm: V8(rpmOf(o.v)), dv: ((o.v * Math.cos(o.h) - p.v * C) * (o.x - p.x) + (o.v * Math.sin(o.h) - p.v * Z) * (o.z - p.z)) / Math.max(1, bd), side: (-(o.x - p.x) * Z + (o.z - p.z) * C) / Math.max(4, bd) } : null;
      return { gears: GEAR, v: p.v, th: p.pit && p.pit.st !== 'man' ? (p.pit.st === 'stop' ? 0 : .35) : p.fin != null ? .4 : inp.thr * (inp.brk > .1 ? 0 : 1), br: p.br || 0, slide: p.slide || 0, sf: p.sf, pit: !!p.pit && p.pit.st !== 'man', idle: G.state === 'lights' || p.v < 3, cockpit: getCam() === 3, rain: G.w?.rain, wet: G.w?.wet, opp };
    },
    update(p) {
      const now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now; if (!O.snd) return;
      if (alt()) { if (!eng || now - altT < 50) return; altT = now; if (eng.paused && altOn) ok(eng.play()); const r = G.state === 'lights' ? 5200 + inp.thr * 7000 : V8(rpmOf(p.v)), k = clamp(r / 13500, .4, 1.4); try { if (Math.abs(eng.playbackRate - k) > .012) eng.playbackRate += (k - eng.playbackRate) * .6; eng.volume = p.pit ? .4 : .4 + inp.thr * .55; } catch { } return; }
      if (!A) return; S.master.gain.setTargetAtTime(.95, A.currentTime, .1); S.set(api.state(p), dt);
    },
    beep(h) { if (!A || !O.snd || alt()) return; const o = A.createOscillator(), g = A.createGain(), t = A.currentTime; o.frequency.value = h; g.gain.setValueAtTime(.2, t); g.gain.exponentialRampToValueAtTime(.001, t + .22); o.connect(g).connect(S.master); o.start(); o.stop(t + .25); },
    hit(v) { if (!A || !O.snd || alt()) return; const t = A.currentTime, a = Math.min(.9, .15 + v * .045), o = A.createOscillator(), g = A.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(32, t + .18); g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(.001, t + .24); o.connect(g).connect(S.master); o.start(); o.stop(t + .3); for (let i = 0; i < 4; i++) S.pop(t + i * .022, a * (1 - i * .2)); },
    test() { api.dead = false; wake(); if (alt()) { bp.currentTime = 0; ok(bp.play()); return; } if (!A) return; watch(); vol(.95, .01); [523, 659, 784].forEach((h, i) => setTimeout(() => api.beep(h), 60 + i * 150)); }
  };
  setTimeout(engineLoops, 600); // im Menü vorberechnen
  return api;
}
