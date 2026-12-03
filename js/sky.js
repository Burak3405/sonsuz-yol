/* Sonsuz Yol — gökyüzü, dağ halkaları, şehir silueti */
(function () {
  'use strict';
  const SY = window.SY;
  const U = SY.util;

  const VERT = /* glsl */ `
    varying vec3 vDir;
    void main(){
      vDir = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;

  const FRAG = /* glsl */ `
    uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon;
    uniform vec3 uSunDir; uniform vec3 uSunA; uniform vec3 uSunB; uniform vec3 uGlow;
    uniform float uSunSize; uniform float uGlowStr; uniform float uStripes;
    uniform float uStars; uniform float uAurora; uniform vec3 uAurA; uniform vec3 uAurB;
    uniform float uClouds; uniform vec3 uCloud; uniform float uTime; uniform float uPulse;
    varying vec3 vDir;

    float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
    float h31(vec3 p){ p = fract(p*0.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
    float vnoise(vec2 p){
      vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
      return mix(mix(h21(i), h21(i+vec2(1.0,0.0)), f.x), mix(h21(i+vec2(0.0,1.0)), h21(i+vec2(1.0,1.0)), f.x), f.y);
    }
    float fbm(vec2 p){ float v = 0.0; float a = 0.5; for(int i=0;i<5;i++){ v += a*vnoise(p); p = p*2.02 + vec2(1.7,9.2); a *= 0.5; } return v; }

    void main(){
      vec3 d = normalize(vDir);
      float h = d.y;
      vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
      col = mix(col, uTop, smoothstep(0.14, 0.9, h));
      if(h < 0.0) col = uHorizon;

      vec3 sd = normalize(uSunDir);
      float cosA = dot(d, sd);
      float ang = acos(clamp(cosA, -1.0, 1.0));

      // yıldızlar
      if(uStars > 0.0 && h > 0.0){
        vec3 p = d * 240.0; vec3 c = floor(p); float r = h31(c);
        if(r > 0.975){
          vec3 f = fract(p) - 0.5;
          float sz = 0.07 + 0.13 * h31(c + 7.0);
          float s = smoothstep(sz, 0.0, length(f));
          float tw = 0.55 + 0.45 * sin(uTime * (1.0 + r * 3.0) + r * 80.0);
          vec3 sc = mix(vec3(0.75,0.82,1.0), vec3(1.0,0.88,0.8), h31(c + 3.0));
          col += sc * s * tw * uStars * smoothstep(0.0, 0.3, h) * 1.4;
        }
      }

      // kutup ışıkları
      if(uAurora > 0.0 && h > 0.0){
        float phi = atan(d.x, -d.z);
        float t = uTime * 0.035;
        float acc = 0.0;
        for(int i=0;i<3;i++){
          float fi = float(i);
          float n = fbm(vec2(phi*1.3 + fi*5.3 + t, t*0.6 + fi*1.7));
          float e0 = 0.16 + fi*0.09 + (n-0.5)*0.2 + sin(phi*2.2 + t*2.5 + fi*2.1)*0.05;
          float dh = h - e0;
          float prof = dh > 0.0 ? exp(-dh / (0.12 + fi*0.05)) : exp(-dh*dh / 0.0006);
          float rays = 0.35 + 0.65 * fbm(vec2(phi*34.0 + n*5.0 + fi*9.0, t*1.6 + fi*3.0));
          float mask = smoothstep(0.32, 0.62, n + 0.12);
          acc += prof * rays * mask * (1.0 - fi*0.3);
        }
        vec3 ac = mix(uAurA, uAurB, smoothstep(0.2, 0.6, h));
        col += ac * acc * uAurora * 0.55 * smoothstep(0.0, 0.08, h);
      }

      // güneş parıltısı
      float g = exp(-ang*3.0)*0.55 + exp(-ang*11.0)*0.65;
      col += uGlow * uGlowStr * g * (1.0 + uPulse*0.35);
      vec2 hd = normalize(d.xz + 1e-5); vec2 hs = normalize(sd.xz + 1e-5);
      col += uGlow * uGlowStr * 0.22 * exp(-abs(h)*9.0) * pow(max(0.0, dot(hd, hs)), 4.0);

      // güneş / ay diski
      if(uSunSize > 0.0){
        float disk = smoothstep(uSunSize, uSunSize*0.975, ang);
        vec3 right = normalize(cross(sd, vec3(0.0,1.0,0.0)));
        vec3 up = cross(right, sd);
        float ly = dot(d, up) / sin(uSunSize);
        if(uStripes > 0.5 && ly < 0.38){
          float k = clamp((0.38 - ly) / 1.38, 0.0, 1.0);
          float f = fract(ly*7.0 + uTime*0.07);
          disk *= step(k*0.72, f);
        }
        vec3 sc = mix(uSunB, uSunA, smoothstep(-1.0, 1.0, ly));
        col = mix(col, sc * (1.0 + uPulse*0.15), disk);
      }

      // bulutlar
      if(uClouds > 0.0 && h > 0.0){
        vec2 uv = d.xz / (h + 0.08) * 0.85 + vec2(uTime*0.006, 0.0);
        float n = fbm(uv*0.75);
        float c = smoothstep(0.62 - uClouds*0.35, 0.95, n) * smoothstep(0.0, 0.14, h);
        vec3 cc = uCloud + uGlow * uGlowStr * 0.55 * exp(-ang*2.5);
        col = mix(col, cc, c*0.85);
      }

      gl_FragColor = vec4(col, 1.0);
    }`;

  function col(v) {
    return new THREE.Color(v || '#000000');
  }

  SY.sky = {
    createMaterial() {
      return new THREE.ShaderMaterial({
        uniforms: {
          uTop: { value: col() }, uMid: { value: col() }, uHorizon: { value: col() },
          uSunDir: { value: new THREE.Vector3(0, 0.1, -1) },
          uSunA: { value: col() }, uSunB: { value: col() }, uGlow: { value: col() },
          uSunSize: { value: 0.1 }, uGlowStr: { value: 1 }, uStripes: { value: 0 },
          uStars: { value: 0 }, uAurora: { value: 0 },
          uAurA: { value: col() }, uAurB: { value: col() },
          uClouds: { value: 0 }, uCloud: { value: col() },
          uTime: { value: 0 }, uPulse: { value: 0 },
        },
        vertexShader: VERT,
        fragmentShader: FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
      });
    },

    apply(mat, s) {
      const u = mat.uniforms;
      u.uTop.value.set(s.top);
      u.uMid.value.set(s.mid);
      u.uHorizon.value.set(s.horizon);
      u.uSunDir.value.set(s.sunDir[0], s.sunDir[1], s.sunDir[2]).normalize();
      u.uSunA.value.set(s.sunA || '#ffffff');
      u.uSunB.value.set(s.sunB || '#ffffff');
      u.uGlow.value.set(s.glow || '#000000');
      u.uSunSize.value = s.sunSize || 0;
      u.uGlowStr.value = s.glowStr != null ? s.glowStr : 1;
      u.uStripes.value = s.stripes || 0;
      u.uStars.value = s.stars || 0;
      u.uAurora.value = s.aurora || 0;
      u.uAurA.value.set(s.aurA || '#3dffb0');
      u.uAurB.value.set(s.aurB || '#8a5cff');
      u.uClouds.value = s.clouds || 0;
      u.uCloud.value.set(s.cloud || '#ffffff');
    },

    /* Ufukta dağ / tepe halkası (gökyüzü grubuna eklenir, sonsuz uzakta durur) */
    mountainRing(o) {
      const seg = o.segments || 360;
      const R = o.radius || 650;
      const base = o.base != null ? o.base : -60;
      const r = U.seeded(o.seed || 1);
      const ph = [];
      for (let k = 0; k < 14; k++) ph.push(r() * Math.PI * 2);
      const freq = o.freq || 3;

      const heightAt = (a) => {
        let n = 0, norm = 0;
        const oct = o.style === 'hills' ? 5 : 12;
        for (let k = 1; k <= oct; k++) {
          const amp = 1 / Math.pow(k, o.style === 'jagged' ? 0.85 : 1.25);
          n += amp * Math.sin(a * k * freq + ph[k - 1]);
          norm += amp;
        }
        n = (n / norm) * 0.5 + 0.5;
        if (o.style === 'jagged') n = Math.pow(n, 1.5) + 0.06 * Math.abs(Math.sin(a * 61 + ph[0]));
        if (o.style === 'mesa') n = U.smoothstep(0.52, 0.57, n) * 0.85 + n * 0.12;
        let hgt = o.minH + n * (o.maxH - o.minH);
        if (o.mask) {
          const side = Math.sin(a) * o.mask;
          hgt = base + (hgt - base) * U.smoothstep(-0.15, 0.3, side);
        }
        return hgt;
      };

      const pos = [], cols = [], idx = [];
      const cTop = new THREE.Color(o.color);
      const cBase = new THREE.Color(o.baseColor || o.color);
      const cSnow = o.snow ? new THREE.Color(o.snow) : null;
      const tops = [];
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const x = Math.sin(a) * R, z = -Math.cos(a) * R;
        const h = heightAt(a);
        const mid = base + (h - base) * 0.55;
        tops.push(x, h, z);
        pos.push(x, h, z, x, mid, z, x, base, z);
        let ct = cTop;
        if (cSnow) {
          const sn = U.smoothstep(o.snowLine || (o.minH + (o.maxH - o.minH) * 0.55), o.maxH, h);
          ct = cTop.clone().lerp(cSnow, sn);
        }
        cols.push(ct.r, ct.g, ct.b, cTop.r, cTop.g, cTop.b, cBase.r, cBase.g, cBase.b);
        if (i < seg) {
          const b = i * 3;
          idx.push(b, b + 1, b + 3, b + 1, b + 4, b + 3, b + 1, b + 2, b + 4, b + 2, b + 5, b + 4);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      geo.setIndex(idx);
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = -90 + (o.order || 0);
      mesh.frustumCulled = false;
      const group = new THREE.Group();
      group.add(mesh);
      if (o.edge) {
        const lg = new THREE.BufferGeometry();
        const lifted = tops.map((v, i) => (i % 3 === 1 ? v + 0.4 : v));
        lg.setAttribute('position', new THREE.Float32BufferAttribute(lifted, 3));
        const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: o.edge, fog: false, transparent: true, opacity: o.edgeOpacity || 1 }));
        line.renderOrder = -89 + (o.order || 0);
        line.frustumCulled = false;
        group.add(line);
      }
      return group;
    },

    /* Şehir silueti: ışıklı pencereli dev bir silindir */
    skylineRing(o) {
      const W = 4096, H = 512;
      const tex = SY.canvasTexture(W, H, (g) => {
        g.clearRect(0, 0, W, H);
        const layers = [
          { col: o.far || '#191536', hMin: 140, hMax: 360, wMin: 40, wMax: 110, lit: 0.1 },
          { col: o.near || '#0b0a1a', hMin: 80, hMax: 300, wMin: 30, wMax: 90, lit: 0.22 },
        ];
        layers.forEach((L) => {
          let x = 0;
          while (x < W) {
            const bw = U.rand(L.wMin, L.wMax);
            const bh = U.rand(L.hMin, L.hMax);
            g.fillStyle = L.col;
            g.fillRect(x, H - bh, bw, bh);
            if (Math.random() < 0.3) g.fillRect(x + bw * 0.4, H - bh - 30, 3, 30);
            if (Math.random() < 0.25) {
              g.fillStyle = '#ff3b5c';
              g.fillRect(x + bw * 0.4 - 1, H - bh - 33, 5, 5);
            }
            for (let wy = H - bh + 8; wy < H - 6; wy += 9) {
              for (let wx = x + 5; wx < x + bw - 6; wx += 7) {
                if (Math.random() < L.lit) {
                  g.fillStyle = U.pick(o.windows || ['#ffd58a', '#9fd8ff', '#ffe9c2']);
                  g.globalAlpha = U.rand(0.35, 0.95);
                  g.fillRect(wx, wy, 3, 4);
                  g.globalAlpha = 1;
                }
              }
            }
            x += bw + U.rand(-6, 8);
          }
        });
      });
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(3, 1);
      const R = o.radius || 620;
      const hgt = o.height || 170;
      const geo = new THREE.CylinderGeometry(R, R, hgt, 160, 1, true);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false, side: THREE.BackSide, depthWrite: false });
      const m = new THREE.Mesh(geo, mat);
      m.position.y = hgt / 2 - (o.sink || 30);
      m.renderOrder = -88;
      m.frustumCulled = false;
      return m;
    },
  };
})();
