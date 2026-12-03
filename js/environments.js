/* Sonsuz Yol — rotalar (ortamlar) */
(function () {
  'use strict';
  const SY = window.SY;
  const U = SY.util;
  const P = SY.part;
  const TAU = Math.PI * 2;

  /* ---------------- malzemeler ---------------- */
  function vc(o) {
    return SY.patchBend(new THREE.MeshStandardMaterial(Object.assign({
      vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0, envMapIntensity: 0.55,
    }, o || {})));
  }
  function emi(color, intensity, o) {
    return SY.patchBend(new THREE.MeshStandardMaterial(Object.assign({
      color: '#000000', emissive: color, emissiveIntensity: intensity || 2, roughness: 1, envMapIntensity: 0,
    }, o || {})));
  }
  function basic(o) {
    return SY.patchBend(new THREE.MeshBasicMaterial(o));
  }
  const C = (hex) => new THREE.Color(hex);
  const tintFrom = (list, jitter) => () => {
    const c = C(U.pick(list));
    const k = 1 - Math.random() * (jitter || 0.15);
    return c.multiplyScalar(k);
  };

  /* ---------------- geometri üreticileri ---------------- */
  const G = {
    palm(trunkC, leafC, nutC) {
      const parts = [];
      let x = 0, y = 0;
      const segH = 1.25;
      for (let i = 0; i < 7; i++) {
        const r0 = 0.27 - i * 0.022, r1 = r0 - 0.022, a = i * 0.055;
        parts.push(P(new THREE.CylinderGeometry(r1, r0, segH * 1.04, 7), trunkC, {
          x: x + Math.sin(a) * segH / 2, y: y + Math.cos(a) * segH / 2, rz: -a, jitter: 0.12,
        }));
        x += Math.sin(a) * segH;
        y += Math.cos(a) * segH;
      }
      for (let k = 0; k < 11; k++) {
        const a = (k / 11) * TAU + (k % 2) * 0.2;
        const droop = k % 2 ? -0.62 : -0.28;
        const len = k % 2 ? 3.3 : 3.9;
        const leaf = new THREE.ConeGeometry(0.42, len, 4, 1);
        leaf.rotateZ(-Math.PI / 2);
        leaf.scale(1, 0.12, 1);
        leaf.translate(len / 2, 0, 0);
        parts.push(P(leaf, leafC, { x, y, rz: droop, ry: a, jitter: 0.18 }));
      }
      parts.push(P(new THREE.IcosahedronGeometry(0.34, 0), nutC || trunkC, { x, y: y - 0.2 }));
      return SY.merge(parts);
    },

    cactus(c) {
      const p = [];
      p.push(P(new THREE.CylinderGeometry(0.34, 0.4, 4.6, 8), c, { y: 2.3, jitter: 0.1 }));
      p.push(P(new THREE.SphereGeometry(0.34, 8, 4, 0, TAU, 0, Math.PI / 2), c, { y: 4.6 }));
      [[1, 1.7, 1.4], [-1, 2.5, 1.0]].forEach(([s, h, up]) => {
        p.push(P(new THREE.CylinderGeometry(0.2, 0.2, 0.75, 7), c, { x: s * 0.6, y: h, rz: Math.PI / 2 }));
        p.push(P(new THREE.CylinderGeometry(0.22, 0.22, up, 7), c, { x: s * 0.95, y: h + up / 2 }));
        p.push(P(new THREE.SphereGeometry(0.22, 7, 3, 0, TAU, 0, Math.PI / 2), c, { x: s * 0.95, y: h + up }));
      });
      return SY.merge(p);
    },

    rock(c, flat) {
      return SY.merge([P(new THREE.DodecahedronGeometry(1, 0), c, { y: 0.25, sx: 1.35, sy: flat || 0.75, sz: 1.05, jitter: 0.18 })]);
    },

    butte(c1, c2) {
      return SY.merge([
        P(new THREE.CylinderGeometry(11, 13, 10, 7), c1, { y: 5, jitter: 0.08 }),
        P(new THREE.CylinderGeometry(10, 11, 7, 7), c2, { y: 13.5, jitter: 0.08 }),
        P(new THREE.CylinderGeometry(9.2, 10, 5, 7), c1, { y: 19.5, jitter: 0.08 }),
      ]);
    },

    shrub(c) {
      return SY.merge([
        P(new THREE.IcosahedronGeometry(0.8, 0), c, { y: 0.35, sy: 0.6, jitter: 0.25 }),
        P(new THREE.IcosahedronGeometry(0.55, 0), c, { x: 0.6, y: 0.3, z: 0.2, sy: 0.6, jitter: 0.25 }),
        P(new THREE.IcosahedronGeometry(0.5, 0), c, { x: -0.5, y: 0.25, z: -0.3, sy: 0.6, jitter: 0.25 }),
      ]);
    },

    pole(c) {
      return SY.merge([
        P(new THREE.CylinderGeometry(0.1, 0.14, 8.6, 6), c, { y: 4.3 }),
        P(new THREE.BoxGeometry(2.6, 0.14, 0.14), c, { y: 7.9 }),
        P(new THREE.CylinderGeometry(0.05, 0.06, 0.25, 5), '#d7dde2', { x: -1.1, y: 8.1 }),
        P(new THREE.CylinderGeometry(0.05, 0.06, 0.25, 5), '#d7dde2', { x: 0, y: 8.1 }),
        P(new THREE.CylinderGeometry(0.05, 0.06, 0.25, 5), '#d7dde2', { x: 1.1, y: 8.1 }),
      ]);
    },

    pine(c, snow) {
      const p = [P(new THREE.CylinderGeometry(0.16, 0.24, 1.6, 6), '#3d2a20', { y: 0.8 })];
      for (let i = 0; i < 4; i++) {
        const r = 2.1 - i * 0.45, h = 2.5 - i * 0.3, y = 1.1 + i * 1.25;
        p.push(P(new THREE.ConeGeometry(r, h, 7), c, { y: y + h / 2, ry: i * 0.4, jitter: 0.15 }));
        if (snow) {
          const hc = h * 0.42;
          p.push(P(new THREE.ConeGeometry(r * 0.44, hc, 7), snow, { y: y + h - hc / 2 + 0.03, ry: i * 0.4 }));
        }
      }
      return SY.merge(p);
    },

    reflectorPost() {
      return SY.merge([
        P(new THREE.BoxGeometry(0.1, 1.05, 0.1), '#e8edf2', { y: 0.52 }),
        P(new THREE.BoxGeometry(0.105, 0.12, 0.105), '#15171c', { y: 0.72 }),
      ]);
    },

    treeTrunk(c) {
      return SY.merge([
        P(new THREE.CylinderGeometry(0.2, 0.32, 3.4, 6), c, { y: 1.7 }),
        P(new THREE.CylinderGeometry(0.08, 0.13, 1.6, 5), c, { x: 0.5, y: 3.2, rz: -0.7 }),
        P(new THREE.CylinderGeometry(0.08, 0.13, 1.5, 5), c, { x: -0.45, y: 3.3, z: 0.2, rz: 0.75 }),
      ]);
    },

    treeCrown() {
      const blobs = [[0, 4.6, 0, 2.0], [1.2, 3.9, 0.3, 1.4], [-1.1, 4.0, -0.4, 1.5], [0.2, 5.7, 0.2, 1.35], [-0.3, 3.7, 1.1, 1.15], [0.5, 4.2, -1.1, 1.2]];
      return SY.merge(blobs.map((b) => P(new THREE.IcosahedronGeometry(b[3], 0), '#ffffff', { x: b[0], y: b[1], z: b[2], jitter: 0.3 })));
    },

    bush() {
      return SY.merge([
        P(new THREE.IcosahedronGeometry(0.9, 0), '#ffffff', { y: 0.5, sy: 0.75, jitter: 0.3 }),
        P(new THREE.IcosahedronGeometry(0.65, 0), '#ffffff', { x: 0.7, y: 0.4, sy: 0.75, jitter: 0.3 }),
      ]);
    },

    fence(c, spacing) {
      return SY.merge([
        P(new THREE.BoxGeometry(0.13, 1.15, 0.13), c, { y: 0.57 }),
        P(new THREE.BoxGeometry(0.06, 0.11, spacing), c, { y: 0.82, z: -spacing / 2 }),
        P(new THREE.BoxGeometry(0.06, 0.11, spacing), c, { y: 0.45, z: -spacing / 2 }),
      ]);
    },

    guardrail(spacing) {
      return SY.merge([
        P(new THREE.BoxGeometry(0.12, 0.8, 0.12), '#7b8089', { y: 0.4 }),
        P(new THREE.BoxGeometry(0.07, 0.32, spacing), '#c9ced6', { y: 0.6, z: -spacing / 2 }),
      ]);
    },

    lampPole(c) {
      return SY.merge([
        P(new THREE.CylinderGeometry(0.08, 0.13, 7.6, 7), c, { y: 3.8 }),
        P(new THREE.BoxGeometry(2.3, 0.09, 0.09), c, { x: -1.1, y: 7.5 }),
        P(new THREE.BoxGeometry(0.8, 0.16, 0.34), c, { x: -2.2, y: 7.42 }),
      ]);
    },
    lampBulb() {
      return SY.merge([P(new THREE.BoxGeometry(0.62, 0.04, 0.24), '#ffffff', { x: -2.2, y: 7.32 })]);
    },
    lampPool() {
      const g = new THREE.PlaneGeometry(4.6, 10);
      g.rotateX(-Math.PI / 2);
      g.translate(-3.4, 0.05, 0);
      return g;
    },

    pylonBody() {
      return SY.merge([
        P(new THREE.BoxGeometry(0.34, 4.8, 0.34), '#140726', { y: 2.4 }),
        P(new THREE.BoxGeometry(0.7, 0.3, 0.7), '#140726', { y: 0.15 }),
      ]);
    },
    pylonGlow() {
      return SY.merge([
        P(new THREE.BoxGeometry(0.4, 0.22, 0.4), '#ffffff', { y: 4.9 }),
        P(new THREE.BoxGeometry(0.05, 4.2, 0.05), '#ffffff', { x: -0.19, y: 2.5 }),
      ]);
    },

    gateBody() {
      return SY.merge([
        P(new THREE.BoxGeometry(0.7, 8.4, 0.7), '#0e0420', { x: -7.6, y: 4.2 }),
        P(new THREE.BoxGeometry(0.7, 8.4, 0.7), '#0e0420', { x: 7.6, y: 4.2 }),
        P(new THREE.BoxGeometry(15.9, 0.8, 0.7), '#0e0420', { y: 8.6 }),
      ]);
    },
    gateGlow() {
      return SY.merge([
        P(new THREE.BoxGeometry(0.09, 7.8, 0.09), '#ffffff', { x: -7.22, y: 4.1, z: -0.36 }),
        P(new THREE.BoxGeometry(0.09, 7.8, 0.09), '#ffffff', { x: 7.22, y: 4.1, z: -0.36 }),
        P(new THREE.BoxGeometry(14.5, 0.09, 0.09), '#ffffff', { y: 8.18, z: -0.36 }),
        P(new THREE.BoxGeometry(15.4, 0.06, 0.06), '#ffffff', { y: 9.02, z: -0.36 }),
      ]);
    },

    building(w, h, d, tile) {
      const g = new THREE.BoxGeometry(w, h, d);
      const uv = g.attributes.uv, n = g.attributes.normal;
      for (let i = 0; i < uv.count; i++) {
        const nx = Math.abs(n.getX(i)), nz = Math.abs(n.getZ(i));
        let su = 0.001, sv = 0.001;
        if (nx > 0.5) { su = d / tile; sv = h / tile; }
        else if (nz > 0.5) { su = w / tile; sv = h / tile; }
        uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
      }
      g.translate(0, h / 2, 0);
      return g;
    },
  };

  /* ---------------- zemin dokuları ---------------- */
  function strokeWave(g, w, y0, k, ph, amp, color, alpha, lw) {
    g.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const y = y0 + Math.sin((x / w) * TAU * k + ph) * amp + Math.sin((x / w) * TAU * k * 3 + ph * 2) * amp * 0.25;
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.strokeStyle = color;
    g.globalAlpha = alpha;
    g.lineWidth = lw;
    g.stroke();
  }

  const D = {
    grid(base, line, glow) {
      return (g, w, h) => {
        g.fillStyle = glow ? '#000000' : base;
        g.fillRect(0, 0, w, h);
        const lw = w * 0.03;
        const stroke = (alpha, width) => {
          g.globalAlpha = alpha;
          g.strokeStyle = line;
          g.lineWidth = width;
          g.beginPath();
          g.moveTo(0, 0); g.lineTo(0, h); g.moveTo(w, 0); g.lineTo(w, h);
          g.moveTo(0, 0); g.lineTo(w, 0); g.moveTo(0, h); g.lineTo(w, h);
          g.stroke();
        };
        if (glow) { stroke(0.12, lw * 6); stroke(0.3, lw * 2.6); }
        stroke(1, lw);
        g.globalAlpha = 1;
      };
    },
    sand(base, dark, light) {
      return (g, w, h) => {
        g.fillStyle = base;
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 30; i++) {
          const y0 = Math.random() * h, k = 1 + Math.floor(Math.random() * 3), ph = Math.random() * TAU, amp = 2 + Math.random() * 5;
          [-h, 0, h].forEach((off) => {
            strokeWave(g, w, y0 + off, k, ph, amp, dark, 0.22, 2.4);
            strokeWave(g, w, y0 + off - 2.2, k, ph, amp, light, 0.2, 1.4);
          });
        }
        SY.wrapScatter(w, h, 2600, 2, (x, y, r) => {
          g.fillStyle = r < 0.5 ? dark : light;
          g.globalAlpha = 0.3;
          g.fillRect(x, y, 1.3, 1.3);
        });
        g.globalAlpha = 1;
      };
    },
    snow(base, shade) {
      return (g, w, h) => {
        g.fillStyle = base;
        g.fillRect(0, 0, w, h);
        SY.wrapScatter(w, h, 70, 50, (x, y, r) => {
          const rad = 18 + r * 40;
          const grd = g.createRadialGradient(x, y, 0, x, y, rad);
          grd.addColorStop(0, `rgba(${shade},0.35)`);
          grd.addColorStop(1, `rgba(${shade},0)`);
          g.fillStyle = grd;
          g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        });
        SY.wrapScatter(w, h, 700, 2, (x, y, r) => {
          g.fillStyle = '#ffffff';
          g.globalAlpha = 0.4 + r * 0.6;
          g.fillRect(x, y, 1, 1);
        });
        g.globalAlpha = 1;
      };
    },
    grass(base, cols, n) {
      return (g, w, h) => {
        g.fillStyle = base;
        g.fillRect(0, 0, w, h);
        SY.wrapScatter(w, h, 60, 40, (x, y, r) => {
          g.fillStyle = r < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
          g.beginPath(); g.arc(x, y, 14 + r * 30, 0, TAU); g.fill();
        });
        SY.wrapScatter(w, h, n || 6000, 8, (x, y, r, i) => {
          g.strokeStyle = cols[i % cols.length];
          g.globalAlpha = 0.5 + r * 0.4;
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + (r - 0.5) * 3, y - 3 - r * 5);
          g.stroke();
        });
        g.globalAlpha = 1;
      };
    },
    concrete(base, line) {
      return (g, w, h) => {
        g.fillStyle = base;
        g.fillRect(0, 0, w, h);
        SY.wrapScatter(w, h, 50, 40, (x, y, r) => {
          g.fillStyle = 'rgba(0,0,0,0.18)';
          g.beginPath(); g.arc(x, y, 8 + r * 26, 0, TAU); g.fill();
        });
        SY.wrapScatter(w, h, 3000, 2, (x, y, r) => {
          g.fillStyle = r < 0.5 ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.05)';
          g.fillRect(x, y, 1, 1);
        });
        g.fillStyle = line;
        for (let i = 0; i <= 4; i++) {
          g.fillRect((i * w) / 4 - 1, 0, 2, h);
          g.fillRect(0, (i * h) / 4 - 1, w, 2);
        }
      };
    },
    leaves(base, cols) {
      return (g, w, h) => {
        g.fillStyle = base;
        g.fillRect(0, 0, w, h);
        SY.wrapScatter(w, h, 3200, 8, (x, y, r, i) => {
          g.fillStyle = cols[i % cols.length];
          g.globalAlpha = 0.55 + r * 0.45;
          g.save();
          g.translate(x, y);
          g.rotate(r * TAU);
          g.beginPath();
          g.ellipse(0, 0, 2.4 + r * 2.6, 1.2 + r * 1.1, 0, 0, TAU);
          g.fill();
          g.restore();
        });
        g.globalAlpha = 1;
      };
    },
  };

  /* ---------------- şehir pencereleri ---------------- */
  function windowTextures() {
    const S = 512, cols = 12, rows = 10, cw = S / cols, rh = S / rows;
    const plan = [];
    const rnd = U.seeded(77);
    const palette = ['#ffd38a', '#ffe7bf', '#a9dcff', '#ff9ad5', '#8ef5ff'];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const lit = rnd() < 0.3;
      plan.push({ r, c, lit, col: palette[Math.floor(rnd() * palette.length)], a: 0.45 + rnd() * 0.55 });
    }
    const map = SY.canvasTexture(S, S, (g) => {
      g.fillStyle = '#16161f';
      g.fillRect(0, 0, S, S);
      plan.forEach((p) => {
        g.fillStyle = p.lit ? p.col : '#0a0c14';
        g.globalAlpha = p.lit ? 0.7 : 1;
        g.fillRect(p.c * cw + cw * 0.2, p.r * rh + rh * 0.22, cw * 0.6, rh * 0.52);
      });
      g.globalAlpha = 1;
      g.fillStyle = '#1d1d2a';
      for (let c = 0; c < cols; c += 3) g.fillRect(c * cw - 2, 0, 4, S);
    });
    const em = SY.canvasTexture(S, S, (g) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, S, S);
      plan.forEach((p) => {
        if (!p.lit) return;
        g.fillStyle = p.col;
        g.globalAlpha = p.a;
        g.fillRect(p.c * cw + cw * 0.2, p.r * rh + rh * 0.22, cw * 0.6, rh * 0.52);
      });
      g.globalAlpha = 1;
    });
    return { map, em };
  }

  /* ---------------- okyanus ---------------- */
  function oceanNormal() {
    const S = 256;
    const H = new Float32Array(S * S);
    const waves = [];
    for (let i = 0; i < 9; i++) {
      waves.push({ fx: U.randInt(-6, 6), fy: U.randInt(1, 9), a: 1 / (1 + i * 0.6), p: Math.random() * TAU });
    }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let h = 0;
      const u = x / S, v = y / S;
      for (const w of waves) h += Math.sin(TAU * (u * w.fx + v * w.fy) + w.p) * w.a;
      H[y * S + x] = h;
    }
    return SY.canvasTexture(S, S, (g) => {
      const img = g.createImageData(S, S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const l = H[y * S + ((x - 1 + S) % S)], r = H[y * S + ((x + 1) % S)];
        const t = H[((y - 1 + S) % S) * S + x], b = H[((y + 1) % S) * S + x];
        let nx = (l - r) * 1.4, ny = (t - b) * 1.4, nz = 1;
        const len = Math.hypot(nx, ny, nz);
        nx /= len; ny /= len; nz /= len;
        const i = (y * S + x) * 4;
        img.data[i] = (nx * 0.5 + 0.5) * 255;
        img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
        img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
        img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    });
  }

  function oceanExtra(layer, api) {
    const nrm = oceanNormal();
    const tile = 34;
    const OW = 3200, OL = 3400;
    nrm.repeat.set(OW / tile, OL / tile);
    const geo = new THREE.PlaneGeometry(OW, OL, 8, 320);
    geo.rotateX(-Math.PI / 2);
    geo.translate(-26 - OW / 2, -0.35, 60 - OL / 2);
    const mat = SY.patchBend(new THREE.MeshStandardMaterial({
      color: '#1a3158', roughness: 0.26, metalness: 0.1, normalMap: nrm, normalScale: new THREE.Vector2(0.45, 0.45), envMapIntensity: 0.75,
    }));
    const sea = new THREE.Mesh(geo, mat);
    layer.add(sea);

    const sandTex = SY.canvasTexture(256, 256, D.sand('#d9b48a', '#b89068', '#efd2aa'), 1, 1);
    sandTex.repeat.set(20 / 8, api.LEN / 8);
    const bgeo = new THREE.PlaneGeometry(20, api.LEN, 1, 200);
    bgeo.rotateX(-Math.PI / 2);
    bgeo.translate(-17, -0.01, api.ZC);
    const bmat = SY.patchBend(new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.95, envMapIntensity: 0.4 }));
    layer.add(new THREE.Mesh(bgeo, bmat));

    // köpük şeridi
    const foamTex = SY.canvasTexture(64, 256, (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, w, 0);
      grd.addColorStop(0, 'rgba(255,255,255,0)');
      grd.addColorStop(0.55, 'rgba(255,255,255,0.55)');
      grd.addColorStop(0.7, 'rgba(255,255,255,0.15)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
      SY.wrapScatter(w, h, 200, 4, (x, y) => { g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(x, y, 2, 2); });
    });
    foamTex.repeat.set(1, api.LEN / 12);
    const fgeo = new THREE.PlaneGeometry(5, api.LEN, 1, 200);
    fgeo.rotateX(-Math.PI / 2);
    fgeo.translate(-28.5, -0.3, api.ZC);
    const fmat = SY.patchBend(new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, depthWrite: false, opacity: 0.7, color: '#ffe4d6' }));
    const foam = new THREE.Mesh(fgeo, fmat);
    foam.renderOrder = 2;
    layer.add(foam);

    return (dt, dz, t) => {
      nrm.offset.y = (nrm.offset.y + dz / tile + dt * 0.012) % 1;
      nrm.offset.x = (t * 0.006) % 1;
      sandTex.offset.y = (sandTex.offset.y + dz / 8) % 1;
      foamTex.offset.y = (foamTex.offset.y + dz / 12) % 1;
      foam.position.x = Math.sin(t * 0.5) * 0.8;
      fmat.opacity = 0.55 + Math.sin(t * 0.5 + 1.2) * 0.2;
    };
  }

  /* ---------------- yardımcı: iki yanlı düzenli dizilim ---------------- */
  function bothSides(spec) {
    return [
      Object.assign({}, spec, { side: 'right' }),
      Object.assign({}, spec, { side: 'left', offset: spec.spacing / 2 }),
    ];
  }

  /* =================================================================
     ROTALAR
  ================================================================= */
  SY.ENVS = [
    /* ---------------------------------------------------------- 1 */
    {
      id: 'neon', name: 'Neon Rüya', kicker: 'Synthwave · Gece yarısı', time: '00:47',
      desc: 'Mor bir ufka doğru, hiç bitmeyen bir seksenler rüyası.',
      accent: '#ff3ea5', accent2: '#7b5cff', tags: ['Gece', 'Neon', 'Retro'],
      music: 'gece', ambience: 'neon',
      sky: {
        top: '#06021a', mid: '#3c0f63', horizon: '#2b0a46',
        sunDir: [0, 0.2, -1], sunA: '#ffc84a', sunB: '#ff2a86', sunSize: 0.19,
        glow: '#ff3f98', glowStr: 0.6, stripes: 1, stars: 0.9,
      },
      fog: { color: '#2b0a46', near: 50, far: 520 },
      light: { hemiSky: '#a067e0', hemiGround: '#1d0033', hemi: 0.55, sun: '#ff7ab8', sunInt: 0.7 },
      night: true, spot: 0.9, bloom: [0.95, 0.55, 0.8], bend: [0.00017, 0.00003],
      grade: { tint: '#3a0a5a', sat: 1.12, contrast: 1.05, vignette: 0.95 },
      preview: { ground: '#140527', sunY: 62 },
      ground: {
        size: 128, tile: 7,
        draw: D.grid('#0b0320', '#2a0b47'),
        emissiveDraw: D.grid('#000', '#ff3ad8', true),
        emissiveIntensity: 1.6, pulse: 0.8, rough: 0.6, env: 0.3,
      },
      road: { asphalt: '#0d0818', grain: 0.05, lineL: '#ff3ea5', lineR: '#ff3ea5', lane: '#3ef0ff', glow: true, glowInt: 1.8, rough: 0.78, metal: 0.05, env: 0.25 },
      rings: () => [
        SY.sky.mountainRing({ radius: 900, minH: 60, maxH: 190, color: '#341059', baseColor: '#2b0a46', seed: 5, style: 'jagged', freq: 2, edge: '#ff3ea5', edgeOpacity: 0.45, order: 0 }),
        SY.sky.mountainRing({ radius: 640, minH: 8, maxH: 95, color: '#16052c', baseColor: '#22073a', seed: 9, style: 'jagged', freq: 3, edge: '#3ef0ff', order: 2 }),
      ],
      props: () => {
        const glowA = emi('#ff3ea5', 2.6);
        const glowB = emi('#3ef0ff', 2.6);
        return [
          { count: 70, x: [13, 75], scale: [0.9, 1.6], parts: [{ geo: G.palm('#1a0830', '#230b3d', '#ff3ea5'), mat: vc({ envMapIntensity: 0.9 }) }] },
          ...bothSides({ count: 24, spacing: 38, x: 8.4, face: true, parts: [{ geo: G.pylonBody(), mat: vc({ envMapIntensity: 0.8 }) }, { geo: G.pylonGlow(), mat: glowA }] }),
          { count: 4, spacing: 230, side: 'center', offset: 120, parts: [{ geo: G.gateBody(), mat: vc({ envMapIntensity: 0.7 }) }, { geo: G.gateGlow(), mat: glowB }] },
          { count: 26, x: [30, 150], y: [7, 30], scale: [1.2, 3.4], tilt: 0.6, parts: [{ geo: new THREE.OctahedronGeometry(1.3, 0), mat: basic({ color: '#ff5fd6', wireframe: true, transparent: true, opacity: 0.8 }) }] },
        ];
      },
      particles: { type: 'sparks', count: 420, colors: ['#3ef0ff', '#ff3ea5', '#b98cff'], size: 3.2, fall: -0.6, drift: 0.6, additive: true, opacity: 0.9 },
    },

    /* ---------------------------------------------------------- 2 */
    {
      id: 'desert', name: 'Altın Çöl', kicker: 'Gün batımı · Sıcak rüzgâr', time: '19:12',
      desc: 'Kızıl kayalıklar, uzun gölgeler ve ufka asılı kalmış bir güneş.',
      accent: '#ffb04a', accent2: '#ff6a3d', tags: ['Gün batımı', 'Sıcak', 'Geniş'],
      music: 'kiyi', ambience: 'desert',
      sky: {
        top: '#3a4f8f', mid: '#e48f66', horizon: '#f6cf9e',
        sunDir: [0.32, 0.075, -1], sunA: '#fff8e0', sunB: '#ffd27a', sunSize: 0.055,
        glow: '#ffa65a', glowStr: 0.5, clouds: 0.38, cloud: '#f2ad86',
      },
      fog: { color: '#f0c497', near: 70, far: 640 },
      light: { hemiSky: '#ffd9a8', hemiGround: '#8a4e2e', hemi: 0.55, sun: '#ffcf96', sunInt: 1.2 },
      night: false, bloom: [0.4, 0.5, 0.92], bend: [0.00021, 0.00004],
      grade: { tint: '#4a1f10', sat: 1.1, contrast: 1.06, vignette: 0.85 },
      preview: { ground: '#c98a52', sunY: 66, sunX: 64 },
      ground: { size: 256, tile: 9, draw: D.sand('#d39058', '#b2703d', '#eab27a'), rough: 1, env: 0.35 },
      road: { asphalt: '#3d3532', grain: 0.12, lineL: '#e8c04a', lineR: '#ece2c8', lane: '#ece2c8', worn: 0.35, rough: 0.92, env: 0.5 },
      rings: () => [
        SY.sky.mountainRing({ radius: 950, minH: 15, maxH: 60, color: '#e0a684', baseColor: '#f0c497', seed: 3, style: 'hills', freq: 2, order: 0 }),
        SY.sky.mountainRing({ radius: 680, minH: 4, maxH: 85, color: '#b5694a', baseColor: '#e2a77c', seed: 12, style: 'mesa', freq: 3, order: 2 }),
      ],
      props: () => [
        { count: 70, x: [9, 70], scale: [0.7, 1.5], parts: [{ geo: G.cactus('#4f7a3a'), mat: vc() }] },
        { count: 60, x: [8, 90], scale: [0.4, 2.6], parts: [{ geo: G.rock('#a8643c'), mat: vc() }] },
        { count: 120, x: [7.5, 60], scale: [0.3, 0.9], parts: [{ geo: G.shrub('#8c8a4a'), mat: vc() }] },
        { count: 18, spacing: 52, side: 'right', x: 9.5, rotY: false, parts: [{ geo: G.pole('#5a4030'), mat: vc() }] },
        { count: 12, x: [110, 280], scale: [0.8, 2.4], parts: [{ geo: G.butte('#b5643e', '#cf8a5a'), mat: vc({ envMapIntensity: 0.3 }) }] },
      ],
      particles: { type: 'dust', count: 380, colors: ['#ffd7a0', '#ffffff'], size: 2.4, fall: 0.15, drift: 2.4, additive: true, opacity: 0.55 },
    },

    /* ---------------------------------------------------------- 3 */
    {
      id: 'arctic', name: 'Kutup Işıkları', kicker: 'Karlı gece · Aurora', time: '02:15',
      desc: 'Kar yağarken gökyüzünde süzülen yeşil perdeler. Sessiz ve derin.',
      accent: '#5ef2c4', accent2: '#8a7cff', tags: ['Gece', 'Kar', 'Aurora'],
      music: 'yildiz', ambience: 'arctic',
      sky: {
        top: '#020712', mid: '#071a2e', horizon: '#14324e',
        sunDir: [-0.42, 0.3, -1], sunA: '#f4f7ff', sunB: '#cdd8ee', sunSize: 0.034,
        glow: '#7fb2ff', glowStr: 0.45, stars: 1, aurora: 1, aurA: '#35ffb0', aurB: '#8a5cff',
      },
      fog: { color: '#12304b', near: 35, far: 420 },
      light: { hemiSky: '#7fa8e0', hemiGround: '#1a2a3a', hemi: 0.6, sun: '#a8c4ff', sunInt: 0.55 },
      night: true, bloom: [0.85, 0.7, 0.62], bend: [0.0002, 0.00003],
      grade: { tint: '#0a2a3a', sat: 1.05, contrast: 1.05, vignette: 0.95 },
      preview: { ground: '#cfdcec', sunY: 30, sunX: 30, moon: true },
      ground: { size: 256, tile: 11, draw: D.snow('#d6e2f0', '90,120,170'), rough: 0.85, env: 0.6 },
      road: { asphalt: '#2a2f38', grain: 0.1, lineL: '#d9e2ec', lineR: '#d9e2ec', lane: '#d9e2ec', worn: 0.45, snow: true, rough: 0.7, metal: 0.05, env: 0.45 },
      rings: () => [
        SY.sky.mountainRing({ radius: 950, minH: 60, maxH: 210, color: '#29486d', baseColor: '#14324e', snow: '#b8cce6', seed: 21, style: 'jagged', freq: 2, order: 0 }),
        SY.sky.mountainRing({ radius: 650, minH: 15, maxH: 120, color: '#173252', baseColor: '#14324e', snow: '#dfe9f7', seed: 4, style: 'jagged', freq: 3, order: 2 }),
      ],
      props: () => [
        { count: 230, x: [9, 95], scale: [0.8, 1.9], parts: [{ geo: G.pine('#173d30', '#e6eef8'), mat: vc() }] },
        ...bothSides({ count: 40, spacing: 26, x: 6.7, face: true, rotY: false, parts: [{ geo: G.reflectorPost(), mat: vc() }, { geo: SY.merge([P(new THREE.BoxGeometry(0.11, 0.1, 0.11), '#ffffff', { y: 0.92 })]), mat: emi('#ff8a2a', 3) }] }),
        { count: 40, x: [8, 70], scale: [0.5, 2.2], parts: [{ geo: G.rock('#8394ab', 0.6), mat: vc() }] },
      ],
      particles: { type: 'snow', count: 3200, colors: ['#ffffff', '#dfeaff'], size: 3.0, fall: 2.6, drift: 1.2, additive: false, opacity: 0.95 },
    },

    /* ---------------------------------------------------------- 4 */
    {
      id: 'coast', name: 'Sahil Yolu', kicker: 'Akşamüstü · Okyanus', time: '18:40',
      desc: 'Bir yanda okyanus, bir yanda palmiyeler. Güneş suya değmek üzere.',
      accent: '#ff7a6b', accent2: '#ffb36b', tags: ['Gün batımı', 'Deniz', 'Palmiye'],
      music: 'kiyi', ambience: 'waves',
      sky: {
        top: '#353b78', mid: '#e0707c', horizon: '#ffb28a',
        sunDir: [-0.55, 0.045, -1], sunA: '#fff2cc', sunB: '#ff9a5a', sunSize: 0.075,
        glow: '#ff7a50', glowStr: 0.55, clouds: 0.5, cloud: '#e48088',
      },
      fog: { color: '#f2a488', near: 80, far: 700 },
      light: { hemiSky: '#ffc4a4', hemiGround: '#5a4a6a', hemi: 0.55, sun: '#ffb27a', sunInt: 1.1 },
      night: false, bloom: [0.5, 0.55, 0.9], bend: [0.00015, 0.00003],
      grade: { tint: '#3a1030', sat: 1.12, contrast: 1.04, vignette: 0.85 },
      preview: { ground: '#1d3a63', sunY: 68, sunX: 26 },
      ground: { size: 256, tile: 10, xMin: -9, draw: D.grass('#a08a5e', ['#7d8a4a', '#9aa05a', '#c9b07a', '#6d7a40']), rough: 1, env: 0.4 },
      road: { asphalt: '#34343c', grain: 0.1, lineL: '#f0f0f0', lineR: '#f0f0f0', lane: '#f0f0f0', worn: 0.2, rough: 0.85, env: 0.6 },
      rings: () => [
        SY.sky.mountainRing({ radius: 700, minH: 10, maxH: 120, color: '#7a5a80', baseColor: '#f4a88a', seed: 8, style: 'hills', freq: 3, mask: 1, base: -10, order: 2 }),
      ],
      props: () => [
        { count: 46, side: 'right', x: [9, 45], scale: [0.85, 1.4], parts: [{ geo: G.palm('#8a6a48', '#3f7d3a', '#5a3a20'), mat: vc() }] },
        { count: 22, side: 'left', x: [9, 21], scale: [0.85, 1.35], parts: [{ geo: G.palm('#8a6a48', '#4a8a40', '#5a3a20'), mat: vc() }] },
        { count: 200, spacing: 4, side: 'left', x: 6.9, rotY: false, parts: [{ geo: G.guardrail(4), mat: vc({ flatShading: false, roughness: 0.45, metalness: 0.5, envMapIntensity: 1 }) }] },
        { count: 40, side: 'right', x: [45, 170], scale: [5, 18], parts: [{ geo: G.rock('#8a6a6a', 1.1), mat: vc({ envMapIntensity: 0.35 }) }] },
        { count: 80, side: 'right', x: [8, 40], scale: [0.4, 0.9], parts: [{ geo: G.shrub('#6a7a3a'), mat: vc() }] },
      ],
      extras: oceanExtra,
      particles: null,
    },

    /* ---------------------------------------------------------- 5 */
    {
      id: 'city', name: 'Yağmurlu Şehir', kicker: 'Gece · Islak asfalt', time: '03:21',
      desc: 'Neon tabelalar, ıslak yollar ve hiç uyumayan bir şehrin ışıkları.',
      accent: '#3ef0ff', accent2: '#ff3ea5', tags: ['Gece', 'Yağmur', 'Neon'],
      music: 'lofi', ambience: 'rain',
      sky: {
        top: '#04050d', mid: '#120e2a', horizon: '#2b2050',
        sunDir: [0, 0.2, -1], sunSize: 0, glow: '#6a3ab0', glowStr: 0.25,
        clouds: 0.65, cloud: '#221c44',
      },
      fog: { color: '#1e1838', near: 25, far: 360 },
      light: { hemiSky: '#5a5ab0', hemiGround: '#120a20', hemi: 0.7, sun: '#8a7aff', sunInt: 0.3, dir: [0.3, 0.8, 0.6] },
      night: true, bloom: [1.0, 0.72, 0.55], bend: [0.00012, 0.0],
      grade: { tint: '#101a3a', sat: 1.12, contrast: 1.06, vignette: 0.95 },
      preview: { ground: '#101018', city: true },
      ground: { size: 256, tile: 6, draw: D.concrete('#17171f', '#0e0e15'), rough: 0.7, env: 0.5 },
      road: { asphalt: '#121218', grain: 0.07, lineL: '#e8c547', lineR: '#e6e6e6', lane: '#e6e6e6', rough: 0.22, metal: 0.45, env: 1.4 },
      rings: () => [SY.sky.skylineRing({ radius: 620, height: 190, sink: 35, far: '#1a1534', near: '#0b0a18' })],
      props: () => {
        const wt = windowTextures();
        const bmat = SY.patchBend(new THREE.MeshStandardMaterial({ map: wt.map, emissiveMap: wt.em, emissive: '#ffffff', emissiveIntensity: 1.35, roughness: 0.75, envMapIntensity: 0.5 }));
        const sizes = [[12, 34, 12], [16, 56, 14], [9, 24, 10], [13, 78, 13], [20, 20, 16], [11, 44, 18]];
        const poolTex = SY.radialTexture([[0, 'rgba(255,255,255,0.9)'], [0.35, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']], 128);
        const poolMat = basic({ map: poolTex, color: '#7fdcff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 });
        const lamp = {
          count: 30, spacing: 30, x: 7.6, face: true, rotY: false,
          parts: [
            { geo: G.lampPole('#22222c'), mat: vc({ flatShading: false, roughness: 0.5, metalness: 0.6 }) },
            { geo: G.lampBulb(), mat: emi('#bfeaff', 3.2) },
            { geo: G.lampPool(), mat: poolMat, order: 3 },
          ],
        };
        return [
          ...sizes.map((s, i) => ({ count: 16, x: [17 + s[0] / 2, 75], rotY: false, parts: [{ geo: G.building(s[0], s[1], s[2], 32), mat: bmat }], seed: i })),
          ...bothSides(lamp),
          {
            count: 70, x: [12.5, 16], y: [4, 24], rotY: false, scale3: [[0.2, 0.3], [0.8, 6], [0.8, 5]],
            parts: [{ geo: new THREE.BoxGeometry(1, 1, 1), mat: basic({ color: '#ffffff' }), tint: tintFrom(['#ff2d95', '#29f0ff', '#b44dff', '#ffd23f', '#ff6b3d', '#3dff9e'], 0.05) }],
          },
        ];
      },
      particles: { type: 'rain', count: 2600, colors: ['#9fb8ff'], fall: 26, drift: 0.5, opacity: 0.32 },
    },

    /* ---------------------------------------------------------- 6 */
    {
      id: 'autumn', name: 'Sonbahar Ormanı', kicker: 'Altın saat · Hışırtı', time: '17:30',
      desc: 'Turuncuya kesmiş ağaçlar, savrulan yapraklar ve sıcacık bir ışık.',
      accent: '#ff9b3d', accent2: '#ffd16b', tags: ['Altın saat', 'Orman', 'Yaprak'],
      music: 'lofi', ambience: 'forest',
      sky: {
        top: '#5a7fb8', mid: '#efb47e', horizon: '#ffdcaa',
        sunDir: [0.6, 0.12, -1], sunA: '#fffbe8', sunB: '#ffd88a', sunSize: 0.05,
        glow: '#ffb35e', glowStr: 0.45, clouds: 0.3, cloud: '#ffd6ae',
      },
      fog: { color: '#eec496', near: 45, far: 520 },
      light: { hemiSky: '#ffe2b8', hemiGround: '#6a4a2a', hemi: 0.55, sun: '#ffd49a', sunInt: 1.2 },
      night: false, bloom: [0.4, 0.5, 0.92], bend: [0.00023, 0.00004],
      grade: { tint: '#3a2008', sat: 1.12, contrast: 1.05, vignette: 0.85 },
      preview: { ground: '#7a5a2a', sunY: 60, sunX: 74 },
      ground: { size: 256, tile: 8, draw: D.leaves('#6a5a2c', ['#e8742a', '#c9432b', '#f2b134', '#8a5a2a', '#7a8a3a', '#b8542a']), rough: 1, env: 0.4 },
      road: { asphalt: '#3a3a40', grain: 0.11, lineL: '#e8c547', lineR: '#ececec', lane: '#ececec', worn: 0.3, rough: 0.88, env: 0.5 },
      rings: () => [
        SY.sky.mountainRing({ radius: 950, minH: 20, maxH: 80, color: '#c4ae86', baseColor: '#eec496', seed: 14, style: 'hills', freq: 2, order: 0 }),
        SY.sky.mountainRing({ radius: 680, minH: 8, maxH: 70, color: '#8a6a3a', baseColor: '#d8ae80', seed: 2, style: 'hills', freq: 4, order: 2 }),
      ],
      props: () => {
        const foliage = ['#e8742a', '#d9482b', '#f2b134', '#c2552a', '#9aa040', '#ff9a3a'];
        return [
          { count: 190, x: [9, 85], scale: [0.8, 1.6], parts: [{ geo: G.treeTrunk('#4a3426'), mat: vc() }, { geo: G.treeCrown(), mat: vc(), tint: tintFrom(foliage, 0.2) }] },
          { count: 110, x: [7.5, 50], scale: [0.5, 1.2], parts: [{ geo: G.bush(), mat: vc(), tint: tintFrom(['#c2552a', '#8a8a3a', '#d9822b', '#6a7a30'], 0.2) }] },
          { count: 220, spacing: 3.5, side: 'right', x: 7.8, rotY: false, parts: [{ geo: G.fence('#6a4a32', 3.5), mat: vc() }] },
          { count: 30, x: [8, 60], scale: [0.4, 1.4], parts: [{ geo: G.rock('#8a8070', 0.6), mat: vc() }] },
        ];
      },
      particles: { type: 'leaves', count: 650, colors: ['#e8742a', '#d9482b', '#f2b134', '#c2552a'], size: 5, fall: 1.2, drift: 2.2, additive: false, opacity: 1 },
    },
  ];

  SY.envById = (id) => SY.ENVS.find((e) => e.id === id) || SY.ENVS[0];
})();
