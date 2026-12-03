/* Sonsuz Yol — Toprak XL (pikap) */
(function () {
  'use strict';
  const SY = window.SY;
  const { H, mk, TAU, extrude } = SY.carKit;

  /* ---------- jant: 6 kollu, koyu gövde + işlenmiş (parlak) kol yüzleri, all-terrain lastik ---------- */
  SY.WHEEL_STYLES['toprak-at'] = function (g, o) {
    const { r, w, hw, rIn, face, M } = o;
    if (!M.toprakMachined) M.toprakMachined = new THREE.MeshStandardMaterial({ color: '#c6cad0', metalness: 1, roughness: 0.3, envMapIntensity: 1.1 });
    if (!M.toprakGun) M.toprakGun = new THREE.MeshStandardMaterial({ color: '#1d1e23', metalness: 0.75, roughness: 0.36, envMapIntensity: 1.0 });

    // işlenmiş, kalın jant dudağı
    g.remove(o.lip);
    o.lip.geometry.dispose();
    const lip = new THREE.Mesh(new THREE.TorusGeometry(rIn * 0.99, 0.02, 6, 44).rotateY(Math.PI / 2), M.toprakMachined);
    lip.position.x = face - 0.004;
    g.add(lip);
    // içeride koyu çanak (kolların arkası)
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(rIn * 0.95, rIn * 0.95, 0.02, 40).rotateZ(Math.PI / 2), M.toprakGun);
    dish.position.x = face - 0.075;
    g.add(dish);
    // 6 geniş kol: koyu gövde, üstünde işlenmiş şerit
    const r0 = r * 0.17, len = rIn * 0.97 - r0;
    for (let i = 0; i < 6; i++) {
      const hold = new THREE.Group();
      hold.rotation.x = (i / 6) * TAU;
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.06, len, 0.085), M.toprakGun);
      sp.position.set(face - 0.035, r0 + len / 2, 0);
      sp.rotation.z = 0.06;
      hold.add(sp);
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.008, len * 0.88, 0.034), M.toprakMachined);
      st.position.set(face - 0.002, r0 + len * 0.5, 0);
      st.rotation.z = 0.06;
      hold.add(st);
      g.add(hold);
    }
    // göbek: koyu kapak + işlenmiş halka; 6 bijon (kolların arasında)
    o.hub.material = M.toprakGun;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.16, 0.008, 4, 20).rotateY(Math.PI / 2), M.toprakMachined);
    ring.position.x = face + 0.016;
    g.add(ring);
    o.nuts.forEach((n) => { g.remove(n); n.geometry.dispose(); });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + TAU / 12;
      g.add(mk(new THREE.CylinderGeometry(0.013, 0.013, 0.03, 6).rotateZ(Math.PI / 2), M.chrome, face + 0.002, Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25));
    }
    // all-terrain sırt: iki şaşırtmalı blok sırası + orta ince bloklar
    const n = 28;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, a2 = a + Math.PI / n, R = r + 0.008;
      g.add(mk(new THREE.BoxGeometry(w * 0.34, 0.03, 0.085), M.rubber, w * 0.27, Math.cos(a) * R, Math.sin(a) * R, a, 0, 0));
      g.add(mk(new THREE.BoxGeometry(w * 0.34, 0.03, 0.085), M.rubber, -w * 0.27, Math.cos(a2) * R, Math.sin(a2) * R, a2, 0, 0));
      if (i % 2 === 0) g.add(mk(new THREE.BoxGeometry(w * 0.2, 0.024, 0.06), M.rubber, 0, Math.cos(a2) * (R - 0.002), Math.sin(a2) * (R - 0.002), a2, 0, 0));
    }
    // dış yanakta omuz tırnakları
    for (let i = 0; i < n; i += 2) {
      const a = (i / n) * TAU, R = r - 0.035;
      g.add(mk(new THREE.BoxGeometry(0.03, 0.05, 0.07), M.rubber, hw * 0.98, Math.cos(a) * R, Math.sin(a) * R, a, 0, 0));
    }
  };

  /* ---------- motor: çift turbolu V6 ----------
     Dizelin (28–88 Hz, kare dalga, boğuk) aksine: testere dalga + ikinci osilatör 1.5 kat
     (V6'nın yarım-mertebe "hırıltısı"), hafif ateşleme darbesi, belirgin turbo ıslığı,
     orta parlaklıkta filtre; 8 ileri otomatik (sık ve yumuşak vites geçişi). */
  SY.audio.ENGINES.pikapV6 = {
    f0: 32, f1: 116, filt: 0.92, q: 3, wave: 'sawtooth',
    whine: 0.85, o2: 1.5, o2Gain: 0.22, o3: 0.5, pulse: 0.3, pulseRatio: 0.5, gears: 8, gain: 1.05,
  };

  SY.registerCar({
    id: 'toprak', name: 'Toprak XL', tag: 'Pikap', kind: 'arazi',
    desc: 'Kasasında yolun tozunu taşıyan geniş omuzlu bir yoldaş.',
    vmax: 200, accel: 5.8, engine: 'pikapV6', stats: { hiz: 64, ivme: 60, ruh: 82 },
    paint: '#2f3e4e', W: 2.1, L: 5.4,
    wheels: { style: 'toprak-at', r: 0.42, w: 0.3, x: 0.86, front: -1.68, rear: 1.62 },
    sculpt: { plan: 0.03, tumble: 0.03, glass: 0.07, tuck: 0.03 }, caliper: '#2b2c31',
    head: [[-0.8, 1.16, -2.7], [0.8, 1.16, -2.7]],
    build(b, M) {
      M.toprakLiner = new THREE.MeshStandardMaterial({ color: '#1b1c1f', metalness: 0, roughness: 0.92, envMapIntensity: 0.6 });
      M.toprakBranda = new THREE.MeshStandardMaterial({ color: '#4b5242', metalness: 0, roughness: 0.95, envMapIntensity: 0.5 });
      M.toprakMarker = new THREE.MeshStandardMaterial({ color: '#3a2000', emissive: '#ffa21f', emissiveIntensity: 1.6 });

      // düşük eğri bölümlü ekstrüzyon (üçgen bütçesi: sculpt her parçayı sıklaştırır)
      const ext = (mat, cmds, w, bev, seg, x) => { const m = mk(extrude(cmds, w, bev, seg), mat, x || 0, 0, 0); b.add(m); return m; };
      // ana kabuk: kaput + kabin altı + kasa tabanı (kasa duvarları ayrı)
      ext(M.paint, [
        ['M', -2.6, 0.44], ['W', -1.62, 0.46, 0.5, 0.44], ['W', 1.68, 0.46, 0.5, 0.44],
        ['L', 2.56, 0.44], ['Q', 2.66, 0.44, 2.66, 0.56], ['L', 2.68, 1.28], ['Q', 2.69, 1.37, 2.58, 1.38],
        ['L', 1.0, 1.46], ['L', -0.86, 1.48], ['L', -0.86, 1.08], ['L', -2.67, 1.08],
        ['L', -2.67, 0.56], ['Q', -2.67, 0.44, -2.6, 0.44],
      ], 2.0, 0.05, 10);
      // kasa yan duvarları (dış yüz kabuğun 4 mm dışında: z-çakışması yok)
      H.mirror((s) => {
        H.ext(b, M.paint, [['M', -0.9, 1.0], ['L', -2.675, 1.0], ['L', -2.675, 1.45], ['L', -0.9, 1.45], ['L', -0.9, 1.0]], 0.1, 0.02, s * 0.954, 0, 0);
      });
      // kasa kapağı
      H.ext(b, M.paint, [['M', -2.548, 1.085], ['L', -2.668, 1.085], ['L', -2.668, 1.44], ['L', -2.548, 1.44], ['L', -2.548, 1.085]], 1.8, 0.02);
      // kaput kabartısı
      ext(M.paint, [['M', 2.5, 1.37], ['Q', 2.44, 1.415, 2.25, 1.425], ['L', 1.06, 1.49], ['L', 1.06, 1.44], ['L', 2.5, 1.37]], 1.0, 0.03, 8);
      // camlar + tavan
      H.ext(b, M.glass, [['M', 1.0, 1.45], ['L', 0.4, 1.86], ['L', -0.83, 1.87], ['L', -0.87, 1.46], ['L', 1.0, 1.45]], 1.84, 0.04);
      ext(M.paint, [['M', 0.44, 1.845], ['Q', 0.38, 1.93, 0.22, 1.935], ['L', -0.84, 1.94], ['L', -0.87, 1.855], ['L', 0.44, 1.845]], 1.88, 0.03, 10);

      // direkler: A gövde renginde, B/C koyu
      const aAng = Math.atan2(0.41, 0.6), aLen = Math.hypot(0.6, 0.41);
      H.mirror((s) => H.box(b, M.paint, 0.05, 0.06, aLen, s * 0.915, 1.665, -0.7, -aAng, 0, 0));
      H.box(b, M.trim, 1.865, 0.4, 0.1, 0, 1.665, 0.08);
      H.box(b, M.trim, 1.865, 0.4, 0.07, 0, 1.665, 0.8);
      H.box(b, M.trim, 1.8, 0.03, 0.1, 0, 1.47, -0.97); // silecek kanalı
      // arka cam: sürgülü cam çerçevesi
      [-0.28, 0.28].forEach((x) => H.box(b, M.trim, 0.035, 0.36, 0.02, x, 1.665, 0.865));
      H.box(b, M.tail, 0.32, 0.03, 0.03, 0, 1.915, 0.865); // üçüncü stop

      H.mirror((s) => {
        // kapı çizgileri + kollar
        [-1.02, 0.1, 0.84].forEach((z) => H.box(b, M.trim, 0.006, 0.9, 0.008, s * 1.003, 0.98, z));
        [-0.42, 0.62].forEach((z) => H.box(b, M.trim, 0.02, 0.035, 0.17, s * 1.01, 1.3, z));
        // bel çizgisi (cam altı) koyu şerit
        H.box(b, M.trim, 0.03, 0.025, 1.84, s * 0.965, 1.485, -0.07);
        // çamurluk dudakları (koyu plastik)
        H.torus(b, M.trim, 0.53, 0.055, Math.PI, s * 1.0, 0.46, -1.68, 0, Math.PI / 2, 0);
        H.torus(b, M.trim, 0.53, 0.055, Math.PI, s * 1.0, 0.46, 1.62, 0, Math.PI / 2, 0);
        // yan basamak + taşıyıcılar
        H.box(b, M.trim, 0.14, 0.05, 1.9, s * 0.99, 0.37, -0.06);
        [-0.7, 0.6].forEach((z) => H.box(b, M.darkMetal, 0.18, 0.07, 0.06, s * 0.9, 0.41, z));
        // büyük yan ayna
        H.box(b, M.trim, 0.14, 0.035, 0.07, s * 1.0, 1.53, -0.84);
        H.box(b, M.trim, 0.075, 0.2, 0.22, s * 1.08, 1.6, -0.84);
        H.box(b, M.paint, 0.078, 0.205, 0.06, s * 1.08, 1.6, -0.95);
        H.box(b, M.chrome, 0.06, 0.17, 0.008, s * 1.08, 1.6, -0.728);
        // alt gövde kaplaması (kemerler arası koyu plastik)
        H.box(b, M.trim, 0.01, 0.15, 2.18, s * 1.004, 0.545, -0.03);
        // farlar: koyu gövde + "C" LED imzası + iki projektör
        H.box(b, M.trim, 0.33, 0.23, 0.03, s * 0.81, 1.16, -2.685);
        H.box(b, M.head, 0.26, 0.022, 0.02, s * 0.815, 1.248, -2.7);
        H.box(b, M.head, 0.26, 0.022, 0.02, s * 0.815, 1.072, -2.7);
        H.box(b, M.head, 0.022, 0.198, 0.02, s * 0.935, 1.16, -2.7);
        [0.74, 0.84].forEach((x) => H.cyl(b, M.head, 0.035, 0.035, 0.02, 14, s * x, 1.16, -2.7, Math.PI / 2, 0, 0));
        // sis farı (yanmaz; trafikte dörtlüler far kutusuna göre yerleşir)
        H.cyl(b, M.glassTint, 0.042, 0.042, 0.02, 14, s * 0.78, 0.58, -2.755, Math.PI / 2, 0, 0);
        H.torus(b, M.chrome, 0.045, 0.008, TAU, s * 0.78, 0.58, -2.762, 0, 0, 0);
        // kasa: dikey stoplar (köşe direklerinde) + tavan rayı başlığı
        H.box(b, M.tail, 0.075, 0.34, 0.025, s * 0.953, 1.25, 2.685);
        H.box(b, M.trim, 0.115, 0.022, 1.76, s * 0.954, 1.461, 1.79);
        // kasa iç duvarı + teker kubbesi
        H.box(b, M.toprakLiner, 0.01, 0.36, 1.62, s * 0.897, 1.265, 1.73);
        H.box(b, M.toprakLiner, 0.2, 0.14, 0.84, s * 0.79, 1.15, 1.62);
        // kasa bağlama halkası
        [1.0, 2.45].forEach((z) => H.box(b, M.chrome, 0.012, 0.04, 0.04, s * 0.89, 1.39, z));
      });
      // ızgara: krom çerçeve, koyu ağ, kalın yatay çubuklar
      H.box(b, M.trim, 1.22, 0.54, 0.02, 0, 0.98, -2.69);
      H.box(b, M.chrome, 1.34, 0.06, 0.05, 0, 1.27, -2.7);
      H.box(b, M.chrome, 1.34, 0.06, 0.05, 0, 0.69, -2.7);
      H.mirror((s) => H.box(b, M.chrome, 0.06, 0.64, 0.05, s * 0.64, 0.98, -2.7));
      [0.84, 0.98, 1.12].forEach((y) => H.box(b, M.darkMetal, 1.2, 0.075, 0.05, 0, y, -2.705));
      // farları ızgaraya bağlayan tam genişlik kaş (krom)
      H.box(b, M.chrome, 1.9, 0.03, 0.04, 0, 1.292, -2.702);
      // ön tampon + karter koruması
      H.box(b, M.darkMetal, 2.0, 0.17, 0.1, 0, 0.58, -2.7);
      H.box(b, M.trim, 1.3, 0.05, 0.05, 0, 0.5, -2.72);
      H.box(b, M.darkMetal, 1.0, 0.03, 0.4, 0, 0.42, -2.5, 0.25, 0, 0);
      // tavan işaret lambaları
      [-0.25, 0, 0.25].forEach((x) => H.box(b, M.toprakMarker, 0.06, 0.02, 0.03, x, 1.95, 0.2));
      // kasa içi: taban + boyuna oluklar, ön duvar, kapak iç yüzü
      H.box(b, M.toprakLiner, 1.78, 0.01, 1.64, 0, 1.085, 1.725);
      for (let i = -2; i <= 2; i++) H.box(b, M.trim, 0.07, 0.018, 1.6, i * 0.3, 1.095, 1.725);
      H.box(b, M.toprakLiner, 1.78, 0.37, 0.01, 0, 1.27, 0.866);
      H.box(b, M.toprakLiner, 1.7, 0.33, 0.01, 0, 1.26, 2.543);
      // kasa kapağı kolu + ayrım çizgileri
      H.box(b, M.trim, 0.24, 0.045, 0.012, 0, 1.37, 2.672);
      H.box(b, M.trim, 1.8, 0.014, 0.13, 0, 1.447, 2.608);
      // branda örtülü yük
      ext(M.toprakBranda, [['M', -1.0, 1.09], ['L', -1.0, 1.3], ['Q', -1.02, 1.39, -1.14, 1.4], ['L', -1.56, 1.4], ['Q', -1.68, 1.39, -1.7, 1.3], ['L', -1.7, 1.09], ['L', -1.0, 1.09]], 1.1, 0.04, 6);
      [1.18, 1.52].forEach((z) => H.box(b, M.trim, 1.12, 0.012, 0.04, 0, 1.405, z));
      // arka basamaklı çelik tampon + çeki demiri yuvası
      H.box(b, M.darkMetal, 2.0, 0.24, 0.12, 0, 0.66, 2.7);
      H.box(b, M.trim, 0.56, 0.012, 0.1, 0, 0.785, 2.7);
      H.mirror((s) => H.box(b, M.trim, 0.2, 0.012, 0.1, s * 0.74, 0.785, 2.7));
      H.box(b, M.trim, 0.09, 0.09, 0.1, 0, 0.5, 2.71);
      // boş plaka yuvası (yazısız)
      H.box(b, M.trim, 0.38, 0.2, 0.01, 0, 0.93, 2.674);
      H.box(b, M.white, 0.33, 0.15, 0.01, 0, 0.93, 2.68);
    },
  });
})();
