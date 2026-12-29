/* Bewegungsunschärfe. Für jeden Bildpunkt wird aus Fahrtempo, Drehung und Blickrichtung berechnet, wie weit er während der Belichtung wandert.
   Tiefe: Fahrbahn als Ebene, links und rechts eine gedachte Kulisse. Cockpit und Autos bleiben scharf (Maske). */
function makeBlur(rd) {
  const W = 256, H = 128, rt = () => new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }), rc = rt(), rm = rt(), geo = new THREE.PlaneGeometry(2, 2), fc = new THREE.Camera();
  const U = { tex: { value: null }, mask: { value: rm.texture }, tn: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, V: { value: new THREE.Vector3() }, Q: { value: new THREE.Vector3() }, up: { value: new THREE.Vector3() }, R: { value: new THREE.Vector3() }, hh: { value: 1 }, mx: { value: .04 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, blending: THREE.NoBlending, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, -.96, 1.); }',
    fragmentShader: `precision highp float; varying vec2 u; uniform sampler2D tex, mask; uniform vec2 tn, px; uniform vec3 V, Q, up, R; uniform float hh, mx;
    void main(){
      vec3 d = vec3((u * 2. - 1.) * tn, -1.); float n = dot(up, d), t = min(min(n < 0. ? hh / max(-n, .001) : 900., 15. / max(abs(dot(R, d)), .001)), 900.);
      vec3 m = -(V + cross(Q, d * t)); vec2 b = (m.xy + d.xy * m.z) / t / tn * .5; b *= 1. - smoothstep(.12, .4, n);
      float l = length(b * vec2(1., px.y / px.x)); b *= min(1., mx / max(l, 1e-5)); b *= 1. - texture2D(mask, u).r;
      if (length(b * px) < 1.3) discard;
      float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5; vec4 s = vec4(texture2D(tex, u).rgb, 1.); s.rgb *= s.rgb;
      for (int i = 0; i < 8; i++) { vec2 q = clamp(u + b * ((float(i) + .5 + j) / 8. - .5), 0., 1.); vec3 c = texture2D(tex, q).rgb; float w = 1. - texture2D(mask, q).r; s += vec4(c * c, 1.) * w; }
      gl_FragColor = vec4(sqrt(s.rgb / s.a), 1.);
    }` });
  const quad = new THREE.Mesh(geo, mat); quad.frustumCulled = false; const S = new THREE.Scene(); S.add(quad);
  const white = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide, depthTest: false, fog: false }), M = new THREE.Scene(), back = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { m: { value: rc.texture } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D m; void main(){ gl_FragColor = texture2D(m, u); }' }));
  back.frustumCulled = false; back.renderOrder = -1; M.add(back); const wh = [0, 1].map(() => { const w = new THREE.Mesh(new THREE.CylinderGeometry(.375, .375, .42, 20).rotateX(Math.PI / 2), white); w.matrixAutoUpdate = false; w.frustumCulled = false; M.add(w); return w; }); let inst = null, tex = null, n = 0; const sz = new THREE.Vector2(), v = new THREE.Vector3();
  function masks(cars, me, cam, ck) {
    const g = cars[0].o.userData.far?.geometry; if (g && (!inst || inst.geometry !== g)) { if (inst) { M.remove(inst); inst.dispose(); } inst = new THREE.InstancedMesh(g, white, 30); inst.frustumCulled = false; M.add(inst); }
    let k = 0; if (inst) { for (const c of cars) { if (!c.o.visible || ck && c === me || c.o.position.distanceTo(cam.position) > 160) continue; c.o.updateMatrixWorld(); inst.setMatrixAt(k++, c.o.matrixWorld); } inst.count = k; inst.instanceMatrix.needsUpdate = true; }
    { const f = me.o.userData.wheels.filter(w => w.front); me.o.updateMatrixWorld(); wh.forEach((w, i) => { w.visible = !!ck && !!f[i]; if (w.visible) w.matrix.copy(f[i].piv.matrixWorld); }); } // eigene Vorderräder
    back.visible = !!ck; if (ck && n++ % 4 === 0) { const f = ck.cam.layers.mask, bg = ck.scene.background, au = rd.shadowMap.autoUpdate; rd.shadowMap.autoUpdate = false; ck.scene.background = null; ck.scene.overrideMaterial = white; rd.setRenderTarget(rc); rd.clear(); rd.render(ck.scene, ck.cam); ck.scene.overrideMaterial = null; ck.scene.background = bg; ck.cam.layers.mask = f; rd.shadowMap.autoUpdate = au; }
    rd.setRenderTarget(rm); rd.clear(); rd.render(M, cam); rd.setRenderTarget(null);
  }
  return {
    // nach der Welt aufrufen; e = Belichtungszeit in Sekunden, ck = Cockpit oder null
    draw(me, cars, cam, ck, e, mx) {
      if (me.v < 6 || !e) return; const ac = rd.autoClear; rd.autoClear = false; masks(cars, me, cam, ck);
      rd.getDrawingBufferSize(sz); if (!tex || tex.image.width !== sz.x || tex.image.height !== sz.y) { tex?.dispose(); tex = new THREE.FramebufferTexture(sz.x, sz.y); tex.minFilter = tex.magFilter = THREE.LinearFilter; U.tex.value = tex; }
      rd.copyFramebufferToTexture(v.set(0, 0, 0), tex); const C = Math.cos(me.h), Z = Math.sin(me.h), I = cam.matrixWorldInverse, ty = Math.tan(cam.fov * Math.PI / 360), vy = me.vy || 0;
      U.tn.value.set(ty * cam.aspect, ty); U.px.value.copy(sz); U.mx.value = mx; U.hh.value = Math.max(.5, cam.position.y - me.o.position.y);
      U.up.value.set(0, 1, 0).transformDirection(I); U.R.value.set(-Z, 0, C).transformDirection(I); U.Q.value.copy(U.up.value).multiplyScalar(-(me.r || 0) * e);
      const x = C * me.v - Z * vy, z = Z * me.v + C * vy, l = Math.hypot(x, z); U.V.value.set(x, 0, z).transformDirection(I).multiplyScalar(l * e); rd.render(S, fc); rd.autoClear = ac;
    }, U, rm
  };
}
