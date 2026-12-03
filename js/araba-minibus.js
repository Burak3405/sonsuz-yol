/* Sonsuz Yol — Gezgin 63 (klasik kamp minibüsü, ortadan bölünmüş ön camlı) */
(function () {
  'use strict';
  const SY = window.SY;
  const { H, mk, TAU, extrude, shapeFrom } = SY.carKit;

  /* ---------- ölçüler ---------- */
  const BW = 1.76;            // ana kabuk genişliği
  const BEV = 0.1;            // kabuk pahı (profilin en dar dış köşesi ~0.12)
  const E = 0.006;            // üst ton kabuğunun dışa kayması
  const SPLIT = 1.05;         // üst kabuğun alt kesimi (önde renk çizgisi)
  const SEAM = 1.106;         // yanlarda görünen renk çizgisi (pah nedeniyle biraz yukarıda)
  const XL = BW / 2;          // alt ton yan yüzü
  const XU = XL + E;          // üst ton yan yüzü
  const ROOF = 1.94;

  // yan profil, +x = ön (dünyada z = −x)
  const PROF = [
    ['M', -1.98, 0.3],
    ['W', -1.1, 0.35, 0.39, 0.3],
    ['W', 1.3, 0.35, 0.39, 0.3],
    ['L', 1.96, 0.3],
    ['Q', 2.13, 0.3, 2.13, 0.48],
    ['Q', 2.17, 0.76, 2.15, 1.02],     // burun şişkinliği
    ['Q', 2.13, 1.17, 2.07, 1.25],     // ön cam tabanına dönüş
    ['L', 1.93, 1.74],                 // dik ön cam
    ['Q', 1.874, ROOF, 1.62, ROOF],    // tavan ön köşesi
    ['L', -1.78, ROOF],
    ['Q', -2.11, ROOF, -2.13, 1.62],   // tavan arka köşesi (geniş yarıçap)
    ['L', -2.17, 0.62],
    ['Q', -2.183, 0.3, -1.98, 0.3],
  ];
  const OUT = shapeFrom(PROF).getPoints(24);
  const SEG = 12; // kabuk eğri bölütü (üst kabuk zinciri de aynı örneklemeyle)
  const OUT12 = shapeFrom(PROF).getPoints(SEG);

  // ön (+1) / arka (−1) yüzün profil x'i, y yüksekliğinde
  const faceCache = {};
  function faceX(sign, y) {
    const P = faceCache[sign] || (faceCache[sign] = OUT.filter((p) => sign * p.x > 1.9).sort((a, b) => a.y - b.y));
    for (let i = 0; i < P.length - 1; i++) {
      if (y >= P[i].y && y <= P[i + 1].y) {
        const t = (y - P[i].y) / (P[i + 1].y - P[i].y || 1);
        return P[i].x + (P[i + 1].x - P[i].x) * t;
      }
    }
    return y < P[0].y ? P[0].x : P[P.length - 1].x;
  }
  const fz = (y) => -faceX(1, y);   // ön yüzün dünya z'si (negatif)
  const rz = (y) => -faceX(-1, y);  // arka yüzün dünya z'si (pozitif)

  // üst ton kabuğu: profilin SPLIT üstündeki kısmı, E kadar dışa kaydırılmış
  function upperCmds() {
    const P = OUT12, n = P.length;
    let iA = -1, iB = -1;
    for (let i = 0; i < n - 1; i++) {
      const a = P[i], b = P[i + 1];
      if (iA < 0 && a.x > 0 && a.y < SPLIT && b.y >= SPLIT) iA = i;
      else if (iA >= 0 && a.y >= SPLIT && b.y < SPLIT) { iB = i; break; }
    }
    const cut = (a, b) => { const t = (SPLIT - a.y) / (b.y - a.y); return new THREE.Vector2(a.x + (b.x - a.x) * t, SPLIT); };
    const chain = [cut(P[iA], P[iA + 1])].concat(P.slice(iA + 1, iB + 1), [cut(P[iB], P[iB + 1])]);
    const pts = chain.map((p, i) => {
      const a = chain[Math.max(0, i - 1)], b = chain[Math.min(chain.length - 1, i + 1)];
      const tx = b.x - a.x, ty = b.y - a.y, L = Math.hypot(tx, ty) || 1;
      let nx = ty / L, ny = -tx / L;
      if (nx * p.x + ny * (p.y - 1.0) < 0) { nx = -nx; ny = -ny; }
      return [p.x + nx * E, p.y + ny * E];
    });
    pts[0][1] = SPLIT;
    pts[pts.length - 1][1] = SPLIT;
    return pts.map((p, i) => [i ? 'L' : 'M', p[0], p[1]]);
  }

  // köşeleri yuvarlatılmış çokgen → profil komutları (r: sayı ya da köşe başına dizi)
  function roundedPoly(pts, r) {
    const n = pts.length, cmds = [];
    for (let i = 0; i < n; i++) {
      const P = pts[i], A = pts[(i - 1 + n) % n], B = pts[(i + 1) % n];
      const la = Math.hypot(A[0] - P[0], A[1] - P[1]), lb = Math.hypot(B[0] - P[0], B[1] - P[1]);
      const ri = Math.min(Array.isArray(r) ? r[i] : r, la / 2, lb / 2);
      const p1 = [P[0] + ((A[0] - P[0]) / la) * ri, P[1] + ((A[1] - P[1]) / la) * ri];
      const p2 = [P[0] + ((B[0] - P[0]) / lb) * ri, P[1] + ((B[1] - P[1]) / lb) * ri];
      cmds.push([i ? 'L' : 'M', p1[0], p1[1]], ['Q', P[0], P[1], p2[0], p2[1]]);
    }
    return cmds;
  }
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  // düz levha: şekil dünya (x, y) düzleminde, kalınlık z boyunca
  const plate = (cmds, thick) => slab(cmds, thick).rotateY(-Math.PI / 2);
  // pahsız ince levha (pencere, conta): extrude() ile aynı eksenler, çok daha az üçgen
  function slab(cmds, thick) {
    let g = new THREE.ExtrudeGeometry(shapeFrom(cmds), { depth: thick, bevelEnabled: false, curveSegments: 5 });
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    g.translate(0, 0, -thick / 2);
    g.rotateY(Math.PI / 2);
    return g;
  }

  /* ---------- jant: boyalı çelik jant + krom kubbe kapak ---------- */
  SY.WHEEL_STYLES['gezgin-celik'] = function (g, o) {
    const { r, rIn, face, M } = o;
    const steel = M.gezginUst || M.white;
    // göbek ve bijonlar kapağın altında kalır
    [o.hub].concat(o.nuts).forEach((m) => { g.remove(m); m.geometry.dispose(); });
    o.lip.material = steel;
    // hafif çanak çelik yüz
    const disk = new THREE.Mesh(new THREE.CylinderGeometry(rIn * 0.99, rIn * 0.99, 0.016, 40).rotateZ(Math.PI / 2), steel);
    disk.position.x = face - 0.04;
    g.add(disk);
    // preste kabartılmış halka
    const rib = new THREE.Mesh(new THREE.TorusGeometry(rIn * 0.8, 0.013, 5, 36).rotateY(Math.PI / 2), steel);
    rib.position.x = face - 0.032;
    g.add(rib);
    // havalandırma delikleri (koyu)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.004, 8, 1, true).rotateZ(Math.PI / 2), M.trim);
      h.position.set(face - 0.03, Math.cos(a) * rIn * 0.68, Math.sin(a) * rIn * 0.68);
      g.add(h);
    }
    // büyük krom kubbe kapak
    const R = r * 0.42, th = Math.PI * 0.4;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 7, 0, TAU, 0, th).rotateZ(-Math.PI / 2), M.chrome);
    cap.scale.x = 0.48;
    cap.position.x = face - 0.032 - R * Math.cos(th) * 0.48;
    g.add(cap);
    const capRing = new THREE.Mesh(new THREE.TorusGeometry(R * 0.96, 0.007, 4, 28).rotateY(Math.PI / 2), M.chrome);
    capRing.position.x = face - 0.03;
    g.add(capRing);
  };

  /* ---------- motor: hava soğutmalı boxer-4 ----------
     Küçük hacimli dört silindir: rölanti ~850 d/dk → ~28 Hz ateşleme, tepe ~4000 d/dk → ~115 Hz.
     Kare dalga (tek harmonikli, "kutu" gibi boğuk) + %1.4 kaydırılmış ikinci kare dalga → vuruşlu,
     "çatlak" pürüz; yüksek rezonans (q) genizden gelen hırıltı; güçlü ateşleme darbesi takırtı;
     hafif ıslık = soğutma fanının vınlaması. 4 vites. */
  SY.audio.ENGINES.boxer4hava = {
    f0: 28, f1: 112, filt: 0.9, q: 4.2, wave: 'square', whine: 0.3,
    o2: 1.014, o2Gain: 0.5, o3: 0.5, pulse: 0.6, pulseRatio: 0.5, gears: 4, gain: 0.95,
  };

  /* ---------- araç ---------- */
  SY.registerCar({
    id: 'gezgin', name: 'Gezgin 63', tag: 'Kamp Minibüsü', kind: 'klasik',
    desc: 'Acele yok; ev de seninle yolda.',
    vmax: 130, accel: 3.4, engine: 'boxer4hava', stats: { hiz: 38, ivme: 30, ruh: 100 },
    paint: '#3e7cb1', W: 1.8, L: 4.42,
    wheels: { style: 'gezgin-celik', r: 0.33, w: 0.185, x: 0.74, front: -1.3, rear: 1.1 },
    sculpt: { plan: 0.18, tumble: 0.05, glass: 0, tuck: 0.03 },
    caliper: null, // kampana fren
    head: [[-0.49, 0.8, -2.21], [0.49, 0.8, -2.21]], // yontma sonrası far merkezleri
    build(b, M) {
      // ikinci (üst) ton: kullanıcı boyasından bağımsız krem vernik
      M.gezginUst = new THREE.MeshPhysicalMaterial({ color: '#f0e7d2', clearcoat: 1, clearcoatRoughness: 0.03, roughness: 0.35, metalness: 0.1, envMapIntensity: 1.2 });
      M.gezginSinyal = new THREE.MeshStandardMaterial({ color: '#ffb347', emissive: '#ff8a1c', emissiveIntensity: 0.6, roughness: 0.25 });
      M.gezginSorf = new THREE.MeshPhysicalMaterial({ color: '#e06a2c', clearcoat: 1, clearcoatRoughness: 0.05, roughness: 0.4, envMapIntensity: 1.1 });
      const U = M.gezginUst;

      // ana kabuk (alt ton) — sculpt'un sınır kutusu bu
      b.add(mk(extrude(PROF, BW, BEV, SEG), M.paint));
      // üst ton kabuğu (bel çizgisinden tavana)
      b.add(mk(extrude(upperCmds(), BW + 2 * E, BEV, SEG), U));

      /* --- burun: üst tondan inen V paneli (ön yüze izdüşürülmüş ızgara) --- */
      {
        const yt = 0.5, yb = SPLIT + 0.01, c = 0.05;
        const k = 0.66 / (Math.sqrt((yb - yt) ** 2 + c * c) - c);
        const hw = (y) => k * (Math.sqrt((y - yt) ** 2 + c * c) - c);
        const NR = 20, NC = 14, pos = [], nor = [], idx = [];
        for (let i = 0; i <= NR; i++) {
          const y = yt + (yb - yt) * Math.pow(i / NR, 1.4);
          const f = faceX(1, y), d = (faceX(1, y + 0.01) - faceX(1, y - 0.01)) / 0.02, L = Math.hypot(d, 1);
          const w = hw(y);
          for (let j = 0; j <= NC; j++) {
            pos.push(-w + (2 * w * j) / NC, y, -(f + E * 0.7));
            nor.push(0, -d / L, -1 / L);
          }
        }
        for (let i = 0; i < NR; i++) for (let j = 0; j < NC; j++) {
          const a = i * (NC + 1) + j, bb = a + 1, c2 = a + NC + 1, d2 = c2 + 1;
          idx.push(a, c2, bb, bb, c2, d2);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setIndex(idx);
        b.add(new THREE.Mesh(g, U));
        // V'nin üstünde harfsiz, düz krom halka
        H.torus(b, M.chrome, 0.085, 0.014, TAU, 0, 0.87, fz(0.87) - 0.012);
      }

      /* --- ön camlar: ortadan bölünmüş iki düz cam --- */
      {
        const a = Math.atan(0.28), yc = 1.495, xc = 2.07 - 0.28 * (yc - 1.25);
        const ny = Math.sin(a), nz = -Math.cos(a);
        const at = (off) => [yc + ny * (E + off), -xc + nz * (E + off)];
        H.mirror((s) => {
          const [yg, zg] = at(0.004);
          b.add(mk(plate(roundedPoly(rect(-0.36, -0.24, 0.36, 0.24), 0.08), 0.012), M.trim, s * 0.385, yg, zg, a, 0, 0));
          const [yw, zw] = at(0.009);
          b.add(mk(plate(roundedPoly(rect(-0.335, -0.215, 0.335, 0.215), 0.06), 0.01), M.glass, s * 0.385, yw, zw, a, 0, 0));
          // silecek (park hâlinde)
          const [ys, zs] = at(0.018);
          H.box(b, M.trim, 0.4, 0.012, 0.012, s * 0.2, ys - 0.2, zs - 0.06, a, 0, s * 0.08);
        });
        // tavan tepesindeki temiz hava ızgarası
        const t = 0.3, P0 = [1.93, 1.74], P1 = [1.874, ROOF], P2 = [1.62, ROOF];
        const px = (1 - t) ** 2 * P0[0] + 2 * t * (1 - t) * P1[0] + t * t * P2[0];
        const py = (1 - t) ** 2 * P0[1] + 2 * t * (1 - t) * P1[1] + t * t * P2[1];
        const tx = 2 * (1 - t) * (P1[0] - P0[0]) + 2 * t * (P2[0] - P1[0]), ty = 2 * (1 - t) * (P1[1] - P0[1]) + 2 * t * (P2[1] - P1[1]);
        const tl = Math.hypot(tx, ty), nx2 = ty / tl, ny2 = -tx / tl;
        H.box(b, M.trim, 1.24, 0.03, 0.012, 0, py + ny2 * (E + 0.004), -(px + nx2 * (E + 0.004)), Math.atan2(-tx, ty), 0, 0);
      }

      /* --- far, sinyal, tampon --- */
      H.mirror((s) => {
        const y = 0.8, z = fz(y);
        b.add(mk(new THREE.CylinderGeometry(0.14, 0.168, 0.06, 28), M.paint, s * 0.6, y, z - 0.012, -Math.PI / 2, 0, 0));
        H.cyl(b, M.head, 0.112, 0.112, 0.03, 24, s * 0.6, y, z - 0.05, Math.PI / 2, 0, 0);
        H.torus(b, M.chrome, 0.124, 0.016, TAU, s * 0.6, y, z - 0.052);
        // küçük yuvarlak sinyal
        const ys = 1.0, zs = fz(ys);
        b.add(mk(new THREE.CylinderGeometry(0.05, 0.058, 0.03, 18), M.paint, s * 0.68, ys, zs - 0.006, -Math.PI / 2, 0, 0));
        H.cyl(b, M.gezginSinyal, 0.038, 0.038, 0.024, 16, s * 0.68, ys, zs - 0.03, Math.PI / 2, 0, 0);
        H.torus(b, M.chrome, 0.042, 0.007, TAU, s * 0.68, ys, zs - 0.034);
      });
      const bumper = (x0, x1) => b.add(mk(extrude(roundedPoly(rect(x0, 0.32, x1, 0.43), 0.045), 1.74, 0.03, 4), M.chrome));
      bumper(2.06, 2.2);
      bumper(-2.24, -2.1);
      H.mirror((s) => {
        [[-2.13, -1], [2.17, 1]].forEach(([z, d]) => {
          // köşeye kıvrılan uç + dikme
          H.box(b, M.chrome, 0.2, 0.1, 0.06, s * 0.89, 0.375, z - d * 0.06, 0, d * s * 0.62, 0);
          H.cyl(b, M.chrome, 0.022, 0.022, 0.17, 12, s * 0.5, 0.425, z + d * 0.07, 0, 0, 0);
          b.add(mk(new THREE.SphereGeometry(0.024, 12, 6), M.chrome, s * 0.5, 0.51, z + d * 0.07));
        });
      });

      /* --- yan camlar (Samba sırası) --- */
      const winY0 = 1.28, winY1 = 1.74;
      const sideWin = (pts, r, grow = 0.016) => {
        const gp = pts.map(([x, y]) => [x + Math.sign(x - pts.reduce((m, p) => m + p[0], 0) / pts.length) * grow, y + Math.sign(y - (winY0 + winY1) / 2) * grow]);
        H.mirror((s) => {
          b.add(mk(slab(roundedPoly(gp, Array.isArray(r) ? r.map((v) => v + grow) : r + grow), 0.012), M.trim, s * (XU + 0.001), 0, 0));
          b.add(mk(slab(roundedPoly(pts, r), 0.01), M.glass, s * (XU + 0.004), 0, 0));
        });
      };
      const xf = (y) => 1.93 - 0.28 * (y - 1.28);
      sideWin([[1.16, winY0], [xf(winY0), winY0], [xf(winY1), winY1], [1.16, winY1]], 0.05);
      [[0.98, 0.48], [0.36, -0.14], [-0.26, -0.76], [-0.88, -1.38]].forEach(([x0, x1]) => sideWin(rect(x0, winY0, x1, winY1), 0.055));
      sideWin([[-1.5, winY0], [-1.98, winY0], [-1.98, winY1], [-1.5, winY1]], [0.05, 0.06, 0.2, 0.05]);
      // kabin camında havalandırma kanadı çıtası
      H.mirror((s) => H.box(b, M.chrome, 0.012, winY1 - winY0, 0.014, s * (XU + 0.008), (winY0 + winY1) / 2, -1.66));

      /* --- tavan kenarı pencereleri (pahın ortasına teğet) --- */
      {
        const th = Math.PI / 4, xm = XU - BEV + BEV * Math.cos(th), ym = ROOF + E - 0.85 * BEV * (1 - Math.sin(th));
        // pah eğrisi (x = d/2 + b·cosθ, y = tavan − 0.85b(1 − sinθ)) üzerinde dışa normal
        const nx = 0.85 * BEV * Math.cos(th), ny = BEV * Math.sin(th), nl = Math.hypot(nx, ny);
        const n = [nx / nl, ny / nl];
        const ang = Math.atan2(n[1], n[0]);
        [[0.73, 0.4], [0.11, 0.4], [-0.51, 0.4], [-1.13, 0.4]].forEach(([xc, len]) => {
          H.mirror((s) => {
            H.box(b, M.trim, 0.008, 0.09, len + 0.04, s * (xm + n[0] * 0.006), ym + n[1] * 0.006, -xc, 0, 0, s * ang);
            H.box(b, M.glass, 0.008, 0.07, len, s * (xm + n[0] * 0.01), ym + n[1] * 0.01, -xc, 0, 0, s * ang);
          });
        });
      }

      /* --- bel çizgisinde krom şerit, kapı çizgileri, kollar --- */
      // (z boyunca önceden bölünmüş kutu: sculpt'un 0.14 m sıklaştırması gereksiz kıymık üretmesin)
      H.mirror((s) => b.add(mk(new THREE.BoxGeometry(0.01, 0.034, 4.04, 1, 1, 30), M.chrome, s * (XL + 0.009), SEAM, 0.01)));
      const groove = (s, xp, y0, y1) => {
        // renk çizgisinin altı/üstü farklı yüzeyde
        if (y0 < SEAM - 0.02) H.box(b, M.trim, 0.006, Math.min(y1, SEAM) - y0, 0.008, s * (XL + 0.0015), (y0 + Math.min(y1, SEAM)) / 2, -xp);
        if (y1 > SEAM + 0.02) H.box(b, M.trim, 0.006, y1 - Math.max(y0, SEAM), 0.008, s * (XU + 0.0015), (y1 + Math.max(y0, SEAM)) / 2, -xp);
      };
      const hgroove = (s, x0, x1, y) => H.box(b, M.trim, 0.006, 0.008, Math.abs(x1 - x0), s * ((y > SEAM ? XU : XL) + 0.0015), y, -(x0 + x1) / 2);
      H.mirror((s) => {
        // kabin kapısı
        groove(s, 1.97, 0.8, 1.25);
        groove(s, 1.12, 0.8, 1.8);
        hgroove(s, 1.12, 1.97, 0.8);
        hgroove(s, 1.12, 1.815, 1.8);
        // ön kenar ön cam eğiminde (A direğinin hemen arkası)
        H.box(b, M.trim, 0.006, Math.hypot(0.155, 0.55), 0.008, s * (XU + 0.0015), 1.525, -1.8925, Math.atan(0.155 / 0.55), 0, 0);
        H.box(b, M.chrome, 0.016, 0.024, 0.11, s * (XU + 0.008), 1.2, -1.24);
        // arka çeyrek: motor hava alığı panjurları
        for (let i = 0; i < 7; i++) H.box(b, M.trim, 0.008, 0.014, 0.34, s * (XL + 0.002), 0.82 + i * 0.034, 1.78);
      });
      // sağ yan (+x): ikiz kargo kapısı
      groove(1, 1.04, 0.66, 1.8);
      groove(1, 0.42, 0.34, 1.8);
      groove(1, -0.2, 0.34, 1.8);
      hgroove(1, -0.2, 1.04, 1.8);
      H.box(b, M.chrome, 0.016, 0.024, 0.11, XU + 0.008, 1.2, -0.5);
      H.box(b, M.chrome, 0.016, 0.024, 0.11, XU + 0.008, 1.2, -0.34);
      // sol yan (−x): sabit panel çizgisi
      groove(-1, -0.2, 0.34, 1.8);

      /* --- aynalar (uzun kollu, yuvarlak) --- */
      H.mirror((s) => {
        // kapı menteşesinden dışa-yukarı uzanan kol
        H.cyl(b, M.chrome, 0.007, 0.007, 0.13, 8, s * (XU + 0.035), 1.35, -1.95, 0, 0, -s * 0.64);
        b.add(mk(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 20), M.chrome, s * (XU + 0.075), 1.42, -1.95, Math.PI / 2, 0, 0));
        b.add(mk(new THREE.CylinderGeometry(0.043, 0.043, 0.006, 20), M.glass, s * (XU + 0.075), 1.42, -1.938, Math.PI / 2, 0, 0));
      });

      /* --- arka --- */
      {
        const tilt = -Math.atan(0.04);
        // arka cam
        const yw = 1.43, zw = rz(yw) + E;  // büyük, köşeleri yuvarlak arka cam
        b.add(mk(plate(roundedPoly(rect(-0.645, -0.205, 0.645, 0.205), 0.11), 0.012), M.trim, 0, yw, zw + 0.001, tilt, 0, 0));
        b.add(mk(plate(roundedPoly(rect(-0.62, -0.18, 0.62, 0.18), 0.09), 0.01), M.glass, 0, yw, zw + 0.0055, tilt, 0, 0));
        // motor kapağı çerçevesi
        const lz = (y) => rz(y) + 0.002;
        const yl0 = 0.47, yl1 = 0.98, xl = 0.58;
        H.box(b, M.trim, xl * 2, 0.008, 0.006, 0, yl1, lz(yl1), tilt);
        H.box(b, M.trim, xl * 2, 0.008, 0.006, 0, yl0, lz(yl0), tilt);
        H.mirror((s) => H.box(b, M.trim, 0.008, yl1 - yl0, 0.006, s * xl, (yl0 + yl1) / 2, lz((yl0 + yl1) / 2), tilt));
        // panjur: koyu zemin + gövde renginde eğik çıtalar
        H.box(b, M.trim, 0.86, 0.15, 0.006, 0, 0.865, lz(0.865) + 0.001, tilt);
        for (let i = 0; i < 6; i++) {
          const y = 0.805 + i * 0.024;
          H.box(b, M.paint, 0.88, 0.013, 0.02, 0, y, lz(y) + 0.008, tilt - 0.5);
        }
        // kapak kolu + kilit
        H.box(b, M.chrome, 0.16, 0.028, 0.024, 0, 0.72, lz(0.72) + 0.01, tilt);
        H.cyl(b, M.chrome, 0.016, 0.016, 0.02, 12, 0, 0.72, lz(0.72) + 0.025, Math.PI / 2, 0, 0);
        // plaka (yazısız) + plaka lambası kapağı
        H.box(b, M.trim, 0.42, 0.14, 0.008, 0, 0.575, lz(0.575) + 0.003, tilt);
        H.box(b, M.white, 0.4, 0.12, 0.008, 0, 0.575, lz(0.575) + 0.006, tilt);
        H.box(b, M.chrome, 0.16, 0.03, 0.05, 0, 0.66, lz(0.66) + 0.02, tilt);
        // küçük oval stop lambaları (gövde renkli yuva üstünde)
        H.mirror((s) => {
          const y = 0.93, z = rz(y);
          const pod = new THREE.CylinderGeometry(0.062, 0.072, 0.04, 22).rotateX(Math.PI / 2).scale(1, 1.6, 1);
          b.add(mk(pod, M.paint, s * 0.68, y, z + 0.012));
          const lamp = new THREE.CylinderGeometry(0.048, 0.048, 0.03, 22).rotateX(Math.PI / 2).scale(1, 1.65, 1);
          b.add(mk(lamp, M.tail, s * 0.68, y, z + 0.04));
        });
        // egzoz
        H.cyl(b, M.chrome, 0.028, 0.03, 0.16, 14, -0.42, 0.27, 2.16, Math.PI / 2, 0, 0);
        H.cyl(b, M.trim, 0.02, 0.02, 0.01, 12, -0.42, 0.27, 2.243, Math.PI / 2, 0, 0);
      }

      /* --- tavan bagajı + sörf tahtası --- */
      {
        // yontulmayan alt grup: sculpt yalnız gövdenin doğrudan mesh çocuklarını işler; bagajın
        // uzun boruları böylece sıklaştırılmaz. Konumlar tavandaki içe eğimle (×(1 − tumble)) verilir.
        const top = new THREE.Group();
        b.add(top);
        const yR = 2.04, zr0 = -1.5, zr1 = 1.66, rx = 0.66;
        H.mirror((s) => {
          H.cyl(top, M.chrome, 0.014, 0.014, zr1 - zr0, 10, s * rx, yR, (zr0 + zr1) / 2, Math.PI / 2, 0, 0);
          [-1.45, -0.75, 0, 0.8, 1.58].forEach((z) => H.cyl(top, M.chrome, 0.01, 0.012, yR - ROOF + 0.01, 8, s * rx, (yR + ROOF) / 2, z));
        });
        [-1.15, -0.62, -0.08, 0.46, 1.0].forEach((z) => H.cyl(top, M.darkMetal, 0.011, 0.011, rx * 2, 8, 0, yR, z, 0, 0, Math.PI / 2));
        // ön/arka uç boruları, köşelerde kıvrık
        [[zr0, -1], [zr1, 1]].forEach(([z, d]) => {
          H.cyl(top, M.chrome, 0.014, 0.014, rx * 2 - 0.16, 10, 0, yR, z + d * 0.08, 0, 0, Math.PI / 2);
          H.mirror((s) => top.add(mk(new THREE.TorusGeometry(0.08, 0.014, 6, 8, Math.PI / 2), M.chrome, s * (rx - 0.08), yR, z, Math.PI / 2, 0, d > 0 ? (s > 0 ? 0 : Math.PI / 2) : (s > 0 ? -Math.PI / 2 : Math.PI))));
        });
        // sörf tahtası (sivri burun öne)
        const board = extrude([
          ['M', -1.12, 0], ['Q', -1.14, 0.24, -0.8, 0.26], ['Q', 0.25, 0.31, 0.8, 0.17],
          ['Q', 1.12, 0.07, 1.16, 0], ['Q', 1.12, -0.07, 0.8, -0.17], ['Q', 0.25, -0.31, -0.8, -0.26], ['Q', -1.14, -0.24, -1.12, 0],
        ], 0.05, 0.02, 8).rotateZ(-Math.PI / 2);
        top.add(mk(board, M.gezginSorf, 0.1, yR + 0.04, -0.06));
        H.box(top, U, 0.07, 0.004, 2.1, 0.1, yR + 0.066, -0.08);
        // bağlama kayışları
        [-0.62, 0.46].forEach((z) => H.box(top, M.trim, 0.6, 0.008, 0.05, 0.1, yR + 0.067, z));
      }
    },
  });
})();
