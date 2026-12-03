/* Sonsuz Yol — çarpışma hissi (ses, sarsıntı, kıvılcım).
   Çarpışma ekranda yazıyla değil, olayın kendisiyle anlatılır. Oyunun sakin havasına uysun diye
   her şey kısa ve ölçülü: tok bir vuruş ya da sürtünme sesi, yarım saniyelik bir sarsıntı,
   bir avuç kıvılcım. SY.trafik.onHit'i dinler; başka dosyaya dokunmaz.
   - Ses: SY.audio.sfx() → { ctx, out } (efekt yolu: ana sese bağlı, müziğin sıkıştırıcısına girmez). Her çarpma kendi geçici düğüm ağacını
     kurar; tüm kaynaklar bitince hepsi ayrılır (disconnect).
   - Sarsıntı: W.render sarılır; kamera konumu/dönüşü/FOV render öncesi itilir, sonrası geri alınır.
   - Kıvılcım: önceden ayrılmış tek Points + tek LineSegments (baş + iz). Boştayken gizli. */
(function () {
  'use strict';
  const W = SY.world;
  if (!W || !SY.trafik) return;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rnd = (a, b) => a + Math.random() * (b - a);

  // çarpma şiddeti: göreli hız (m/s) → 0..1. ~14 m/s (≈50 km/h fark) tam şiddet.
  const strength = (info) => clamp(0.15 + (info.impact || 0) / 16, 0.15, 1);

  /* ================================================================
     SES
  ================================================================ */
  let noiseBuf = null, noiseCtx = null;
  function noise(ctx) {
    if (noiseCtx !== ctx) {
      const len = Math.floor(ctx.sampleRate * 2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      noiseCtx = ctx;
    }
    return noiseBuf;
  }

  // tek çarpma için geçici ses ağacı: tüm düğümler tutulur, son kaynak bitince ayrılır
  function voice(ctx, out, pan) {
    const nodes = [], srcs = [];
    const bus = ctx.createGain();
    bus.gain.value = 1;
    nodes.push(bus);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      bus.connect(p); p.connect(out); nodes.push(p);
    } else bus.connect(out);
    let left = 0;
    const v = {
      bus, t: ctx.currentTime + 0.005,
      node(n) { nodes.push(n); return n; },
      // zarf başlamadan önce sessiz olsun (varsayılan kazanç 1'dir)
      gain(dst) { const g = v.node(ctx.createGain()); g.gain.value = 0; g.connect(dst || bus); return g; },
      filter(type, f, q, dst) {
        const b = v.node(ctx.createBiquadFilter());
        b.type = type; b.frequency.value = f; b.Q.value = q || 0.7; b.connect(dst); return b;
      },
      src(s, t0, t1) {
        srcs.push(s); nodes.push(s); left++;
        s.onended = () => { if (--left === 0) v.free(); };
        s.start(t0); s.stop(t1);
        return s;
      },
      noise(t0, dur, dst) {
        const s = ctx.createBufferSource();
        s.buffer = noise(ctx);
        s.loop = true;
        s.connect(dst);
        const off = Math.random() * 1.5;
        s.start(t0, off); srcs.push(s); nodes.push(s); left++;
        s.onended = () => { if (--left === 0) v.free(); };
        s.stop(t0 + dur);
        return s;
      },
      osc(type, f, t0, t1, dst) {
        const o = ctx.createOscillator();
        o.type = type; o.frequency.setValueAtTime(f, t0); o.connect(dst);
        return v.src(o, t0, t1);
      },
      free() {
        nodes.forEach((n) => { try { n.disconnect(); } catch (e) { /* zaten ayrık */ } });
        nodes.length = 0; srcs.length = 0;
        H.liveVoices--;
      },
    };
    H.liveVoices++;
    return v;
  }

  // kısa üstel zarf: ~0'dan tepeye a sn'de, sonra d sn'de söner
  function env(g, t, peak, a, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  // tok gövde vuruşu: perdesi düşen sinüs + alçak geçiren gürültü
  function thump(v, ctx, t, s, dur) {
    const g = v.gain();
    env(g, t, 0.5 * s, 0.004, dur);
    const o = v.osc('sine', 92, t, t + dur + 0.05, g);
    o.frequency.exponentialRampToValueAtTime(34, t + dur * 0.7);
    const g2 = v.gain();
    env(g2, t, 0.32 * s, 0.002, dur * 0.35);
    v.noise(t, dur * 0.4 + 0.02, v.filter('lowpass', 380, 0.8, g2));
  }

  // kısa saç ezilmesi: rastgele bant geçiren gürültü taneleri + kısa metal çınlaması
  function crunch(v, ctx, t, s) {
    const n = 5 + Math.round(s * 6);
    for (let i = 0; i < n; i++) {
      const ti = t + 0.004 + Math.random() * (0.05 + 0.13 * s);
      const g = v.gain();
      env(g, ti, rnd(0.08, 0.2) * s, 0.0015, rnd(0.02, 0.07));
      v.noise(ti, 0.1, v.filter('bandpass', rnd(900, 3800), rnd(1.2, 3), g));
    }
    // panel çınlaması: harmonik olmayan birkaç kısmi, çok kısık
    const rg = v.gain();
    env(rg, t + 0.01, 0.05 * s, 0.003, 0.35 + 0.2 * s);
    const bp = v.filter('bandpass', 1400, 1.4, rg);
    [431, 687, 1093, 1571].forEach((f, i) => v.osc(i % 2 ? 'triangle' : 'square', f * rnd(0.97, 1.03), t + 0.01, t + 0.7 + 0.2 * s, bp));
  }

  // cam şıngırtısı: dağınık, kısa, tiz sinüs tıkırtıları (yalnız sert çarpmada)
  function tinkle(v, ctx, t, s) {
    const n = 6 + Math.round(s * 8);
    const hp = v.filter('highpass', 2500, 0.7, v.bus);
    for (let i = 0; i < n; i++) {
      const ti = t + 0.03 + Math.pow(Math.random(), 1.6) * 0.65;
      const g = v.gain(hp);
      env(g, ti, rnd(0.015, 0.045) * s, 0.001, rnd(0.03, 0.09));
      v.osc('sine', rnd(3200, 7600), ti, ti + 0.13, g);
    }
  }

  // yandan sürtme: süpürülen dar bant gürültü (titrek genlikli) + hafif gıcırtı
  function scrape(v, ctx, t, s) {
    const dur = 0.45 + 0.45 * s;
    const g = v.gain();
    // titrek genlik eğrisi: sürtünme pürüzü
    const N = 48, curve = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      const e = Math.min(1, u * 14) * Math.pow(1 - u, 1.4);
      curve[i] = Math.max(0.0001, 0.42 * s * e * (0.55 + 0.45 * Math.random()));
    }
    curve[N - 1] = 0.0001;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.setValueCurveAtTime(curve, t + 0.001, dur);
    const bp = v.filter('bandpass', 2600, 3.5, g);
    bp.frequency.setValueAtTime(2600, t);
    bp.frequency.exponentialRampToValueAtTime(1100, t + dur);
    v.noise(t, dur + 0.05, bp);
    // ikinci, daha kalın sürtünme katmanı
    const g2 = v.gain();
    env(g2, t, 0.2 * s, 0.01, dur * 0.8);
    v.noise(t, dur + 0.05, v.filter('bandpass', 700, 1.2, g2));
    // gıcırtı: titreşimli testere dişi, dar bantta, çok kısık
    const sg = v.gain();
    env(sg, t + 0.02, 0.035 * s, 0.03, dur * 0.75);
    const sbp = v.filter('bandpass', 1900, 7, sg);
    const o = v.osc('sawtooth', 960, t, t + dur + 0.1, sbp);
    o.frequency.exponentialRampToValueAtTime(720, t + dur);
    const lfoG = v.node(ctx.createGain());
    lfoG.gain.value = 38;
    lfoG.connect(o.frequency);
    v.osc('sine', 23, t, t + dur + 0.1, lfoG);
  }

  // genel çarpışma ses düzeyi (müzik ~0,15 tepe civarında çalarken net duyulsun)
  const REAR_GAIN = 2.4, SIDE_GAIN = 4.6;

  function playSound(info, s) {
    const a = SY.audio && SY.audio.sfx && SY.audio.sfx();
    if (!a) {
      // eski (önbellekteki) audio.js ya da ses henüz başlamadı
      if (SY.audio && !SY.audio.sfx) console.warn('[çarpışma sesi] audio.js eski: sayfayı Ctrl+F5 ile yenile');
      return;
    }
    if (!a.ctx || a.ctx.state === 'closed') return;
    const ctx = a.ctx;
    // müzik/motoru bir an kıs ki çarpma öne çıksın
    if (SY.audio.duck) SY.audio.duck(info.kind === 'side' ? 0.3 + 0.25 * s : 0.4 + 0.3 * s, info.kind === 'side' ? 0.35 : 0.25);
    if (info.kind === 'side') {
      const v = voice(ctx, a.out, (info.side || 0) * 0.65);
      v.bus.gain.value = SIDE_GAIN;
      thump(v, ctx, v.t, s * 0.45, 0.22);
      scrape(v, ctx, v.t, s);
    } else {
      const v = voice(ctx, a.out, 0);
      v.bus.gain.value = REAR_GAIN;
      thump(v, ctx, v.t, s, 0.42);
      crunch(v, ctx, v.t + 0.006, s);
      if (s > 0.6) tinkle(v, ctx, v.t + 0.02, (s - 0.45) / 0.55);
    }
  }

  /* ================================================================
     SARSINTI (+ hafif FOV vuruşu)
  ================================================================ */
  const shake = { t: 9, dur: 0, ax: 0, ay: 0, az: 0, roll: 0, fov: 0, dir: 0, ph: 0 };

  function startShake(info, s) {
    const S = W.state;
    const cam = S.camMode === 'hood' ? 0.55 : S.camMode === 'drone' ? 0.6 : 1;
    const k = (S.shake ? 1 : 0.35) * cam;
    shake.t = 0;
    shake.ph = Math.random() * 6.28;
    shake.dir = info.side || (Math.random() < 0.5 ? -1 : 1);
    if (info.kind === 'side') {
      shake.dur = 0.45;
      shake.ax = (0.05 + 0.11 * s) * k;   // çoğunlukla yanal
      shake.ay = (0.015 + 0.03 * s) * k;
      shake.az = 0;
      shake.roll = (0.004 + 0.012 * s) * k;
      shake.fov = 0;
    } else {
      shake.dur = 0.6;
      shake.ax = (0.02 + 0.05 * s) * k;
      shake.ay = (0.05 + 0.11 * s) * k;   // ön-arka vuruşta dikey + ileri itilme
      shake.az = (0.05 + 0.12 * s) * k;
      shake.roll = (0.003 + 0.008 * s) * k;
      shake.fov = (0.8 + 2.2 * s) * (S.shake ? 1 : 0.5);
    }
  }

  // anlık ofsetler (t = çarpmadan beri sn)
  const off = { x: 0, y: 0, z: 0, r: 0, f: 0 };
  function shakeAt(t) {
    off.x = off.y = off.z = off.r = off.f = 0;
    if (t >= shake.dur) return false;
    const fade = 1 - t / shake.dur;
    const e = Math.exp(-t / 0.12) * fade;       // hızlı sönen darbe, dur'da tam sıfır
    const p = shake.ph, d = shake.dir;
    // ilk an: kamera darbe yönünün tersine itilir, sonra sönümlü salınır
    off.x = shake.ax * e * (-d * Math.cos(t * 62) * 0.7 + Math.sin(t * 37 + p) * 0.3);
    off.y = shake.ay * e * (Math.sin(t * 55 + 0.6) * 0.75 + Math.sin(t * 29 + p) * 0.25);
    off.z = shake.az * e * Math.cos(t * 24);
    off.r = shake.roll * e * (d * Math.cos(t * 41) + Math.sin(t * 23 + p) * 0.4);
    off.f = shake.fov * Math.exp(-t / 0.16) * fade;
    return true;
  }

  const prevRender = W.render;
  W.render = function () {
    const S = W.state, cam = W.camera;
    if (!cam || S.photo || !shakeAt(shake.t)) return prevRender.call(W);
    const px = cam.position.x, py = cam.position.y, pz = cam.position.z, f0 = cam.fov;
    const q = cam.quaternion.clone();
    cam.position.x += off.x; cam.position.y += off.y; cam.position.z += off.z;
    if (off.r) cam.rotateZ(off.r);
    if (off.f) { cam.fov = f0 + off.f; cam.updateProjectionMatrix(); }
    try { prevRender.call(W); } finally {
      cam.position.set(px, py, pz);
      cam.quaternion.copy(q);
      if (off.f) { cam.fov = f0; cam.updateProjectionMatrix(); }
    }
  };

  /* ================================================================
     KIVILCIM
  ================================================================ */
  const N = 160;
  const SP = { pos: new Float32Array(N * 3), vel: new Float32Array(N * 3), life: new Float32Array(N), max: new Float32Array(N) };
  let pts = null, lines = null, head = 0, alive = 0;
  const emitters = [];   // yandan sürtmede kıvılcım bir süre akar

  function spriteTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    const t = new THREE.CanvasTexture(c);
    return t;
  }

  function ensureSparks() {
    if (pts) return true;
    const car = W.car;
    const scene = car && car.root && car.root.parent && car.root.parent.parent;
    if (!scene) return false;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    pts = new THREE.Points(pg, new THREE.PointsMaterial({
      size: 0.14, map: spriteTex(), vertexColors: true, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: true,
    }));
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage));
    lg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage));
    lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    }));
    [pts, lines].forEach((o) => { o.frustumCulled = false; o.visible = false; o.renderOrder = 5; scene.add(o); });
    return true;
  }

  // yol-çerçevesinde hız (vr) tutulur; sahnede z hızı = vr.z + S.speed (dünya bize akar)
  function emit(x, y, z, vx, vy, vzRoad, life) {
    const i = head; head = (head + 1) % N;
    if (SP.life[i] <= 0) alive++;
    SP.pos[i * 3] = x; SP.pos[i * 3 + 1] = y; SP.pos[i * 3 + 2] = z;
    SP.vel[i * 3] = vx; SP.vel[i * 3 + 1] = vy; SP.vel[i * 3 + 2] = vzRoad;
    SP.life[i] = SP.max[i] = life;
  }

  function burst(info, s) {
    if (!ensureSparks()) return;
    // kıvılcımlar çarpışan arabalarla birlikte ileri gider (yol çerçevesinde), sonra yavaşlayıp bize doğru akar
    const S = W.state, P = info.point, vCar = -(S.speed + (info.impact || 0) * 0.5);
    if (info.kind === 'side') {
      const n = Math.round(14 + 26 * s);
      for (let i = 0; i < n; i++) sideSpark(P.x, P.y, P.z, info.side, s, -S.speed);
      // sürtme boyunca akan kıvılcım: temas noktası arabaya yapışık (x, S.x'e göre)
      emitters.push({ dx: P.x - S.x, y: P.y, z: P.z, side: info.side, s, t: 0.25 + 0.3 * s, acc: 0 });
    } else {
      // temas tampon boyunca olur ama arka kameradan gövde onu örter: kıvılcımlar ön köşelerden
      // dışarı ve yukarı fışkırır ki gövdenin iki yanından görünsün
      const hw = (W.car && W.car.def && W.car.def.W ? W.car.def.W : 1.9) / 2;
      const n = Math.round(30 + 60 * s);
      for (let i = 0; i < n; i++) {
        const c = i % 2 ? 1 : -1, sp = rnd(2.5, 9) * (0.55 + 0.45 * s);
        emit(P.x + c * rnd(hw * 0.8, hw + 0.15), P.y + rnd(-0.2, 0.3), P.z + rnd(-0.3, 0.3),
          c * sp * rnd(0.6, 1), rnd(1.5, 5.5) * (0.6 + 0.4 * s), vCar + rnd(-2, 6),
          rnd(0.3, 0.85));
      }
    }
    pts.visible = lines.visible = true;
  }

  // sürtmede kıvılcım iki gövdenin arasındaki şeritten kopar: biraz yukarı, çoğu geriye (kameraya doğru)
  // akar, çünkü kopan parça hızını havada hemen yitirir
  function sideSpark(x, y, z, side, s, vCar) {
    emit(x + rnd(-0.15, 0.15), y + rnd(-0.25, 0.15), z + rnd(-1.4, 1.4),
      rnd(-1.2, 1.2) + side * rnd(0, 1.5), rnd(0.8, 3.8) * (0.6 + 0.4 * s), vCar + rnd(1, 7),
      rnd(0.25, 0.7));
  }

  const C0 = [3.2, 2.6, 1.6], C1 = [2.4, 0.9, 0.18], C2 = [0.6, 0.08, 0.0];
  function sparkColor(u, out, o) {
    // u: 1 → 0 (yaşam). beyaz-sarı → turuncu → koyu kızıl, sonra söner
    let r, g, b;
    if (u > 0.6) { const k = (u - 0.6) / 0.4; r = C1[0] + (C0[0] - C1[0]) * k; g = C1[1] + (C0[1] - C1[1]) * k; b = C1[2] + (C0[2] - C1[2]) * k; }
    else { const k = u / 0.6; r = C2[0] + (C1[0] - C2[0]) * k; g = C2[1] + (C1[1] - C2[1]) * k; b = C2[2] + (C1[2] - C2[2]) * k; }
    const a = Math.min(1, u * 3);
    out[o] = r * a; out[o + 1] = g * a; out[o + 2] = b * a;
  }

  function updateSparks(dt) {
    if (!pts || (!alive && !emitters.length)) return;
    const S = W.state, bend = SY.bend.uniforms.uBend.value;
    for (let k = emitters.length - 1; k >= 0; k--) {
      const e = emitters[k];
      e.t -= dt; e.acc += dt * (60 + 60 * e.s);
      while (e.acc >= 1) { e.acc--; sideSpark(S.x + e.dx, e.y, e.z, e.side, e.s * 0.7, -S.speed); }
      if (e.t <= 0) emitters.splice(k, 1);
    }
    const pa = pts.geometry.attributes.position.array, ca = pts.geometry.attributes.color.array;
    const la = lines.geometry.attributes.position.array, lc = lines.geometry.attributes.color.array;
    const drag = Math.exp(-1.6 * dt);
    alive = 0;
    for (let i = 0; i < N; i++) {
      const i3 = i * 3, i6 = i * 6;
      if (SP.life[i] > 0) SP.life[i] -= dt;
      if (SP.life[i] <= 0) {
        SP.life[i] = 0;
        ca[i3] = ca[i3 + 1] = ca[i3 + 2] = 0;
        lc[i6] = lc[i6 + 1] = lc[i6 + 2] = lc[i6 + 3] = lc[i6 + 4] = lc[i6 + 5] = 0;
        continue;
      }
      alive++;
      const v = SP.vel, p = SP.pos;
      v[i3] *= drag; v[i3 + 2] *= drag;        // hava direnci (yol çerçevesinde)
      v[i3 + 1] -= 9.8 * dt;
      const vzs = v[i3 + 2] + S.speed;          // sahnedeki z hızı
      p[i3] += v[i3] * dt; p[i3 + 1] += v[i3 + 1] * dt; p[i3 + 2] += vzs * dt;
      const zc = clamp(p[i3 + 2], -760, 0), gy = bend.y * zc * zc + 0.02;
      if (p[i3 + 1] < gy) {                     // asfalta çarpıp seker, sürtünür
        p[i3 + 1] = gy;
        v[i3 + 1] = Math.abs(v[i3 + 1]) * 0.3;
        v[i3] *= 0.6; v[i3 + 2] = -S.speed + (v[i3 + 2] + S.speed) * 0.6;
      }
      pa[i3] = p[i3]; pa[i3 + 1] = p[i3 + 1]; pa[i3 + 2] = p[i3 + 2];
      // iz: sahne hızının tersine kısa bir çizgi (hareket bulanıklığı)
      const tl = 0.028;
      la[i6] = p[i3]; la[i6 + 1] = p[i3 + 1]; la[i6 + 2] = p[i3 + 2];
      la[i6 + 3] = p[i3] - v[i3] * tl; la[i6 + 4] = p[i3 + 1] - v[i3 + 1] * tl; la[i6 + 5] = p[i3 + 2] - vzs * tl;
      const u = SP.life[i] / SP.max[i];
      sparkColor(u, ca, i3);
      lc[i6] = ca[i3]; lc[i6 + 1] = ca[i3 + 1]; lc[i6 + 2] = ca[i3 + 2];
      lc[i6 + 3] = ca[i3] * 0.15; lc[i6 + 4] = ca[i3 + 1] * 0.1; lc[i6 + 5] = 0;
    }
    pts.geometry.attributes.position.needsUpdate = true;
    pts.geometry.attributes.color.needsUpdate = true;
    lines.geometry.attributes.position.needsUpdate = true;
    lines.geometry.attributes.color.needsUpdate = true;
    if (!alive && !emitters.length) pts.visible = lines.visible = false;
  }

  /* ================================================================
     BAĞLANTI
  ================================================================ */
  // zamanlayıcılar simülasyon dt'siyle ilerler: kare kare (update(1/60)) testlerde de doğru çalışır.
  // Kendi adımımız öncekinden önce koşar, çünkü öncekinin sonunda W.render çağrılır.
  const prevUpdate = W.update;
  W.update = function (dt) {
    const S = W.state;
    if (S && !S.photo) {
      shake.t += dt;
      updateSparks(dt);
    }
    return prevUpdate.call(W, dt);
  };

  SY.trafik.onHit.push(function (info) {
    const s = strength(info);
    try { playSound(info, s); } catch (e) { console.error('[çarpışma ses]', e); }
    if (!W.state.photo) startShake(info, s);
    burst(info, s);
  });

  const H = { liveVoices: 0, shake, sparks: SP, alive: () => alive, offsets: off };
  SY.carpismaHis = H;
})();
