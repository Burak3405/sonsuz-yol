/* Sonsuz Yol — Zirve S (spor coupé)
   Arkadan motorlu klasik coupé ruhu: alçak kaputun iki yanında yükselen çamurluklar ve
   onların üstüne oturan yuvarlak farlar (halka + dört nokta LED), ızgarasız burun ve altta
   üç hava girişi; ön camdan kuyruğa kesintisiz inen tavan ("flyline"), arkada belirgin
   genişleyen kalçalar, tam genişlikte ince stop çubuğu, motor kapağında ızgara çıtaları ve
   kalkık "ördek kuyruğu" spoyler.

   Gövde biçimi kendi bükümüyle (F) verilir: cars.js'teki sculpt yalnız x'i ölçekler; burada
   ayrıca kaputun ortası çamurlukların arasına çöker (y), burun planda yuvarlanır (z) ve
   kalçalar arka teker çevresinde dışa şişer. Tüm parçalar build() sonunda aynı F'den geçer
   (normaller Jacobian'ın ters-transpozuyla), bu yüzden def.sculpt sıfırdır. */
(function () {
  'use strict';
  const SY = window.SY;
  const { H, mk, TAU, extrude, remeshPlanar } = SY.carKit;
  const PI = Math.PI;

  const sst = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10); };

  /* ---------- gövde bükümü F: (x, y, z) → out ---------- */
  const HW = 0.88; // ana kabuğun yarı genişliği
  function F(x, y, z, out) {
    const pl = sst(0.4, 1.02, Math.abs(z) / 2.26);
    const plan = 1 - (z < 0 ? 0.13 : 0.09) * pl * pl; // uçlarda planda daralma (burun daha yuvarlak)
    const tum = 1 - 0.06 * sst(0.55, 0.98, y); // omuzda içe eğim
    const tuck = 1 - 0.05 * sst(0.5, 0.12, y); // etekte içe kıvrım
    const gh = 1 - 0.15 * sst(0.93, 1.32, y); // kabin tavana doğru daralır
    const rs = 1 - 0.06 * sst(0.74, 1.08, y) * sst(0.1, 1.2, z); // arkada omuzlar ve tavan daha yuvarlak
    // arka kalçalar: kapının arkasından başlayıp arka teker çevresinde dışa şişer
    const hip = 0.08 * sst(-0.15, 0.75, z) * (1 - 0.6 * sst(1.5, 2.3, z)) * sst(0.22, 0.48, y) * (1 - sst(0.74, 1.08, y));
    // ön çamurluklarda hafif kabarma
    const flare = 0.026 * sst(-2.1, -1.55, z) * (1 - sst(-1.0, -0.35, z)) * sst(0.25, 0.45, y) * (1 - sst(0.8, 0.95, y));
    const ax = Math.abs(x);
    // kaput, çamurlukların arasında çöker (burunda derin, ön camda sıfır)
    const dip = 0.09 * (1 - sst(-1.95, -0.8, z)) * (1 - sst(0.22, 0.62, ax)) * sst(0.3, 0.68, y);
    // burun planda yuvarlanır: dış kenarlar geriye çekilir
    const q = Math.min(1, (x / HW) * (x / HW));
    // burun planda yuvarlanır (dış kenarlar geriye), kuyruk köşeleri hafifçe öne
    const zb = 0.12 * sst(-1.55, -2.26, z) * q - 0.05 * sst(1.6, 2.3, z) * q;
    out[0] = x * plan * tum * tuck * gh * rs * (1 + hip + flare);
    out[1] = y - dip;
    out[2] = z + zb;
    return out;
  }

  // F'nin Jacobian'ı ile normal dönüşümü: n' ∝ (j2×j3)nx + (j3×j1)ny + (j1×j2)nz
  const _p = [0, 0, 0], _m = [0, 0, 0], _J = new Float64Array(9);
  function jac(x, y, z) {
    const h = 1e-3;
    F(x + h, y, z, _p); F(x - h, y, z, _m);
    for (let k = 0; k < 3; k++) _J[k] = (_p[k] - _m[k]) / (2 * h);
    F(x, y + h, z, _p); F(x, y - h, z, _m);
    for (let k = 0; k < 3; k++) _J[3 + k] = (_p[k] - _m[k]) / (2 * h);
    F(x, y, z + h, _p); F(x, y, z - h, _m);
    for (let k = 0; k < 3; k++) _J[6 + k] = (_p[k] - _m[k]) / (2 * h);
    return _J;
  }
  function warpNormal(J, nx, ny, nz, out) {
    const a = J, ax = a[0], ay = a[1], az = a[2], bx = a[3], by = a[4], bz = a[5], cx = a[6], cy = a[7], cz = a[8];
    // j2×j3, j3×j1, j1×j2
    const x = (by * cz - bz * cy) * nx + (cy * az - cz * ay) * ny + (ay * bz - az * by) * nz;
    const y = (bz * cx - bx * cz) * nx + (cz * ax - cx * az) * ny + (az * bx - ax * bz) * nz;
    const z = (bx * cy - by * cx) * nx + (cx * ay - cy * ax) * ny + (ax * by - ay * bx) * nz;
    const L = Math.hypot(x, y, z) || 1;
    out[0] = x / L; out[1] = y / L; out[2] = z / L;
    return out;
  }

  /* ---------- ağ işlemleri ---------- */
  // Uzun kenarları (3B) orta noktadan böler; büküm x'e de bağlı olduğu için x uzunluğu da sayılır.
  // Ortak kenar her iki komşuda aynı orta noktadan bölündüğünden T-birleşimi oluşmaz.
  // F yalnız önde (kaput çukuru, burun) ve kuyrukta x'e doğrusal olmayan biçimde bağlı: x uzunluğu
  // yalnız orada sayılır (taban ve ön teker tüneli hariç). Ölçü yalnız kenarın iki ucunun konumuna
  // bağlıdır; böylece ortak kenarı iki komşu üçgen de aynı kararla böler (çatlak olmaz).
  // cars.js'teki remeshPlanar da kapak sınırını aynı ölçüyle önceden böler.
  const edgeLen = (full, capX) => (ax, ay, az, bx, by, bz) => {
    const dx = ax - bx, dy = ay - by, dz = az - bz;
    if (full) return Math.hypot(dx, dy, dz);
    const z0 = Math.min(az, bz), z1 = Math.max(az, bz);
    // kuyruk köşesi en kıvrımlı bölge (plan daralması + kalça sönümü): orada sık
    const dense = z1 > 1.35 ? 1.45 : 1;
    // ekstrüzyonun düz yan kapağı (|x| = capX) içinde büküm yumuşak: daha seyrek
    if (capX && Math.abs(ax) > capX && Math.abs(bx) > capX) return Math.hypot(dy, dz) * (dense > 1 ? dense : 0.72);
    const y0 = Math.min(ay, by), y1 = Math.max(ay, by);
    const tunnel = z0 > -1.7 && z1 < -0.84 && y1 < 0.78;
    // kuyruktaki büküm hafif: orada x seyrek bölünür
    const xk = y0 > 0.27 && !tunnel ? (z0 < -0.72 ? 0.8 : z1 > 1.55 ? 0.45 : 0) : 0;
    return Math.hypot(dx * xk, dy, dz) * dense;
  };
  function tess3(g, maxE, full, capX) {
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    const out = [], outN = [], stack = [];
    for (let i = 0; i < P.length; i += 9) {
      const t = new Array(18);
      for (let j = 0; j < 3; j++) for (let c = 0; c < 3; c++) { t[j * 6 + c] = P[i + j * 3 + c]; t[j * 6 + 3 + c] = N[i + j * 3 + c]; }
      stack.push(t); // köşe başına [px,py,pz,nx,ny,nz]
    }
    const len = edgeLen(full, capX);
    const d = (t, a, b) => len(t[a * 6], t[a * 6 + 1], t[a * 6 + 2], t[b * 6], t[b * 6 + 1], t[b * 6 + 2]);
    let guard = 0;
    while (stack.length) {
      const t = stack.pop();
      const e0 = d(t, 0, 1), e1 = d(t, 1, 2), e2 = d(t, 2, 0);
      const m = Math.max(e0, e1, e2);
      if (m <= maxE || ++guard > 300000) {
        for (let j = 0; j < 3; j++) for (let c = 0; c < 3; c++) { out.push(t[j * 6 + c]); outN.push(t[j * 6 + 3 + c]); }
        continue;
      }
      const k = m === e0 ? 0 : m === e1 ? 1 : 2, a = k * 6, b = ((k + 1) % 3) * 6, c = ((k + 2) % 3) * 6;
      const t1 = new Array(18), t2 = new Array(18);
      for (let j = 0; j < 6; j++) {
        const A = t[a + j], B = t[b + j], C = t[c + j], Mi = (A + B) / 2;
        t1[j] = A; t1[6 + j] = Mi; t1[12 + j] = C;
        t2[j] = Mi; t2[6 + j] = B; t2[12 + j] = C;
      }
      stack.push(t1, t2);
    }
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    ng.setAttribute('normal', new THREE.Float32BufferAttribute(outN, 3));
    return ng;
  }

  // konum anahtarı (0.1 mm ızgara, tek sayı: dize anahtarından çok daha hızlı)
  const vkey = (x, y, z) => (Math.round(x * 1e4) + 35000) * 4900140001 + (Math.round(y * 1e4) + 35000) * 70001 + (Math.round(z * 1e4) + 35000);

  // Açı ağırlıklı kırışık normaller (cars.js'teki creaseNormals ile aynı; düz ±x kapaklar tam düz)
  function crease(g, angle) {
    const p = g.attributes.position, n = p.count, cosC = Math.cos(angle);
    const Fn = new Float32Array(n), cw = new Float32Array(n), keys = new Array(n), map = new Map();
    const P = p.array;
    // köşedeki iç açı (ağırlık)
    const ang = (o, a, b) => {
      const ux = P[a * 3] - P[o * 3], uy = P[a * 3 + 1] - P[o * 3 + 1], uz = P[a * 3 + 2] - P[o * 3 + 2];
      const vx = P[b * 3] - P[o * 3], vy = P[b * 3 + 1] - P[o * 3 + 1], vz = P[b * 3 + 2] - P[o * 3 + 2];
      const den = Math.sqrt((ux * ux + uy * uy + uz * uz) * (vx * vx + vy * vy + vz * vz));
      return den ? Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) / den))) : 0;
    };
    for (let i = 0; i < n; i += 3) {
      const ux = P[i * 3 + 3] - P[i * 3], uy = P[i * 3 + 4] - P[i * 3 + 1], uz = P[i * 3 + 5] - P[i * 3 + 2];
      const vx = P[i * 3 + 6] - P[i * 3], vy = P[i * 3 + 7] - P[i * 3 + 1], vz = P[i * 3 + 8] - P[i * 3 + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const L = Math.hypot(nx, ny, nz) || 1;
      Fn[i] = nx / L; Fn[i + 1] = ny / L; Fn[i + 2] = nz / L;
      cw[i] = ang(i, i + 1, i + 2); cw[i + 1] = ang(i + 1, i + 2, i); cw[i + 2] = ang(i + 2, i, i + 1);
      for (let j = i; j < i + 3; j++) {
        const k = vkey(P[j * 3], P[j * 3 + 1], P[j * 3 + 2]);
        keys[j] = k;
        let l = map.get(k);
        if (!l) map.set(k, (l = []));
        l.push(j);
      }
    }
    const out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const f = i - (i % 3), fx = Fn[f], fy = Fn[f + 1], fz = Fn[f + 2];
      if (Math.abs(fx) > 0.995) { out[i * 3] = Math.sign(fx); continue; }
      let sx = 0, sy = 0, sz = 0;
      const l = map.get(keys[i]);
      for (let q = 0; q < l.length; q++) {
        const j = l[q], g2 = j - (j % 3), gx = Fn[g2], gy = Fn[g2 + 1], gz = Fn[g2 + 2];
        if (fx * gx + fy * gy + fz * gz >= cosC) { sx += gx * cw[j]; sy += gy * cw[j]; sz += gz * cw[j]; }
      }
      const L = Math.hypot(sx, sy, sz) || 1;
      out[i * 3] = sx / L; out[i * 3 + 1] = sy / L; out[i * 3 + 2] = sz / L;
    }
    g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
    return g;
  }

  // parçayı dünyaya göm, sıklaştır, F ile bük (normaller analitik)
  const _o = [0, 0, 0], _n = [0, 0, 0];
  function bend(m, maxE, full, capX) {
    m.updateMatrix();
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrix);
    if (g.attributes.uv) g.deleteAttribute('uv');
    const isExt = m.geometry.type === 'ExtrudeGeometry';
    // kapak şeritleri → düzenli ağ (cars.js); kapakta ölçü 0.72 kat olduğundan kafes daha seyrek
    if (isExt) g = remeshPlanar(g, { maxE, len: edgeLen(full, capX), h: (capX && !full ? maxE / 0.72 : maxE) * 0.9 });
    g = tess3(g, maxE, full, capX);
    if (isExt) g = crease(g, 0.62);
    const p = g.attributes.position, n = g.attributes.normal, cache = new Map();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = vkey(x, y, z);
      let r = cache.get(k); // aynı köşe ~6 üçgende tekrarlanır: F ve Jacobian bir kez
      if (!r) {
        r = new Float64Array(12);
        r.set(jac(x, y, z));
        F(x, y, z, _o);
        r[9] = _o[0]; r[10] = _o[1]; r[11] = _o[2];
        cache.set(k, r);
      }
      warpNormal(r, n.getX(i), n.getY(i), n.getZ(i), _n);
      p.setXYZ(i, r[9], r[10], r[11]);
      n.setXYZ(i, _n[0], _n[1], _n[2]);
    }
    m.geometry.dispose();
    m.geometry = g;
    m.position.set(0, 0, 0);
    m.rotation.set(0, 0, 0);
    m.scale.set(1, 1, 1);
  }

  // boya pulu için eğik düzlemsel UV (cars.js'teki addSkewUV ile aynı)
  function skewUV(g) {
    const p = g.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      uv[i * 2] = (p.getZ(i) + 0.5 * x) * 3;
      uv[i * 2 + 1] = (p.getY(i) + 0.7 * x) * 3;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }

  // lamba gibi katı parçalar: yalnız konum F'den geçer; n0 verilirse yerel −z yüzey normaline döner
  const _fwd = new THREE.Vector3(0, 0, -1), _v = new THREE.Vector3();
  function rigid(m, n0) {
    const p = m.position;
    if (n0) {
      warpNormal(jac(p.x, p.y, p.z), n0[0], n0[1], n0[2], _n);
      m.quaternion.setFromUnitVectors(_fwd, _v.set(_n[0], _n[1], _n[2]));
    }
    F(p.x, p.y, p.z, _o);
    p.set(_o[0], _o[1], _o[2]);
  }

  /* ---------- profil yardımcıları (yan görünüş, +x = ön) ---------- */
  const qpt = (a, b, c, t) => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]; };
  const qtan = (a, b, c, t) => [2 * (1 - t) * (b[0] - a[0]) + 2 * t * (c[0] - b[0]), 2 * (1 - t) * (b[1] - a[1]) + 2 * t * (c[1] - b[1])];
  // eğri boyunca ince şerit: dışa `out`, içe `inn` kalınlıkta (cam, ızgara, çıta)
  function strip(a, b, c, t0, t1, out, inn, n) {
    const top = [], bot = [];
    for (let i = 0; i <= n; i++) {
      const t = t0 + ((t1 - t0) * i) / n, p = qpt(a, b, c, t), d = qtan(a, b, c, t), L = Math.hypot(d[0], d[1]);
      const nx = d[1] / L, ny = -d[0] / L; // eğri önden arkaya giderken dış (üst) normal
      top.push([p[0] + nx * out, p[1] + ny * out]);
      bot.push([p[0] - nx * inn, p[1] - ny * inn]);
    }
    const cmds = [['M', top[0][0], top[0][1]]];
    top.slice(1).forEach((q) => cmds.push(['L', q[0], q[1]]));
    bot.reverse().forEach((q) => cmds.push(['L', q[0], q[1]]));
    cmds.push(['L', top[0][0], top[0][1]]);
    return cmds;
  }

  // eğri yüzeye oturan köşeleri yuvarlatılmış ince panel (cam, çerçeve): (u, v) düzleminde yamuk,
  // v eğri boyunca yay uzunluğu; t0 ucu genişliği w0, t1 ucu w1 (yarı genişlik)
  function panel(p, mat, cv, t0, t1, w0, w1, rad, off, maxE) {
    const [a, b, c] = cv, N = 48, ts = [t0], ls = [0];
    let prev = qpt(a, b, c, t0);
    for (let i = 1; i <= N; i++) {
      const t = t0 + ((t1 - t0) * i) / N, q = qpt(a, b, c, t);
      ls.push(ls[i - 1] + Math.hypot(q[0] - prev[0], q[1] - prev[1]));
      ts.push(t);
      prev = q;
    }
    const Lv = ls[N];
    const tAt = (v) => { let i = 1; while (i < N && ls[i] < v) i++; return ts[i - 1] + ((ts[i] - ts[i - 1]) * (v - ls[i - 1])) / (ls[i] - ls[i - 1] || 1); };
    const hw = (v) => w0 + ((w1 - w0) * v) / Lv, r = rad;
    const sh = new THREE.Shape();
    sh.moveTo(-hw(0) + r, 0);
    sh.lineTo(hw(0) - r, 0);
    sh.quadraticCurveTo(hw(0), 0, hw(r), r);
    sh.lineTo(hw(Lv - r), Lv - r);
    sh.quadraticCurveTo(hw(Lv), Lv, hw(Lv) - r, Lv);
    sh.lineTo(-hw(Lv) + r, Lv);
    sh.quadraticCurveTo(-hw(Lv), Lv, -hw(Lv - r), Lv - r);
    sh.lineTo(-hw(r), r);
    sh.quadraticCurveTo(-hw(0), 0, -hw(0) + r, 0);
    // önce düzlemde sıklaştır, sonra eğriye sar (yoksa iç noktalar kirişte, yüzeyin altında kalır)
    const sg = new THREE.ShapeGeometry(sh, 6), flat = sg.toNonIndexed();
    sg.dispose();
    const g = tess3(flat, maxE || 0.1, true), P = g.attributes.position, Nn = g.attributes.normal;
    flat.dispose();
    for (let i = 0; i < P.count; i++) {
      const t = tAt(P.getY(i)), q = qpt(a, b, c, t), d = qtan(a, b, c, t), L = Math.hypot(d[0], d[1]);
      // x = −u: yüz normali dışa (yukarı/arkaya) baksın
      P.setXYZ(i, -P.getX(i), q[1] - (d[0] / L) * off, -(q[0] + (d[1] / L) * off));
      Nn.setXYZ(i, 0, -d[0] / L, -d[1] / L); // eğrinin analitik dış normali
    }
    const m = mk(g, mat);
    m.userData.full = true;
    p.add(m);
    return m;
  }

  // kabin eğrileri (flyline): ön cam → tavan → arka cam → motor kapağı
  const WS = [[0.82, 0.86], [0.44, 1.0575], [0.06, 1.255]];
  const ROOF = [[0.06, 1.255], [-0.3, 1.315], [-0.66, 1.285]];
  const FLY = [[-0.66, 1.285], [-1.25, 1.215], [-1.78, 0.97]];
  // kalça tepesi + motor kapağı (ana kabuğun üst çizgisi, tam genişlik)
  const DECK = [[-1.3, 0.99], [-1.75, 1.03], [-2.22, 0.94]];
  // far yeri: burnun eğimli yüzü (çamurluk ucu); profil noktası + dış normal
  const NOSE = [[2.22, 0.58], [2.15, 0.7], [2.03, 0.79]];
  const LAMP_X = 0.715;
  const lampP = qpt(NOSE[0], NOSE[1], NOSE[2], 0.5);
  const lampT = qtan(NOSE[0], NOSE[1], NOSE[2], 0.5);
  const lampN = (() => { const L = Math.hypot(lampT[0], lampT[1]); return [0, -lampT[0] / L, -lampT[1] / L]; })(); // dünya (x, y, z): ileri = −z
  const lampAt = (s, off) => [s * LAMP_X, lampP[1] + lampN[1] * off, -lampP[0] + lampN[2] * off];

  // seyrek eğri örneklemeli ekstrüzyon (tess3 zaten sıklaştırıyor)
  function ext(p, mat, cmds, width, bevel, seg) { const m = mk(extrude(cmds, width, bevel, seg || 10), mat); p.add(m); return m; }

  /* ---------- jant: ince 10 kollu, merkezden kilitli ---------- */
  SY.WHEEL_STYLES['zirve-10'] = function (g, o) {
    const { r, face, L, M } = o;
    o.nuts.forEach((n) => { g.remove(n); n.geometry.dispose(); });
    for (let i = 0; i < 10; i++) o.spoke((i / 10) * TAU + 0.16, L, 0.03, 0.018, 0.032, M.alloy);
    o.hub.material = M.darkMetal;
    // kolların kök halkası + altıgen merkez somunu
    g.add(o.mk(new THREE.TorusGeometry(r * 0.17, 0.011, 6, 28).rotateY(PI / 2), M.alloy, face - 0.018));
    g.add(o.mk(new THREE.CylinderGeometry(r * 0.085, r * 0.095, 0.05, 6).rotateZ(-PI / 2), M.chrome, face + 0.006));
    g.add(o.mk(new THREE.CylinderGeometry(r * 0.03, r * 0.03, 0.02, 10).rotateZ(-PI / 2), M.darkMetal, face + 0.03));
  };

  /* ---------- motor: düz-6 boxer ---------- */
  // Yüksek ve pürüzsüz devir: tepe frekansı V8/turbodan yüksek; ikinci osilatör beşli (1.5)
  // üst sesle metalik "uluma" verir; ateşleme darbesi hafif (6 silindir dengeli çalışır);
  // parlak filtre + biraz rezonans metalik tını; az turbo ıslığı; 7 vites.
  SY.audio.ENGINES.boxer6 = {
    f0: 46, f1: 172, filt: 1.3, q: 3.2, wave: 'sawtooth', whine: 0.18,
    o2: 1.5, o2Gain: 0.22, o3: 0.5, pulse: 0.16, pulseRatio: 0.5, gears: 7, gain: 0.95,
  };

  /* ---------- araç ---------- */
  SY.registerCar({
    id: 'zirve', name: 'Zirve S', tag: 'Spor Coupé', kind: 'spor',
    desc: 'Kalbi arkada atan, virajların zarif dansçısı.',
    vmax: 290, accel: 8.8, engine: 'boxer6', stats: { hiz: 94, ivme: 90, ruh: 95 },
    paint: '#2aa6c4', W: 1.88, L: 4.52,
    wheels: { style: 'zirve-10', r: 0.34, w: 0.27, x: 0.75, front: -1.27, rear: 1.18 },
    // biçim kendi F bükümüyle verildi; sculpt ikinci kez bükmesin
    sculpt: { plan: 0, tumble: 0, glass: 0, tuck: 0 },
    caliper: '#f2c230',
    head: [-1, 1].map((s) => F(...lampAt(s, 0.02), [0, 0, 0])),
    build(b, M) {
      // sculpt ilk boya ekstrüzyonunu "kabuk" sayar; büküm sıfır olduğundan yalnız varlığı gerekir
      const ref = H.ext(b, M.paint, [['M', 0, 0.5], ['L', 0.1, 0.5], ['L', 0.1, 0.6], ['L', 0, 0.6], ['L', 0, 0.5]], 0.1, 0.01);
      ref.visible = false;
      ref.userData.keep = true;

      // ---- ana kabuk: burun, alçak kaput, omuz çizgisi, kalça tepesi, dik kuyruk ----
      ext(b, M.paint, [
        ['M', -2.14, 0.19], ['W', -1.18, 0.34, 0.405, 0.19], ['W', 1.27, 0.34, 0.405, 0.19],
        ['L', 2.06, 0.19], ['Q', 2.24, 0.2, 2.26, 0.34], ['Q', 2.275, 0.48, 2.22, 0.58],
        ['Q', 2.15, 0.7, 2.03, 0.79], ['Q', 1.94, 0.845, 1.7, 0.857], ['Q', 1.25, 0.88, 0.78, 0.9],
        ['L', 0.2, 0.9], ['Q', -0.7, 0.9, DECK[0][0], DECK[0][1]], ['Q', DECK[1][0], DECK[1][1], DECK[2][0], DECK[2][1]],
        ['Q', -2.272, 0.93, -2.275, 0.84], ['Q', -2.3, 0.56, -2.275, 0.42], ['Q', -2.255, 0.21, -2.14, 0.19],
      ], 2 * HW, 0.05, 12).userData.capX = HW - 1e-3;

      // ---- kabin: ön cam + tavan + flyline + motor kapağı tek parça ----
      // ---- kabin: ön cam + tavan + flyline tek parça; arkada motor kapağına gömülür ----
      ext(b, M.paint, [
        ['M', 0.82, 0.7], ['L', WS[0][0], WS[0][1]], ['L', WS[2][0], WS[2][1]],
        ['Q', ROOF[1][0], ROOF[1][1], ROOF[2][0], ROOF[2][1]],
        ['Q', FLY[1][0], FLY[1][1], FLY[2][0], FLY[2][1]],
        ['L', FLY[2][0], 0.7], ['L', 0.82, 0.7],
      ], 1.38, 0.07, 12).userData.capX = 0.69 - 1e-3;

      // yan camlar (gövde rengi kalın C direğiyle sivri biten klasik pencere çizgisi)
      ext(b, M.glass, [
        ['M', 0.62, 0.88], ['L', 0.025, 1.19], ['Q', -0.32, 1.235, -0.62, 1.205],
        ['Q', -1.0, 1.16, -1.25, 0.985], ['Q', -1.1, 0.9, -0.9, 0.88], ['L', 0.62, 0.88],
      ], 1.4, 0.012);
      // ön cam ve arka cam: kabin yüzeyine oturan köşeleri yuvarlak paneller, altında ince siyah çerçeve
      // (ayna gibi camda normal ara-değerlemesi zikzak yapmasın diye x yönünde de sıklaştırılır)
      panel(b, M.trim, WS, 0.03, 1, 0.635, 0.635, 0.06, 0.004, 0.25);
      panel(b, M.glass, WS, 0.06, 0.985, 0.61, 0.61, 0.05, 0.008, 0.25);
      panel(b, M.trim, FLY, 0.08, 0.86, 0.49, 0.55, 0.13, 0.004);
      panel(b, M.glass, FLY, 0.1, 0.84, 0.465, 0.525, 0.11, 0.008);

      // motor kapağı ızgarası: koyu taban + boyuna çıtalar
      ext(b, M.trim, strip(DECK[0], DECK[1], DECK[2], 0.38, 0.66, 0.004, 0.03, 8), 1.1, 0.004);
      for (let i = 0; i < 9; i++) {
        const sl = ext(b, M.darkMetal, strip(DECK[0], DECK[1], DECK[2], 0.39, 0.65, 0.014, 0, 8), 0.02, 0.003);
        sl.position.x = (i - 4) * 0.12;
      }
      // ördek kuyruğu spoyler
      ext(b, M.paint, [
        ['M', -1.9, 0.972], ['Q', -2.09, 1.005, -2.255, 1.018], ['L', -2.272, 1.008],
        ['Q', -2.268, 0.96, -2.24, 0.93], ['L', -1.9, 0.972],
      ], 1.34, 0.012);

      // ---- farlar: çamurluk ucunda yuvarlak çanak + krom çerçeve + halka ve dört nokta LED ----
      H.mirror((s) => {
        const cup = mk(new THREE.CylinderGeometry(0.104, 0.104, 0.03, 36).rotateX(PI / 2).scale(1, 1.08, 1), M.bezel, ...lampAt(s, -0.01));
        const rim = mk(new THREE.TorusGeometry(0.104, 0.008, 6, 40).scale(1, 1.08, 1), M.chrome, ...lampAt(s, 0.004));
        const parts = [new THREE.TorusGeometry(0.08, 0.0075, 5, 32).scale(1, 1.08, 1)];
        [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([u, v]) => parts.push(new THREE.CylinderGeometry(0.019, 0.019, 0.01, 10).rotateX(PI / 2).translate(u * 0.033, v * 0.035, 0)));
        const led = mk(THREE.BufferGeometryUtils.mergeBufferGeometries(parts), M.head, ...lampAt(s, 0.008));
        parts.forEach((p) => p.dispose());
        [cup, rim, led].forEach((m) => { m.userData.n0 = lampN; b.add(m); });
      });

      // ---- ön: üç hava girişi + splitter ----
      H.box(b, M.trim, 0.74, 0.1, 0.05, 0, 0.31, -2.235);
      H.mirror((s) => {
        H.box(b, M.trim, 0.28, 0.13, 0.05, s * 0.58, 0.335, -2.232);
      });
      H.box(b, M.trim, 1.56, 0.025, 0.16, 0, 0.198, -2.12);

      // ---- arka: tam genişlik stop çubuğu, koyu bant, uç lambalar, difüzör, egzozlar ----
      // stop çubuğu ve uç lambalar gövdeyle birlikte bükülür (kuyruk planda kavisli); lamps()
      // onları büyütüp kaydıramasın diye `bent` işaretli → kabuk grubuna gider, çerçevesi koyu bant
      const ly = 0.8;
      [H.box(b, M.trim, 1.62, 0.07, 0.03, 0, ly, 2.276), H.box(b, M.tail, 1.5, 0.024, 0.03, 0, ly, 2.285)].forEach((m) => (m.userData.bent = true));
      H.mirror((s) => (H.box(b, M.tail, 0.17, 0.052, 0.03, s * 0.72, ly, 2.287).userData.bent = true));
      // plaka yuvası (yazısız koyu çukur), difüzör ve oval egzoz uçları
      H.box(b, M.trim, 0.5, 0.12, 0.03, 0, 0.52, 2.29);
      H.box(b, M.trim, 1.5, 0.17, 0.1, 0, 0.275, 2.2);
      for (let i = 0; i < 6; i++) H.box(b, M.darkMetal, 0.012, 0.1, 0.1, (i - 2.5) * 0.19, 0.255, 2.215);
      H.mirror((s) => {
        H.cyl(b, M.chrome, 0.042, 0.042, 0.08, 20, s * 0.24, 0.3, 2.24, PI / 2, 0, 0).scale.x = 1.5;
        H.cyl(b, M.trim, 0.033, 0.033, 0.084, 16, s * 0.24, 0.3, 2.242, PI / 2, 0, 0).scale.x = 1.5;
      });

      // ---- yanlar: aynalar, gömme kapı kolu, etek, kalçada hava girişi ----
      H.mirror((s) => {
        // ayna: kol + öne bakan yarım elipsoit gövde + arkada ayna yüzü
        H.box(b, M.paint, 0.11, 0.035, 0.05, s * 0.85, 0.93, -0.44, 0, 0, s * 0.25);
        const hs = mk(new THREE.SphereGeometry(1, 20, 10, PI, PI, 0, PI), M.paint, s * 0.935, 0.975, -0.4);
        hs.scale.set(0.075, 0.05, 0.11);
        const mg = mk(new THREE.CylinderGeometry(1, 1, 0.01, 20).rotateX(PI / 2), M.chrome, s * 0.935, 0.975, -0.4);
        mg.scale.set(0.072, 0.047, 1);
        b.add(hs, mg);
        H.box(b, M.trim, 0.012, 0.022, 0.15, s * 0.884, 0.8, 0.1);
        H.box(b, M.trim, 0.03, 0.065, 1.56, s * 0.882, 0.23, -0.05);
        H.box(b, M.trim, 0.02, 0.06, 0.2, s * 0.884, 0.6, 0.6, 0.1, 0, 0);
      });

      // ---- hepsini aynı F'den geçir ----
      // Bükülen parçalar alt gruba taşınır: sculpt yalnız doğrudan çocukları işlediği için onları
      // (sıfır bükümle) ikinci kez sıklaştırıp kopyalamaz; boya pulu UV'si de burada verilir.
      // Far/stop parçaları doğrudan çocuk kalır (lamps() onlara lens + çerçeve ekler).
      const shell = new THREE.Group();
      b.children.slice().forEach((m) => {
        if (!m.isMesh || m.userData.keep) return;
        if ((m.material === M.head || m.material === M.tail || m.userData.n0) && !m.userData.bent) { rigid(m, m.userData.n0); return; }
        const full = !!m.userData.full;
        bend(m, full ? 0.17 : m.material === M.paint || m.material === M.glass ? 0.12 : 0.16, full, m.userData.capX);
        if (m.material === M.paint) skewUV(m.geometry);
        shell.add(m);
      });
      b.add(shell);
    },
  });
})();
