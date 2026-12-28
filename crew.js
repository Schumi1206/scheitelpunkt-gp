'use strict';
/* Boxencrew: 16 Personen je Stopp (3 je Rad, 2 Wagenheber, 2 Halter), bei Flügeltausch 2 mehr.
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
      foot: g().add(loft([[.185, -.065, 0, .05, .03], [.16, -.06, 0, .09, .05], [.06, -.04, 0, .1, .09], [-.05, -.025, 0, .1, .12], [-.09, -.03, 0, .08, .09]], 9, .8), '#17191c').done(),
      gun: g().add(new THREE.CylinderGeometry(.034, .034, .12, 10), '#7d848a', { p: [0, 0, .06], r: [Math.PI / 2, 0, 0] }).add(new THREE.CylinderGeometry(.062, .052, .24, 12), '#c9a227', { p: [0, 0, .22], r: [Math.PI / 2, 0, 0] }).box(.05, .19, .055, K, [0, -.11, .26], [.2, 0, 0]).box(.05, .05, .1, K, [0, .07, .26]).done(),
      jack: g().box(1.05, .045, .05, '#c9252d', [.55, 0, 0]).box(.2, .05, .34, '#7d848a', [.02, 0, 0]).box(.05, .05, .44, K, [1.08, 0, 0]).add(new THREE.CylinderGeometry(.075, .075, .05, 14), K, { p: [.26, -.05, .13], r: [Math.PI / 2, 0, 0] }).add(new THREE.CylinderGeometry(.075, .075, .05, 14), K, { p: [.26, -.05, -.13], r: [Math.PI / 2, 0, 0] }).done()
    }; };
  const M = new THREE.Matrix4(), X = V(), Y = V(), Z = V(), a = V(), b = V(), d = V(), kn = V(), A = V(), B = V(), F = V(), R = V(), T0 = V(), N0 = V(), one = V(1, 1, 1), qq = new THREE.Quaternion(), COL = new THREE.Color();
  // Glied von A nach B, fw zeigt zur Beugeseite
  const seg = (m, i, A, B, fw) => { Y.subVectors(A, B).normalize(); X.copy(fw).addScaledVector(Y, -fw.dot(Y)); if (X.lengthSq() < 1e-5) X.set(Y.y, -Y.x, 0); X.normalize(); Z.crossVectors(X, Y); M.makeBasis(X, Y, Z).setPosition(A); m.setMatrixAt(i, M); };
  // Gelenk zwischen A und B (zwei Glieder mit Länge p und q)
  const joint = (A, B, p, q, pole) => { d.subVectors(B, A); let l = d.length(); const mx = (p + q) * .998; if (l > mx) { B.copy(A).addScaledVector(d, mx / l); l = mx; } d.normalize(); const c = clamp((p * p + l * l - q * q) / (2 * p * l), -1, 1); kn.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); return kn.multiplyScalar(p * Math.sqrt(1 - c * c)).add(A).addScaledVector(d, p * c); };
  return (scene, shadows) => {
    const g = geos(), n = 18, root = new THREE.Group(), mat = rgMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .84, envMapIntensity: .8 }), 'PBR_CLOTH'), I = {}; root.visible = false; scene.add(root);
    for (const [k, c] of [['torso', n], ['head', n], ['thigh', 2 * n], ['shin', 2 * n], ['foot', 2 * n], ['arm', 2 * n], ['fore', 2 * n], ['gun', 4], ['jack', 2]]) { const m = I[k] = new THREE.InstancedMesh(g[k], mat, c); m.frustumCulled = false; m.castShadow = m.receiveShadow = shadows; root.add(m); }
    const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.1, .95).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob(), transparent: true, depthWrite: false, opacity: shadows ? .3 : .6, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -40 }), n); blobs.frustumCulled = false; blobs.renderOrder = 9; root.add(blobs);
    const tyM = rgMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86, envMapIntensity: .8 })), tw = [0, 1, 2, 3].map(i => [0, 1].map(() => { const m = new THREE.Mesh(wheelGeo(WHEELS[i][2], 'M'), tyM); m.castShadow = m.receiveShadow = shadows; root.add(m); return m; }));
    const ppl = Array.from({ length: n }, () => ({ x: 0, z: 0, yaw: 0, hip: .9, lean: 0, kneel: 0, h: [V(), V()], w: 0, ph: 0 })); let snap = true, car = null, done = 0, old = 'M', nw = 'M', ob = null, dx = 0;
    let dt = 0, gz = 1, k = 0; const tgt = [V(), V()];
    // Person k auf ein Ziel zubewegen und ihre Glieder setzen
    const put = (x, z, fx, fz, hip, lean, kneel, h0, h1, rate = 11, on = 1) => {
      const p = ppl[k], f = snap ? 1 : 1 - Math.exp(-dt * rate), yaw = Math.atan2(fz, fx), ox = p.x, oz = p.z; p.x += (x - p.x) * f; p.z += (z - p.z) * f; p.yaw = snap ? yaw : p.yaw + wrapA(yaw - p.yaw) * f; p.hip += (hip - p.hip) * f; p.lean += (lean - p.lean) * f; p.kneel += (kneel - p.kneel) * f;
      const mv = snap || !dt ? 0 : Math.hypot(p.x - ox, p.z - oz) / dt; p.w += (Math.min(1, mv / 2) - p.w) * Math.min(1, dt * 14); p.ph += dt * (5 + mv * 3.2); F.set(Math.cos(p.yaw), 0, Math.sin(p.yaw)); R.set(-F.z, 0, F.x);
      const s = on ? 1 : 0, cl = Math.cos(p.lean), sl = Math.sin(p.lean), br = on ? Math.sin(p.ph * .35 + k) * .004 : 0; T0.copy(F).multiplyScalar(sl).addScaledVector(UP, cl); A.set(p.x, p.hip + br, p.z);
      // Rumpf und Kopf (Blick bleibt fast waagrecht)
      X.copy(F).multiplyScalar(cl).addScaledVector(UP, -sl); M.makeBasis(X, T0, R).setPosition(A); if (!s) M.scale(one.set(0, 0, 0)); I.torso.setMatrixAt(k, M); one.set(1, 1, 1);
      N0.copy(A).addScaledVector(T0, .54); { const l = p.lean * .45 + (p.kneel ? .12 : 0), c = Math.cos(l), q = Math.sin(l); Y.copy(F).multiplyScalar(q).addScaledVector(UP, c); X.copy(F).multiplyScalar(c).addScaledVector(UP, -q); M.makeBasis(X, Y, R).setPosition(N0); if (!s) M.makeScale(0, 0, 0); I.head.setMatrixAt(k, M); }
      for (let e = 0; e < 2; e++) {
        const q = e ? 1 : -1, j = k * 2 + e, st = Math.sin(p.ph + e * Math.PI) * p.w;
        a.copy(A).addScaledVector(R, q * .095); b.set(p.x, .1 + Math.max(0, Math.cos(p.ph + e * Math.PI)) * .13 * p.w, p.z).addScaledVector(R, q * (.13 + p.kneel * .07)).addScaledVector(F, st * .3 + p.kneel * (e ? .24 : -.34) + sl * .1); if (p.kneel > .5 && !e) b.y += .03;
        Z.copy(F).addScaledVector(UP, .25).addScaledVector(R, q * .16 * (1 + p.kneel)); const pole = V().copy(Z), K0 = joint(a, b, .43, .42, pole).clone(); if (s) { seg(I.thigh, j, a, K0, F); seg(I.shin, j, K0, b, F); M.makeBasis(F, UP, R).setPosition(b); I.foot.setMatrixAt(j, M); } else { M.makeScale(0, 0, 0); I.thigh.setMatrixAt(j, M); I.shin.setMatrixAt(j, M); I.foot.setMatrixAt(j, M); }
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
      free() { car = null; root.visible = false; },
      take(c, tm) { car = c; snap = true; done = 0; old = c.ty; ob = c.burst; nw = c.box || c.ty; dx = 0; for (let i = 0; i < n; i++) { for (const q of ['torso', 'thigh', 'shin', 'arm', 'fore']) for (let e = 0; e < (q === 'torso' ? 1 : 2); e++) I[q].setColorAt(q === 'torso' ? i : i * 2 + e, COL.set(tm[1])); I.head.setColorAt(i, COL.set(tm[2])); } for (const q of ['torso', 'thigh', 'shin', 'arm', 'fore', 'head']) I[q].instanceColor.needsUpdate = true; for (const q of ['foot', 'gun', 'jack']) if (!I[q].instanceColor) { for (let i = 0; i < I[q].count; i++) I[q].setColorAt(i, COL.set('#fff')); } },
      // q: Standplatz {x,y,z,h}, side: Garagenseite
      update(q, side, dtt) {
        const c = car, P = c.pit, w = pitPhase(P), stop = !!w, gone = !P || P.done; dt = dtt; gz = side; k = 0; if (stop) { old = c.ty; ob = c.burst; nw = c.box || c.ty; done = 0; } else if (gone) done += dt; else { old = c.ty; ob = c.burst; nw = c.box || c.ty; done = 0; }
        if (stop) dx += (P.d - P.b - dx) * (1 - Math.exp(-dt * 14)); root.visible = true; root.position.set(q.x + Math.cos(q.h) * dx, q.y, q.z + Math.sin(q.h) * dx); root.rotation.y = -q.h;
        const t = w ? w.t : gone ? 99 : -1, f = w ? w.f : gone ? 9 : -1, work = stop && t >= 0, D = w ? w.D : 0, lift = pitLift(P), rep = !!(work && P.rep), end = work ? t > D - .12 : gone, id = (P?.b || 0) | 0;
        for (let i = 0; i < 4; i++) {
          const [wx, wz, ww] = WHEELS[i], sd = Math.sign(wz), z0 = Math.abs(wz) + ww / 2, s = i < 2 ? 1 : -1, jt = ((id * 7 + i * 13) % 5 - 2) * .012, u = f - jt, out = gone || u > .9 ? (sd === gz ? .32 : .1) : work ? 0 : sd === gz ? .22 : .08, hy = .39 + lift;
          // Räder
          const oz = .47 * smooth(.2, .3, u), ox = s * .64 * smooth(.29, .44, u), oy = mix(hy, .37, smooth(.34, .47, u)), nx = -s * .64 * (1 - smooth(.38, .51, u)), nz = .47 * (1 - smooth(.5, .61, u)), ny = mix(.37, hy, smooth(.38, .5, u)); const [om, nm] = tw[i], off = work && u > .2 || gone;
          om.geometry = wheelGeo(ww, old, c.o.userData.rim, sd, ob === i); nm.geometry = wheelGeo(ww, nw, c.o.userData.rim, sd); om.visible = off; om.position.set(wx + ox, oy, sd * (Math.abs(wz) + oz + (gone ? .06 : 0))); nm.visible = !gone; nm.position.set(wx + nx, ny, sd * (Math.abs(wz) + nz + (work ? 0 : out))); if (work || nm.visible) for (const o of c.o.userData.wheels) if (o === c.o.userData.wheels[i]) o.m.visible = !(work && u > .2);
          // Schrauber
          const e1 = smooth(-.01, .06, u) * (1 - smooth(.19, .25, u)), e2 = smooth(.6, .67, u) * (1 - smooth(.86, .92, u)), en = work ? Math.max(e1, e2) : 0, run = en > .97 && (u < .19 || u > .68) ? .006 : 0, gy = mix(.86, hy, en), gzz = z0 + mix(.5, .0, en) + (Math.random() - .5) * run + out * (1 - en), tilt = (1 - en) * .75;
          qq.setFromAxisAngle(X.set(1, 0, 0), sd > 0 ? tilt : -tilt); M.makeRotationFromQuaternion(qq); if (sd < 0) M.multiply(new THREE.Matrix4().makeRotationY(Math.PI)); M.setPosition(wx, gy, sd * gzz); I.gun.setMatrixAt(i, M);
          h0.set(.035, -.12, .27).applyMatrix4(M); h1.set(-.03, .06, .25).applyMatrix4(M); const up = gone && done > .1; if (sd > 0) put(wx, sd * (z0 + .8 + out), 0, -sd, up ? .8 : .47, up ? .12 : mix(.12, .36, en), up ? .1 : 1, h0, h1, 12); else put(wx, sd * (z0 + .8 + out), 0, -sd, up ? .8 : .47, up ? .12 : mix(.12, .36, en), up ? .1 : 1, h1, h0, 12);
          // Mann für das alte, Mann für das neue Rad
          for (const [m, o, has] of [[om, s, work && u > .14 && u < .62], [nm, -s, !gone && u < .8]]) {
            const px = m.position.x, py = m.position.y, pz = Math.abs(m.position.z), rel = (px - wx) * o; H.set(px + o * .2, py + .24, 0); const inn = sd * (pz - ww / 2 - .01), ou = sd * (pz + ww / 2 + .01), rt = -o * sd > 0; // rechte Hand außen oder innen
            h0.set(H.x, H.y, rt ? inn : ou); h1.set(H.x, H.y, rt ? ou : inn); const bx = wx + o * clamp((has || work ? rel : .64) + .66, .86, 1.24), rise = work ? 0 : gone ? 1 : .15; put(bx, sd * (z0 + .36 + out), -o, -sd * .3, mix(.55, .9, rise), mix(.62, .06, rise), mix(.45, 0, rise), has ? h0 : null, has ? h1 : null, 12);
          }
        }
        // Vorderer Heber steht seitlich versetzt, damit das Auto wegfahren kann
        const fr = work && !end, ln = lift / JACK, jx = fr ? 2.98 : 3.45, jz = fr ? 0 : gz * (gone || end ? 1.55 : .35), ex = fr ? 3.92 : 4.4, ey = mix(.98, .7, ln), ez = fr ? gz * .52 : gz * (gone || end ? 1.9 : .75); J.x += (jx - J.x) * (snap ? 1 : 1 - Math.exp(-dt * 16)); J.z += (jz - J.z) * (snap ? 1 : 1 - Math.exp(-dt * 16)); jack(0, J.x, .15 + lift * .8, J.z, J.x + ex - jx, ey, J.z + ez - jz);
        h0.set(J.x + ex - jx, ey, J.z + ez - jz - .18); h1.set(h0.x, ey, h0.z + .36); const go = gone && done < 2.5; put(J.x + ex - jx + .42, J.z + ez - jz + gz * .08, -1, 0, mix(.92, .84, ln), mix(.12, .42, ln), 0, h1, go ? H.set(J.x + ex - jx + .1, 1.95, J.z + ez - jz - gz * .1) : h0, 16);
        // Hinterer Heber kommt erst, wenn das Auto steht
        const bk = work && !end, rx = bk ? -2.42 : -2.75, rz = bk ? 0 : gz * 1.75, rf = snap ? 1 : 1 - Math.exp(-dt * 15); if (snap) J.y = 0; J.y += ((bk ? 1 : 0) - J.y) * rf; const Rx = mix(-2.75, -2.42, J.y), Rz = mix(gz * 1.75, 0, J.y); jack(1, Rx, .15 + lift * .8, Rz, Rx - .98, ey, Rz); h0.set(Rx - .98, ey, Rz - .18); h1.set(Rx - .98, ey, Rz + .18); put(Rx - 1.4, Rz, 1, 0, mix(.92, .84, ln), mix(.12, .42, ln), 0, h0, h1, 40);
        // Halter links und rechts
        for (const sd of [-1, 1]) { const on = work && !end; h0.set(.08 + sd * .16, .64 + lift, sd * .86); h1.set(.08 - sd * .16, .64 + lift, sd * .86); put(.08, sd * (on ? 1.32 : sd === gz ? 1.75 : 1.5), 0, -sd, on ? .84 : .9, on ? .5 : .05, 0, on ? h0 : null, on ? h1 : null, 11); }
        // Flügeltausch
        for (const sd of [-1, 1]) { const y = .22 + lift + Math.sin(performance.now() * .011 + sd) * .015; h0.set(3.05, y, sd * .98); h1.set(3.05 - sd * .0 + .2, y, sd * .94); put(3.42, sd * 1.5, -.45, -sd, .5, .5, 1, h0, h1, 12, rep ? 1 : 0); }
        for (const q in I) I[q].instanceMatrix.needsUpdate = true; blobs.instanceMatrix.needsUpdate = true; snap = false;
      }
    };
  };
})();
