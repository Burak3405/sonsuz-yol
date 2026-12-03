/* Sonsuz Yol — araçlar */
(function () {
  'use strict';
  const SY = window.SY;
  const TAU = Math.PI * 2;

  /* ---------- profil şekli (yan görünüş, +x = ön) ---------- */
  function shapeFrom(cmds) {
    const s = new THREE.Shape();
    cmds.forEach((c) => {
      const t = c[0];
      if (t === 'M') s.moveTo(c[1], c[2]);
      else if (t === 'L') s.lineTo(c[1], c[2]);
      else if (t === 'Q') s.quadraticCurveTo(c[1], c[2], c[3], c[4]);
      else if (t === 'W') {
        // tekerlek kemeri: merkez x, merkez y, yarıçap, alt çizgi y
        const cx = c[1], cy = c[2], r = c[3], by = c[4];
        s.lineTo(cx - r, by);
        s.lineTo(cx - r, cy);
        s.absarc(cx, cy, r, Math.PI, 0, true);
        s.lineTo(cx + r, by);
      }
    });
    return s;
  }

  function extrude(cmds, width, bevel, curveSeg) {
    const depth = Math.max(0.02, width - bevel * 2);
    let g = new THREE.ExtrudeGeometry(shapeFrom(cmds), {
      depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.85, bevelOffset: -bevel * 0.85,
      bevelSegments: 5, curveSegments: curveSeg || 22, steps: 1,
    });
    g.deleteAttribute('uv');
    // ExtrudeGeometry indekssiz gelir. toCreasedNormals içindeki toNonIndexed() o zaman
    // "already non-indexed" uyarısı basıp aynı nesneyi döndürür (normaller yerinde yazılır).
    // sculpt() gövdeyi type === 'ExtrudeGeometry' ile bulduğu için bu nesne korunmalı:
    // davranışı aynen bırakıp yalnızca uyarıyı susturuyoruz.
    if (!g.index) g.toNonIndexed = function () { return this; };
    g = THREE.BufferGeometryUtils.toCreasedNormals(g, 0.62);
    delete g.toNonIndexed;
    g.translate(0, 0, -depth / 2);
    g.rotateY(Math.PI / 2);
    return g;
  }

  /* ---------- yardımcılar ---------- */
  function mk(geo, mat, x, y, z, rx, ry, rz) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.rotation.set(rx || 0, ry || 0, rz || 0);
    return m;
  }
  const H = {
    box(p, mat, w, h, d, x, y, z, rx, ry, rz) { const m = mk(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz); p.add(m); return m; },
    cyl(p, mat, r1, r2, h, seg, x, y, z, rx, ry, rz) { const m = mk(new THREE.CylinderGeometry(r1, r2, h, seg), mat, x, y, z, rx, ry, rz); p.add(m); return m; },
    ext(p, mat, cmds, width, bevel, x, y, z) { const m = mk(extrude(cmds, width, bevel), mat, x, y, z); p.add(m); return m; },
    torus(p, mat, r, t, arc, x, y, z, rx, ry, rz) { const m = mk(new THREE.TorusGeometry(r, t, 8, 28, arc || TAU), mat, x, y, z, rx, ry, rz); p.add(m); return m; },
    mirror(fn) { fn(1); fn(-1); },
  };

  // metalik pul: piksel başına rastgele eğik normal (boyanın normal haritası)
  function flakeTexture() {
    return SY.canvasTexture(128, 128, (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let i = 0; i < w * h; i++) {
        const a = Math.random() * TAU, r = Math.random() * 0.45;
        img.data[i * 4] = 128 + Math.cos(a) * r * 127;
        img.data[i * 4 + 1] = 128 + Math.sin(a) * r * 127;
        img.data[i * 4 + 2] = 255;
        img.data[i * 4 + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    });
  }

  function makeMats(paint, accent, caliper) {
    return {
      // yarı metalik taban + ayna gibi vernik + pul
      paint: new THREE.MeshPhysicalMaterial({ color: paint, metalness: 0.3, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.25, normalMap: flakeTexture(), normalScale: new THREE.Vector2(0.14, 0.14) }),
      // cam: metal değil, Fresnel'li dielektrik (pürüz 0 → PMREM kenarları merdivenli görünür)
      glass: new THREE.MeshPhysicalMaterial({ color: '#04070b', metalness: 0, roughness: 0.05, ior: 1.52, specularIntensity: 1, envMapIntensity: 2.6 }),
      glassTint: new THREE.MeshPhysicalMaterial({ color: '#06141c', metalness: 0, roughness: 0.05, ior: 1.52, specularIntensity: 1, envMapIntensity: 2.6 }),
      chrome: new THREE.MeshStandardMaterial({ color: '#d8dbe2', metalness: 1, roughness: 0.07, envMapIntensity: 1.1 }),
      darkMetal: new THREE.MeshStandardMaterial({ color: '#2a2a31', metalness: 0.85, roughness: 0.28, envMapIntensity: 1.2, side: THREE.DoubleSide }),
      trim: new THREE.MeshStandardMaterial({ color: '#0b0b0e', metalness: 0, roughness: 0.48, envMapIntensity: 1 }),
      rubber: new THREE.MeshStandardMaterial({ color: '#141416', metalness: 0, roughness: 0.88, envMapIntensity: 0.5 }),
      white: new THREE.MeshStandardMaterial({ color: '#cfcac0', roughness: 0.75, envMapIntensity: 0.45 }),
      leather: new THREE.MeshStandardMaterial({ color: '#6a1e1e', roughness: 0.65, envMapIntensity: 0.6 }),
      head: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff2dc', emissiveIntensity: 2.4 }),
      tail: new THREE.MeshStandardMaterial({ color: '#2a0006', emissive: '#ff1a3c', emissiveIntensity: 2.2 }),
      accent: new THREE.MeshStandardMaterial({ color: '#000000', emissive: accent || '#3ef0ff', emissiveIntensity: 2.6 }),
      alloy: new THREE.MeshStandardMaterial({ color: '#c9ccd2', metalness: 1, roughness: 0.24 }),
      disc: new THREE.MeshStandardMaterial({ color: '#5a5c62', metalness: 0.9, roughness: 0.45 }),
      caliper: new THREE.MeshStandardMaterial({ color: caliper || '#2b2c31', metalness: 0.2, roughness: 0.4 }),
      lens: new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: 0.02, transparent: true, opacity: 0.25, envMapIntensity: 2.2, depthWrite: false }),
      bezel: new THREE.MeshStandardMaterial({ color: '#1c1d22', metalness: 1, roughness: 0.22 }),
    };
  }

  /* ---------- ağ işlemleri (gövde yontma + temiz normaller) ---------- */
  // konum anahtarı (0.1 mm ızgara, tek sayı: dize anahtarından çok daha hızlı; |koordinat| < 10 m)
  const vkey = (x, y, z) => (Math.round(x * 1e4) + 100000) * 40000400001 + (Math.round(y * 1e4) + 100000) * 200001 + (Math.round(z * 1e4) + 100000);

  /* Düzlemsel bölgeleri (ekstrüzyonun yan kapakları) yeniden ör. earcut kapağı yalnız dış
     hattın noktalarından upuzun ince üçgenlerle örer; tessellate bunları maxE'ye inene dek
     böldüğünde kapak başına gerekenin ~10 katı üçgen çıkar. Burada her düzlemsel bölge:
       1) Lawson çevirmeleriyle Delaunay'a çevrilir (iç kenarlar; sınır kenarları sabit),
       2) sınır kenarları tessellate'in kendi kuralıyla (len > maxE iken orta noktadan,
          özyinelemeli) önceden bölünür: komşu pah üçgeni aynı kenarı aynı noktalardan
          böleceği için T-birleşimi / çatlak oluşmaz,
       3) içine h aralıklı üçgen kafes noktaları (sınırdan ≥ 0.55h uzakta) eklenir ve her
          eklemeden sonra Delaunay kuralı yeniden kurulur (kısıtlı Delaunay).
     o yoksa yalnız 1. adım yapılır. o = { maxE, len(ax,ay,az,bx,by,bz), h }.
     Dönen geometri yeni üçgen sayısıyla yeni bir BufferGeometry'dir (position + normal). */
  const EKM = 1048576; // kenar anahtarı: küçük·2^20 + büyük
  const ekey = (a, b) => (a < b ? a * EKM + b : b * EKM + a);
  function remeshPlanar(g, o) {
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    const T = P.length / 9, groups = new Map(), fn = new Float64Array(T * 3);
    for (let t = 0; t < T; t++) {
      const q = t * 9;
      const ux = P[q + 3] - P[q], uy = P[q + 4] - P[q + 1], uz = P[q + 5] - P[q + 2];
      const vx = P[q + 6] - P[q], vy = P[q + 7] - P[q + 1], vz = P[q + 8] - P[q + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const L = Math.hypot(nx, ny, nz);
      if (L < 1e-9) continue; // dejenere: dokunma
      nx /= L; ny /= L; nz /= L;
      fn[t * 3] = nx; fn[t * 3 + 1] = ny; fn[t * 3 + 2] = nz;
      const d = nx * P[q] + ny * P[q + 1] + nz * P[q + 2];
      const k = Math.round(nx * 2000) + ',' + Math.round(ny * 2000) + ',' + Math.round(nz * 2000) + ',' + Math.round(d * 2000);
      let l = groups.get(k);
      if (!l) groups.set(k, (l = []));
      l.push(t);
    }
    const done = new Uint8Array(T), outP = [], outN = [];
    groups.forEach((tl) => {
      if (tl.length < 3) return;
      const res = remeshGroup(P, tl, fn, o);
      if (!res) return;
      tl.forEach((t) => (done[t] = 1));
      const t0 = tl[0];
      for (let i = 0; i < res.length; i += 3) { outP.push(res[i], res[i + 1], res[i + 2]); outN.push(fn[t0 * 3], fn[t0 * 3 + 1], fn[t0 * 3 + 2]); }
    });
    for (let t = 0; t < T; t++) {
      if (done[t]) continue;
      for (let j = t * 9; j < t * 9 + 9; j++) { outP.push(P[j]); outN.push(N[j]); }
    }
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.Float32BufferAttribute(outP, 3));
    ng.setAttribute('normal', new THREE.Float32BufferAttribute(outN, 3));
    return ng;
  }

  function remeshGroup(P, tl, fn, o) {
    // düzlem tabanı: u × w = n → bölgedeki tüm üçgenler düzlemde saat yönünün tersine
    const t0 = tl[0], nx = fn[t0 * 3], ny = fn[t0 * 3 + 1], nz = fn[t0 * 3 + 2];
    const ax = Math.abs(nx) < 0.9 ? 1 : 0, ay = ax ? 0 : 1;
    let ux = -nz * ay, uy = nz * ax, uz = nx * ay - ny * ax;
    const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
    const wx = ny * uz - nz * uy, wy = nz * ux - nx * uz, wz = nx * uy - ny * ux;
    const X = [], Y = [], V3 = [], tri = [], edges = new Map();
    const addV = (px, py, pz) => { X.push(px * ux + py * uy + pz * uz); Y.push(px * wx + py * wy + pz * wz); V3.push(px, py, pz); return X.length - 1; };
    // köşeleri kaynaştır
    const vid = new Map();
    tl.forEach((t) => {
      for (let j = 0; j < 3; j++) {
        const q = t * 9 + j * 3, k = vkey(P[q], P[q + 1], P[q + 2]);
        let id = vid.get(k);
        if (id === undefined) { id = addV(P[q], P[q + 1], P[q + 2]); vid.set(k, id); }
        tri.push(id);
      }
    });
    const orient = (a, b, c) => (X[b] - X[a]) * (Y[c] - Y[a]) - (Y[b] - Y[a]) * (X[c] - X[a]);
    const orientP = (a, b, px, py) => (X[b] - X[a]) * (py - Y[a]) - (Y[b] - Y[a]) * (px - X[a]);
    const inCircle = (a, b, c, d) => {
      const adx = X[a] - X[d], ady = Y[a] - Y[d], bdx = X[b] - X[d], bdy = Y[b] - Y[d], cdx = X[c] - X[d], cdy = Y[c] - Y[d];
      return (adx * adx + ady * ady) * (bdx * cdy - cdx * bdy) - (bdx * bdx + bdy * bdy) * (adx * cdy - cdx * ady) + (cdx * cdx + cdy * cdy) * (adx * bdy - bdx * ady);
    };
    const addE = (a, b, t) => { const k = ekey(a, b), e = edges.get(k); if (e) e.push(t); else edges.set(k, [t]); };
    const repE = (a, b, from, to) => { const e = edges.get(ekey(a, b)); if (e) { const q = e.indexOf(from); if (q >= 0) e[q] = to; } };
    const third = (t, a, b) => { for (let j = 0; j < 3; j++) { const v = tri[t * 3 + j]; if (v !== a && v !== b) return v; } return -1; };
    const setT = (t, a, b, c) => { tri[t * 3] = a; tri[t * 3 + 1] = b; tri[t * 3 + 2] = c; };
    for (let t = 0; t < tri.length / 3; t++) { const a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2]; addE(a, b, t); addE(b, c, t); addE(c, a, t); }
    for (const e of edges.values()) if (e.length > 2) return null; // manifold değil: dokunma

    // Lawson: yalnız iki üçgenli (iç) kenarlar çevrilir; sınır kenarları kısıttır
    let guard = 0;
    const legalize = (stack) => {
      while (stack.length) {
        if (++guard > 2e6) return;
        const k = stack.pop(), e = edges.get(k);
        if (!e || e.length !== 2) continue;
        const a = Math.floor(k / EKM), b = k % EKM, t1 = e[0], t2 = e[1];
        const c = third(t1, a, b), d = third(t2, a, b);
        if (c < 0 || d < 0 || c === d) continue;
        let p = a, q = b;
        if (orient(p, q, c) < 0) { p = b; q = a; }
        if (orient(p, q, c) <= 1e-14) continue;
        if (inCircle(p, q, c, d) <= 1e-14) continue;
        if (orient(p, d, c) <= 1e-14 || orient(q, c, d) <= 1e-14) continue; // dışbükey değil
        if (edges.has(ekey(c, d))) continue;
        setT(t1, p, d, c); setT(t2, q, c, d);
        edges.delete(k);
        edges.set(ekey(c, d), [t1, t2]);
        repE(p, d, t2, t1); repE(q, c, t1, t2);
        stack.push(ekey(p, c), ekey(p, d), ekey(q, c), ekey(q, d));
      }
    };
    const all = [];
    edges.forEach((e, k) => { if (e.length === 2) all.push(k); });
    legalize(all);
    if (!o || !o.maxE) return triOut(tri, V3);

    // sınır kenarlarını tessellate kuralıyla böl
    const maxE = o.maxE, len = o.len, h = o.h || maxE * 0.9;
    const L3 = (a, b) => len(V3[a * 3], V3[a * 3 + 1], V3[a * 3 + 2], V3[b * 3], V3[b * 3 + 1], V3[b * 3 + 2]);
    const bq = [];
    edges.forEach((e, k) => { if (e.length === 1) bq.push(Math.floor(k / EKM), k % EKM); });
    while (bq.length) {
      const b0 = bq.pop(), a0 = bq.pop();
      if (L3(a0, b0) <= maxE) continue;
      const e = edges.get(ekey(a0, b0));
      if (!e || e.length !== 1) continue;
      const t = e[0];
      // üçgendeki yönüyle: (p → q), c karşı köşe
      let p, q, c;
      for (let j = 0; j < 3; j++) {
        const v0 = tri[t * 3 + j], v1 = tri[t * 3 + (j + 1) % 3];
        if ((v0 === a0 && v1 === b0) || (v0 === b0 && v1 === a0)) { p = v0; q = v1; c = tri[t * 3 + (j + 2) % 3]; }
      }
      const m = addV((V3[a0 * 3] + V3[b0 * 3]) / 2, (V3[a0 * 3 + 1] + V3[b0 * 3 + 1]) / 2, (V3[a0 * 3 + 2] + V3[b0 * 3 + 2]) / 2);
      const t2 = tri.length / 3;
      setT(t, p, m, c); tri.push(m, q, c);
      edges.delete(ekey(p, q));
      edges.set(ekey(p, m), [t]); edges.set(ekey(m, q), [t2]); edges.set(ekey(m, c), [t, t2]);
      repE(q, c, t, t2);
      legalize([ekey(q, c), ekey(c, p)]);
      bq.push(a0, m, m, b0);
    }

    // iç kafes noktaları
    const segs = [];
    edges.forEach((e, k) => { if (e.length === 1) segs.push(Math.floor(k / EKM), k % EKM); });
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < X.length; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); y0 = Math.min(y0, Y[i]); y1 = Math.max(y1, Y[i]); }
    const cl = 0.55 * h, cs = h, gw = Math.max(1, Math.ceil((x1 - x0) / cs) + 1), gh = Math.max(1, Math.ceil((y1 - y0) / cs) + 1);
    if (gw * gh > 4e5) return triOut(tri, V3);
    const grid = new Map();
    for (let s = 0; s < segs.length; s += 2) {
      const a = segs[s], b = segs[s + 1];
      const i0 = Math.floor((Math.min(X[a], X[b]) - cl - x0) / cs), i1 = Math.floor((Math.max(X[a], X[b]) + cl - x0) / cs);
      const j0 = Math.floor((Math.min(Y[a], Y[b]) - cl - y0) / cs), j1 = Math.floor((Math.max(Y[a], Y[b]) + cl - y0) / cs);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = j * 100000 + i; const l = grid.get(k); if (l) l.push(s); else grid.set(k, [s]); }
    }
    const nearSeg = (px, py) => {
      const l = grid.get(Math.floor((py - y0) / cs) * 100000 + Math.floor((px - x0) / cs));
      if (!l) return false;
      for (let i = 0; i < l.length; i++) {
        const a = segs[l[i]], b = segs[l[i] + 1], dx = X[b] - X[a], dy = Y[b] - Y[a];
        const tt = Math.max(0, Math.min(1, ((px - X[a]) * dx + (py - Y[a]) * dy) / (dx * dx + dy * dy || 1)));
        if (Math.hypot(px - X[a] - tt * dx, py - Y[a] - tt * dy) < cl) return true;
      }
      return false;
    };
    const across = (t, a, b) => { const e = edges.get(ekey(a, b)); return !e || e.length !== 2 ? -1 : e[0] === t ? e[1] : e[0]; };
    const inside = (t, px, py) => orientP(tri[t * 3], tri[t * 3 + 1], px, py) >= 0 && orientP(tri[t * 3 + 1], tri[t * 3 + 2], px, py) >= 0 && orientP(tri[t * 3 + 2], tri[t * 3], px, py) >= 0;
    const locate = (px, py, start) => {
      let t = start;
      for (let s = 0, n = tri.length; s < n; s++) {
        const a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2];
        let nt;
        if (orientP(a, b, px, py) < 0) nt = across(t, a, b);
        else if (orientP(b, c, px, py) < 0) nt = across(t, b, c);
        else if (orientP(c, a, px, py) < 0) nt = across(t, c, a);
        else return t;
        if (nt < 0) break;
        t = nt;
      }
      for (let i = 0, n = tri.length / 3; i < n; i++) if (inside(i, px, py)) return i; // yedek: tara
      return -1;
    };
    const dy = h * Math.sqrt(3) / 2;
    let last = 0;
    for (let j = 0, py = y0 + dy * 0.5; py < y1; j++, py += dy) {
      for (let px = x0 + (j % 2 ? h * 0.5 : 0) + h * 0.25; px < x1; px += h) {
        if (nearSeg(px, py)) continue;
        const t = locate(px, py, last);
        if (t < 0) continue; // bölgenin dışında
        const a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2];
        // bir kenarın üstüne çok yakınsa atla (sıfır alanlı üçgen olmasın)
        const md = Math.min(
          orientP(a, b, px, py) / Math.hypot(X[b] - X[a], Y[b] - Y[a]),
          orientP(b, c, px, py) / Math.hypot(X[c] - X[b], Y[c] - Y[b]),
          orientP(c, a, px, py) / Math.hypot(X[a] - X[c], Y[a] - Y[c]));
        if (!(md > 1e-4)) continue;
        // düzlemdeki noktayı 3B'ye geri taşı (üçgenin barisentrik koordinatlarıyla)
        const A = orient(a, b, c), la = orientP(b, c, px, py) / A, lb = orientP(c, a, px, py) / A, lc = 1 - la - lb;
        const p = addV(la * V3[a * 3] + lb * V3[b * 3] + lc * V3[c * 3], la * V3[a * 3 + 1] + lb * V3[b * 3 + 1] + lc * V3[c * 3 + 1], la * V3[a * 3 + 2] + lb * V3[b * 3 + 2] + lc * V3[c * 3 + 2]);
        const t2 = tri.length / 3, t3 = t2 + 1;
        setT(t, a, b, p); tri.push(b, c, p, c, a, p);
        repE(b, c, t, t2); repE(c, a, t, t3);
        edges.set(ekey(a, p), [t, t3]); edges.set(ekey(b, p), [t, t2]); edges.set(ekey(c, p), [t2, t3]);
        legalize([ekey(a, b), ekey(b, c), ekey(c, a)]);
        last = t;
      }
    }
    return triOut(tri, V3);
  }
  function triOut(tri, V3) {
    const out = new Float64Array(tri.length * 3);
    for (let i = 0; i < tri.length; i++) { out[i * 3] = V3[tri[i] * 3]; out[i * 3 + 1] = V3[tri[i] * 3 + 1]; out[i * 3 + 2] = V3[tri[i] * 3 + 2]; }
    return out;
  }
  const lenYZ = (ax, ay, az, bx, by, bz) => Math.hypot(ay - by, az - bz);

  // Uzun kenarları orta noktadan böler; komşu üçgenler ortak kenarı aynı noktadan
  // böldüğü için T-birleşimi oluşmaz. Yontma x'i y,z'ye bağlı bir katsayıyla
  // ölçeklediğinden (x'te doğrusal) yalnız y-z uzunluğuna bakılır. Normaller taşınır.
  function tessellate(g, maxE) {
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    const out = [], outN = [], stack = [];
    for (let i = 0; i < P.length; i += 9) {
      const t = new Float64Array(18);
      for (let j = 0; j < 3; j++) for (let c = 0; c < 3; c++) { t[j * 6 + c] = P[i + j * 3 + c]; t[j * 6 + 3 + c] = N[i + j * 3 + c]; }
      stack.push(t); // köşe başına [px,py,pz,nx,ny,nz]
    }
    const d = (t, a, b) => Math.hypot(t[a * 6 + 1] - t[b * 6 + 1], t[a * 6 + 2] - t[b * 6 + 2]);
    let guard = 0;
    while (stack.length) {
      const t = stack.pop();
      const e0 = d(t, 0, 1), e1 = d(t, 1, 2), e2 = d(t, 2, 0);
      const m = Math.max(e0, e1, e2);
      if (m <= maxE || ++guard > 400000) {
        for (let j = 0; j < 3; j++) for (let c = 0; c < 3; c++) { out.push(t[j * 6 + c]); outN.push(t[j * 6 + 3 + c]); }
        continue;
      }
      const k = m === e0 ? 0 : m === e1 ? 1 : 2, a = k * 6, b = ((k + 1) % 3) * 6, c = ((k + 2) % 3) * 6;
      const t1 = new Float64Array(18), t2 = new Float64Array(18);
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

  // Açı ağırlıklı kırışık normaller. toCreasedNormals yüz normallerini ağırlıksız
  // topladığı için sıklaştırılmış ağda dalgalanır; ekstrüzyonun düz yan kapağı (±x)
  // ise pah ortalaması içeri sızmasın diye tam düz tutulur.
  function creaseNormals(g, crease) {
    const p = g.attributes.position, n = p.count, cosC = Math.cos(crease), P = p.array;
    const F = new Float32Array(n), cw = new Float32Array(n), keys = new Float64Array(n), map = new Map();
    const ang = (o, a, b) => {
      const ux = P[a * 3] - P[o * 3], uy = P[a * 3 + 1] - P[o * 3 + 1], uz = P[a * 3 + 2] - P[o * 3 + 2];
      const vx = P[b * 3] - P[o * 3], vy = P[b * 3 + 1] - P[o * 3 + 1], vz = P[b * 3 + 2] - P[o * 3 + 2];
      const den = Math.sqrt((ux * ux + uy * uy + uz * uz) * (vx * vx + vy * vy + vz * vz));
      return den ? Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) / den))) : 0;
    };
    for (let i = 0; i < n; i += 3) {
      const ux = P[i * 3 + 3] - P[i * 3], uy = P[i * 3 + 4] - P[i * 3 + 1], uz = P[i * 3 + 5] - P[i * 3 + 2];
      const vx = P[i * 3 + 6] - P[i * 3], vy = P[i * 3 + 7] - P[i * 3 + 1], vz = P[i * 3 + 8] - P[i * 3 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, L = Math.hypot(nx, ny, nz) || 1;
      F[i] = nx / L; F[i + 1] = ny / L; F[i + 2] = nz / L;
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
      const f = i - (i % 3), fx = F[f], fy = F[f + 1], fz = F[f + 2];
      if (Math.abs(fx) > 0.995) { out[i * 3] = Math.sign(fx); continue; }
      let sx = 0, sy = 0, sz = 0;
      const l = map.get(keys[i]);
      for (let q = 0; q < l.length; q++) {
        const j = l[q], g2 = j - (j % 3), gx = F[g2], gy = F[g2 + 1], gz = F[g2 + 2];
        if (fx * gx + fy * gy + fz * gz >= cosC) { sx += gx * cw[j]; sy += gy * cw[j]; sz += gz * cw[j]; }
      }
      const L = Math.hypot(sx, sy, sz) || 1;
      out[i * 3] = sx / L; out[i * 3 + 1] = sy / L; out[i * 3 + 2] = sz / L;
    }
    g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
    return g;
  }

  /* Gövdeyi yont: ekstrüzyon "levhası"nı üstte içe eğ (tumblehome), alt etekte içe
     kıvır, ön/arka köşeleri yuvarla. x' = x·k(y,z); normaller Jacobian'ın
     ters-transpozuyla analitik dönüştürülür. Ayna gibi vernik eğriliğin ikinci
     türevini bile gösterdiği için C2 sürekli smootherstep ve geniş geçişler kullanılır. */
  const _n = new THREE.Vector3();
  function sculpt(body, M, P) {
    const shell = body.children.find((m) => m.isMesh && m.material === M.paint && m.geometry.type === 'ExtrudeGeometry');
    shell.geometry.computeBoundingBox();
    const bb = shell.geometry.boundingBox.clone().translate(shell.position);
    let yTop = bb.max.y;
    body.children.forEach((m) => {
      if (!m.isMesh) return;
      m.geometry.computeBoundingBox();
      yTop = Math.max(yTop, m.geometry.boundingBox.max.y + m.position.y);
    });
    const yMin = bb.min.y, yMax = bb.max.y, zc = (bb.min.z + bb.max.z) / 2, halfL = (bb.max.z - bb.min.z) / 2;
    const yMid = yMin + 0.45 * (yMax - yMin);
    const sst = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10); };
    const warpK = (y, z) => {
      const pl = sst(0.35, 1.05, Math.abs(z - zc) / halfL);
      const plan = 1 - P.plan * pl * pl;
      const tumble = 1 - P.tumble * sst(yMid, yMax + 0.05, y) - P.glass * sst(yMax - 0.05, yTop, y);
      const tuck = 1 - P.tuck * sst(yMid, yMin - 0.2, y);
      return plan * tumble * tuck;
    };
    body.children.slice().forEach((m) => {
      if (!m.isMesh) return;
      m.updateMatrix();
      let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrix);
      if (g.attributes.uv) g.deleteAttribute('uv');
      const isExt = m.geometry.type === 'ExtrudeGeometry';
      if (isExt) g = remeshPlanar(g, { maxE: 0.14, len: lenYZ }); // earcut kapak şeritleri → düzenli ağ
      g = tessellate(g, 0.14);
      // ekstrüzyonların normallerini sık ağda yeniden hesapla (düz kapak + yumuşak pah)
      if (isExt) g = creaseNormals(g, 0.62);
      const p = g.attributes.position, n = g.attributes.normal, h = 1e-3;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const k = warpK(y, z);
        const ky = (warpK(y + h, z) - warpK(y - h, z)) / (2 * h);
        const kz = (warpK(y, z + h) - warpK(y, z - h)) / (2 * h);
        const nx = n.getX(i) / k;
        _n.set(nx, n.getY(i) - x * ky * nx, n.getZ(i) - x * kz * nx).normalize();
        n.setXYZ(i, _n.x, _n.y, _n.z);
        p.setX(i, x * k);
      }
      m.geometry.dispose();
      m.geometry = g;
      m.position.set(0, 0, 0);
      m.rotation.set(0, 0, 0);
      m.scale.set(1, 1, 1);
    });
  }

  // boya pulu için eğik düzlemsel UV (x/y/z eksenli hiçbir yüzde dejenere olmaz)
  function addSkewUV(mesh) {
    const p = mesh.geometry.attributes.position, K = 3;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      uv[i * 2] = (p.getZ(i) + 0.5 * x) * K;
      uv[i * 2 + 1] = (p.getY(i) + 0.7 * x) * K;
    }
    mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }

  // far / stop: arkada koyu krom yuva, önde şeffaf lens
  function lamps(body, M) {
    body.children.filter((m) => m.isMesh && (m.material === M.head || m.material === M.tail)).forEach((m) => {
      m.geometry.computeBoundingBox();
      const s = m.geometry.boundingBox.getSize(new THREE.Vector3());
      const thin = s.x <= s.y && s.x <= s.z ? 'x' : s.y <= s.z ? 'y' : 'z';
      const grow = (amt, depthK) => {
        const v = new THREE.Vector3();
        ['x', 'y', 'z'].forEach((a) => (v[a] = a === thin ? depthK : (s[a] + amt) / s[a]));
        return v;
      };
      const dir = m.position.z < 0 ? -1 : 1;
      const lens = new THREE.Mesh(m.geometry, M.lens);
      lens.position.copy(m.position).z += dir * 0.006;
      lens.rotation.copy(m.rotation);
      lens.scale.copy(grow(0.012, 1.6));
      lens.renderOrder = 4;
      const bez = new THREE.Mesh(m.geometry, M.bezel);
      bez.position.copy(m.position).z -= dir * 0.014;
      bez.rotation.copy(m.rotation);
      bez.scale.copy(grow(0.05, 0.8));
      body.add(lens, bez);
    });
  }

  /* Araç için ortam haritası "lightformer"ları: koyu yol zemini (gövdenin alt yarısında
     net bir ufuk çizgisi) + tavan ve yan ışık şeritleri (kıvrımı gösteren keskin yansımalar).
     Yalnız aracın env haritasına girer; yol ve dünya bunları görmez. */
  SY.carFormers = function (group, o) {
    const white = new THREE.Color(1, 1, 1);
    const top = new THREE.Color(o.top), hor = new THREE.Color(o.horizon), sun = new THREE.Color(o.sun || '#ffffff');
    const k = o.night ? 0.7 : 1;
    const add = (w, h, col, I, x, y, z, rx, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(I * k), side: THREE.DoubleSide, fog: false }));
      m.position.set(x, y, z);
      m.rotation.set(rx || 0, ry || 0, 0);
      group.add(m);
    };
    const floor = new THREE.Mesh(new THREE.CircleGeometry(48, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(o.road || '#202024').multiplyScalar(0.8), fog: false }));
    floor.position.y = -0.6;
    group.add(floor);
    const key = white.clone().lerp(top, 0.2), side = hor.clone().lerp(white, 0.5);
    // yoğunluklar bloom eşiğini krom/vernik üzerinde aşmayacak kadar ölçülü
    add(3, 44, key, 2.2, 0, 14, 0, Math.PI / 2);
    add(1.2, 44, key, 1.6, -6, 13, 0, Math.PI / 2);
    add(1.2, 44, key, 1.6, 6, 13, 0, Math.PI / 2);
    [1, -1].forEach((s) => {
      add(44, 0.9, side, 1.6, s * 16, 0.9, 0, 0, -s * Math.PI / 2);
      add(44, 1.6, side, 1.2, s * 16, 4.2, 0, 0, -s * Math.PI / 2);
    });
    add(16, 3, sun, 2.6, 0, 3, 24, 0, Math.PI);
    add(12, 2.4, white, 1.2, 0, 5, -24);
    return group;
  };

  /* ---------- tekerlek ---------- */
  function makeWheel(r, w, style, M) {
    const g = new THREE.Group();
    const hw = w / 2, rIn = r * 0.7, cr = Math.min(w * 0.3, r * 0.13);
    // lastik: yuvarlak omuzlu, hafif şişkin yanaklı lathe profili
    const pts = [];
    const arc = (cx, cy, a0, a1) => { for (let i = 0; i <= 6; i++) { const a = a0 + (a1 - a0) * (i / 6); pts.push(new THREE.Vector2(cx + Math.cos(a) * cr, cy + Math.sin(a) * cr)); } };
    pts.push(new THREE.Vector2(rIn, -hw * 0.86));
    pts.push(new THREE.Vector2((rIn + r) / 2, -hw * 1.03));
    arc(r - cr, -hw + cr, -Math.PI / 2, 0);
    arc(r - cr, hw - cr, 0, Math.PI / 2);
    pts.push(new THREE.Vector2((rIn + r) / 2, hw * 1.03));
    pts.push(new THREE.Vector2(rIn, hw * 0.86));
    g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 56).rotateZ(-Math.PI / 2), M.rubber));
    if (style === 'offroad') {
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU;
        g.add(mk(new THREE.BoxGeometry(w * 0.5, 0.035, 0.09), M.rubber, (i % 2 ? 1 : -1) * w * 0.18, Math.cos(a) * (r + 0.005), Math.sin(a) * (r + 0.005), a, 0, 0));
      }
    }
    if (style === 'whitewall') {
      const ww = new THREE.Mesh(new THREE.RingGeometry(r * 0.74, r * 0.88, 56).rotateY(Math.PI / 2), M.white);
      ww.position.x = hw + 0.002;
      g.add(ww);
    }
    // jant gövdesi (içi görünür), fren diski, dudak
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(rIn, rIn, w * 0.86, 40, 1, true).rotateZ(Math.PI / 2), M.darkMetal));
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.56, r * 0.56, 0.028, 32).rotateZ(Math.PI / 2), M.disc);
    disc.position.x = -w * 0.08;
    g.add(disc);
    const face = hw * 0.86;
    const lip = new THREE.Mesh(new THREE.TorusGeometry(rIn, 0.013, 8, 56).rotateY(Math.PI / 2), style === 'offroad' ? M.darkMetal : M.chrome);
    lip.position.x = face;
    g.add(lip);

    // konik, içbükey jant kolu
    const spoke = (a, len, t0, t1, depth, mat) => {
      const holder = new THREE.Group();
      holder.rotation.x = a;
      const s = new THREE.Mesh(new THREE.CylinderGeometry(t1, t0, len, 6), mat);
      s.position.set(face - depth, r * 0.16 + len / 2, 0);
      s.rotation.z = 0.09;
      s.scale.z = 0.55;
      holder.add(s);
      g.add(holder);
    };
    const L = rIn - r * 0.16;
    if (style === 'sport') {
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; spoke(a - 0.11, L, 0.036, 0.026, 0.035, M.alloy); spoke(a + 0.11, L, 0.036, 0.026, 0.035, M.alloy); }
    } else if (style === 'retro') {
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(rIn * 0.98, rIn * 0.98, 0.02, 40).rotateZ(Math.PI / 2), M.darkMetal);
      dish.position.x = face - 0.06;
      g.add(dish);
      for (let i = 0; i < 8; i++) spoke((i / 8) * TAU, L, 0.05, 0.036, 0.03, M.alloy);
    } else if (style === 'offroad') {
      for (let i = 0; i < 6; i++) spoke((i / 6) * TAU, L, 0.06, 0.05, 0.04, M.darkMetal);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.02, 6).rotateZ(Math.PI / 2), M.chrome);
        bolt.position.set(face + 0.004, Math.cos(a) * rIn * 0.93, Math.sin(a) * rIn * 0.93);
        g.add(bolt);
      }
    } else if (style === 'whitewall') {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(r * 0.5, 32, 10, 0, TAU, 0, Math.PI * 0.32).rotateZ(-Math.PI / 2), M.chrome);
      cap.scale.x = 0.55;
      cap.position.x = face - r * 0.2;
      g.add(cap);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(rIn * 0.98, rIn * 0.98, 0.016, 40).rotateZ(Math.PI / 2), M.white);
      ring.position.x = face - 0.05;
      g.add(ring);
    } else if (style === 'aero') {
      const cover = new THREE.Mesh(new THREE.CylinderGeometry(rIn, rIn * 0.96, 0.02, 48).rotateZ(Math.PI / 2), M.trim);
      cover.position.x = face - 0.012;
      g.add(cover);
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(rIn * 0.86, 0.008, 6, 56).rotateY(Math.PI / 2), M.accent);
      ringA.position.x = face;
      g.add(ringA);
      for (let i = 0; i < 3; i++) spoke((i / 3) * TAU + 0.3, L * 0.9, 0.012, 0.012, -0.004, M.darkMetal);
    }
    // göbek + bijonlar
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.15, r * 0.17, 0.05, 20).rotateZ(-Math.PI / 2), style === 'aero' ? M.darkMetal : M.chrome);
    hub.position.x = face - 0.01;
    g.add(hub);
    const nuts = [];
    if (style !== 'aero' && style !== 'whitewall') {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + 0.3;
        const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 6).rotateZ(Math.PI / 2), M.chrome);
        nut.position.set(face - 0.005, Math.cos(a) * r * 0.24, Math.sin(a) * r * 0.24);
        g.add(nut);
        nuts.push(nut);
      }
    }
    // eklenti jant stilleri (SY.WHEEL_STYLES): taban (lastik, jant gövdesi, disk, dudak,
    // göbek, bijonlar) kurulduktan sonra çağrılır; tabandaki parçaları değiştirip silebilir.
    const ext = SY.WHEEL_STYLES[style];
    if (ext) {
      ext(g, {
        r, w, hw, rIn, face, L, M, TAU, mk, lip, hub, nuts, disc,
        spoke,
        // arazi tipi diş sırası (offroad ile aynı)
        treads(n, depth) {
          for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU;
            g.add(mk(new THREE.BoxGeometry(w * 0.5, depth || 0.035, 0.09), M.rubber, (i % 2 ? 1 : -1) * w * 0.18, Math.cos(a) * (r + 0.005), Math.sin(a) * (r + 0.005), a, 0, 0));
          }
        },
      });
    }
    return g;
  }

  // Eklenti jant stilleri: SY.WHEEL_STYLES.ad = function (g, o) { ... }
  // g: tekerlek grubu (dönme ekseni x, dış yüz +x'te o.face), o: yukarıdaki alanlar.
  SY.WHEEL_STYLES = SY.WHEEL_STYLES || {};

  /* =================================================================
     ARAÇ TANIMLARI
  ================================================================= */
  SY.CARS = [
    {
      id: 'aurora', name: 'Aurora GT', tag: 'Grand Tourer',
      desc: 'Uzun gecelerin zarif yol arkadaşı.',
      vmax: 260, accel: 7.5, engine: 'v8', stats: { hiz: 86, ivme: 74, ruh: 92 },
      paint: '#c8102e', W: 1.96, L: 4.6,
      wheels: { style: 'sport', r: 0.36, w: 0.27, x: 0.84, front: -1.42, rear: 1.38 },
      sculpt: { plan: 0.1, tumble: 0.07, glass: 0.14, tuck: 0.05 }, caliper: '#b3121b',
      head: [[-0.66, 0.64, -2.16], [0.66, 0.64, -2.16]],
      build(b, M) {
        H.ext(b, M.paint, [
          ['M', -2.22, 0.2], ['W', -1.38, 0.36, 0.44, 0.2], ['W', 1.42, 0.36, 0.44, 0.2],
          ['L', 2.12, 0.2], ['Q', 2.34, 0.22, 2.32, 0.44], ['Q', 2.3, 0.6, 2.12, 0.68],
          ['Q', 1.55, 0.88, 0.92, 0.86], ['L', -1.3, 0.9], ['Q', -2.0, 0.92, -2.24, 0.8],
          ['Q', -2.32, 0.6, -2.3, 0.4], ['Q', -2.3, 0.22, -2.22, 0.2],
        ], 1.96, 0.12);
        H.ext(b, M.glass, [['M', 1.0, 0.74], ['Q', 0.45, 1.06, -0.05, 1.17], ['Q', -0.6, 1.21, -1.05, 1.16], ['Q', -1.5, 1.08, -1.98, 0.84], ['L', 1.0, 0.74]], 1.52, 0.13);
        H.ext(b, M.paint, [['M', 0.02, 1.15], ['Q', -0.55, 1.27, -1.1, 1.18], ['L', -1.08, 1.12], ['Q', -0.55, 1.2, 0.0, 1.12], ['L', 0.02, 1.15]], 1.34, 0.02);
        H.mirror((s) => {
          H.box(b, M.head, 0.46, 0.055, 0.14, s * 0.66, 0.64, -2.14, 0, s * 0.18, 0);
          H.box(b, M.tail, 0.22, 0.12, 0.06, s * 0.8, 0.7, 2.27);
          H.box(b, M.paint, 0.15, 0.07, 0.12, s * 0.97, 0.94, -0.6);
          H.box(b, M.trim, 0.06, 0.04, 0.16, s * 0.88, 0.92, -0.6);
          H.box(b, M.trim, 0.04, 0.08, 1.9, s * 0.985, 0.26, 0);
        });
        H.box(b, M.trim, 1.1, 0.13, 0.1, 0, 0.32, -2.27);
        H.box(b, M.tail, 1.5, 0.045, 0.06, 0, 0.72, 2.28);
        H.box(b, M.trim, 1.5, 0.13, 0.1, 0, 0.3, 2.28);
        H.box(b, M.paint, 1.72, 0.03, 0.24, 0, 0.92, 2.08, -0.16, 0, 0);
        H.cyl(b, M.chrome, 0.05, 0.05, 0.08, 12, -0.45, 0.28, 2.33, Math.PI / 2, 0, 0);
        H.cyl(b, M.chrome, 0.05, 0.05, 0.08, 12, 0.45, 0.28, 2.33, Math.PI / 2, 0, 0);
      },
    },
    {
      id: 'retro', name: 'Retro 86', tag: 'Kama Coupé',
      desc: 'Açılır farlar, keskin hatlar, saf seksenler.',
      vmax: 220, accel: 6.2, engine: 'turbo', stats: { hiz: 72, ivme: 66, ruh: 98 },
      paint: '#f1f1f1', W: 1.82, L: 4.4,
      wheels: { style: 'retro', r: 0.33, w: 0.24, x: 0.79, front: -1.36, rear: 1.32 },
      sculpt: { plan: 0.06, tumble: 0.05, glass: 0.12, tuck: 0.04 }, caliper: '#2b2c31',
      head: [[-0.55, 0.72, -2.05], [0.55, 0.72, -2.05]],
      build(b, M) {
        H.ext(b, M.paint, [
          ['M', -2.12, 0.22], ['W', -1.32, 0.34, 0.41, 0.22], ['W', 1.36, 0.34, 0.41, 0.22],
          ['L', 2.08, 0.22], ['Q', 2.2, 0.24, 2.2, 0.38], ['L', 2.16, 0.55], ['L', 0.75, 0.76],
          ['L', -1.85, 0.84], ['Q', -2.12, 0.85, -2.15, 0.7], ['L', -2.16, 0.36], ['Q', -2.17, 0.22, -2.12, 0.22],
        ], 1.82, 0.06);
        H.ext(b, M.glass, [['M', 0.78, 0.74], ['L', 0.02, 1.12], ['L', -0.95, 1.13], ['L', -1.86, 0.82], ['L', 0.78, 0.74]], 1.5, 0.05);
        H.ext(b, M.paint, [['M', 0.04, 1.1], ['L', -0.97, 1.11], ['L', -0.95, 1.165], ['L', 0.0, 1.155], ['L', 0.04, 1.1]], 1.42, 0.015);
        for (let i = 0; i < 6; i++) {
          const t = 0.12 + i * 0.15;
          const px = -0.95 - t * 0.9, py = 1.13 - t * 0.31;
          H.box(b, M.trim, 1.34, 0.025, 0.07, 0, py + 0.03, -px);
        }
        H.mirror((s) => {
          H.box(b, M.paint, 0.46, 0.14, 0.34, s * 0.55, 0.66, -1.88, -0.12, 0, 0);
          H.box(b, M.head, 0.4, 0.1, 0.02, s * 0.55, 0.68, -2.06, -0.12, 0, 0);
          H.box(b, M.trim, 0.16, 0.08, 0.12, s * 0.92, 0.86, -0.58);
          H.box(b, M.trim, 0.035, 0.1, 2.0, s * 0.91, 0.42, 0);
        });
        H.box(b, M.tail, 1.66, 0.16, 0.04, 0, 0.56, 2.165);
        for (let i = 0; i < 3; i++) H.box(b, M.trim, 1.68, 0.012, 0.045, 0, 0.5 + i * 0.05, 2.17);
        H.box(b, M.trim, 1.84, 0.14, 0.12, 0, 0.3, -2.16);
        H.box(b, M.trim, 1.84, 0.14, 0.12, 0, 0.3, 2.14);
        H.box(b, M.trim, 1.2, 0.05, 0.02, 0, 0.42, -2.2);
      },
    },
    {
      id: 'kasif', name: 'Kâşif 4x4', tag: 'Arazi',
      desc: 'Haritanın bittiği yerde başlayan bir dost.',
      vmax: 180, accel: 5.0, engine: 'diesel', stats: { hiz: 58, ivme: 52, ruh: 85 },
      paint: '#2a9d8f', W: 2.0, L: 4.7,
      wheels: { style: 'offroad', r: 0.46, w: 0.32, x: 0.86, front: -1.5, rear: 1.45 },
      sculpt: { plan: 0.04, tumble: 0.03, glass: 0.06, tuck: 0.03 }, caliper: '#2b2c31',
      head: [[-0.68, 0.86, -2.36], [0.68, 0.86, -2.36]],
      build(b, M) {
        H.ext(b, M.paint, [
          ['M', -2.25, 0.42], ['W', -1.45, 0.48, 0.56, 0.42], ['W', 1.5, 0.48, 0.56, 0.42],
          ['L', 2.22, 0.42], ['Q', 2.34, 0.44, 2.34, 0.6], ['L', 2.32, 0.98], ['Q', 2.3, 1.08, 2.15, 1.1],
          ['L', 1.05, 1.16], ['L', -2.22, 1.18], ['Q', -2.32, 1.18, -2.33, 1.05], ['L', -2.33, 0.55], ['Q', -2.32, 0.42, -2.25, 0.42],
        ], 2.0, 0.08);
        H.ext(b, M.glass, [['M', 1.08, 1.14], ['L', 0.64, 1.74], ['L', -2.14, 1.76], ['L', -2.26, 1.16], ['L', 1.08, 1.14]], 1.84, 0.05);
        H.ext(b, M.paint, [['M', 0.68, 1.72], ['L', -2.18, 1.74], ['L', -2.16, 1.83], ['L', 0.64, 1.81], ['L', 0.68, 1.72]], 1.9, 0.02);
        [-0.35, 1.35, 2.15].forEach((z) => H.box(b, M.paint, 1.88, 0.6, 0.12, 0, 1.45, z));
        H.mirror((s) => {
          H.box(b, M.trim, 0.06, 0.06, 2.5, s * 0.78, 1.92, 0.75);
          H.torus(b, M.trim, 0.58, 0.07, Math.PI, s * 1.0, 0.48, -1.5, 0, Math.PI / 2, 0);
          H.torus(b, M.trim, 0.58, 0.07, Math.PI, s * 1.0, 0.48, 1.45, 0, Math.PI / 2, 0);
          H.cyl(b, M.head, 0.13, 0.13, 0.05, 20, s * 0.68, 0.86, -2.35, Math.PI / 2, 0, 0);
          H.torus(b, M.chrome, 0.14, 0.018, TAU, s * 0.68, 0.86, -2.37, 0, 0, 0);
          H.box(b, M.tail, 0.12, 0.36, 0.05, s * 0.9, 0.88, 2.34);
          H.box(b, M.trim, 0.18, 0.2, 0.14, s * 1.06, 1.25, -0.95);
        });
        [-0.2, 0.75, 1.7].forEach((z) => H.box(b, M.trim, 1.62, 0.05, 0.06, 0, 1.92, z));
        H.box(b, M.head, 1.3, 0.07, 0.09, 0, 1.97, -0.48);
        H.box(b, M.trim, 1.36, 0.12, 0.12, 0, 1.97, -0.42);
        H.box(b, M.trim, 0.95, 0.3, 0.05, 0, 0.86, -2.36);
        for (let i = 0; i < 4; i++) H.box(b, M.darkMetal, 0.9, 0.02, 0.06, 0, 0.76 + i * 0.065, -2.38);
        H.box(b, M.trim, 2.06, 0.18, 0.2, 0, 0.5, -2.4);
        H.box(b, M.trim, 2.06, 0.18, 0.2, 0, 0.5, 2.4);
        H.box(b, M.darkMetal, 1.3, 0.06, 0.06, 0, 0.82, -2.56);
        H.cyl(b, M.rubber, 0.42, 0.42, 0.26, 24, 0, 1.0, 2.5, Math.PI / 2, 0, 0);
        H.cyl(b, M.darkMetal, 0.24, 0.24, 0.27, 16, 0, 1.0, 2.5, Math.PI / 2, 0, 0);
      },
    },
    {
      id: 'riviera', name: 'Riviera 62', tag: 'Klasik Üstü Açık',
      desc: 'Saçlarda rüzgâr, kromda gün batımı.',
      vmax: 190, accel: 5.4, engine: 'classic', stats: { hiz: 62, ivme: 56, ruh: 100 },
      paint: '#7fc8c0', W: 2.0, L: 5.2,
      wheels: { style: 'whitewall', r: 0.34, w: 0.24, x: 0.84, front: -1.6, rear: 1.55 },
      sculpt: { plan: 0.08, tumble: 0.05, glass: 0.1, tuck: 0.05 }, caliper: null, // kampana fren
      head: [[-0.7, 0.6, -2.56], [0.7, 0.6, -2.56]],
      build(b, M) {
        H.ext(b, M.paint, [
          ['M', -2.55, 0.26], ['W', -1.55, 0.34, 0.42, 0.26], ['W', 1.6, 0.34, 0.42, 0.26],
          ['L', 2.42, 0.26], ['Q', 2.6, 0.3, 2.56, 0.52], ['Q', 2.52, 0.7, 2.3, 0.74],
          ['Q', 1.5, 0.8, 0.55, 0.8], ['L', -2.2, 0.82], ['Q', -2.6, 0.82, -2.66, 0.7],
          ['L', -2.66, 0.4], ['Q', -2.64, 0.26, -2.55, 0.26],
        ], 2.0, 0.07); // pah köşe yarıçapından büyük olunca ekstrüzyon katlanıyordu
        H.mirror((s) => {
          H.ext(b, M.paint, [['M', -1.2, 0.84], ['Q', -2.2, 0.88, -2.72, 1.02], ['L', -2.72, 0.7], ['L', -1.2, 0.68], ['L', -1.2, 0.84]], 0.16, 0.035, s * 0.89, 0, 0);
          H.cyl(b, M.head, 0.12, 0.12, 0.05, 20, s * 0.7, 0.6, -2.58, Math.PI / 2, 0, 0);
          H.torus(b, M.chrome, 0.13, 0.022, TAU, s * 0.7, 0.6, -2.6, 0, 0, 0);
          H.cyl(b, M.tail, 0.07, 0.07, 0.05, 14, s * 0.9, 0.88, 2.71, Math.PI / 2, 0, 0);
          H.box(b, M.chrome, 0.025, 0.035, 4.2, s * 1.0, 0.6, 0);
          H.box(b, M.chrome, 0.03, 0.36, 0.03, s * 0.8, 0.97, -0.2, 0.62, 0, 0);
          H.box(b, M.leather, 0.56, 0.07, 0.5, s * 0.42, 0.835, 0.32);
          H.box(b, M.leather, 0.56, 0.3, 0.1, s * 0.42, 0.95, 0.58, 0.2, 0, 0);
        });
        H.box(b, M.trim, 1.74, 0.02, 2.2, 0, 0.815, 0.65);
        H.box(b, M.glassTint, 1.56, 0.36, 0.015, 0, 0.97, -0.2, 0.62, 0, 0);
        H.box(b, M.chrome, 1.62, 0.03, 0.03, 0, 1.12, -0.09, 0.62, 0, 0);
        H.box(b, M.leather, 1.46, 0.07, 0.46, 0, 0.835, 1.3);
        H.box(b, M.leather, 1.46, 0.28, 0.1, 0, 0.94, 1.54, 0.2, 0, 0);
        H.torus(b, M.trim, 0.16, 0.018, TAU, -0.42, 0.98, 0.04, -0.45, 0, 0);
        H.box(b, M.chrome, 2.02, 0.13, 0.13, 0, 0.34, -2.62);
        H.box(b, M.chrome, 2.02, 0.13, 0.13, 0, 0.36, 2.7);
        H.box(b, M.chrome, 1.1, 0.16, 0.04, 0, 0.5, -2.6);
        for (let i = 0; i < 5; i++) H.box(b, M.trim, 1.06, 0.012, 0.045, 0, 0.44 + i * 0.028, -2.6);
      },
    },
    {
      id: 'volt', name: 'Volt X', tag: 'Elektrikli Hiper',
      desc: 'Sessizce süzülen bir ışık çizgisi.',
      vmax: 300, accel: 10, engine: 'ev', stats: { hiz: 100, ivme: 100, ruh: 80 },
      paint: '#1d1f2b', accent: '#3ef0ff', W: 2.0, L: 4.8,
      wheels: { style: 'aero', r: 0.37, w: 0.26, x: 0.86, front: -1.5, rear: 1.5 },
      sculpt: { plan: 0.12, tumble: 0.08, glass: 0.16, tuck: 0.05 }, caliper: '#1fd4e6', pearl: true,
      head: [[-0.6, 0.42, -2.34], [0.6, 0.42, -2.34]],
      build(b, M) {
        H.ext(b, M.paint, [
          ['M', -2.32, 0.2], ['W', -1.5, 0.37, 0.43, 0.2], ['W', 1.5, 0.37, 0.43, 0.2],
          ['L', 2.2, 0.2], ['Q', 2.48, 0.22, 2.42, 0.36], ['Q', 1.7, 0.6, 0.95, 0.68],
          ['L', -1.5, 0.74], ['Q', -2.25, 0.78, -2.38, 0.62], ['L', -2.38, 0.3], ['Q', -2.38, 0.2, -2.32, 0.2],
        ], 2.0, 0.12);
        H.ext(b, M.glassTint, [['M', 1.15, 0.64], ['Q', 0.3, 1.12, -0.55, 1.1], ['Q', -1.5, 1.02, -2.15, 0.72], ['L', 1.15, 0.64]], 1.4, 0.16);
        H.box(b, M.head, 1.7, 0.03, 0.05, 0, 0.42, -2.34, 0.2, 0, 0);
        H.box(b, M.tail, 1.92, 0.04, 0.05, 0, 0.62, 2.38);
        H.mirror((s) => {
          H.box(b, M.accent, 0.03, 0.03, 2.3, s * 1.0, 0.24, 0);
          H.box(b, M.trim, 0.05, 0.3, 0.05, s * 0.6, 0.86, 2.02);
          H.box(b, M.trim, 0.12, 0.2, 0.7, s * 0.99, 0.42, 1.0);
        });
        H.box(b, M.paint, 1.96, 0.04, 0.36, 0, 1.02, 2.06, 0.06, 0, 0);
        H.box(b, M.accent, 1.9, 0.012, 0.02, 0, 1.0, 2.24);
        H.box(b, M.trim, 1.6, 0.1, 0.12, 0, 0.26, 2.36);
        H.box(b, M.trim, 1.2, 0.06, 0.1, 0, 0.27, -2.32);
      },
    },
  ];

  SY.carById = (id) => SY.CARS.find((c) => c.id === id) || SY.CARS[0];

  // garaj filtresi için sınıflar (def.kind)
  SY.CAR_KINDS = [
    { id: 'spor', name: 'Spor' },
    { id: 'klasik', name: 'Klasik' },
    { id: 'arazi', name: 'Arazi & İş' },
  ];
  SY.CARS.forEach((c) => { c.kind = c.kind || { aurora: 'spor', retro: 'klasik', kasif: 'arazi', riviera: 'klasik', volt: 'spor' }[c.id]; });

  // Ek araba dosyaları (js/araba-*.js) buradan kaydolur. Aynı id ikinci kez gelirse yenisi eskinin yerine geçer.
  SY.registerCar = function (def) {
    const i = SY.CARS.findIndex((c) => c.id === def.id);
    if (i >= 0) SY.CARS[i] = def;
    else SY.CARS.push(def);
    return def;
  };

  // Ek araba dosyalarının kullandığı yapı taşları
  SY.carKit = { H, mk, TAU, extrude, shapeFrom, remeshPlanar };

  SY.PAINTS = [
    { name: 'Lav Kırmızısı', hex: '#c8102e' },
    { name: 'İnci Beyazı', hex: '#f1f1f1' },
    { name: 'Gece Mavisi', hex: '#1d3557' },
    { name: 'Obsidyen', hex: '#121216' },
    { name: 'Altın', hex: '#d9a521' },
    { name: 'Ametist', hex: '#6d2bb8' },
    { name: 'Zümrüt', hex: '#2a9d8f' },
    { name: 'Nane', hex: '#7fc8c0' },
    { name: 'Gümüş', hex: '#a9b0b8' },
    { name: 'Mercan', hex: '#ff6b5b' },
  ];

  /* ---------- araç oluştur ---------- */
  SY.buildCar = function (def, paintHex, opts) {
    opts = opts || {};
    const M = makeMats(paintHex || def.paint, def.accent || opts.accent, def.caliper);
    if (def.pearl) Object.assign(M.paint, { iridescence: 0.6, iridescenceIOR: 1.6, iridescenceThicknessRange: [180, 520] });
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    def.build(body, M);
    lamps(body, M);

    // kemer içi kaplama
    const w = def.wheels;
    const R = w.r + 0.09;
    const y0 = w.r * 0.55, y1 = w.r + R - 0.02;
    [w.front, w.rear].forEach((z) => H.box(body, M.trim, def.W - 0.5, y1 - y0, R * 2 - 0.04, 0, (y0 + y1) / 2, z));

    // gövdeyi yont, normalleri temizle, boyaya pul UV'si ver
    sculpt(body, M, def.sculpt || { plan: 0, tumble: 0, glass: 0, tuck: 0 });
    body.children.forEach((m) => { if (m.isMesh && m.material === M.paint) addSkewUV(m); });

    const wheels = [];
    [w.front, w.rear].forEach((z, ai) => {
      [1, -1].forEach((s) => {
        const pivot = new THREE.Group();
        pivot.position.set(s * w.x, w.r, z);
        const spin = new THREE.Group();
        const wm = makeWheel(w.r, w.w, w.style, M);
        if (s < 0) wm.rotation.y = Math.PI;
        spin.add(wm);
        pivot.add(spin);
        // fren kaliperi dönmez, direksiyonla birlikte döner → pivot'a bağlı
        if (def.caliper) pivot.add(mk(new THREE.BoxGeometry(0.06, w.r * 0.34, w.r * 0.26), M.caliper, s * w.w * 0.05, w.r * 0.36, w.r * 0.26, -0.6, 0, 0));
        root.add(pivot);
        wheels.push({ pivot, spin, r: w.r, front: ai === 0 });
      });
    });

    // zemin gölgesi
    const shTex = SY.radialTexture([[0, 'rgba(0,0,0,0.85)'], [0.55, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']], 128);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(def.W + 0.9, def.L + 1.0), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    shadow.renderOrder = 2;
    root.add(shadow);

    // gerçek gölge: araç gölge atar, altındaki yakalayıcı düzlem onu taşır
    // (gölge ışığını world.js yönetir; düşük kalitede kapalı)
    root.traverse((o) => { if (o.isMesh && !o.material.transparent && !o.material.isMeshBasicMaterial) o.castShadow = true; });
    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(def.W + 6, def.L + 6), new THREE.ShadowMaterial({ opacity: 0.55, depthWrite: false }));
    catcher.rotation.x = -Math.PI / 2;
    catcher.position.y = 0.012;
    catcher.receiveShadow = true;
    catcher.renderOrder = 2;
    root.add(catcher);
    // teker temas gölgeleri
    const ctTex = SY.radialTexture([[0, 'rgba(0,0,0,0.9)'], [0.45, 'rgba(0,0,0,0.55)'], [1, 'rgba(0,0,0,0)']], 64);
    wheels.forEach((wh) => {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(w.w * 1.9, wh.r * 1.5), new THREE.MeshBasicMaterial({ map: ctTex, transparent: true, depthWrite: false }));
      c.rotation.x = -Math.PI / 2;
      c.position.set(wh.pivot.position.x, 0.016, wh.pivot.position.z);
      c.renderOrder = 3;
      root.add(c);
    });

    // alt ışık
    const ugTex = SY.radialTexture([[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']], 128);
    const under = new THREE.Mesh(new THREE.PlaneGeometry(def.W + 2.6, def.L + 2.4), new THREE.MeshBasicMaterial({
      map: ugTex, color: def.accent || '#3ef0ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9,
    }));
    under.rotation.x = -Math.PI / 2;
    under.position.y = 0.03;
    under.renderOrder = 3;
    under.visible = false;
    root.add(under);

    // far ışığının yola düşen havuzu
    const beams = new THREE.Group();
    const lpTex = SY.canvasTexture(128, 256, (g, cw, ch) => {
      g.beginPath();
      g.moveTo(cw * 0.3, ch);
      g.lineTo(cw * 0.7, ch);
      g.lineTo(cw, 0);
      g.lineTo(0, 0);
      g.closePath();
      const vg = g.createLinearGradient(0, ch, 0, 0);
      vg.addColorStop(0, 'rgba(255,255,255,0)');
      vg.addColorStop(0.06, 'rgba(255,255,255,0.85)');
      vg.addColorStop(0.35, 'rgba(255,255,255,0.5)');
      vg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = vg;
      g.filter = 'blur(10px)';
      g.fill();
    });
    lpTex.wrapS = lpTex.wrapT = THREE.ClampToEdgeWrapping;
    const lpGeo = new THREE.PlaneGeometry(8.5, 30);
    lpGeo.rotateX(-Math.PI / 2);
    const pool = new THREE.Mesh(lpGeo, new THREE.MeshBasicMaterial({
      map: lpTex, color: '#fff0d8', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.32,
    }));
    pool.position.set(0, 0.025, def.head[0][2] - 15);
    pool.renderOrder = 3;
    beams.add(pool);
    beams.visible = false;
    root.add(beams);

    return { def, root, body, wheels, mats: M, shadow, catcher, under, beams, paint: paintHex || def.paint };
  };

  /* ---------- garaj küçük resimleri ---------- */
  let tR = null, tScene = null, tCam = null;
  SY.carThumb = function (def, paintHex) {
    try {
      if (!tR) {
        tR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        tR.setPixelRatio(2);
        tR.setSize(320, 180, false);
        tScene = new THREE.Scene();
        tCam = new THREE.PerspectiveCamera(24, 320 / 180, 0.1, 100);
        tCam.position.set(-6.1, 2.1, -7.4);
        tCam.lookAt(0.1, 0.62, 0.35);
        const skyM = SY.sky.createMaterial();
        SY.sky.apply(skyM, { top: '#232838', mid: '#4a5068', horizon: '#8c90a6', sunDir: [0.3, 0.9, -0.3], sunA: '#ffffff', sunB: '#ffffff', sunSize: 0.35, glow: '#ffffff', glowStr: 0.25 });
        const es = new THREE.Scene();
        es.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), skyM));
        es.add(SY.carFormers(new THREE.Group(), { top: '#232838', horizon: '#8c90a6', sun: '#ffffff', road: '#2a2a30' }));
        const pm = new THREE.PMREMGenerator(tR);
        tScene.environment = pm.fromScene(es, 0.02).texture;
        tScene.add(new THREE.HemisphereLight('#ffffff', '#333344', 0.5));
        const d = new THREE.DirectionalLight('#ffffff', 0.9);
        d.position.set(-4, 8, -3);
        tScene.add(d);
      }
      const car = SY.buildCar(def, paintHex);
      car.shadow.material.opacity = 0.9;
      tScene.add(car.root);
      tR.render(tScene, tCam);
      const url = tR.domElement.toDataURL('image/png');
      tScene.remove(car.root);
      SY.disposeTree(car.root);
      return url;
    } catch (e) {
      return '';
    }
  };
})();
