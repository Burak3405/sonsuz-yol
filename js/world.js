/* Sonsuz Yol — dünya, sürüş, kamera, render */
(function () {
  'use strict';
  const SY = window.SY;
  const U = SY.util;
  const W = (SY.world = {});

  const ROAD_W = 12;
  const LEN = 980;
  const Z0 = 60;
  const ZC = Z0 - LEN / 2;
  const LANES = [-3.5, 0, 3.5];
  W.LANES = LANES;

  let renderer, scene, camera, composer, renderPass, bloomPass, gradePass;
  let skyMat, skyGroup, envScene, pmrem, envRT = null;
  // araca özel ortam haritası (gökyüzü + stüdyo ışık şeritleri) ve yalnız gölge atan ışık
  let carEnvScene, carFormers, carEnvRT = null, shadowLight;
  const shadowDir = new THREE.Vector3(0, 1, 0);
  let hemi, sunLight, ground, road;
  let envLayer = null, skyLayer = null;
  let fields = [], updaters = [], scrollTex = [];
  let curEnv = null, particles = null;
  let car = null;
  const carRoot = new THREE.Group();
  let headSpot = null;
  const camPos = new THREE.Vector3(9, 2.5, 6);
  const camLook = new THREE.Vector3(0, 1, -6);
  const tmpV = new THREE.Vector3(), tmpL = new THREE.Vector3();
  let fov = 52;
  let groundPulse = 0, groundBaseEm = 0;
  let roadBaseEm = 0;

  const S = (W.state = {
    speed: 0, x: 0, xv: 0, dist: 0, trip: 0, time: 0, driveTime: 0,
    intro: true, auto: false, laneTarget: 0, autoTimer: 8, launch: true,
    braking: false, throttle: 0, camMode: 'chase', camT: 0, photo: false,
    shake: true, blur: true, underglow: false,
  });

  W.CAM_MODES = [
    { id: 'chase', name: 'Takip' },
    { id: 'cinema', name: 'Sinematik' },
    { id: 'hood', name: 'Kaput' },
    { id: 'side', name: 'Yan çekim' },
    { id: 'drone', name: 'Kuş bakışı' },
  ];

  /* ---------------- renk düzeltme / son işlem ---------------- */
  const GradeShader = {
    uniforms: {
      tDiffuse: { value: null }, uTime: { value: 0 }, uBlur: { value: 0 }, uVignette: { value: 0.9 },
      uGrain: { value: 0.035 }, uSat: { value: 1.1 }, uContrast: { value: 1.05 },
      uTint: { value: new THREE.Color(0, 0, 0) }, uAspect: { value: 1 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform float uTime; uniform float uBlur; uniform float uVignette;
      uniform float uGrain; uniform float uSat; uniform float uContrast; uniform vec3 uTint; uniform float uAspect;
      varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){
        vec2 c = vUv - 0.5;
        float r = length(c * vec2(uAspect, 1.0));
        float amt = uBlur * smoothstep(0.18, 0.85, r);
        float ca = 0.0008 + r * r * 0.0035;
        vec3 col = vec3(0.0);
        for(int i = 0; i < 6; i++){
          float t = float(i) / 5.0;
          vec2 o = c * amt * t;
          col.r += texture2D(tDiffuse, vUv - o - c * ca).r;
          col.g += texture2D(tDiffuse, vUv - o).g;
          col.b += texture2D(tDiffuse, vUv - o + c * ca).b;
        }
        col /= 6.0;
        vec3 over = max(col - 0.82, 0.0);
        col = min(col, 0.82) + over / (1.0 + over * 2.2);
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(vec3(l), col, uSat);
        col = (col - 0.5) * uContrast + 0.5;
        col += uTint * (1.0 - smoothstep(0.0, 0.6, l)) * 0.16;
        float vig = smoothstep(1.1, 0.28, r);
        col *= mix(1.0, vig, uVignette);
        col += (hash(vUv * vec2(1931.0, 1087.0) + fract(uTime * 7.0) * 61.0) - 0.5) * uGrain;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }`,
  };

  /* ---------------- yerleşik nesne alanı (instancing) ---------------- */
  class Field {
    constructor(spec, layer, density) {
      this.spec = spec;
      const n = Math.max(1, Math.round(spec.count * (spec.spacing ? 1 : density)));
      this.regular = !!spec.spacing;
      this.span = this.regular ? spec.spacing * n : spec.span || 820;
      this.front = spec.front || 45;
      this.meshes = spec.parts.map((p) => {
        const m = new THREE.InstancedMesh(p.geo, p.mat, n);
        m.frustumCulled = false;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        if (p.order) m.renderOrder = p.order;
        layer.add(m);
        return m;
      });
      this.items = [];
      for (let i = 0; i < n; i++) {
        const it = {};
        it.z = this.regular ? this.front - i * spec.spacing - (spec.offset || 0) : this.front - Math.random() * this.span;
        this.roll(it);
        this.items.push(it);
      }
      spec.parts.forEach((p, pi) => {
        if (!p.tint) return;
        const m = this.meshes[pi];
        for (let i = 0; i < n; i++) m.setColorAt(i, p.tint(i));
        m.instanceColor.needsUpdate = true;
      });
      this.m4 = new THREE.Matrix4();
      this.q = new THREE.Quaternion();
      this.e = new THREE.Euler();
      this.v = new THREE.Vector3();
      this.sc = new THREE.Vector3();
      this.update(0);
    }
    roll(it) {
      const s = this.spec;
      let side;
      if (s.side === 'left') side = -1;
      else if (s.side === 'right') side = 1;
      else if (s.side === 'center') side = 0;
      else side = Math.random() < 0.5 ? -1 : 1;
      it.x = side === 0 ? 0 : side * (Array.isArray(s.x) ? U.rand(s.x[0], s.x[1]) : s.x);
      const sc = s.scale ? U.rand(s.scale[0], s.scale[1]) : 1;
      if (s.scale3) {
        it.sx = U.rand(s.scale3[0][0], s.scale3[0][1]) * sc;
        it.sy = U.rand(s.scale3[1][0], s.scale3[1][1]) * sc;
        it.sz = U.rand(s.scale3[2][0], s.scale3[2][1]) * sc;
      } else it.sx = it.sy = it.sz = sc;
      it.y = s.y ? U.rand(s.y[0], s.y[1]) : 0;
      if (s.face || side === 0) it.ry = side < 0 ? Math.PI : 0;
      else it.ry = s.rotY === false ? (side < 0 ? Math.PI : 0) : Math.random() * Math.PI * 2;
      it.rx = s.tilt ? U.rand(-s.tilt, s.tilt) : 0;
      it.rz = s.tilt ? U.rand(-s.tilt, s.tilt) : 0;
    }
    update(dz) {
      const items = this.items;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        it.z += dz;
        if (it.z > this.front) {
          it.z -= this.span;
          if (!this.regular) this.roll(it);
        }
        this.e.set(it.rx, it.ry, it.rz);
        this.q.setFromEuler(this.e);
        this.v.set(it.x, it.y, it.z);
        this.sc.set(it.sx, it.sy, it.sz);
        this.m4.compose(this.v, this.q, this.sc);
        for (let k = 0; k < this.meshes.length; k++) this.meshes[k].setMatrixAt(i, this.m4);
      }
      for (let k = 0; k < this.meshes.length; k++) this.meshes[k].instanceMatrix.needsUpdate = true;
    }
  }

  /* ---------------- parçacıklar ---------------- */
  function makeParticles(p, layer, density) {
    const n = Math.round(p.count * density);
    const BW = p.type === 'rain' ? 70 : 110, BH = p.type === 'rain' ? 30 : 40, BD = p.type === 'rain' ? 110 : 160;
    const pos = new Float32Array(n * 3), seed = new Float32Array(n), cols = new Float32Array(n * 3);
    const palette = p.colors.map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      pos[i * 3] = U.rand(-BW / 2, BW / 2);
      pos[i * 3 + 1] = U.rand(0, BH);
      pos[i * 3 + 2] = U.rand(15 - BD, 15);
      seed[i] = Math.random();
      const c = palette[i % palette.length];
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    let obj, linePos = null;
    if (p.type === 'rain') {
      linePos = new Float32Array(n * 6);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
      obj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: p.colors[0], transparent: true, opacity: p.opacity, depthWrite: false }));
    } else {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
      g.setAttribute('aColor', new THREE.BufferAttribute(cols, 3));
      const mat = new THREE.ShaderMaterial({
        uniforms: { uSize: { value: p.size }, uPR: { value: renderer.getPixelRatio() }, uOpacity: { value: p.opacity }, uTime: { value: 0 }, uLeaf: { value: p.type === 'leaves' ? 1 : 0 } },
        vertexShader: /* glsl */ `
          uniform float uSize; uniform float uPR; uniform float uTime;
          attribute float aSeed; attribute vec3 aColor;
          varying float vA; varying vec3 vC; varying float vS;
          void main(){
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            float d = -mv.z;
            gl_PointSize = uSize * uPR * (0.6 + aSeed * 0.8) * (40.0 / max(d, 0.5));
            vA = smoothstep(160.0, 25.0, d) * smoothstep(0.6, 3.0, d);
            vC = aColor; vS = aSeed;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uOpacity; uniform float uTime; uniform float uLeaf;
          varying float vA; varying vec3 vC; varying float vS;
          void main(){
            vec2 c = gl_PointCoord - 0.5;
            float a;
            if(uLeaf > 0.5){
              float ang = uTime * (1.0 + vS * 2.0) + vS * 20.0;
              mat2 R = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
              vec2 q = R * c; q.x *= 2.2;
              a = smoothstep(0.5, 0.35, length(q));
            } else {
              float d = length(c);
              a = smoothstep(0.5, 0.0, d);
              a *= a;
            }
            gl_FragColor = vec4(vC, a * vA * uOpacity);
          }`,
        transparent: true,
        depthWrite: false,
        blending: p.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      obj = new THREE.Points(g, mat);
    }
    obj.frustumCulled = false;
    obj.renderOrder = 6;
    layer.add(obj);

    const fall = p.fall, drift = p.drift || 0;
    return {
      obj,
      update(dt, dz, t) {
        const arr = pos;
        for (let i = 0; i < n; i++) {
          const k = i * 3, sd = seed[i];
          arr[k + 1] -= fall * (0.7 + sd * 0.6) * dt;
          arr[k] += Math.sin(t * 0.7 + sd * 40) * drift * dt;
          arr[k + 2] += dz + Math.cos(t * 0.5 + sd * 30) * drift * 0.3 * dt;
          if (arr[k + 1] < 0) arr[k + 1] += BH;
          else if (arr[k + 1] > BH) arr[k + 1] -= BH;
          if (arr[k + 2] > 15) arr[k + 2] -= BD;
          if (arr[k] > BW / 2) arr[k] -= BW;
          else if (arr[k] < -BW / 2) arr[k] += BW;
        }
        if (linePos) {
          const sl = 0.035;
          for (let i = 0; i < n; i++) {
            const k = i * 3, j = i * 6;
            linePos[j] = arr[k]; linePos[j + 1] = arr[k + 1]; linePos[j + 2] = arr[k + 2];
            linePos[j + 3] = arr[k] - drift * sl; linePos[j + 4] = arr[k + 1] + fall * sl * 1.4; linePos[j + 5] = arr[k + 2] - S.speed * sl;
          }
        } else {
          obj.material.uniforms.uTime.value = t;
        }
        obj.geometry.attributes.position.needsUpdate = true;
      },
    };
  }

  /* ---------------- yol dokusu ---------------- */
  function roadTex(o) {
    const SZ = 512, px = SZ / 12;
    const X = (m) => (m + 6) * px;
    const lines = [
      { x: -5.35, w: 0.15, c: o.lineL, dash: false },
      { x: 5.35, w: 0.15, c: o.lineR, dash: false },
      { x: -1.75, w: 0.13, c: o.lane, dash: true },
      { x: 1.75, w: 0.13, c: o.lane, dash: true },
    ];
    const drawLines = (g, alpha) => {
      lines.forEach((L) => {
        g.fillStyle = L.c;
        g.globalAlpha = alpha;
        const x = X(L.x) - (L.w * px) / 2;
        if (L.dash) g.fillRect(x, 0, L.w * px, 3.2 * px);
        else g.fillRect(x, 0, L.w * px, SZ);
      });
      g.globalAlpha = 1;
    };
    const map = SY.canvasTexture(SZ, SZ, (g) => {
      g.fillStyle = o.asphalt;
      g.fillRect(0, 0, SZ, SZ);
      const img = g.getImageData(0, 0, SZ, SZ);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const n = (Math.random() - 0.5) * (o.grain || 0.08) * 255;
        d[i] += n; d[i + 1] += n; d[i + 2] += n;
      }
      g.putImageData(img, 0, 0);
      SY.wrapScatter(SZ, SZ, 40, 60, (x, y, r) => {
        g.fillStyle = r < 0.6 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.04)';
        g.beginPath();
        g.ellipse(x, y, 20 + r * 50, 8 + r * 20, r * 3, 0, Math.PI * 2);
        g.fill();
      });
      g.fillStyle = 'rgba(0,0,0,0.13)';
      LANES.forEach((c) => [-0.85, 0.85].forEach((o2) => g.fillRect(X(c + o2) - 0.32 * px, 0, 0.64 * px, SZ)));
      drawLines(g, o.glow ? 0.9 : 0.92);
      if (o.worn) {
        SY.wrapScatter(SZ, SZ, 2500, 3, (x, y, r) => {
          g.fillStyle = o.asphalt;
          g.globalAlpha = o.worn * r;
          g.fillRect(x, y, 2 + r * 3, 2 + r * 3);
        });
        g.globalAlpha = 1;
      }
      if (o.snow) {
        const sl = g.createLinearGradient(0, 0, X(-4.7), 0);
        sl.addColorStop(0, 'rgba(225,235,248,0.95)');
        sl.addColorStop(0.55, 'rgba(225,235,248,0.5)');
        sl.addColorStop(1, 'rgba(225,235,248,0)');
        g.fillStyle = sl;
        g.fillRect(0, 0, X(-4.7), SZ);
        const sr = g.createLinearGradient(SZ, 0, X(4.7), 0);
        sr.addColorStop(0, 'rgba(225,235,248,0.95)');
        sr.addColorStop(0.55, 'rgba(225,235,248,0.5)');
        sr.addColorStop(1, 'rgba(225,235,248,0)');
        g.fillStyle = sr;
        g.fillRect(X(4.7), 0, SZ - X(4.7), SZ);
        SY.wrapScatter(SZ, SZ, 900, 3, (x, y, r) => {
          g.fillStyle = 'rgba(235,242,252,' + (0.25 + r * 0.5) + ')';
          g.fillRect(x, y, 1.5, 1.5);
        });
      }
      const edge = g.createLinearGradient(0, 0, X(-5.6), 0);
      edge.addColorStop(0, 'rgba(0,0,0,0.35)');
      edge.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = edge;
      g.fillRect(0, 0, X(-5.6), SZ);
      const edge2 = g.createLinearGradient(SZ, 0, X(5.6), 0);
      edge2.addColorStop(0, 'rgba(0,0,0,0.35)');
      edge2.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = edge2;
      g.fillRect(X(5.6), 0, SZ - X(5.6), SZ);
    });
    let em = null;
    if (o.glow) {
      em = SY.canvasTexture(SZ, SZ, (g) => {
        g.fillStyle = '#000';
        g.fillRect(0, 0, SZ, SZ);
        g.shadowBlur = 10;
        lines.forEach((L) => (g.shadowColor = L.c));
        drawLines(g, 1);
      });
    }
    return { map, em };
  }

  /* ================================================================
     KURULUM
  ================================================================ */
  W.init = function (canvas) {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
    renderer.setClearColor('#05030a');
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    SY.maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#000000', 50, 500);
    camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 5000);
    camera.position.copy(camPos);
    W.camera = camera;   // eklentiler (ör. çarpışma sarsıntısı) için

    skyMat = SY.sky.createMaterial();
    const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1700, 48, 24), skyMat);
    skyMesh.renderOrder = -100;
    skyMesh.frustumCulled = false;
    skyGroup = new THREE.Group();
    skyGroup.add(skyMesh);
    scene.add(skyGroup);

    envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat));
    pmrem = new THREE.PMREMGenerator(renderer);
    carEnvScene = new THREE.Scene();
    carEnvScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat));
    carFormers = new THREE.Group();
    carEnvScene.add(carFormers);

    hemi = new THREE.HemisphereLight('#ffffff', '#000000', 0.5);
    scene.add(hemi);
    sunLight = new THREE.DirectionalLight('#ffffff', 1);
    scene.add(sunLight);
    scene.add(sunLight.target);
    // Gölge ışığı: yoğunluğu 0, yani aydınlatmayı değiştirmez; yalnız araç altındaki
    // ShadowMaterial düzlemine gölge düşürür. Yönü güneşe bakar ama alçak güneşte
    // gölge aracın altında kalsın diye yüksekliği sınırlanır.
    shadowLight = new THREE.DirectionalLight('#ffffff', 0);
    shadowLight.castShadow = true;
    shadowLight.shadow.mapSize.set(2048, 2048);
    Object.assign(shadowLight.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 50 });
    shadowLight.shadow.bias = -0.0004;
    shadowLight.shadow.normalBias = 0.025;
    scene.add(shadowLight, shadowLight.target);

    const gg = new THREE.PlaneGeometry(1800, LEN, 8, 220);
    gg.rotateX(-Math.PI / 2);
    gg.translate(0, -0.03, ZC);
    ground = new THREE.Mesh(gg, new THREE.MeshBasicMaterial());
    ground.frustumCulled = false;
    scene.add(ground);

    const rg = new THREE.PlaneGeometry(ROAD_W, LEN, 1, 260);
    rg.rotateX(-Math.PI / 2);
    rg.translate(0, 0, ZC);
    road = new THREE.Mesh(rg, new THREE.MeshBasicMaterial());
    road.frustumCulled = false;
    road.renderOrder = 1;
    scene.add(road);

    scene.add(carRoot);
    headSpot = new THREE.SpotLight('#fff1dc', 0, 95, 0.42, 0.65, 1.1);
    headSpot.position.set(0, 0.9, -1.6);
    headSpot.target.position.set(0, 0, -32);
    carRoot.add(headSpot);
    carRoot.add(headSpot.target);

    // son işlem
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x || 1, size.y || 1, { type: THREE.HalfFloatType, samples: 4 });
    composer = new THREE.EffectComposer(renderer, rt);
    renderPass = new THREE.RenderPass(scene, camera);
    bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1, 0.6, 0.6);
    gradePass = new THREE.ShaderPass(GradeShader);
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(gradePass);

    W.setQuality(W.quality || 'balanced');
    window.addEventListener('resize', resize);
  };

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    gradePass.uniforms.uAspect.value = w / h;
    if (particles && particles.obj.material.uniforms) particles.obj.material.uniforms.uPR.value = renderer.getPixelRatio();
  }
  W.resize = resize;

  W.setQuality = function (q) {
    W.quality = q;
    const dpr = window.devicePixelRatio || 1;
    const pr = q === 'high' ? Math.min(dpr, 2) : q === 'low' ? Math.min(dpr, 1) * 0.75 : Math.min(dpr, 1.35);
    renderer.setPixelRatio(pr);
    const samples = q === 'low' ? 0 : 4;
    [composer.renderTarget1, composer.renderTarget2].forEach((t) => {
      if (t.samples !== samples) { t.samples = samples; t.dispose(); }
    });
    bloomPass.enabled = q !== 'low';
    shadowLight.castShadow = q !== 'low';
    applyCarEnv();
    W.density = q === 'low' ? 0.55 : q === 'high' ? 1.15 : 1;
    resize();
  };

  /* ================================================================
     ROTA DEĞİŞTİR
  ================================================================ */
  function clearEnv() {
    if (envLayer) { scene.remove(envLayer); SY.disposeTree(envLayer); }
    if (skyLayer) { skyGroup.remove(skyLayer); SY.disposeTree(skyLayer); }
    fields = [];
    updaters = [];
    particles = null;
    scrollTex = [];
    if (ground.material) { SY.disposeTree(new THREE.Mesh(undefined, ground.material)); }
    if (road.material) { SY.disposeTree(new THREE.Mesh(undefined, road.material)); }
  }

  W.setEnvironment = function (id) {
    const env = SY.envById(id);
    clearEnv();
    curEnv = env;
    envLayer = new THREE.Group();
    skyLayer = new THREE.Group();
    scene.add(envLayer);
    skyGroup.add(skyLayer);

    SY.sky.apply(skyMat, env.sky);
    skyMat.uniforms.uTime.value = S.time;
    scene.fog.color.set(env.sky.horizon);
    scene.fog.near = env.fog.near;
    scene.fog.far = env.fog.far;
    renderer.setClearColor(env.sky.horizon);

    const L = env.light;
    hemi.color.set(L.hemiSky);
    hemi.groundColor.set(L.hemiGround);
    hemi.intensity = L.hemi;
    sunLight.color.set(L.sun);
    sunLight.intensity = L.sunInt;
    const sd = new THREE.Vector3().fromArray(L.dir || env.sky.sunDir).normalize();
    sunLight.position.copy(sd).multiplyScalar(100);

    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(envScene, 0.02);
    scene.environment = envRT.texture;

    // araç ortam haritası: aynı gökyüzü + rotanın renklerine göre tonlanmış ışık şeritleri
    SY.disposeTree(carFormers);
    carFormers.clear();
    SY.carFormers(carFormers, { top: env.sky.top, horizon: env.sky.horizon, sun: L.sun, road: env.road.asphalt, night: !!env.night });
    if (carEnvRT) carEnvRT.dispose();
    carEnvRT = pmrem.fromScene(carEnvScene, 0.02);
    shadowDir.copy(sd);
    if (shadowDir.y < 0.45) { shadowDir.y = 0.45; shadowDir.normalize(); }

    // zemin
    const gs = env.ground;
    const xMin = gs.xMin != null ? gs.xMin : -900;
    const gw = 900 - xMin;
    ground.scale.x = gw / 1800;
    ground.position.x = (xMin + 900) / 2;
    const gt = SY.canvasTexture(gs.size, gs.size, gs.draw, gw / gs.tile, LEN / gs.tile);
    gt.userData.tile = gs.tile;
    scrollTex.push(gt);
    const gm = SY.patchBend(new THREE.MeshStandardMaterial({ map: gt, roughness: gs.rough != null ? gs.rough : 0.95, metalness: 0, envMapIntensity: gs.env != null ? gs.env : 0.5 }));
    if (gs.emissiveDraw) {
      const et = SY.canvasTexture(gs.size, gs.size, gs.emissiveDraw, gw / gs.tile, LEN / gs.tile);
      et.userData.tile = gs.tile;
      scrollTex.push(et);
      gm.emissiveMap = et;
      gm.emissive.set('#ffffff');
      gm.emissiveIntensity = gs.emissiveIntensity || 1;
    }
    groundBaseEm = gs.emissiveIntensity || 0;
    groundPulse = gs.pulse || 0;
    ground.material = gm;

    // yol
    const r = env.road;
    const rt = roadTex(r);
    rt.map.repeat.set(1, LEN / 12);
    rt.map.userData.tile = 12;
    scrollTex.push(rt.map);
    const rm = SY.patchBend(new THREE.MeshStandardMaterial({ map: rt.map, roughness: r.rough != null ? r.rough : 0.85, metalness: r.metal || 0, envMapIntensity: r.env != null ? r.env : 0.6 }));
    if (rt.em) {
      rt.em.repeat.set(1, LEN / 12);
      rt.em.userData.tile = 12;
      scrollTex.push(rt.em);
      rm.emissiveMap = rt.em;
      rm.emissive.set('#ffffff');
      rm.emissiveIntensity = r.glowInt || 1.5;
    }
    roadBaseEm = rt.em ? r.glowInt || 1.5 : 0;
    road.material = rm;
    scrollTex.forEach((t) => (t.offset.y = (S.dist / t.userData.tile) % 1));

    // ufuk
    if (env.rings) env.rings().forEach((o) => skyLayer.add(o));

    // nesneler
    const dens = W.density || 1;
    if (env.props) env.props().forEach((spec) => fields.push(new Field(spec, envLayer, dens)));

    // ekstralar
    if (env.extras) {
      const up = env.extras(envLayer, { LEN, ZC });
      if (up) updaters.push(up);
    }

    // parçacıklar
    if (env.particles) particles = makeParticles(env.particles, envLayer, dens);

    // ışıklar / bloom / renk
    bloomPass.strength = env.bloom[0];
    bloomPass.radius = env.bloom[1];
    bloomPass.threshold = env.bloom[2];
    const gr = env.grade || {};
    gradePass.uniforms.uTint.value.set(gr.tint || '#000000');
    gradePass.uniforms.uSat.value = gr.sat || 1.08;
    gradePass.uniforms.uContrast.value = gr.contrast || 1.04;
    gradePass.uniforms.uVignette.value = gr.vignette != null ? gr.vignette : 0.9;
    applyCarEnv();
  };

  function applyCarEnv() {
    if (!car || !curEnv) return;
    Object.values(car.mats).forEach((m) => {
      if (m.envMap !== carEnvRT.texture) { m.envMap = carEnvRT.texture; m.needsUpdate = true; }
    });
    car.catcher.visible = W.quality !== 'low';
    const night = !!curEnv.night;
    headSpot.intensity = night ? (curEnv.spot != null ? curEnv.spot : 1.6) : 0;
    car.beams.visible = night;
    car.mats.head.emissiveIntensity = night ? 3 : 2.2;
    car.under.visible = !!S.underglow || car.def.id === 'volt';
    car.under.material.color.set(car.def.accent || curEnv.accent);
    car.under.material.opacity = night ? 0.95 : 0.45;
  }

  /* ================================================================
     ARAÇ DEĞİŞTİR
  ================================================================ */
  /* Kaput kamerası: z=-1.25'te, önündeki gövdenin (orta şerit, |x|<0.6) en yüksek
     noktasının 0.3 m üstünde; en az eski sabit 1.12. Yüksek araçlarda (pikap,
     minibüs) kamera böylece kaputun / tavanın içine gömülmez. def.hoodCam = [y, z]
     ile elle de verilebilir. */
  let hoodCam = { y: 1.12, z: -1.25 };
  function measureHoodCam(root) {
    const Z = -1.25, v = new THREE.Vector3(), inv = new THREE.Matrix4(), mw = new THREE.Matrix4();
    root.updateMatrixWorld(true);
    inv.copy(root.matrixWorld).invert();
    let top = 0;
    root.traverse((m) => {
      if (!m.isMesh || !m.visible) return;
      const p = m.geometry.attributes.position;
      mw.multiplyMatrices(inv, m.matrixWorld);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(mw);
        if (v.z < Z + 0.15 && Math.abs(v.x) < 0.6 && v.y > top) top = v.y;
      }
    });
    return { y: Math.max(1.12, top + 0.3), z: Z };
  }
  W.setCar = function (id, paint) {
    const def = SY.carById(id);
    if (car) {
      carRoot.remove(car.root);
      SY.disposeTree(car.root);
    }
    car = SY.buildCar(def, paint || def.paint);
    carRoot.add(car.root);
    headSpot.position.set(0, def.head[0][1] + 0.2, def.head[0][2] + 0.3);
    hoodCam = def.hoodCam ? { y: def.hoodCam[0], z: def.hoodCam[1] } : measureHoodCam(car.root);
    applyCarEnv();
    if (SY.audio) SY.audio.setEngine(def.engine);
    W.car = car;
  };
  W.setPaint = function (hex) {
    if (!car) return;
    car.mats.paint.color.set(hex);
    car.paint = hex;
  };
  W.setUnderglow = function (on) {
    S.underglow = on;
    applyCarEnv();
  };

  /* ================================================================
     SÜRÜŞ
  ================================================================ */
  W.start = function () {
    S.intro = false;
    S.launch = true;
    S.camMode = S.camMode === 'cinema' ? 'chase' : S.camMode;
    S.trip = 0;
    S.driveTime = 0;
  };
  W.setAuto = function (on) {
    S.auto = on;
    S.autoTimer = U.rand(4, 9);
  };
  W.cycleCamera = function () {
    const i = W.CAM_MODES.findIndex((m) => m.id === S.camMode);
    S.camMode = W.CAM_MODES[(i + 1) % W.CAM_MODES.length].id;
    S.camT = 0;
    return W.CAM_MODES.find((m) => m.id === S.camMode);
  };

  function drive(dt) {
    const inp = SY.input;
    const def = car.def;
    const vmax = def.vmax / 3.6;
    let throttle = 0;
    S.braking = false;
    if (S.intro) {
      S.speed = U.damp(S.speed, 24, 0.6, dt);
      throttle = 0.3;
    } else {
      if (inp.up || inp.down) S.launch = false;
      if (inp.up) {
        S.speed += def.accel * dt * (1 - (S.speed / vmax) * 0.75);
        throttle = 1;
      } else if (inp.down) {
        S.speed -= 15 * dt;
        S.braking = true;
      } else if (S.launch || S.auto) {
        const target = S.auto ? Math.max(S.autoSpeed || 0, 25) : 27.8;
        if (S.speed < target - 0.3) {
          S.speed += def.accel * 0.55 * dt;
          throttle = 0.55;
        } else if (S.launch) S.launch = false;
      }
      if (!inp.up && !inp.down && !S.launch) throttle = U.damp(S.throttle, 0.18, 4, dt);
      S.speed = U.clamp(S.speed, 0, vmax);
      if (inp.up || inp.down) S.autoSpeed = S.speed;
    }
    S.throttle = U.damp(S.throttle, throttle, 6, dt);

    // şerit
    let lat = 0;
    if (!S.intro) lat = (inp.left ? -1 : 0) + (inp.right ? 1 : 0);
    const latMax = S.speed < 0.5 ? 0 : Math.min(7.5, 2.2 + S.speed * 0.13);
    if (lat !== 0) {
      S.xv = U.damp(S.xv, lat * latMax, 7, dt);
      S.laneTarget = null;
      S.autoTimer = U.rand(6, 14);
    } else {
      if (S.laneTarget == null) {
        const proj = S.x + S.xv * 0.35;
        S.laneTarget = LANES.reduce((a, b) => (Math.abs(b - proj) < Math.abs(a - proj) ? b : a));
      }
      if ((S.auto || S.intro) && S.speed > 5) {
        S.autoTimer -= dt;
        if (S.autoTimer <= 0) {
          const opts = LANES.filter((l) => l !== S.laneTarget);
          S.laneTarget = U.pick(opts.filter((l) => Math.abs(l - S.laneTarget) < 4)) || S.laneTarget;
          S.autoTimer = U.rand(7, 16);
        }
      }
      const want = U.clamp((S.laneTarget - S.x) * 2.2, -latMax * 0.6, latMax * 0.6);
      S.xv = U.damp(S.xv, want, 5, dt);
    }
    S.x += S.xv * dt;
    if (S.x > 4.3) { S.x = 4.3; S.xv = Math.min(S.xv, 0); }
    if (S.x < -4.3) { S.x = -4.3; S.xv = Math.max(S.xv, 0); }
    return throttle;
  }

  /* ================================================================
     KAMERA
  ================================================================ */
  function cameraUpdate(dt, t) {
    const kmh = S.speed * 3.6;
    const x = S.x;
    let pos, look, f;
    switch (S.intro ? 'cinema' : S.camMode) {
      case 'cinema': {
        const a = t * 0.11 + 0.6;
        pos = tmpV.set(x + Math.sin(a) * 8.2, 1.3 + Math.sin(t * 0.23) * 0.6 + 0.4, Math.cos(a) * 8.2 - 0.5);
        look = tmpL.set(x, 0.75, -0.4);
        f = 42;
        break;
      }
      case 'hood':
        pos = tmpV.set(x, hoodCam.y, hoodCam.z);
        look = tmpL.set(x + S.xv * 0.4, 0.9 + (hoodCam.y - 1.12) * 0.6, -40);
        f = 66 + kmh * 0.05;
        break;
      case 'side':
        pos = tmpV.set(x + 7.2, 0.85, -2.4);
        look = tmpL.set(x, 0.62, -0.9);
        f = 44;
        break;
      case 'drone':
        pos = tmpV.set(x * 0.4, 15, 19);
        look = tmpL.set(x * 0.25, 0, -32);
        f = 48;
        break;
      default: {
        const k = camera.aspect < 1 ? 1.5 : camera.aspect < 1.3 ? 1.2 : 1;
        pos = tmpV.set(x * 0.82 - S.xv * 0.12, 2.25 * (0.6 + k * 0.4), 6.9 * k);
        look = tmpL.set(x + S.xv * 0.2, 0.95 + (k - 1) * 0.6, -8);
        f = 54 + kmh * 0.075;
      }
    }
    const lam = S.camMode === 'hood' && !S.intro ? 14 : 3.2;
    camPos.x = U.damp(camPos.x, pos.x, lam, dt);
    camPos.y = U.damp(camPos.y, pos.y, lam, dt);
    camPos.z = U.damp(camPos.z, pos.z, lam, dt);
    camLook.x = U.damp(camLook.x, look.x, lam * 1.3, dt);
    camLook.y = U.damp(camLook.y, look.y, lam * 1.3, dt);
    camLook.z = U.damp(camLook.z, look.z, lam * 1.3, dt);
    fov = U.damp(fov, f, 2.5, dt);
    camera.position.copy(camPos);
    if (S.shake && !S.photo) {
      const k = Math.min(1, kmh / 250) * (S.camMode === 'hood' ? 0.02 : 0.012);
      camera.position.x += Math.sin(t * 21.3) * Math.sin(t * 7.1) * k;
      camera.position.y += Math.sin(t * 17.9 + 1.3) * k;
    }
    camera.lookAt(camLook);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  /* ================================================================
     DÖNGÜ
  ================================================================ */
  W.update = function (dt) {
    if (!curEnv || !car) return;
    const t = (S.time += dt);
    if (!S.intro) S.driveTime += dt;
    const wdt = S.photo ? 0 : dt;
    drive(wdt);
    const dz = S.speed * wdt;
    S.dist += dz;
    if (!S.intro) S.trip += dz;

    const d = S.dist, b = curEnv.bend;
    SY.bend.uniforms.uBend.value.set(
      b[0] * (Math.sin(d * 0.0016) * 0.75 + Math.sin(d * 0.0041 + 1.7) * 0.35),
      b[1] * (Math.sin(d * 0.0023 + 0.5) * 0.7 + Math.sin(d * 0.0057) * 0.3)
    );

    for (let i = 0; i < scrollTex.length; i++) {
      const tx = scrollTex[i];
      tx.offset.y = (d / tx.userData.tile) % 1;
    }
    for (let i = 0; i < fields.length; i++) fields[i].update(dz);
    for (let i = 0; i < updaters.length; i++) updaters[i](wdt, dz, t);
    if (particles) particles.update(wdt, dz, t);

    // müzik nabzı
    const lvl = SY.audio ? SY.audio.level : 0;
    if (groundPulse && ground.material.emissiveIntensity != null) ground.material.emissiveIntensity = groundBaseEm * (1 + lvl * groundPulse);
    if (roadBaseEm) road.material.emissiveIntensity = roadBaseEm * (1 + lvl * 0.6);
    skyMat.uniforms.uPulse.value = curEnv.night ? lvl : lvl * 0.3;
    skyMat.uniforms.uTime.value = t;

    // araç animasyonu
    const sn = S.speed / (car.def.vmax / 3.6);
    car.wheels.forEach((w) => {
      w.spin.rotation.x -= (S.speed * wdt) / w.r;
      if (w.front) w.pivot.rotation.y = U.damp(w.pivot.rotation.y, U.clamp(-S.xv * 0.045, -0.35, 0.35), 10, dt);
    });
    carRoot.position.x = S.x;
    shadowLight.target.position.set(S.x, 0, 0);
    shadowLight.position.copy(shadowLight.target.position).addScaledVector(shadowDir, 20);
    carRoot.rotation.y = U.damp(carRoot.rotation.y, -S.xv * 0.022, 8, dt);
    const accSig = S.braking ? -1.4 : SY.input.up && !S.intro ? 1 : 0;
    car.body.rotation.z = U.damp(car.body.rotation.z, S.xv * 0.011 + SY.bend.uniforms.uBend.value.x * 35, 5, dt);
    car.body.rotation.x = U.damp(car.body.rotation.x, accSig * 0.012, 4, dt);
    car.body.position.y = Math.sin(t * 13.7) * 0.004 * Math.min(1, sn * 3) + Math.sin(t * 3.1) * 0.003 * Math.min(1, sn * 3);
    car.mats.tail.emissiveIntensity = U.damp(car.mats.tail.emissiveIntensity, S.braking ? 7 : 2.2, 12, dt);

    cameraUpdate(dt, t);
    skyGroup.position.copy(camera.position);

    if (SY.audio) SY.audio.setDrive(sn, S.throttle, S.braking);

    gradePass.uniforms.uTime.value = t;
    const blurOn = S.blur && !S.photo && S.camMode !== 'drone';
    gradePass.uniforms.uBlur.value = U.damp(gradePass.uniforms.uBlur.value, blurOn ? Math.max(0, (S.speed * 3.6 - 60) / 240) * 0.05 : 0, 3, dt);
    gradePass.uniforms.uGrain.value = W.quality === 'low' ? 0.02 : 0.034;

    W.render();
  };

  W.render = function () {
    composer.render();
  };

  W.capture = function () {
    W.render();
    return renderer.domElement.toDataURL('image/png');
  };

  W.kmh = () => S.speed * 3.6;
  W.env = () => curEnv;
})();
