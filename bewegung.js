/* Bewegungsunschärfe. Für jeden Bildpunkt wird aus Fahrtempo, Drehung und Blickrichtung berechnet, wie weit er während der Belichtung wandert.
   Tiefe: Fahrbahn als Ebene, links und rechts eine gedachte Kulisse. Cockpit und Autos bleiben scharf (Maske). */
function makeBlur(rd) {
  const W = 512, H = 256, rt = () => new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }), rc = rt(), rm = rt(), geo = new THREE.PlaneGeometry(2, 2), fc = new THREE.Camera();
  const U = { tex: { value: null }, hlf: { value: null }, tn: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, V: { value: new THREE.Vector3() }, Q: { value: new THREE.Vector3() }, up: { value: new THREE.Vector3() }, R: { value: new THREE.Vector3() }, hh: { value: 1 }, mx: { value: .04 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, blending: THREE.NoBlending, depthWrite: false, toneMapped: false, stencilWrite: true, stencilRef: 2, stencilFunc: THREE.NotEqualStencilFunc, // Autos sind im Bild markiert und werden punktgenau ausgelassen
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, -.96, 1.); }',
    fragmentShader: `precision highp float; varying vec2 u; uniform sampler2D tex, hlf; uniform vec2 tn, px; uniform vec3 V, Q, up, R; uniform float hh, mx;
    void main(){
      vec3 d = vec3((u * 2. - 1.) * tn, -1.); float n = dot(up, d), t = min(min(n < 0. ? hh / max(-n, .001) : 900., 15. / max(abs(dot(R, d)), .001)), 900.);
      vec3 m = -(V + cross(Q, d * t)); vec2 b = (m.xy + d.xy * m.z) / t / tn * .5; b *= 1. - smoothstep(.12, .4, n);
      float l = length(b * vec2(1., px.y / px.x)); b *= min(1., mx / max(l, 1e-5));
      b *= 1. - smoothstep(30., 75., t); // Blick nach vorne bleibt scharf
      float lp = length(b * px), l2 = max(0., lp - 2.5); if (l2 < 1.) discard; b *= l2 / lp; float hm = smoothstep(9., 20., l2); // kurze Strecken aus dem vollen Bild, lange aus dem halben
      float j = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) * .8; vec3 c0 = texture2D(tex, u).rgb; vec4 s = vec4(c0 * c0, 1.) * .12;
      /* half: Farbe mal Gewicht, Gewicht. Wo Cockpit oder Auto ist, ist das Gewicht null: dann zählt der gegenüberliegende Punkt, sonst weicht er nach außen und oben aus */
      for (int i = 0; i < 10; i++) { float k = (float(i) + .5 + j) / 10.; vec2 o = b * (k - .5); vec4 a = texture2D(hlf, clamp(u + o, 0., 1.)); if (hm < 1.) { vec3 f = texture2D(tex, clamp(u + o, 0., 1.)).rgb; a.rgb = mix(f * f * a.a, a.rgb, hm); } if (a.a < .5) { vec4 c = texture2D(hlf, clamp(u - o, 0., 1.)); if (c.a < .5) c = texture2D(hlf, clamp(u + vec2(sign(u.x - .5) * abs(b.x), abs(b.y)) * k, 0., 1.)); a += c * (1. - a.a); } s += a; }
      gl_FragColor = vec4(sqrt(s.rgb / s.a), 1.);
    }` });
  const half = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, type: THREE.HalfFloatType }); U.hlf.value = half.texture;
  const HS = new THREE.Scene(), hq = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { tex: U.tex, mask: { value: rm.texture }, p: { value: new THREE.Vector2() } }, blending: THREE.NoBlending, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `precision highp float; varying vec2 u; uniform sampler2D tex, mask; uniform vec2 p; void main(){ vec3 s = vec3(0.); for (int i = 0; i < 4; i++) { vec3 c = texture2D(tex, u + (vec2(mod(float(i), 2.), floor(float(i) * .5)) - .5) * p).rgb; s += c * c; } float w = 1. - smoothstep(.02, .3, texture2D(mask, u).r); gl_FragColor = vec4(s * .25 * w, w); }` })); hq.frustumCulled = false; HS.add(hq);
  const quad = new THREE.Mesh(geo, mat); quad.frustumCulled = false; const S = new THREE.Scene(); S.add(quad);
  const white = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide, depthTest: false, fog: false }), M = new THREE.Scene(), back = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { m: { value: rc.texture } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D m; void main(){ gl_FragColor = texture2D(m, u); }' }));
  back.frustumCulled = false; back.renderOrder = -1; M.add(back); const wh = [0, 1].map(() => { const w = new THREE.Mesh(new THREE.BufferGeometry(), white); w.matrixAutoUpdate = false; w.frustumCulled = false; M.add(w); return w; }); let inst = null, tex = null, n = 0; const sz = new THREE.Vector2(), v = new THREE.Vector3();
  function masks(cars, me, cam, ck) {
    const g = cars[0].o.userData.far?.geometry; if (g && (!inst || inst.geometry !== g)) { if (inst) { M.remove(inst); inst.dispose(); } inst = new THREE.InstancedMesh(g, white, 30); inst.frustumCulled = false; M.add(inst); }
    let k = 0; if (inst) { for (const c of cars) { if (!c.o.visible || ck && c === me || c.o.position.distanceTo(cam.position) > 160) continue; c.o.updateMatrixWorld(); inst.setMatrixAt(k++, c.o.matrixWorld); } inst.count = k; inst.instanceMatrix.needsUpdate = true; }
    { const f = me.o.userData.wheels.filter(w => w.front); me.o.updateMatrixWorld(); wh.forEach((w, i) => { w.visible = !!ck && !!f[i]; if (w.visible) { w.geometry = f[i].m.geometry; w.matrix.copy(f[i].m.matrixWorld); } }); } // eigene Vorderräder
    back.visible = !!ck; if (ck && n++ % 3 === 0) { const f = ck.cam.layers.mask, bg = ck.scene.background, au = rd.shadowMap.autoUpdate; rd.shadowMap.autoUpdate = false; ck.scene.background = null; const hid = []; ck.scene.traverse(m => { if (m.visible && m.material?.transparent) { m.visible = false; hid.push(m); } }); /* nur Undurchsichtiges zählt */ ck.scene.overrideMaterial = white; rd.setRenderTarget(rc); rd.clear(); rd.render(ck.scene, ck.cam); ck.scene.overrideMaterial = null; hid.forEach(m => m.visible = true); ck.scene.background = bg; ck.cam.layers.mask = f; rd.shadowMap.autoUpdate = au; }
    rd.setRenderTarget(rm); rd.clear(); rd.render(M, cam); rd.setRenderTarget(null);
  }
  /* Autos beim Zeichnen markieren (Schablone), auch die eigenen Räder */
  let sn = 0, last = null; const set = (m, r) => { for (const x of m.material ? [].concat(m.material) : []) if (!x.transparent && x.colorWrite && !x.stencilWrite) { x.stencilWrite = true; x.stencilRef = r; x.stencilZPass = THREE.ReplaceStencilOp; } };
  const mark = (cars, scene) => { if (cars === last && sn++ % 30) return; for (const c of cars) c.o.traverse(m => set(m, 2)); if (cars !== last) { last = cars; scene.traverse(m => set(m, 0)); } }; // alles andere löscht die Markierung wieder, etwa die Straße über den Spiegelbildern
  return { mat, mark,
    // nach der Welt aufrufen; e = Belichtungszeit in Sekunden, ck = Cockpit oder null
    draw(me, cars, cam, ck, e, mx) {
      if (me.v < 6 || !e) return; const ac = rd.autoClear; rd.autoClear = false; masks(cars, me, cam, ck);
      rd.getDrawingBufferSize(sz); if (!tex || tex.image.width !== sz.x || tex.image.height !== sz.y) { tex?.dispose(); tex = new THREE.FramebufferTexture(sz.x, sz.y); tex.minFilter = tex.magFilter = THREE.LinearFilter; U.tex.value = tex; }
      rd.copyFramebufferToTexture(v.set(0, 0, 0), tex); { const hw = sz.x >> 1, hh = sz.y >> 1; if (half.width !== hw || half.height !== hh) half.setSize(hw, hh); hq.material.uniforms.p.value.set(1 / sz.x, 1 / sz.y).multiplyScalar(1.5); rd.setRenderTarget(half); rd.render(HS, fc); rd.setRenderTarget(null); } const C = Math.cos(me.h), Z = Math.sin(me.h), I = cam.matrixWorldInverse, ty = Math.tan(cam.fov * Math.PI / 360), vy = me.vy || 0;
      U.tn.value.set(ty * cam.aspect, ty); U.px.value.copy(sz); U.mx.value = mx; U.hh.value = Math.max(.5, cam.position.y - me.o.position.y);
      U.up.value.set(0, 1, 0).transformDirection(I); U.R.value.set(-Z, 0, C).transformDirection(I); U.Q.value.copy(U.up.value).multiplyScalar(-(me.r || 0) * e * .3); // Drehung nur schwach, sonst verschwimmt in Kurven der Blick nach vorne
     
      const x = C * me.v - Z * vy, z = Z * me.v + C * vy, l = Math.hypot(x, z); U.V.value.set(x, 0, z).transformDirection(I).multiplyScalar(l * e); rd.render(S, fc); rd.autoClear = ac;
    }, U, rm
  };
}
