'use strict';
/* Boxencrew: 18 Personen je Stopp (3 je Rad, 2 Wagenheber, 2 Halter, Feuerlöscher, Einsatzleiter), bei Flügeltausch 2 mehr.
   Dazu Galgen mit Druckluftschläuchen und Startampel sowie der getauschte Frontflügel.
   Alles folgt der Standzeit des Autos, daher passt es auch nach einer Rückblende. Koordinaten im Autosystem: x vorne, z rechts. */
const JACK = .11, STOPX = 3.1;
// Ablauf eines Stopps: t = Sekunden seit Arbeitsbeginn (nach einer Zeitstrafe), D = Dauer der Arbeit
function pitPhase(P) { if (!P || P.st !== 'stop' || P.srv) return null; const D = P.full - (P.pen || 0), t = P.full - P.t - (P.pen || 0), W = D - (P.rep ? 3 : 0); return { t, D, f: t / W }; }
function pitLift(P) { const q = pitPhase(P); return !q || q.t < 0 ? 0 : JACK * smooth(.02, .24, q.t) * (1 - smooth(q.D - .3, q.D - .12, q.t)); }
const makeCrew = (() => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
  let G0; const geos = () => { if (G0) return G0; const g = () => new Geo(), w = '#ffffff', K = '#1d2024', v = [0, 0, Math.PI / 2];
    const limb = (l, a, b, c, ex) => { const q = g().add(loft([[0.04, 0, 0, a * .9, a * .9], [-.03, 0, 0, a, a], [-l * .5, 0, 0, (a + b) * .52, (a + b) * .52], [-l, 0, 0, b, b], [-l - .025, 0, 0, b * .7, b * .7]], 9, 1), c, { r: v }); ex?.(q); return q.done(); };
    return G0 = {
      torso: g().add(loft([[.52, 0, 0, .2, .15], [.46, 0, 0, .4, .22], [.34, .01, 0, .39, .25], [.14, 0, 0, .31, .21], [0, 0, 0, .34, .23], [-.1, 0, 0, .27, .19]], 14, .8), w, { r: v }).add(loft([[.085, 0, 0, .335, .232], [.03, 0, 0, .35, .242]], 14, .8), K, { r: v }).box(.02, .2, .1, K, [.115, .28, .12]).box(.02, .2, .1, K, [.115, .28, -.12]).done(),
      head: g().add(new THREE.SphereGeometry(.142, 16, 12), '#fefefe', { p: [0, .135, 0], s: [1.08, 1.05, .95] }).add(new THREE.SphereGeometry(.146, 14, 6, Math.PI * .62, Math.PI * .76, Math.PI * .37, Math.PI * .24), '#0b0d10', { p: [.006, .135, 0], s: [1.08, 1.05, .95] }).box(.1, .07, .15, K, [.1, .06, 0]).add(new THREE.CylinderGeometry(.06, .07, .1, 9), K, { p: [0, -.01, 0] }).done(),
      thigh: limb(.43, .17, .125, w), shin: limb(.42, .125, .085, w), arm: limb(.29, .115, .09, w), fore: limb(.25, .09, .068, w, q => q.add(new THREE.SphereGeometry(.052, 9, 7), '#26292d', { p: [0, -.285, 0], s: [1.1, 1.35, .8] })),
      // Zweitfarbe: Schulterstreifen, Seiten, Rückenschild, Helmstreifen
      trim: g().box(.05, .035, .3, w, [.0, .487, 0]).box(.012, .2, .035, w, [.127, .3, .055]).box(.012, .2, .035, w, [.127, .3, -.055]).box(.012, .14, .22, w, [-.124, .33, 0]).box(.16, .25, .012, w, [0, .2, .163], [.1, 0, 0]).box(.16, .25, .012, w, [0, .2, -.163], [-.1, 0, 0]).done(),
      htrim: g().add(new THREE.SphereGeometry(.147, 12, 5, 0, Math.PI * 2, 0, Math.PI * .16), w, { p: [0, .135, 0], s: [1.08, 1.06, .95] }).done(),
      ear: g().add(new THREE.CylinderGeometry(.052, .058, .035, 12), K, { p: [0, .12, .142], r: [Math.PI / 2, 0, 0] }).add(new THREE.CylinderGeometry(.052, .058, .035, 12), K, { p: [0, .12, -.142], r: [Math.PI / 2, 0, 0] }).box(.13, .012, .012, K, [.075, .06, .14], [0, .25, -.35]).box(.03, .022, .02, K, [.142, .035, .118]).done(),
      pad: g().add(loft([[.05, .05, 0, .07, .1], [0, .07, 0, .07, .12], [-.07, .055, 0, .06, .1]], 9, .7), K, { r: v }).done(),
      hose: g().add(new THREE.CylinderGeometry(.013, .013, 1, 6, 1, true), '#e0402c').done(),
      ext: g().add(new THREE.CylinderGeometry(.075, .075, .42, 14), '#c9252d').add(new THREE.SphereGeometry(.075, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#c9252d', { p: [0, .21, 0] }).box(.05, .07, .05, K, [0, .3, 0]).box(.15, .02, .03, K, [.05, .345, 0]).add(new THREE.CylinderGeometry(.076, .076, .1, 14), '#fefefe', { p: [0, .04, 0] }).add(new THREE.CylinderGeometry(.012, .02, .3, 6), K, { p: [.12, .2, 0], r: [0, 0, .5] }).done(),
      rig: g().box(.05, .06, 7.4, K, [1.78, 3.25, 0]).box(.05, .06, 7.4, K, [-1.62, 3.25, 0]).box(3.5, .07, .07, K, [.08, 3.25, 2.6]).box(3.6, .06, .06, K, [.08, 3.25, -1.25]).box(1.9, .05, .12, '#fefefe', [.08, 3.19, -1.25]).box(3.0, .07, .07, K, [3.3, 3.25, .55]).box(.06, .62, .06, K, [4.75, 2.95, .55]).box(.1, .6, .3, K, [4.75, 2.55, .55]).done(),
      foot: g().add(loft([[.185, -.065, 0, .05, .03], [.16, -.06, 0, .09, .05], [.06, -.04, 0, .1, .09], [-.05, -.025, 0, .1, .12], [-.09, -.03, 0, .08, .09]], 9, .8), '#17191c').done(),
      gun: g().add(new THREE.CylinderGeometry(.034, .034, .12, 10), '#7d848a', { p: [0, 0, .06], r: [Math.PI / 2, 0, 0] }).add(new THREE.CylinderGeometry(.062, .052, .24, 12), '#c9a227', { p: [0, 0, .22], r: [Math.PI / 2, 0, 0] }).box(.05, .19, .055, K, [0, -.11, .26], [.2, 0, 0]).box(.05, .05, .1, K, [0, .07, .26]).done(),
      jack: g().box(1.05, .045, .05, '#c9252d', [.55, 0, 0]).box(.2, .05, .34, '#7d848a', [.02, 0, 0]).box(.05, .05, .44, K, [1.08, 0, 0]).add(new THREE.CylinderGeometry(.075, .075, .05, 14), K, { p: [.26, -.05, .13], r: [Math.PI / 2, 0, 0] }).add(new THREE.CylinderGeometry(.075, .075, .05, 14), K, { p: [.26, -.05, -.13], r: [Math.PI / 2, 0, 0] }).done()
    }; };
  const M = new THREE.Matrix4(), X = V(), Y = V(), Z = V(), a = V(), b = V(), d = V(), kn = V(), A = V(), B = V(), F = V(), R = V(), T0 = V(), N0 = V(), one = V(1, 1, 1), qq = new THREE.Quaternion(), qm = new THREE.Matrix4(), COL = new THREE.Color();
  // Glied von A nach B, fw zeigt zur Beugeseite
  const lamp = c => new THREE.Mesh(new THREE.CircleGeometry(.095, 18), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })), seg = (m, i, A, B, fw) => { Y.subVectors(A, B).normalize(); X.copy(fw).addScaledVector(Y, -fw.dot(Y)); if (X.lengthSq() < 1e-5) X.set(Y.y, -Y.x, 0); X.normalize(); Z.crossVectors(X, Y); M.makeBasis(X, Y, Z).setPosition(A); m.setMatrixAt(i, M); };
  // Gelenk zwischen A und B (zwei Glieder mit Länge p und q)
  const joint = (A, B, p, q, pole) => { d.subVectors(B, A); let l = d.length(); const mx = (p + q) * .998; if (l > mx) { B.copy(A).addScaledVector(d, mx / l); l = mx; } d.normalize(); const c = clamp((p * p + l * l - q * q) / (2 * p * l), -1, 1); kn.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); return kn.multiplyScalar(p * Math.sqrt(1 - c * c)).add(A).addScaledVector(d, p * c); };
  return (scene, shadows) => {
    const g = geos(), n = 20, root = new THREE.Group(), mat = rgMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .84, envMapIntensity: .8 }), 'PBR_CLOTH'), I = {}; root.visible = false; scene.add(root);
    for (const [k, c] of [['torso', n], ['head', n], ['thigh', 2 * n], ['shin', 2 * n], ['foot', 2 * n], ['arm', 2 * n], ['fore', 2 * n], ['trim', n], ['htrim', n], ['ear', n], ['pad', 2 * n], ['gun', 4], ['jack', 2], ['hose', 20]]) { const m = I[k] = new THREE.InstancedMesh(g[k], mat, c); m.frustumCulled = false; m.castShadow = m.receiveShadow = shadows; root.add(m); }
    const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.1, .95).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob(), transparent: true, depthWrite: false, opacity: shadows ? .3 : .6, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -40 }), n); blobs.frustumCulled = false; blobs.renderOrder = 9; root.add(blobs);
    const tyO = tyreMat(), tyN = tyreMat(), tw = [0, 1, 2, 3].map(i => [0, 1].map(e => { const m = new THREE.Mesh(wheelGeo(WHEELS[i][2], 'M'), e ? tyN : tyO); m.castShadow = m.receiveShadow = shadows; root.add(m); return m; }));
    const solo = (q, m = mat) => { const o = new THREE.Mesh(q, m); o.castShadow = shadows; root.add(o); return o; }, rig = solo(g.rig), ext = solo(g.ext), lr = lamp('#ff2a1a'), lg = lamp('#22e060'); root.add(lr, lg);
    const wgM = rgMat(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .3, clearcoat: 1, clearcoatRoughness: .1 }), 'PBR_PAINT'), wo = solo(new THREE.BufferGeometry(), wgM), wn = solo(new THREE.BufferGeometry(), wgM); wo.visible = wn.visible = false;
    const ppl = Array.from({ length: n }, () => ({ x: 0, z: 0, yaw: 0, hip: .9, lean: 0, kneel: 0, h: [V(), V()], w: 0, ph: 0 })); let snap = true, car = null, done = 0, old = 'M', nw = 'M', ob = null, dx = 0;
    let dt = 0, gz = 1, k = 0, wOld = 0; const tgt = [V(), V()];
    // Person k auf ein Ziel zubewegen und ihre Glieder setzen
    const put = (x, z, fx, fz, hip, lean, kneel, h0, h1, rate = 11, on = 1) => {
      const p = ppl[k], f = snap ? 1 : 1 - Math.exp(-dt * rate), yaw = Math.atan2(fz, fx), ox = p.x, oz = p.z; p.x += (x - p.x) * f; p.z += (z - p.z) * f; p.yaw = snap ? yaw : p.yaw + wrapA(yaw - p.yaw) * f; p.hip += (hip - p.hip) * f; p.lean += (lean - p.lean) * f; p.kneel += (kneel - p.kneel) * f;
      const mv = snap || !dt ? 0 : Math.hypot(p.x - ox, p.z - oz) / dt; p.w += (Math.min(1, mv / 2) - p.w) * Math.min(1, dt * 14); p.ph += dt * (5 + mv * 3.2); F.set(Math.cos(p.yaw), 0, Math.sin(p.yaw)); R.set(-F.z, 0, F.x);
      const s = on ? 1 : 0, cl = Math.cos(p.lean), sl = Math.sin(p.lean), br = on ? Math.sin(p.ph * .35 + k) * .004 : 0; T0.copy(F).multiplyScalar(sl).addScaledVector(UP, cl); A.set(p.x, p.hip + br, p.z);
      // Rumpf und Kopf (Blick bleibt fast waagrecht)
      X.copy(F).multiplyScalar(cl).addScaledVector(UP, -sl); M.makeBasis(X, T0, R).setPosition(A); if (!s) M.scale(one.set(0, 0, 0)); I.torso.setMatrixAt(k, M); I.trim.setMatrixAt(k, M); one.set(1, 1, 1);
      N0.copy(A).addScaledVector(T0, .54); { const l = p.lean * .45 + (p.kneel ? .12 : 0), c = Math.cos(l), q = Math.sin(l); Y.copy(F).multiplyScalar(q).addScaledVector(UP, c); X.copy(F).multiplyScalar(c).addScaledVector(UP, -q); M.makeBasis(X, Y, R).setPosition(N0); if (!s) M.makeScale(0, 0, 0); for (const q of ['head', 'htrim', 'ear']) I[q].setMatrixAt(k, M); }
      for (let e = 0; e < 2; e++) {
        const q = e ? 1 : -1, j = k * 2 + e, st = Math.sin(p.ph + e * Math.PI) * p.w;
        a.copy(A).addScaledVector(R, q * .095); b.set(p.x, .1 + Math.max(0, Math.cos(p.ph + e * Math.PI)) * .13 * p.w, p.z).addScaledVector(R, q * (.13 + p.kneel * .07)).addScaledVector(F, st * .3 + p.kneel * (e ? .24 : -.34) + sl * .1); if (p.kneel > .5 && !e) b.y += .03;
        Z.copy(F).addScaledVector(UP, .25).addScaledVector(R, q * .16 * (1 + p.kneel)); const pole = V().copy(Z), K0 = joint(a, b, .43, .42, pole).clone(); if (s) { seg(I.thigh, j, a, K0, F); seg(I.shin, j, K0, b, F); I.pad.setMatrixAt(j, M); M.makeBasis(F, UP, R).setPosition(b); I.foot.setMatrixAt(j, M); } else { M.makeScale(0, 0, 0); I.pad.setMatrixAt(j, M); I.thigh.setMatrixAt(j, M); I.shin.setMatrixAt(j, M); I.foot.setMatrixAt(j, M); }
        // Arme: Ziel oder locker hängend
        a.copy(A).addScaledVector(T0, .44).addScaledVector(R, q * .205); const h = e ? h1 : h0; if (h) tgt[e].copy(h); else tgt[e].copy(a).addScaledVector(UP, -.5).addScaledVector(F, .1 - st * .2).addScaledVector(R, q * .07); const hf = snap ? 1 : 1 - Math.exp(-dt * (h ? 26 : 12)); p.h[e].lerp(tgt[e], hf); b.copy(p.h[e]);
        pole.copy(UP).multiplyScalar(-.8).addScaledVector(R, q * .6).addScaledVector(F, -.35); const E = joint(a, b, .29, .285, pole).clone(); if (s) { seg(I.arm, j, a, E, F); seg(I.fore, j, E, b, F); } else { M.makeScale(0, 0, 0); I.arm.setMatrixAt(j, M); I.fore.setMatrixAt(j, M); }
      }
      if (s) M.makeTranslation(p.x, .055, p.z); else M.makeScale(0, 0, 0); blobs.setMatrixAt(k, M); k++;
    };
    const H = V(), h0 = V(), h1 = V(), J = V();
    const jack = (i, hx, hy, hz, ex, ey, ez) => { X.set(ex - hx, ey - hy, ez - hz).normalize(); Z.crossVectors(X, UP).normalize(); Y.crossVectors(Z, X); M.makeBasis(X, Y, Z).setPosition(hx, hy, hz); I.jack.setMatrixAt(i, M); };
    return {
      root, get car() { return car; },
      free() { if (car) car.o.userData.fwOut = false; car = null; root.visible = false; },
      take(c, tm) { car = c; snap = true; done = 0; old = c.ty; ob = c.burst; nw = c.box || c.ty; dx = 0; for (let i = 0; i < n; i++) { for (const q of ['torso', 'thigh', 'shin', 'arm', 'fore']) for (let e = 0; e < (q === 'torso' ? 1 : 2); e++) I[q].setColorAt(q === 'torso' ? i : i * 2 + e, COL.set(tm[1])); I.head.setColorAt(i, COL.set(tm[2])); I.trim.setColorAt(i, COL.set(tm[2])); I.htrim.setColorAt(i, COL.set(tm[3] || tm[1])); for (let e = 0; e < 2; e++) I.pad.setColorAt(i * 2 + e, COL.set('#fff')); I.ear.setColorAt(i, COL.set('#fff')); } wo.geometry = wn.geometry = c.o.userData.fw.geometry; wo.visible = wn.visible = false; for (const q of ['torso', 'thigh', 'shin', 'arm', 'fore', 'head', 'trim', 'htrim', 'pad', 'ear']) I[q].instanceColor.needsUpdate = true; for (const q of ['foot', 'gun', 'jack', 'hose']) if (!I[q].instanceColor) { for (let i = 0; i < I[q].count; i++) I[q].setColorAt(i, COL.set('#fff')); } },
      // q: Standplatz {x,y,z,h}, side: Garagenseite
      update(q, side, dtt) {
        const c = car, P = c.pit, w = pitPhase(P), stop = !!w, gone = !P || !!P.done; dt = dtt; gz = side; k = 0; if (stop) { old = c.ty; ob = c.burst; nw = c.box || c.ty; done = 0; } else if (gone) done += dt; else { old = c.ty; ob = c.burst; nw = c.box || c.ty; done = 0; }
        if (stop) dx += (P.d - P.b - dx) * (1 - Math.exp(-dt * 14)); root.visible = true; root.position.set(q.x + Math.cos(q.h) * dx, q.y, q.z + Math.sin(q.h) * dx); root.rotation.y = -q.h;
        const t = w ? w.t : gone ? 99 : -1, f = w ? w.f : gone ? 9 : -1, work = stop && t >= 0, D = w ? w.D : 0, lift = pitLift(P), plan = !!(P && !P.done && (stop ? P.rep : wingPlan(c))), rep = !!(work && P.rep), wu = rep ? t / D : -1, end = work ? t > D - .12 : gone, id = (P?.b || 0) | 0;
        if (!gone && !(work && f > .55)) wOld = c.wear; tyreLook(tyO, wOld, old, 0, 0); tyreLook(tyN, 0, nw, 0, 0); // alte Räder abgenutzt, neue glänzend
        for (let i = 0; i < 4; i++) {
          const [wx, wz, ww] = WHEELS[i], sd = Math.sign(wz), z0 = Math.abs(wz) + ww / 2, s = i < 2 ? 1 : -1, jt = ((id * 7 + i * 13) % 5 - 2) * .012, u = f - jt, out = gone || u > .9 ? (sd === gz ? .32 : .1) : work ? 0 : sd === gz ? .22 : .08, hy = .39 + lift;
          // Räder
          const oz = .47 * smooth(.2, .3, u), ox = s * .64 * smooth(.29, .44, u), oy = mix(hy, .37, smooth(.34, .47, u)), nx = -s * .64 * (1 - smooth(.38, .51, u)), nz = .47 * (1 - smooth(.5, .61, u)), ny = mix(.37, hy, smooth(.38, .5, u)); const [om, nm] = tw[i], off = work && u > .2 || gone;
          om.geometry = wheelGeo(ww, old, c.o.userData.rim, sd, ob === i); nm.geometry = wheelGeo(ww, nw, c.o.userData.rim, sd); om.visible = off; om.position.set(wx + ox, oy, sd * (Math.abs(wz) + oz + (gone ? .06 : 0))); nm.visible = !gone; const wt = gone ? 0 : (work ? 1 - smooth(.02, .3, u) : 1) * .8; /* neue Räder warten außerhalb der Fahrspur und kommen erst, wenn das Auto steht */ nm.position.set(wx + nx, ny + wt * .3, sd * (Math.abs(wz) + nz + wt)); if (work || nm.visible) for (const o of c.o.userData.wheels) if (o === c.o.userData.wheels[i]) o.m.visible = !(work && u > .2);
          // Schrauber
          const e1 = smooth(-.01, .06, u) * (1 - smooth(.19, .25, u)), e2 = smooth(.6, .67, u) * (1 - smooth(.86, .92, u)), en = work ? Math.max(e1, e2) : 0, run = en > .97 && (u < .19 || u > .68) ? .006 : 0, gy = mix(.86, hy, en), gzz = z0 + mix(.5, .0, en) + (Math.random() - .5) * run + out * (1 - en), tilt = (1 - en) * .75;
          qq.setFromAxisAngle(X.set(1, 0, 0), sd > 0 ? tilt : -tilt); M.makeRotationFromQuaternion(qq); if (sd < 0) M.multiply(new THREE.Matrix4().makeRotationY(Math.PI)); M.setPosition(wx, gy, sd * gzz); I.gun.setMatrixAt(i, M); { b.set(0, -.2, .28).applyMatrix4(M); a.set(wx, 3.2, sd * (sd === gz ? 2.6 : 1.25)); let px = a.x, py = a.y, pz = a.z; for (let e = 1; e <= 5; e++) { const u = e / 5, w1 = (1 - u) ** 2, w2 = 2 * u * (1 - u), w3 = u * u, cx = a.x + .25, cy = .55, cz = b.z + sd * .5, x = w1 * a.x + w2 * cx + w3 * b.x, y = w1 * a.y + w2 * cy + w3 * b.y, z = w1 * a.z + w2 * cz + w3 * b.z; Y.set(x - px, y - py, z - pz); const l = Y.length(); Y.multiplyScalar(1 / l); X.set(1, 0, 0).addScaledVector(Y, -Y.x).normalize(); Z.crossVectors(X, Y); qm.makeBasis(X, Y, Z); qm.scale(H.set(1, l, 1)); qm.setPosition((x + px) / 2, (y + py) / 2, (z + pz) / 2); I.hose.setMatrixAt(i * 5 + e - 1, qm); px = x; py = y; pz = z; } }
          h0.set(.035, -.12, .27).applyMatrix4(M); h1.set(-.03, .06, .25).applyMatrix4(M); const up = gone && done > .1; if (sd > 0) put(wx, sd * (z0 + .8 + out), 0, -sd, up ? .8 : .47, up ? .12 : mix(.12, .36, en), up ? .1 : 1, h0, h1, 12); else put(wx, sd * (z0 + .8 + out), 0, -sd, up ? .8 : .47, up ? .12 : mix(.12, .36, en), up ? .1 : 1, h1, h0, 12);
          // Mann für das alte, Mann für das neue Rad
          for (const [m, o, has] of [[om, s, work && u > .14 && u < .62], [nm, -s, !gone && u < .8]]) {
            const px = m.position.x, py = m.position.y, pz = Math.abs(m.position.z), rel = (px - wx) * o; H.set(px + o * .2, py + .24, 0); const inn = sd * (pz - ww / 2 - .01), ou = sd * (pz + ww / 2 + .01), rt = -o * sd > 0; // rechte Hand außen oder innen
            h0.set(H.x, H.y, rt ? inn : ou); h1.set(H.x, H.y, rt ? ou : inn); const bx = wx + o * clamp((has || work ? rel : .64) + .66, .86, 1.24), rise = work ? 0 : gone ? 1 : .15; put(bx, sd * (z0 + .36 + out), -o, -sd * .3, mix(.55, .9, rise), mix(.62, .06, rise), mix(.45, 0, rise), has ? h0 : null, has ? h1 : null, 12);
          }
        }
        // Vorderer Heber steht seitlich versetzt, damit das Auto wegfahren kann
        const fr = work && !end, ln = lift / JACK, sj = plan || P?.done && P.rep, jx = sj ? 2.4 : fr ? 2.98 : 3.45, jz = sj ? gz * (fr ? .3 : 1.5) : fr ? 0 : gz * (gone || end ? 1.55 : .35), ex = sj ? 2.42 : fr ? 3.92 : 4.4, ey = mix(.98, .7, ln), ez = sj ? gz * (fr ? 1.36 : 2.5) : fr ? gz * .52 : gz * (gone || end ? 1.9 : .75); J.x += (jx - J.x) * (snap ? 1 : 1 - Math.exp(-dt * 16)); J.z += (jz - J.z) * (snap ? 1 : 1 - Math.exp(-dt * 16)); jack(0, J.x, .15 + lift * .8, J.z, J.x + ex - jx, ey, J.z + ez - jz);
        const go = gone && done < 2.5; if (sj) { const X0 = J.x + ex - jx, Z0 = J.z + ez - jz; h0.set(X0 - gz * -.18, ey, Z0); h1.set(X0 + gz * -.18, ey, Z0); put(X0, Z0 + gz * .42, 0, -gz, mix(.92, .84, ln), mix(.12, .42, ln), 0, h0, go ? H.set(X0, 1.95, Z0 + gz * .3) : h1, 16); } else { h0.set(J.x + ex - jx, ey, J.z + ez - jz - .18); h1.set(h0.x, ey, h0.z + .36); put(J.x + ex - jx + .42, J.z + ez - jz + gz * .08, -1, 0, mix(.92, .84, ln), mix(.12, .42, ln), 0, h1, go ? H.set(J.x + ex - jx + .1, 1.95, J.z + ez - jz - gz * .1) : h0, 16); }
        // Hinterer Heber kommt erst, wenn das Auto steht
        const bk = work && !end, rx = bk ? -2.42 : -2.75, rz = bk ? 0 : gz * 1.75, rf = snap ? 1 : 1 - Math.exp(-dt * 15); if (snap) J.y = 0; J.y += ((bk ? 1 : 0) - J.y) * rf; const Rx = mix(-2.75, -2.42, J.y), Rz = mix(gz * 1.75, 0, J.y); jack(1, Rx, .15 + lift * .8, Rz, Rx - .98, ey, Rz); h0.set(Rx - .98, ey, Rz - .18); h1.set(Rx - .98, ey, Rz + .18); put(Rx - 1.4, Rz, 1, 0, mix(.92, .84, ln), mix(.12, .42, ln), 0, h0, h1, 40);
        // Halter links und rechts
        for (const sd of [-1, 1]) { const on = work && !end; h0.set(.08 + sd * .16, .64 + lift, sd * .86); h1.set(.08 - sd * .16, .64 + lift, sd * .86); put(.08, sd * (on ? 1.32 : sd === gz ? 1.75 : 1.5), 0, -sd, on ? .84 : .9, on ? .5 : .05, 0, on ? h0 : null, on ? h1 : null, 11); }
        // Flügeltausch: alten Flügel nach vorne abziehen und zur Seite tragen, neuen ansetzen, festschrauben
        { const oq = smooth(.06, .2, wu), os = smooth(.18, .38, wu), nq = 1 - smooth(.36, .56, wu), ns = 1 - smooth(.5, .66, wu); c.o.userData.fwOut = rep && wu > .06 && wu < .72;
          wo.visible = rep && wu > .06 && wu < .75; wo.position.set(oq * .5 + os * .7, lift + .12 * os, -gz * os * 2.7); wo.rotation.y = -gz * os * .5;
          wn.visible = plan && (!work || wu < .72); wn.position.set(work ? ns * .75 : 1.1, work ? lift + .1 * nq : .35, gz * (work ? nq * 2.3 : 2.6)); wn.rotation.y = gz * (work ? nq : 1) * .35;
          for (const e of [-1, 1]) { const m = work && wu < .4 && (wu > .06 || e * gz < 0) && wu < .36 ? wo : wn, on = plan, hold = on && (!work || wu < .72); if (m === wo) wo.updateMatrix(); else wn.updateMatrix(); a.set(3.28, .3, e * .72).applyMatrix4(m.matrix); const y = a.y + (hold ? 0 : .02 * Math.sin(performance.now() * .03 + e)); h0.set(a.x - .05, y, a.z - .1); h1.set(a.x + .05, y, a.z + .1); const dn = work ? .52 : .78; put(a.x + .55, a.z + e * .2, -1, -e * .25, dn, work ? .62 : .3, work ? .55 : 0, on ? h1 : null, on ? h0 : null, 13, on ? 1 : 0); } }
        // Feuerlöscher hinten an der Garagenseite, Einsatzleiter vorne: Arm hoch, sobald die Ampel grün ist
        { const zz = gz * 2.75, xx = -3.1; ext.position.set(xx + .28, .78, zz - gz * .3); h0.set(xx + .3, 1.1, zz - gz * .3); h1.set(xx + .36, .86, zz - gz * .34); put(xx, zz, .5, -gz, .92, .06, 0, h0, h1, 10); const free = gone || end; put(3.6, gz * 2.9, -.6, -gz, .93, .04, 0, null, free && done < 3 ? H.set(3.5, 2.02, gz * 2.75) : h1.set(3.42, 1.24, gz * 2.66), 12); }
        rig.scale.z = gz; const gr = (gone || end) && !(stop && !end); lr.position.set(4.69, 2.68, gz * .55); lg.position.set(4.69, 2.42, gz * .55); lr.rotation.y = lg.rotation.y = -Math.PI / 2; lr.material.color.set(gr ? '#3a0d0a' : '#ff2a1a'); lg.material.color.set(gr ? '#22e060' : '#0b3318');
        for (const q in I) I[q].instanceMatrix.needsUpdate = true; blobs.instanceMatrix.needsUpdate = true; snap = false;
      }
    };
  };
})();
