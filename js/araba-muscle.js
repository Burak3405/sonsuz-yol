/* Sonsuz Yol — Yaban 69 (muscle car)
   Geç 60'lar fastback ruhu: uzun düz kaput, ortada kepçe, iki yanda mat siyah şerit;
   ön camdan kuyruğa inen tavan ve arka camda panjur; kesik (Kamm) kuyruk, içe gömük
   arka panelde her yanda üç dikey stop; derin siyah ızgara ağzında dört yuvarlak far. */
(function () {
  'use strict';
  const SY = window.SY;
  const { H, mk, TAU, extrude } = SY.carKit;
  const PI = Math.PI;

  /* ---------- 60'ların derin çanak, 5 yuvalı parlak çelik jantı ---------- */
  SY.WHEEL_STYLES['yaban-celik'] = function (g, o) {
    const { r, rIn, face, M } = o;
    // tabanın bijonlarını kaldır; göbek kapağının çevresine yeniden dizilecekler
    o.nuts.forEach((n) => { g.remove(n); n.geometry.dispose(); });
    g.remove(o.hub);
    o.hub.geometry.dispose();
    const dep = 0.05; // yuvalı yüzün dış dudaktan derinliği (çanak)
    // yuvalı yüz levhası: daire + 5 radyal (stadyum) yuva
    const R0 = rIn * 0.84;
    const sh = new THREE.Shape();
    sh.absarc(0, 0, R0, 0, TAU, false);
    const a0 = rIn * 0.38, a1 = rIn * 0.66, hw = rIn * 0.085;
    for (let i = 0; i < 5; i++) {
      const t = (i / 5) * TAU + PI / 5, c = Math.cos(t), s = Math.sin(t);
      const hole = new THREE.Path();
      hole.absarc(c * a0, s * a0, hw, t + PI / 2, t + PI * 1.5, false);
      hole.absarc(c * a1, s * a1, hw, t - PI / 2, t + PI / 2, false);
      sh.holes.push(hole);
    }
    const pg = new THREE.ExtrudeGeometry(sh, { depth: 0.016, bevelEnabled: false, curveSegments: 12 });
    pg.rotateY(PI / 2);
    M.yabanCelik = M.yabanCelik || new THREE.MeshStandardMaterial({ color: '#eceef2', metalness: 0.7, roughness: 0.24, envMapIntensity: 1.25 });
    g.add(mk(pg, M.yabanCelik, face - dep - 0.012));
    // çanak: yüzden dış dudağa açılan konik krom halka (lathe)
    const ring = [
      new THREE.Vector2(R0 - 0.004, face - dep),
      new THREE.Vector2(R0 + 0.006, face - dep + 0.004),
      new THREE.Vector2(rIn * 0.93, face - 0.012),
      new THREE.Vector2(rIn * 0.985, face - 0.002),
      new THREE.Vector2(rIn * 1.0, face - 0.014),
    ].reverse(); // sıra: yüzü dışa (+x) ve merkeze baksın

    // LatheGeometry y ekseni etrafında döner: (yarıçap, eksen) → ekseni x'e çevir
    const lg = new THREE.LatheGeometry(ring, 48);
    lg.rotateZ(-PI / 2);
    g.add(new THREE.Mesh(lg, M.chrome));
    // göbek kapağı (krom kubbe) + 5 bijon
    const cap = new THREE.Mesh(new THREE.SphereGeometry(rIn * 0.26, 24, 8, 0, TAU, 0, PI * 0.36).rotateZ(-PI / 2), M.chrome);
    cap.scale.x = 0.7;
    cap.position.x = face - dep - 0.018;
    g.add(cap);
    for (let i = 0; i < 5; i++) {
      const t = (i / 5) * TAU;
      g.add(mk(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 6).rotateZ(PI / 2), M.chrome, face - dep + 0.006, Math.cos(t) * rIn * 0.3, Math.sin(t) * rIn * 0.3));
    }
  };

  /* ---------- büyük blok V8: kalın, düzensiz ("lop"lu) rölanti ----------
     f0/f1 Aurora'nın v8'inden (34/118) belirgin düşük: büyük hacim, düşük devir.
     filt < 1 + q yüksek → koyu ama boğazdan gelen rezonanslı homurtu.
     pulse 0.62, pulseRatio 0.25 → rölantide ~9 Hz'lik kesik kesik "lop lop" (sert kam);
     o2 daha fazla detune (1.013) + yüksek o2Gain → iki sıra silindirin pürüzlü vuruşması.
     4 vites (klasik dört ileri) → her viteste devir daha uzun süpürülür. */
  SY.audio.ENGINES['v8muscle'] = {
    f0: 26, f1: 98, filt: 0.8, q: 3.4, wave: 'sawtooth', whine: 0,
    o2: 1.013, o2Gain: 0.55, o3: 0.5, pulse: 0.62, pulseRatio: 0.25, gears: 4, gain: 1.15,
  };

  // düz çizgi parçası boyunca ince "şerit" profili (cam/çıta kaplaması için)
  function band(x0, y0, x1, y1, off, th) {
    let nx = y1 - y0, ny = x0 - x1;
    const l = Math.hypot(nx, ny);
    nx /= l; ny /= l;
    if (ny < 0) { nx = -nx; ny = -ny; }
    return [
      ['M', x0 + nx * off, y0 + ny * off], ['L', x1 + nx * off, y1 + ny * off],
      ['L', x1 - nx * th, y1 - ny * th], ['L', x0 - nx * th, y0 - ny * th], ['L', x0 + nx * off, y0 + ny * off],
    ];
  }
  // dışbükey çokgeni (saat yönü tersine) d kadar dışa kaydır
  function grow(pts, d) {
    const n = pts.length, out = [];
    for (let i = 0; i < n; i++) {
      const p = pts[(i + n - 1) % n], q = pts[i], s = pts[(i + 1) % n];
      const e1 = [q[0] - p[0], q[1] - p[1]], e2 = [s[0] - q[0], s[1] - q[1]];
      const l1 = Math.hypot(e1[0], e1[1]), l2 = Math.hypot(e2[0], e2[1]);
      const n1 = [e1[1] / l1, -e1[0] / l1], n2 = [e2[1] / l2, -e2[0] / l2];
      const bx = n1[0] + n2[0], by = n1[1] + n2[1], dot = 1 + n1[0] * n2[0] + n1[1] * n2[1];
      out.push([q[0] + (bx * d) / dot, q[1] + (by * d) / dot]);
    }
    return out;
  }
  // kabinin düz yan yüzüne oturan, dışa bakan tek yüzlü levha (s: +1 sağ, −1 sol)
  function sidePlate(pts, hole, s) {
    const v = (p) => new THREE.Vector2(s * p[0], p[1]);
    const sh = new THREE.Shape(pts.map(v));
    if (hole) sh.holes.push(new THREE.Path(hole.map(v)));
    return new THREE.ShapeGeometry(sh).rotateY((s * PI) / 2);
  }

  SY.registerCar({
    id: 'yaban', name: 'Yaban 69', tag: 'Muscle Car', kind: 'spor',
    desc: 'Gürleyen bir kalp, ufka çizilmiş bir isyan.',
    vmax: 250, accel: 7.2, engine: 'v8muscle', stats: { hiz: 82, ivme: 80, ruh: 97 },
    paint: '#d4561c', W: 1.86, L: 4.8,
    wheels: { style: 'yaban-celik', r: 0.35, w: 0.28, x: 0.78, front: -1.4, rear: 1.35 },
    sculpt: { plan: 0.08, tumble: 0.05, glass: 0.14, tuck: 0.05 }, caliper: null, // kampana fren
    head: [[-0.61, 0.6, -2.35], [0.61, 0.6, -2.35]],
    build(b, M) {
      // ana kabuk: köpekbalığı burnu + gömük ızgara ağzı, düz kaput, arka çamurlukta kalça,
      // kısa güverte, ördek kuyruğu, içe gömük arka panel
      b.add(mk(extrude([
        ['M', -2.27, 0.22], ['W', -1.35, 0.35, 0.43, 0.22], ['W', 1.4, 0.35, 0.43, 0.22],
        ['L', 2.22, 0.22], ['Q', 2.37, 0.225, 2.38, 0.34], ['L', 2.39, 0.44], ['L', 2.31, 0.47],
        ['L', 2.31, 0.72], ['L', 2.4, 0.755], ['Q', 2.45, 0.8, 2.3, 0.868],
        ['Q', 1.6, 0.893, 0.8, 0.91], ['L', -0.7, 0.91], ['Q', -1.1, 0.91, -1.45, 0.975],
        ['L', -2.18, 0.99], ['Q', -2.4, 1.0, -2.37, 0.91], ['L', -2.3, 0.84], ['L', -2.3, 0.47],
        ['L', -2.36, 0.44], ['Q', -2.37, 0.22, -2.27, 0.22],
      ], 1.86, 0.045, 12), M.paint));

      // kabin (boya): ön cam → tavan → fastback → güverte
      const CW = 1.5;
      b.add(mk(extrude([
        ['M', 0.91, 0.86], ['L', 0.05, 1.236], ['Q', -0.08, 1.285, -0.3, 1.285], ['L', -0.5, 1.282],
        ['Q', -0.6, 1.279, -0.7, 1.255], ['L', -1.9, 0.985], ['L', -1.92, 0.86], ['L', 0.91, 0.86],
      ], CW, 0.06, 12), M.paint));
      // ön cam ve arka cam (kabinin düz üst yüzeyinde ince cam şeritler)
      // (altlarında biraz daha geniş krom çerçeve)
      H.ext(b, M.chrome, band(0.8, 0.909, 0.04, 1.24, 0.004, 0.03), CW - 0.13, 0.01);
      H.ext(b, M.glass, band(0.79, 0.913, 0.06, 1.232, 0.008, 0.03), CW - 0.18, 0.01);
      H.ext(b, M.chrome, band(-0.765, 1.2405, -1.775, 1.013, 0.003, 0.03), 1.18, 0.01);
      H.ext(b, M.glass, band(-0.78, 1.237, -1.76, 1.0165, 0.007, 0.03), 1.14, 0.01);
      // arka cam panjuru: yatay ince çıtalar + iki yan ray
      const fb = (t) => [-0.82 - t * 0.9, 1.228 - t * 0.2025];
      for (let i = 0; i < 8; i++) {
        const [px, py] = fb(0.04 + i * 0.125);
        H.box(b, M.trim, 1.16, 0.01, 0.062, 0, py + 0.02, -px, 0.27, 0, 0);
      }
      H.mirror((s) => H.ext(b, M.trim, band(-0.8, 1.2325, -1.74, 1.021, 0.026, 0.03), 0.03, 0.008, s * 0.58, 0, 0));

      // yan camlar: krom çerçeve + cam (kabinin düz yan yüzünde)
      const win = [[0.53, 0.95], [-0.02, 1.19], [-0.12, 1.215], [-0.56, 1.215], [-1.05, 1.102], [-1.2, 0.99], [-0.75, 0.955]];
      H.mirror((s) => {
        b.add(mk(sidePlate(grow(win, 0.018), grow(win, -0.006), s), M.chrome, s * (CW / 2 + 0.008)));
        b.add(mk(sidePlate(win, null, s), M.glass, s * (CW / 2 + 0.013)));
        // kapı camı ile üçgen cam arasındaki krom ayraç
        H.box(b, M.chrome, 0.012, 0.25, 0.016, s * (CW / 2 + 0.014), 1.08, 0.34, 0.12, 0, 0);
      });

      // kaput kepçesi (ortada) + ağzı
      H.ext(b, M.paint, [
        ['M', 1.58, 0.86], ['L', 1.58, 0.955], ['Q', 1.52, 0.968, 1.3, 0.958], ['L', 0.98, 0.92], ['L', 0.98, 0.86], ['L', 1.58, 0.86],
      ], 0.44, 0.022);
      H.box(b, M.trim, 0.34, 0.05, 0.02, 0, 0.928, -1.585);
      // kaputun iki yanında mat siyah şeritler (kaput eğrisini izler)
      const hood = (dy) => [[2.3, 0.868 + dy], [1.6, 0.893 + dy], [0.8, 0.91 + dy]];
      const ht = hood(0.006), hb = hood(-0.03);
      const stripe = [['M', ht[0][0], ht[0][1]], ['Q', ht[1][0], ht[1][1], ht[2][0], ht[2][1]], ['L', hb[2][0], hb[2][1]],
        ['Q', hb[1][0], hb[1][1], hb[0][0], hb[0][1]], ['L', ht[0][0], ht[0][1]]];
      H.mirror((s) => {
        b.add(mk(extrude(stripe, 0.2, 0.004, 8), M.trim, s * 0.4));
        // kaput pimleri
        H.cyl(b, M.chrome, 0.018, 0.018, 0.012, 12, s * 0.62, 0.877, -2.12);
      });

      // ön: derin siyah ızgara, dört yuvarlak far, ince krom tampon
      H.box(b, M.trim, 1.66, 0.25, 0.02, 0, 0.595, -2.318);
      for (let i = 0; i < 6; i++) H.box(b, M.darkMetal, 1.0, 0.008, 0.01, 0, 0.51 + i * 0.034, -2.33);
      H.mirror((s) => {
        H.cyl(b, M.head, 0.085, 0.085, 0.04, 24, s * 0.66, 0.6, -2.335, PI / 2, 0, 0);
        H.torus(b, M.chrome, 0.094, 0.012, TAU, s * 0.66, 0.6, -2.356, 0, 0, 0);
        H.cyl(b, M.head, 0.058, 0.058, 0.04, 20, s * 0.4, 0.6, -2.335, PI / 2, 0, 0);
        H.torus(b, M.chrome, 0.066, 0.01, TAU, s * 0.4, 0.6, -2.356, 0, 0, 0);
      });
      H.ext(b, M.chrome, [['M', 2.36, 0.4], ['L', 2.43, 0.405], ['Q', 2.46, 0.435, 2.43, 0.465], ['L', 2.35, 0.47], ['L', 2.36, 0.4]], 1.74, 0.02);
      H.box(b, M.trim, 1.3, 0.05, 0.12, 0, 0.25, -2.3); // ön spoyler dudağı

      // yan: arka teker önünde sahte hava girişi, kapı kolu, yarış aynası, eşik
      H.mirror((s) => {
        b.add(mk(extrude([['M', -0.5, 0.7], ['Q', -0.72, 0.745, -0.86, 0.75], ['L', -0.86, 0.6], ['Q', -0.7, 0.63, -0.5, 0.7]], 0.03, 0.006, 8), M.trim, s * 0.93));
        H.box(b, M.chrome, 0.02, 0.012, 0.3, s * 0.945, 0.676, 0.68, -0.05, 0, 0);
        H.box(b, M.chrome, 0.02, 0.016, 0.1, s * 0.94, 0.82, -0.05);
        H.box(b, M.paint, 0.07, 0.055, 0.12, s * 0.935, 0.955, -0.64);
        H.box(b, M.glass, 0.058, 0.044, 0.01, s * 0.935, 0.955, -0.581);
        H.box(b, M.trim, 0.024, 0.03, 0.04, s * 0.9, 0.925, -0.64);
        // alt yan şerit (mat siyah, teker kemerleri arasında)
        H.box(b, M.trim, 0.012, 0.035, 1.78, s * 0.932, 0.45, -0.03);
        H.box(b, M.trim, 0.03, 0.06, 1.84, s * 0.925, 0.27, -0.02);
      });

      // arka: içe gömük panel, her yanda üç dikey stop, ortada yakıt kapağı, krom tampon, egzoz
      H.box(b, M.trim, 1.5, 0.27, 0.01, 0, 0.655, 2.304);
      // panelin ince krom çerçevesi
      H.box(b, M.chrome, 1.53, 0.014, 0.014, 0, 0.792, 2.306);
      H.box(b, M.chrome, 1.53, 0.014, 0.014, 0, 0.518, 2.306);
      H.mirror((s) => H.box(b, M.chrome, 0.014, 0.288, 0.014, s * 0.758, 0.655, 2.306));
      H.mirror((s) => {
        for (let i = 0; i < 3; i++) H.box(b, M.tail, 0.094, 0.16, 0.03, s * (0.3 + i * 0.15), 0.655, 2.318);
        H.cyl(b, M.chrome, 0.042, 0.042, 0.16, 16, s * 0.55, 0.27, 2.36, PI / 2, 0, 0);
        H.cyl(b, M.trim, 0.032, 0.032, 0.02, 14, s * 0.55, 0.27, 2.435, PI / 2, 0, 0);
      });
      H.cyl(b, M.chrome, 0.07, 0.07, 0.02, 24, 0, 0.655, 2.315, PI / 2, 0, 0);
      H.torus(b, M.darkMetal, 0.072, 0.008, TAU, 0, 0.655, 2.326);
      H.ext(b, M.chrome, [['M', -2.34, 0.4], ['L', -2.41, 0.405], ['Q', -2.44, 0.435, -2.41, 0.465], ['L', -2.33, 0.47], ['L', -2.34, 0.4]], 1.76, 0.02);
    },
  });
})();
