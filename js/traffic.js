/* Sonsuz Yol — trafik ve çarpışma fiziği
   Ayarlar > Deneyim > "Trafik" ile açılıp kapanır (SY.prefs.traffic, varsayılan açık).
   Çarpışma ekranda yazı/kırmızı yerine olayla anlatılır: SY.trafik.onHit dinleyicileri
   (carpisma-his.js: ses/sarsıntı/kıvılcım, trafik-isik.js: fren lambası ve dörtlüler).
   SY.world.update'i sarar: her karede trafik arabalarını yürütür, çarpışmayı denetler.
   Trafik arabaları mevcut modellerden (SY.buildCar) rastgele renkle üretilir.
   Sakin sürüş için az araç: iki araba arasında her zaman MIN_GAP kadar boşluk olur,
   yani hiçbir an iki araba yan yana gelmez ve yol asla kapanmaz. */
(function () {
  'use strict';
  const SY = window.SY;
  const U = SY.util;
  const W = SY.world;

  const POOL = 4;            // yolda aynı anda en fazla bu kadar araba
  const SPAWN_Z = -300;      // önde doğdukları mesafe (ileri = −z)
  const FAR_Z = -420;        // bizden fazla uzaklaşırsa geri dönüşür
  const BEHIND_Z = 24;       // arkamızda kalınca geri dönüşür
  const MIN_GAP = 45;        // hangi şeritte olursa olsun iki araba arası en az mesafe (m)
  const SLOWER = [30, 40];   // bizden kaç km/sa yavaş gidecekleri
  const MIN_KMH = [45, 65];  // ne olursa olsun bunun altına inmezler (biz dursak da)
  const PAINTS = ['#c8102e', '#f1f1f1', '#2a9d8f', '#1d3557', '#e9c46a', '#3a3a3a', '#8d99ae', '#f4a261', '#6a4c93', '#0b6e4f'];

  /* çarpışma fiziği ayarları */
  const REST = 0.25;         // bindirmede sekme katsayısı (0: yapışır, 1: tam esnek); kütleler eşit sayılır
  const INVULN = 1.5;        // çarpışmadan sonra yeni çarpışma sayılmayan süre (sn)
  const SLIP_T = 0.55;       // direksiyonun "kaygan" kaldığı süre (sn)
  const LAT_K = 4, LAT_C = 3.2;      // trafik arabasının şerit ortasına dönüş yayı (ω≈2, ζ≈0.8)
  const YAW_K = 30, YAW_C = 2.7;     // trafik arabası yalpa yayı (~0.9 Hz, az sönümlü: 2–3 salınım)
  const PIT_K = 110, PIT_C = 6;      // trafik arabası burun kalkıp inme yayı

  const traffic = [];        // { car, z, lane, x, xv, v, dv, kick, back, yaw, yawV, pitch, pitchV, active }
  let group = null;
  let built = 0;
  let wasIntro = true;
  let enabled = true;
  let invuln = 0;

  // oyuncu arabasının çarpışma duruşu (yaylar): geri sekme (z), burun (pitch), yalpa (yaw), yatma (roll).
  // Yalnız çizim anında W.render sarmalayıcısında eklenip hemen geri alınır (world.js bunları sönümler).
  const pose = { pz: 0, pzV: 0, pitch: 0, pitchV: 0, yaw: 0, yawV: 0, roll: 0, rollV: 0 };
  let slip = 0;              // kalan kayganlık süresi
  let slipAmp = 0;           // kayganlık salınımının genliği (m/sn)
  let slipPh = 0;            // salınım evresi
  let lastXv = null;         // bir önceki karede drive() öncesi S.xv (direksiyon etkisini ölçmek için)

  function spring(o, k, kv, K, C, dt) {
    o[kv] += (-K * o[k] - C * o[kv]) * dt;
    o[k] += o[kv] * dt;
  }

  /* ---------------- çarpışma olayı ----------------
     SÖZLEŞME — her çarpışmada bir kez:
       SY.trafik.onHit.forEach(f => f(info))
       info = {
         p,          // trafik kaydı ({ car, z, lane, x, v, ... })
         kind,       // 'rear' (arkadan/önden bindirme) | 'side' (yandan sürtme)
         impact,     // çarpma anındaki göreli hız, m/s (≥ 0)
         side,       // −1: araba solumuzda, +1: sağımızda (kind==='side' için anlamlı)
         point,      // THREE.Vector3, temas noktası (sahne koordinatı, bend uygulanmış)
       } */
  const onHit = [];

  /* ---------------- araba havuzu ---------------- */
  function buildOne() {
    const def = U.pick(SY.CARS);
    const car = SY.buildCar(def, U.pick(PAINTS));
    car.catcher.visible = false;            // gölge yakalayıcı yalnız oyuncu arabası için
    car.root.traverse((o) => { o.castShadow = false; });
    car.root.visible = false;
    group.add(car.root);
    traffic.push({ car, z: 0, lane: 0, x: 0, xv: 0, v: 0, dv: 0, vmin: 0, kick: 0, back: 0, yaw: 0, yawV: 0, pitch: 0, pitchV: 0, active: false });
  }

  function syncLook(p) {
    // ortam haritası ve gece farları oyuncu arabasından kopyalanır (rota değişince de)
    const pm = W.car.mats;
    const m = p.car.mats;
    if (m.paint.envMap !== pm.paint.envMap) {
      Object.values(m).forEach((mat) => { mat.envMap = pm.paint.envMap; mat.needsUpdate = true; });
    }
    m.head.emissiveIntensity = pm.head.emissiveIntensity;
  }

  function targetSpeed(p, S) {
    if (p.back > 0) return Math.max(0, S.speed - 3);   // bize arkadan vuran geri kalsın (şerit değiştirirken)
    if (p.kick > 0) return Math.max(S.speed + 5, p.vmin); // çarptığımız araba toparlanıp bizden uzaklaşsın
    // bizden 30–40 km/sa yavaş; ama kendi alt hızlarının altına inmezler,
    // yani biz yavaşlar ya da durursak yollarına devam ederler
    return Math.max(S.speed - p.dv, p.vmin);
  }

  // arabayı kaydındaki yere ve yolun kıvrımına göre koy (shader'daki syBend ile aynı formül, CPU'da)
  function place(p) {
    const bend = SY.bend.uniforms.uBend.value;
    const z = U.clamp(p.z, -760, 0);
    const r = p.car.root;
    r.position.set(p.x + bend.x * z * z, bend.y * z * z, p.z);
    // yön: yolun kıvrımı + yanal kaymaya dönük burun + çarpışma yalpası
    r.rotation.set(-2 * bend.y * z + p.pitch, 2 * bend.x * z + p.yaw - p.xv * 0.035, 0);
    syncLook(p);
  }

  function spawn(z, avoidX) {
    const p = traffic.find((o) => !o.active);
    if (!p) return false;
    if (traffic.some((o) => o.active && Math.abs(o.z - z) < MIN_GAP)) return false;
    // arkadan gelen araba bizim şeridimizde doğmasın
    const lanes = [0, 1, 2].filter((l) => avoidX == null || Math.abs(W.LANES[l] - avoidX) > 2.5);
    if (!lanes.length) return false;
    p.lane = U.pick(lanes);
    p.x = W.LANES[p.lane];
    p.z = z;
    p.dv = U.rand(SLOWER[0], SLOWER[1]) / 3.6;
    p.vmin = U.rand(MIN_KMH[0], MIN_KMH[1]) / 3.6;
    p.kick = 0; p.back = 0;
    p.xv = 0; p.yaw = 0; p.yawV = 0; p.pitch = 0; p.pitchV = 0;
    p.v = targetSpeed(p, W.state);
    p.active = true;
    // görünür yapmadan önce yerine koy: spawn() karenin konumlandırmasından sonra çalışır, yoksa
    // araba bu karede eski yerinde (hiç kullanılmamışsa 0,0,0 = tam yanımız) çizilir
    place(p);
    p.car.root.visible = true;
    return true;
  }

  function reset() {
    traffic.forEach((p) => { p.active = false; p.car.root.visible = false; });
    // ilk arabalar hemen görünsün diye yola serpiştir
    [-110, -200, -290].forEach((z) => spawn(z + U.rand(-10, 10)));
  }

  /* ---------------- çarpışma tepkisi ----------------
     Kütleler eşit sayılır; bindirmede boyuna hızlar REST sekmesiyle değiş tokuş edilir
     (ışınlama yok, yalnız iç içe geçme kadar küçük bir ayırma). Yandan sürtmede iki araba
     yanlara itilir, biz geldiğimiz şeride döneriz. Her iki durumda da kısa bir kayganlık. */
  function startSlip(amp) {
    slip = SLIP_T;
    slipAmp = amp;
    slipPh = 0;
    lastXv = null;
  }

  // drive()'dan önce çağrılır: kayganlık süresince direksiyonun etkisi azalır, araba hafif yalpalar
  function steerSlip(S, dt) {
    if (slip <= 0 || dt <= 0) { if (slip <= 0) lastXv = null; return; }
    const k = slip / SLIP_T;                  // 1 → 0, yumuşak bitiş
    const e = k * k * (3 - 2 * k);
    if (lastXv != null) {
      // geçen karede drive()'ın S.xv'ye yaptığı değişikliğin bir kısmını geri al (kaygan yol hissi)
      S.xv = lastXv + (S.xv - lastXv) * (1 - 0.6 * e);
    }
    slipPh += dt * Math.PI * 2 * 2.4;
    S.x += Math.sin(slipPh) * slipAmp * e * dt;
    slip -= dt;
    lastXv = S.xv;
  }

  // olay saymadan ayır: en az geçilen eksende geri it, birbirine yaklaşan hızı sıfırla
  // trafik arabası yol kenarını aşmasın; aşacağı pay oyuncuya kalır
  const EDGE_X = 4.4;
  function shiftApart(p, S, side, corr) {
    const want = p.x + side * corr;
    const nx = U.clamp(want, -EDGE_X, EDGE_X);
    p.x = nx;
    S.x -= side * corr + (want - nx);
    if (nx !== want && side * p.xv > 0) p.xv = 0;
  }

  function separate(p, S, hitX, hitZ) {
    const dxs = p.x - S.x;
    const ox = hitX - Math.abs(dxs), oz = hitZ - Math.abs(p.z);
    if (ox < oz) {
      const side = Math.sign(dxs) || 1;
      const corr = ox / 2 + 0.01;
      shiftApart(p, S, side, corr);
      if (side * (S.xv - p.xv) > 0) { const m = (S.xv + p.xv) / 2; S.xv = m; p.xv = m; }
    } else {
      const ahead = p.z <= 0;
      p.z = (ahead ? -1 : 1) * (hitZ + 0.01);
      if (ahead ? S.speed > p.v : p.v > S.speed) p.v = S.speed;   // itiliyor gibi aynı hıza gelir
    }
  }

  function collide(p, S, bend, me, hitX, hitZ) {
    const dxs = p.x - S.x;
    const side = Math.sign(dxs) || 1;          // −1: araba solumuzda, +1: sağımızda
    const ahead = p.z <= 0;                    // araba önümüzde mi
    const relLong = S.speed - p.v;             // > 0: biz daha hızlıyız
    const relLat = S.xv - p.xv;
    // birbirine yaklaşan hız bileşenleri
    const closeZ = Math.max(0, ahead ? relLong : -relLong);
    const closeX = Math.max(0, side * relLat);
    const ox = hitX - Math.abs(dxs), oz = hitZ - Math.abs(p.z);
    // temas türü: iç içe geçmeyi hangi eksenden daha kısa sürede ürettiysek oradan girmişizdir
    let kind;
    if (closeX < 0.05 && closeZ < 0.05) kind = ox < oz * 0.6 ? 'side' : 'rear';
    else kind = ox / (closeX + 1e-3) < oz / (closeZ + 1e-3) ? 'side' : 'rear';

    // temas noktası: iki kutunun kesişiminin ortası; tampon/yan yüzeye oturtulur
    const hwA = me.W / 2, hwB = p.car.def.W / 2, hlA = me.L / 2, hlB = p.car.def.L / 2;
    let cx = (Math.max(S.x - hwA, p.x - hwB) + Math.min(S.x + hwA, p.x + hwB)) / 2;
    let cz = (Math.max(-hlA, p.z - hlB) + Math.min(hlA, p.z + hlB)) / 2;
    if (kind === 'rear') cz = ahead ? -hlA : hlA;
    else cx = S.x + side * hwA;
    const bz = Math.min(0, cz);
    const point = new THREE.Vector3(cx + bend.x * bz * bz, 0.6 + bend.y * bz * bz, cz);

    let impact;
    if (kind === 'rear') {
      impact = closeZ;
      const k = U.clamp(impact / 12, 0.15, 1);
      const J = ((1 + REST) / 2) * closeZ;     // eşit kütleli çarpışmada hız aktarımı
      const off = U.clamp((S.x - p.x) / hwB, -1, 1);   // vurulan noktanın arabanın ortasından sapması
      // yalpa yönü kaçıklıktan (tam ortadan vurulduysa rastgele), büyüklüğü çarpma hızından
      const wob = (Math.abs(off) > 0.08 ? Math.sign(off) : U.pick([-1, 1])) * (0.5 + 0.5 * Math.abs(off)) * k;
      if (ahead) {
        // öndekine bindirdik: biz yavaşlarız, o ileri itilir
        S.speed = Math.max(0, S.speed - J);
        S.speed *= 1 - U.clamp(0.04 + impact * 0.012, 0, 0.25);   // sürücü irkilip gazı keser
        p.v += J;
        p.kick = 2.5;
        p.yawV += wob;
        p.pitchV += 0.3 * k;
        pose.pzV += 4.5 * k;                    // geri sekeriz
        pose.pitchV += 0.8 * k;                 // burun kalkar, sonra oturur
        pose.yawV -= off * 0.35 * k;
      } else {
        // arkadan bize vurdu: biz ileri itiliriz, o geri kalır ve şerit değiştirip geçer
        S.speed += J;
        p.v = Math.max(0, p.v - J);
        p.back = 2.5;
        const my = nearestLane(S.x);
        const opts = [0, 1, 2].filter((l) => l !== my && Math.abs(W.LANES[l] - S.x) > 2.5);
        if (opts.length) p.lane = opts.reduce((a, b) => (Math.abs(W.LANES[b] - p.x) < Math.abs(W.LANES[a] - p.x) ? b : a));
        p.yawV -= wob * 0.8;
        p.pitchV -= 0.35 * k;
        pose.pzV -= 3.2 * k;
        pose.pitchV -= 0.35 * k;
        pose.yawV += off * 0.3 * k;
      }
      // iç içe kalmasın: yalnız geçme payı kadar ayır
      p.z = (ahead ? -1 : 1) * (hitZ + 0.03);
      startSlip(0.5 + 0.7 * k);
    } else {
      impact = Math.hypot(closeX, 0.2 * relLong);
      const k = U.clamp(impact / 6, 0.2, 1);
      // sürtünme: boyuna hızlar biraz eşitlenir, biz az yavaşlarız
      const fr = 0.15 * relLong;
      S.speed = Math.max(0, S.speed - fr);
      p.v = Math.max(0, p.v + fr);
      S.speed *= 1 - U.clamp(0.03 + impact * 0.015, 0, 0.12);
      // iç içe kalmasın: geçme payını ikiye bölüp ayır
      const corr = (hitX - Math.abs(dxs)) / 2 + 0.02;
      shiftApart(p, S, side, corr);
      // birbirinden it: biz geldiğimiz şeride döneriz, o yana kayıp şeridine süzülür
      const push = Math.min(1.4 + closeX * 0.6, 4.5);
      S.xv = -side * push;
      p.xv = side * Math.min(push * 0.8, 3.5);
      const back = W.LANES.filter((l) => (l - p.x) * side <= -2.5);
      S.laneTarget = back.length
        ? back.reduce((a, b) => (Math.abs(b - S.x) < Math.abs(a - S.x) ? b : a))
        : W.LANES[nearestLane(S.x)];
      S.autoTimer = Math.max(S.autoTimer, 4);
      const front = cz < 0 ? 1 : -1;            // temas arabamızın ön yarısında mı
      p.yawV += -(Math.sign(p.z) || -1) * side * 0.5 * k;
      pose.yawV += side * front * 0.5 * k;
      pose.rollV -= side * 0.35 * k;
      startSlip(0.7 + 0.8 * k);
    }

    invuln = INVULN;
    const info = { p, kind, impact, side, point };
    onHit.forEach((f) => { try { f(info); } catch (e) { console.error('[trafik onHit]', e); } });
  }

  /* ---------------- her kare ---------------- */
  function step(dt) {
    const S = W.state;
    if (!W.car) return;
    if (!group) {
      group = new THREE.Group();
      W.car.root.parent.parent.add(group);   // carRoot → scene
    }
    // havuzu karelere yayarak kur (her biri ~100 ms), takılma hissini azaltır
    if (built < POOL) { buildOne(); built++; return; }

    // oyuncu duruş yayları (trafik kapalıyken/girişte de sönsünler)
    const pdt = S.photo ? 0 : dt;
    if (pdt > 0) {
      spring(pose, 'pz', 'pzV', 60, 8, pdt);           // geri sekme: ~1.2 Hz, hızlı sönüm
      spring(pose, 'pitch', 'pitchV', 140, 7, pdt);    // burun kalkar, bir iki kez yaylanıp oturur
      spring(pose, 'yaw', 'yawV', 50, 5, pdt);
      spring(pose, 'roll', 'rollV', 120, 6, pdt);
    }
    steerSlip(S, pdt);

    if (S.intro) {
      wasIntro = true;
      traffic.forEach((p) => (p.car.root.visible = false));
      return;
    }
    if (SY.prefs && SY.prefs.traffic === false) {
      if (enabled) {
        enabled = false;
        traffic.forEach((p) => { p.active = false; p.car.root.visible = false; });
      }
      return;
    }
    if (!enabled) { enabled = true; wasIntro = true; }
    if (wasIntro) { wasIntro = false; reset(); }

    const wdt = S.photo ? 0 : dt;
    const bend = SY.bend.uniforms.uBend.value;
    const me = W.car.def;
    invuln = Math.max(0, invuln - wdt);

    traffic.forEach((p) => {
      if (!p.active) return;
      p.kick = Math.max(0, p.kick - wdt);
      p.back = Math.max(0, p.back - wdt);
      // çarpışmadan sonra itilen araba hızını yavaşça toparlar (sürücü gazı/freni bırakır gibi)
      p.v = U.damp(p.v, targetSpeed(p, S), p.kick > 0 || p.back > 0 ? 0.8 : 1.5, wdt);
      if (wdt > 0) {
        // yanal: şerit ortasına yaylı dönüş; yalpa ve burun yayları
        p.xv += (-(p.x - W.LANES[p.lane]) * LAT_K - p.xv * LAT_C) * wdt;
        p.x += p.xv * wdt;
        if (Math.abs(p.x) > EDGE_X) { p.x = Math.sign(p.x) * EDGE_X; if (p.x * p.xv > 0) p.xv = 0; }
        spring(p, 'yaw', 'yawV', YAW_K, YAW_C, wdt);
        spring(p, 'pitch', 'pitchV', PIT_K, PIT_C, wdt);
      }
    });
    // aradaki boşluk korunsun: arkadaki, öndekine yetişecekse onun hızına iner
    // (çarpılıp hızlanan araba da aynı şeritteki arabanın içinden geçmesin)
    traffic.forEach((p) => {
      if (!p.active) return;
      traffic.forEach((o) => {
        if (o === p || !o.active || o.z >= p.z || o.v >= p.v) return;
        const gap = p.z - o.z;
        if (p.kick > 0 ? o.lane === p.lane && gap < 12 : gap < MIN_GAP) p.v = o.v;
      });
    });

    traffic.forEach((p) => {
      if (!p.active) return;
      p.z += (S.speed - p.v) * wdt;           // dünya bize doğru akar, onlar da ileri gider
      if (p.z > BEHIND_Z || p.z < FAR_Z) { p.active = false; p.car.root.visible = false; return; }

      // çarpışma (basit kutu)
      const dx = Math.abs(p.x - S.x), dz = Math.abs(p.z);
      const hitX = (me.W + p.car.def.W) / 2 - 0.15;
      const hitZ = (me.L + p.car.def.L) / 2 - 0.2;
      if (dx < hitX && dz < hitZ) {
        if (invuln <= 0) collide(p, S, bend, me, hitX, hitZ);
        else separate(p, S, hitX, hitZ);       // koruma süresinde olay yok, ama iç içe de geçmesinler
      }

      place(p);
      p.car.wheels.forEach((w) => (w.spin.rotation.x -= (p.v * wdt) / w.r));
    });

    // yeni araba doğur (boş yer ve boş havuz varsa, ara ara).
    // Hızlıysak önde doğarlar ve onlara yetişiriz; yavaşsak/durduysak
    // arkadan gelip yan şeritten bizi geçerler.
    if (Math.random() < wdt * 0.5) {
      if (S.speed > MIN_KMH[1] / 3.6) spawn(SPAWN_Z - U.rand(0, 30));
      else if (S.speed < MIN_KMH[0] / 3.6 - 3) spawn(BEHIND_Z - 4, S.x);
    }

    autopilot(S);
  }

  /* ---------------- otopilot: trafikten kaçış ----------------
     world.js'in otopilotu yalnız S.laneTarget'a doğru süzülür. Burada, o çalışmadan
     hemen önce, hedef şeritte yaklaşan bir araba varsa hedef güvenli bir şeride çevrilir.
     Rastgele şerit değiştirme zamanlayıcısı da buradan, güvenli şeritlere yönlendirilir. */
  const nearestLane = (x) => [0, 1, 2].reduce((a, b) => (Math.abs(W.LANES[b] - x) < Math.abs(W.LANES[a] - x) ? b : a));

  function laneCars(l) { return traffic.filter((p) => p.active && p.lane === l); }

  // bu şeritte kalırsak ~3 sn içinde birine çarpar mıyız?
  function blockedAhead(l, S) {
    return laneCars(l).some((p) => {
      const rel = S.speed - p.v;               // > 0: ona yaklaşıyoruz
      if (p.z <= 0 && p.z > -7) return true;
      return p.z <= 0 && rel > 0.5 && -p.z / rel < 3.2;
    });
  }
  // bu şeride geçmek güvenli mi? (yanımızda, önümüzde ya da arkadan gelen araba yok)
  function safeLane(l, S) {
    return !laneCars(l).some((p) => {
      const rel = S.speed - p.v;
      if (p.z > -12 && p.z < 12) return true;
      if (p.z <= -12) return rel > 0.5 && -p.z / rel < 4.5;
      return rel < -0.5 && p.z / -rel < 2.5;   // arkadan hızlı gelen
    });
  }

  function autopilot(S) {
    if (!S.auto || S.photo) return;
    const cur = nearestLane(S.x);
    const tl = S.laneTarget == null ? cur : nearestLane(S.laneTarget);
    const order = [0, 1, 2].sort((a, b) => Math.abs(a - tl) - Math.abs(b - tl));
    const reachable = (l) => Math.abs(l - cur) < 2 || safeLane(1, S);   // iki şerit atlarken orta şerit de boş olmalı

    if (blockedAhead(tl, S)) {
      const alt = order.find((l) => l !== tl && safeLane(l, S) && !blockedAhead(l, S) && reachable(l));
      if (alt != null) S.laneTarget = W.LANES[alt];
      else S.speed = Math.max(0, S.speed - 9 * (1 / 60));   // kaçacak yer yoksa yavaşla
      S.autoTimer = Math.max(S.autoTimer, 3);
    } else if (S.autoTimer < 0.2) {
      // keyfi şerit değişimini world.js'ten önce biz yapalım, ama yalnız güvenli şeride
      const opts = [0, 1, 2].filter((l) => Math.abs(l - tl) === 1 && safeLane(l, S) && !blockedAhead(l, S));
      if (opts.length) S.laneTarget = W.LANES[U.pick(opts)];
      S.autoTimer = U.rand(7, 16);
    }
  }

  const origUpdate = W.update;
  W.update = function (dt) {
    try { step(dt); } catch (e) { console.error('[trafik]', e); }
    origUpdate.call(W, dt);
  };
  // oyuncu arabasının çarpışma duruşu yalnız çizim süresince eklenir, hemen geri alınır
  // (world.js gövde açılarını bir önceki değerden sönümlediği için birikmemeli)
  const prevRender = W.render;
  W.render = function () {
    const c = W.car;
    const pz = pose.pz, pt = pose.pitch, yw = pose.yaw, rl = pose.roll;
    if (!c || Math.abs(pz) + Math.abs(pt) + Math.abs(yw) + Math.abs(rl) < 1e-5) return prevRender.apply(this, arguments);
    const r = c.root, b = c.body;
    r.position.z += pz; r.rotation.y += yw; b.rotation.x += pt; b.rotation.z += rl;
    try { return prevRender.apply(this, arguments); }
    finally { r.position.z -= pz; r.rotation.y -= yw; b.rotation.x -= pt; b.rotation.z -= rl; }
  };

  SY.trafik = { traffic, reset, onHit, pose };
})();
