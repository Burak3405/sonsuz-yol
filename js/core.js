/* Sonsuz Yol — çekirdek yardımcılar */
(function () {
  'use strict';
  const SY = (window.SY = window.SY || {});

  const U = (SY.util = {
    rand: (a, b) => a + Math.random() * (b - a),
    randInt: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
    pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
    lerp: (a, b, t) => a + (b - a) * t,
    clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
    damp: (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt)),
    smoothstep(a, b, v) {
      const t = U.clamp((v - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    },
    seeded(seed) {
      let s = seed >>> 0 || 1;
      return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
      };
    },
  });

  SY.store = {
    get(k, d) {
      try {
        const v = localStorage.getItem('sonsuzyol.' + k);
        return v === null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem('sonsuzyol.' + k, JSON.stringify(v));
      } catch (e) {}
    },
  };

  SY.input = { up: false, down: false, left: false, right: false };

  /* ------------------------------------------------------------------
     Dünya bükme: uzaktaki her şey bir eğri boyunca sağa/sola ve
     yukarı/aşağı kıvrılır. Böylece yol virajlı ve tepeli görünür.
  ------------------------------------------------------------------ */
  SY.bend = { uniforms: { uBend: { value: new THREE.Vector2(0, 0) } } };

  const BEND_HEAD = [
    'uniform vec2 uBend;',
    'vec4 syBend(vec4 wp){',
    '  float dz = clamp(wp.z, -760.0, 0.0);',
    '  wp.x += uBend.x * dz * dz;',
    '  wp.y += uBend.y * dz * dz;',
    '  return wp;',
    '}',
  ].join('\n');

  const PROJECT = [
    'vec4 mvPosition = vec4( transformed, 1.0 );',
    '#ifdef USE_INSTANCING',
    '  mvPosition = instanceMatrix * mvPosition;',
    '#endif',
    'mvPosition = viewMatrix * syBend( modelMatrix * mvPosition );',
    'gl_Position = projectionMatrix * mvPosition;',
  ].join('\n');

  SY.patchBend = function (mat) {
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.uBend = SY.bend.uniforms.uBend;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + BEND_HEAD)
        .replace('#include <project_vertex>', PROJECT);
    };
    mat.customProgramCacheKey = function () {
      return 'sybend';
    };
    return mat;
  };

  /* ------------------------------------------------------------------
     Canvas dokuları
  ------------------------------------------------------------------ */
  SY.canvasTexture = function (w, h, draw, rx, ry) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = SY.maxAniso || 4;
    if (rx) t.repeat.set(rx, ry || rx);
    return t;
  };

  // Kenarlardan taşan öğeleri karşı kenara da çizer (kusursuz döşeme)
  SY.wrapScatter = function (w, h, n, margin, fn) {
    for (let i = 0; i < n; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = Math.random();
      fn(x, y, r, i);
      if (x < margin) fn(x + w, y, r, i);
      if (x > w - margin) fn(x - w, y, r, i);
      if (y < margin) fn(x, y + h, r, i);
      if (y > h - margin) fn(x, y - h, r, i);
    }
  };

  SY.radialTexture = function (stops, size) {
    size = size || 128;
    return SY.canvasTexture(size, size, (g, w, h) => {
      const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      stops.forEach((s) => grd.addColorStop(s[0], s[1]));
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
    });
  };

  /* ------------------------------------------------------------------
     Düşük poligonlu parça birleştirme (vertex renkli)
  ------------------------------------------------------------------ */
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const _c = new THREE.Color();

  SY.part = function (geo, color, o) {
    o = o || {};
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0);
    _q.setFromEuler(_e);
    const s = o.s != null ? o.s : 1;
    _s.set(o.sx != null ? o.sx : s, o.sy != null ? o.sy : s, o.sz != null ? o.sz : s);
    _p.set(o.x || 0, o.y || 0, o.z || 0);
    _m.compose(_p, _q, _s);
    g.applyMatrix4(_m);
    _c.set(color);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    const jit = o.jitter || 0;
    for (let i = 0; i < n; i++) {
      const k = 1 - Math.random() * jit;
      arr[i * 3] = _c.r * k;
      arr[i * 3 + 1] = _c.g * k;
      arr[i * 3 + 2] = _c.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (g.attributes.uv2) g.deleteAttribute('uv2');
    return g;
  };

  SY.merge = function (parts) {
    const g = THREE.BufferGeometryUtils.mergeBufferGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return g;
  };

  SY.disposeTree = function (obj) {
    obj.traverse((o) => {
      // InstancedMesh'in instanceMatrix/instanceColor tamponları ancak bununla silinir
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          ['map', 'emissiveMap', 'normalMap', 'alphaMap', 'roughnessMap'].forEach((k) => {
            if (m[k]) m[k].dispose();
          });
          if (m.uniforms) {
            Object.values(m.uniforms).forEach((u) => {
              if (u && u.value && u.value.isTexture) u.value.dispose();
            });
          }
          m.dispose();
        });
      }
    });
  };
})();
