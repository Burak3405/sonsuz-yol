/* Sonsuz Yol — arayüz */
(function () {
  'use strict';
  const SY = window.SY;
  const U = SY.util;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  const ICONS = {
    car: '<path d="M3 13.5l1.7-4.4A2 2 0 0 1 6.6 7.8h10.8a2 2 0 0 1 1.9 1.3l1.7 4.4V17a1 1 0 0 1-1 1h-1.2M3 13.5V17a1 1 0 0 0 1 1h1.2M3 13.5h18"/><circle cx="7.6" cy="17.6" r="1.9"/><circle cx="16.4" cy="17.6" r="1.9"/><path d="M9.5 18h5"/>',
    route: '<path d="M2.5 19.5 9 9.5l4.2 6.4 2.6-3.6 5.7 7.2z"/><circle cx="16.8" cy="6" r="2.1"/>',
    music: '<path d="M9 18V6.2l11-2.2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    video: '<rect x="2.8" y="6.5" width="13" height="11" rx="2.4"/><path d="M15.8 10.5 21 7.6v8.8l-5.2-2.9"/>',
    aperture: '<path d="M4 8.2h3l1.6-2.2h6.8L17 8.2h3a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.2a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.3" r="3.6"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.1"/><circle cx="9" cy="17" r="2.1"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    play: '<path d="M7.5 5.2v13.6L19 12z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6.5" y="5" width="3.8" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.7" y="5" width="3.8" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
    next: '<path d="M5.5 5.5 15 12l-9.5 6.5z" fill="currentColor" stroke="none"/><path d="M18.5 5.5v13"/>',
    prev: '<path d="M18.5 5.5 9 12l9.5 6.5z" fill="currentColor" stroke="none"/><path d="M5.5 5.5v13"/>',
    upload: '<path d="M12 15.5V4M7 8.8 12 4l5 4.8M4 15.5V19a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3.5"/>',
    download: '<path d="M12 4v11.5M7 10.7l5 4.8 5-4.8M4 20h16"/>',
    headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.2" height="6.5" rx="1.6"/><rect x="16.8" y="14" width="4.2" height="6.5" rx="1.6"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M7.5 14h9"/>',
    infinity: '<path d="M7.2 8.4c-2.1 0-3.7 1.6-3.7 3.6s1.6 3.6 3.7 3.6c3.3 0 6.3-7.2 9.6-7.2 2.1 0 3.7 1.6 3.7 3.6s-1.6 3.6-3.7 3.6c-3.3 0-6.3-7.2-9.6-7.2z"/>',
    'chev-left': '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    'chev-right': '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    trash: '<path d="M4.5 7h15M9.5 7V5h5v2M6.5 7l.8 12h9.4l.8-12"/>',
    wave: '<path d="M3 12h2l2-6 3 12 3-9 2 5 2-2h4"/>',
    check: '<path d="M5 12.5 10 17l9-10"/>',
  };
  const svg = (name, cls) => '<svg class="ico ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';

  const UI = (SY.ui = {});
  let P = null;
  let panel = null;
  let idleT = 0;
  let toastTimer = null;
  const thumbs = {};
  let lastSpeedTxt = '', lastKm = '', lastTime = '';
  let hudOn = false, uiHidden = false;

  function save() { SY.savePrefs && SY.savePrefs(); }
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function applyIcons(root) {
    $$('[data-icon]', root).forEach((el) => {
      if (el.dataset.iconDone) return;
      el.dataset.iconDone = '1';
      el.insertAdjacentHTML('afterbegin', svg(el.dataset.icon));
    });
  }

  /* ---------------- bildirim & başlık kartı ---------------- */
  UI.toast = function (msg) {
    const t = $('#toast');
    t.innerHTML = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 1900);
  };

  UI.titleCard = function (k, title, sub) {
    const tc = $('#titlecard');
    $('#tc-k').textContent = k;
    $('#tc-t').textContent = title;
    $('#tc-s').textContent = sub || '';
    tc.classList.remove('show');
    void tc.offsetWidth;
    tc.classList.add('show');
  };

  UI.fade = function (fn) {
    const f = $('#fade');
    f.classList.add('on');
    setTimeout(() => {
      fn();
      requestAnimationFrame(() => setTimeout(() => f.classList.remove('on'), 120));
    }, 560);
  };

  function setAccent(env) {
    const r = document.documentElement.style;
    r.setProperty('--accent', env.accent);
    r.setProperty('--accent2', env.accent2 || env.accent);
  }

  /* ---------------- panel ---------------- */
  const PANELS = {
    garage: { k: 'Garaj', t: 'Aracını seç', render: renderGarage },
    routes: { k: 'Rotalar', t: 'Nereye gidiyoruz?', render: renderRoutes },
    music: { k: 'Müzik', t: 'Yolun sesi', render: renderMusic },
    settings: { k: 'Ayarlar', t: 'İnce ayar', render: renderSettings },
  };

  UI.openPanel = function (id) {
    if (panel === id) return UI.closePanel();
    panel = id;
    const p = PANELS[id];
    $('#panel-kicker').textContent = p.k;
    $('#panel-title').textContent = p.t;
    const body = $('#panel-body');
    body.innerHTML = '';
    p.render(body);
    applyIcons(body);
    body.scrollTop = 0;
    $('#panel').classList.add('open');
    $('#panel').setAttribute('aria-hidden', 'false');
    $$('.toolbar [data-panel]').forEach((b) => b.classList.toggle('active', b.dataset.panel === id));
    document.body.classList.add('panel-open');
    wake();
  };
  UI.closePanel = function () {
    panel = null;
    $('#panel').classList.remove('open');
    $('#panel').setAttribute('aria-hidden', 'true');
    $$('.toolbar [data-panel]').forEach((b) => b.classList.remove('active'));
    document.body.classList.remove('panel-open');
  };
  function rerender() {
    if (!panel) return;
    const body = $('#panel-body');
    const st = body.scrollTop;
    body.innerHTML = '';
    PANELS[panel].render(body);
    applyIcons(body);
    body.scrollTop = st;
  }

  /* ---------- garaj ---------- */
  function stat(label, v) {
    return '<div class="stat"><span>' + label + '</span><i><b style="width:' + v + '%"></b></i></div>';
  }
  // garaj tür filtresi (oturum boyunca hatırlanır, kaydedilmez)
  let garageKind = 'all';
  function kindFilter() {
    const kinds = (SY.CAR_KINDS || []).filter((k) => SY.CARS.some((c) => c.kind === k.id));
    if (kinds.length < 2) return '';
    const btn = (id, name, n) => `<button class="${garageKind === id ? 'on' : ''}" data-kind="${id}">${name}<b>${n}</b></button>`;
    return '<div class="kind-filter" role="group" aria-label="Araba türü">' + btn('all', 'Tümü', SY.CARS.length) +
      kinds.map((k) => btn(k.id, k.name, SY.CARS.filter((c) => c.kind === k.id).length)).join('') + '</div>';
  }
  function setKind(id) {
    garageKind = id;
    $$('.kind-filter button').forEach((b) => b.classList.toggle('on', b.dataset.kind === id));
    $$('.car-card').forEach((c) => c.classList.toggle('off', id !== 'all' && c.dataset.cat !== id));
  }
  function renderGarage(body) {
    const cur = SY.carById(P.car);
    const paint = P.paint[cur.id] || cur.paint;
    const unit = P.unit === 'mph';
    const vmax = unit ? Math.round(cur.vmax * 0.621) + ' mph' : cur.vmax + ' km/sa';
    body.innerHTML = `
      <div class="hero-car">
        <div class="hc-name">${cur.name}</div>
        <div class="hc-desc">${cur.desc}</div>
        <div class="hc-meta"><span>${cur.tag}</span><span class="sep"></span><span>${vmax}</span></div>
      </div>
      ${kindFilter()}
      <div class="car-grid">
        ${SY.CARS.map((c) => `
          <button class="car-card ${c.id === cur.id ? 'active' : ''} ${garageKind !== 'all' && c.kind !== garageKind ? 'off' : ''}" data-car="${c.id}" data-cat="${c.kind || ''}">
            <div class="car-thumb">${thumbs[c.id] ? `<img alt="" src="${thumbs[c.id]}">` : '<span class="shimmer"></span>'}</div>
            <div class="car-info"><div class="car-name">${c.name}</div><div class="car-tag">${c.tag}</div></div>
            <div class="car-stats">${stat('Hız', c.stats.hiz)}${stat('İvme', c.stats.ivme)}${stat('Ruh', c.stats.ruh)}</div>
          </button>`).join('')}
      </div>
      <h3 class="sec-title">Boya</h3>
      <div class="swatches">
        ${SY.PAINTS.map((p) => `<button class="swatch ${p.hex.toLowerCase() === paint.toLowerCase() ? 'active' : ''}" data-paint="${p.hex}" style="--c:${p.hex}" title="${p.name}" aria-label="${p.name}"></button>`).join('')}
        <label class="swatch custom" title="Özel renk"><input type="color" id="paint-custom" value="${paint}"><span>+</span></label>
      </div>
      <h3 class="sec-title">Detay</h3>
      <div class="row-toggle">
        <div><div class="rt-title">Neon alt ışık</div><div class="rt-sub">Rotanın rengiyle yola yansır</div></div>
        <button class="toggle ${P.underglow || cur.id === 'volt' ? 'on' : ''}" data-action="underglow" ${cur.id === 'volt' ? 'disabled' : ''}><i></i></button>
      </div>`;
    queueThumbs();
  }

  let thumbQueue = [];
  function queueThumbs(force) {
    SY.CARS.forEach((c) => {
      if ((force || !thumbs[c.id]) && !thumbQueue.includes(c.id)) thumbQueue.push(c.id);
    });
    pumpThumbs();
  }
  function pumpThumbs() {
    if (!thumbQueue.length) return;
    setTimeout(() => {
      const id = thumbQueue.shift();
      const def = SY.carById(id);
      thumbs[id] = SY.carThumb(def, P.paint[id] || def.paint);
      const card = $('.car-card[data-car="' + id + '"] .car-thumb');
      if (card && thumbs[id]) card.innerHTML = '<img alt="" src="' + thumbs[id] + '">';
      pumpThumbs();
    }, 30);
  }

  function selectCar(id) {
    if (id === P.car) return;
    P.car = id;
    save();
    const def = SY.carById(id);
    SY.world.setCar(id, P.paint[id] || def.paint);
    UI.toast(svg('car') + def.name);
    rerender();
    updateIntroMeta();
  }
  function setPaint(hex) {
    P.paint[P.car] = hex;
    save();
    SY.world.setPaint(hex);
    thumbQueue = thumbQueue.filter((x) => x !== P.car);
    thumbs[P.car] = null;
    queueThumbs();
    $$('.swatch[data-paint]').forEach((s) => s.classList.toggle('active', s.dataset.paint.toLowerCase() === hex.toLowerCase()));
  }

  /* ---------- rotalar ---------- */
  function envPreview(e) {
    const s = e.sky, p = e.preview || {};
    const sun = s.sunSize > 0 ? `<i class="pv-sun ${s.stripes ? 'striped' : ''} ${p.moon ? 'moon' : ''}" style="left:${p.sunX != null ? p.sunX : 50}%;top:${p.sunY != null ? p.sunY : 60}%;--a:${s.sunA};--b:${s.sunB};--g:${s.glow};--s:${Math.max(10, s.sunSize * 160)}px"></i>` : '';
    const stars = s.stars ? '<i class="pv-stars"></i>' : '';
    const aur = s.aurora ? `<i class="pv-aurora" style="--a:${s.aurA};--b:${s.aurB}"></i>` : '';
    const city = p.city ? '<i class="pv-city"></i>' : '';
    return `<div class="env-pv" style="--top:${s.top};--mid:${s.mid};--hor:${s.horizon};--gr:${p.ground || '#222'};--acc:${e.accent}">
      ${stars}${aur}${sun}${city}<i class="pv-ground"></i><i class="pv-road"></i></div>`;
  }
  function renderRoutes(body) {
    body.innerHTML = '<div class="env-list">' + SY.ENVS.map((e, i) => `
      <button class="env-card ${e.id === P.env ? 'active' : ''}" data-env="${e.id}">
        ${envPreview(e)}
        <div class="env-info">
          <div class="env-num">${String(i + 1).padStart(2, '0')}</div>
          <div class="env-name">${e.name}</div>
          <div class="env-kicker">${e.kicker}</div>
          <div class="env-desc">${e.desc}</div>
          <div class="env-tags">${e.tags.map((t) => '<span>' + t + '</span>').join('')}</div>
        </div>
        ${e.id === P.env ? '<div class="env-here">' + svg('check') + 'Buradasın</div>' : ''}
      </button>`).join('') + '</div>';
  }
  UI.selectEnv = function (id, silent) {
    if (id === P.env && !silent) return;
    const env = SY.envById(id);
    P.env = env.id;
    save();
    const go = () => {
      SY.world.setEnvironment(env.id);
      setAccent(env);
      if (SY.audio) SY.audio.setAmbience(env.ambience);
      $('#trip-env').textContent = env.name;
      rerender();
      updateIntroMeta();
      if (hudOn) setTimeout(() => UI.titleCard(env.kicker, env.name, env.desc), 500);
    };
    if (silent) go(); else UI.fade(go);
  };

  /* ---------- müzik ---------- */
  function renderMusic(body) {
    const A = SY.audio;
    const cur = A.current();
    body.innerHTML = `
      <div class="np-big">
        <canvas id="viz-big" width="720" height="200"></canvas>
        <div class="npb-row">
          <div class="npb-text"><div class="npb-title">${esc(cur.title)}</div><div class="npb-sub">${esc(cur.sub)}</div></div>
          <div class="npb-ctrl">
            <button data-action="prev" aria-label="Önceki" data-icon="prev"></button>
            <button class="big" data-action="toggle-music" aria-label="Oynat / Duraklat" data-icon="${A.playing ? 'pause' : 'play'}"></button>
            <button data-action="next" aria-label="Sonraki" data-icon="next"></button>
          </div>
        </div>
      </div>
      <h3 class="sec-title">Yol radyosu <span class="sec-note">Her dinleyişte yeniden bestelenir</span></h3>
      <div class="station-list">
        ${A.TRACKS.map((t) => {
          const on = A.mode === 'gen' && A.trackId === t.id;
          return `<button class="station ${on ? 'active' : ''}" data-track="${t.id}">
            <i class="st-disc" style="--a:${t.colors[0]};--b:${t.colors[1]}"></i>
            <div class="st-text"><div class="st-name">${t.name}</div><div class="st-sub">${t.mood} · ${t.bpm} BPM — ${t.desc}</div></div>
            ${on && A.playing ? '<span class="eq"><i></i><i></i><i></i></span>' : ''}
          </button>`;
        }).join('')}
      </div>
      <h3 class="sec-title">Senin müziğin</h3>
      <label class="dropzone" id="dropzone">
        <input type="file" id="file-in" accept="audio/*" multiple>
        ${svg('upload')}
        <div><b>Şarkı ekle</b><span>MP3, WAV, OGG… dosyalarını sürükle ya da tıkla. Dosyalar bilgisayarından çıkmaz.</span></div>
      </label>
      <div class="user-list">
        ${A.userTracks.map((t, i) => {
          const on = A.mode === 'user' && A.userIndex === i;
          return `<div class="user-track ${on ? 'active' : ''}">
            <button class="ut-play" data-user="${i}">${svg(on && A.playing ? 'wave' : 'play')}<span>${esc(t.name)}</span></button>
            <button class="ut-del" data-user-del="${i}" aria-label="Kaldır">${svg('trash')}</button>
          </div>`;
        }).join('')}
      </div>
      <h3 class="sec-title">Ses</h3>
      ${slider('master', 'Ana ses', A.vol.master)}
      ${slider('music', 'Müzik', A.vol.music)}
      ${slider('engine', 'Motor', A.vol.engine)}
      ${slider('ambient', 'Ortam & rüzgâr', A.vol.ambient)}`;
    const dz = $('#dropzone', body);
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('over'); }));
    dz.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));
    $('#file-in', body).addEventListener('change', (e) => addFiles(e.target.files));
  }
  function slider(id, label, v) {
    return `<div class="slider-row"><span>${label}</span><input type="range" min="0" max="1" step="0.01" value="${v}" data-vol="${id}" style="--p:${v * 100}%"><output>${Math.round(v * 100)}</output></div>`;
  }
  function addFiles(files) {
    const before = SY.audio.userTracks.length;
    const n = SY.audio.addFiles(files);
    if (n) {
      UI.toast(svg('music') + n + ' şarkı eklendi');
      SY.audio.playUser(before);
    } else UI.toast('Ses dosyası bulunamadı');
  }

  /* ---------- ayarlar ---------- */
  function seg(key, opts, val) {
    return '<div class="seg" data-seg="' + key + '">' + opts.map((o) => `<button class="${o[0] === val ? 'on' : ''}" data-val="${o[0]}">${o[1]}</button>`).join('') + '</div>';
  }
  function tog(key, title, sub, on) {
    return `<div class="row-toggle"><div><div class="rt-title">${title}</div><div class="rt-sub">${sub}</div></div><button class="toggle ${on ? 'on' : ''}" data-toggle="${key}"><i></i></button></div>`;
  }
  function renderSettings(body) {
    const total = (P.totalKm || 0) + SY.world.state.trip / 1000;
    body.innerHTML = `
      <div class="stat-hero"><div class="sh-num">${total.toFixed(1)}<small>km</small></div><div class="sh-sub">Bugüne kadar yolda geçen mesafe</div></div>
      <h3 class="sec-title">Grafik</h3>
      ${seg('quality', [['low', 'Performans'], ['balanced', 'Dengeli'], ['high', 'Yüksek']], P.quality)}
      <h3 class="sec-title">Hız birimi</h3>
      ${seg('unit', [['kmh', 'km/sa'], ['mph', 'mph']], P.unit)}
      <h3 class="sec-title">Deneyim</h3>
      ${tog('traffic', 'Trafik', 'Yolda başka arabalar; otopilot onlardan kaçar', P.traffic)}
      ${tog('shake', 'Kamera titreşimi', 'Hızlandıkça hafif yol hissi', P.shake)}
      ${tog('blur', 'Hız bulanıklığı', 'Kenarlarda hareket izi', P.blur)}
      ${tog('autohide', 'Arayüzü kendiliğinden gizle', 'Fare durunca sadece yol kalsın', P.autohide)}
      <h3 class="sec-title">Kontroller</h3>
      <div class="keys-table">
        <div><span><kbd>W</kbd><kbd>↑</kbd></span>Hızlan</div>
        <div><span><kbd>S</kbd><kbd>↓</kbd></span>Yavaşla / fren</div>
        <div><span><kbd>A</kbd><kbd>D</kbd></span>Şerit değiştir</div>
        <div><span><kbd>C</kbd></span>Kamera açısı</div>
        <div><span><kbd>O</kbd></span>Otopilot</div>
        <div><span><kbd>P</kbd></span>Fotoğraf modu</div>
        <div><span><kbd>G</kbd><kbd>R</kbd><kbd>M</kbd></span>Garaj · Rota · Müzik</div>
        <div><span><kbd>N</kbd></span>Sonraki şarkı</div>
        <div><span><kbd>H</kbd></span>Arayüzü gizle / göster</div>
        <div><span><kbd>F</kbd></span>Tam ekran</div>
      </div>
      <p class="fineprint">Sonsuz Yol tamamen tarayıcında çalışır. Müzikler senin için anlık olarak bestelenir; eklediğin şarkılar hiçbir yere yüklenmez.</p>`;
  }

  /* ---------------- eylemler ---------------- */
  UI.toggleAuto = function () {
    const S = SY.world.state;
    SY.world.setAuto(!S.auto);
    $('[data-action="autopilot"]').classList.toggle('active', S.auto);
    UI.toast(svg('infinity') + (S.auto ? 'Otopilot açık — arkana yaslan' : 'Otopilot kapalı'));
  };
  UI.cycleCamera = function () {
    const m = SY.world.cycleCamera();
    $('#cam-label').textContent = m.name;
    const chip = $('#cam-chip');
    chip.classList.remove('flash');
    void chip.offsetWidth;
    chip.classList.add('flash');
  };
  UI.togglePhoto = function () {
    const S = SY.world.state;
    S.photo = !S.photo;
    document.body.classList.toggle('photo', S.photo);
    if (S.photo) { UI.closePanel(); SY.audio && SY.audio.setEngineMute(true); }
    else SY.audio && SY.audio.setEngineMute(false);
  };
  UI.snap = function () {
    const url = SY.world.capture();
    const a = document.createElement('a');
    const d = new Date();
    a.download = 'sonsuz-yol-' + d.toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.png';
    a.href = url;
    document.body.appendChild(a);
    a.click();
    a.remove();
    const f = $('#fade');
    f.classList.add('flash');
    setTimeout(() => f.classList.remove('flash'), 180);
  };
  UI.toggleFullscreen = function () {
    if (!document.fullscreenElement) (document.documentElement.requestFullscreen || function () {}).call(document.documentElement);
    else document.exitFullscreen();
  };
  function setHidden(h) {
    uiHidden = h;
    document.body.classList.toggle('ui-hidden', h);
    if (h) UI.closePanel();
  }

  function onAction(a, el) {
    const A = SY.audio;
    switch (a) {
      case 'close-panel': UI.closePanel(); break;
      case 'camera': UI.cycleCamera(); break;
      case 'autopilot': UI.toggleAuto(); break;
      case 'photo': UI.togglePhoto(); break;
      case 'snap': UI.snap(); break;
      case 'fullscreen': UI.toggleFullscreen(); break;
      case 'toggle-music': A.toggle(); break;
      case 'next': A.next(); break;
      case 'prev': A.prev(); break;
      case 'underglow':
        P.underglow = !P.underglow;
        save();
        SY.world.setUnderglow(P.underglow);
        el.classList.toggle('on', P.underglow);
        break;
    }
  }

  /* ---------------- tıklamalar ---------------- */
  function bindClicks() {
    document.addEventListener('click', (e) => {
      const t = e.target.closest('[data-action],[data-panel],[data-car],[data-paint],[data-env],[data-track],[data-user],[data-user-del],[data-toggle],[data-kind],[data-seg] button');
      if (!t) return;
      if (t.dataset.panel) return UI.openPanel(t.dataset.panel);
      if (t.dataset.action) return onAction(t.dataset.action, t);
      if (t.dataset.kind) return setKind(t.dataset.kind);
      if (t.dataset.car) return selectCar(t.dataset.car);
      if (t.dataset.paint) return setPaint(t.dataset.paint);
      if (t.dataset.env) return UI.selectEnv(t.dataset.env);
      if (t.dataset.track) { SY.audio.playTrack(t.dataset.track); P.track = t.dataset.track; save(); return; }
      if (t.dataset.userDel != null) return SY.audio.removeUser(+t.dataset.userDel);
      if (t.dataset.user != null) {
        const i = +t.dataset.user;
        if (SY.audio.mode === 'user' && SY.audio.userIndex === i) SY.audio.toggle();
        else SY.audio.playUser(i);
        return;
      }
      if (t.dataset.toggle) {
        const k = t.dataset.toggle;
        P[k] = !P[k];
        t.classList.toggle('on', P[k]);
        applySettings();
        save();
        return;
      }
      const segEl = t.closest('[data-seg]');
      if (segEl) {
        const k = segEl.dataset.seg;
        P[k] = t.dataset.val;
        $$('button', segEl).forEach((b) => b.classList.toggle('on', b === t));
        applySettings(k);
        save();
      }
    });
    document.addEventListener('input', (e) => {
      const t = e.target;
      if (t.dataset && t.dataset.vol) {
        const v = +t.value;
        SY.audio.setVolume(t.dataset.vol, v);
        P.vol[t.dataset.vol] = v;
        t.style.setProperty('--p', v * 100 + '%');
        t.nextElementSibling.textContent = Math.round(v * 100);
        save();
      }
      if (t.id === 'paint-custom') setPaint(t.value);
    });
  }

  function applySettings(changed) {
    const S = SY.world.state;
    S.shake = P.shake;
    S.blur = P.blur;
    if (!changed || changed === 'quality') {
      if (SY.world.quality !== P.quality) {
        SY.world.setQuality(P.quality);
        if (changed) SY.world.setEnvironment(P.env);
      }
    }
    if (!changed || changed === 'unit') {
      $('#speed-unit').textContent = P.unit === 'mph' ? 'mph' : 'km/sa';
      buildTicks();
    }
    if (!P.autohide) document.body.classList.remove('idle');
  }

  /* ---------------- klavye ---------------- */
  const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  function bindKeys() {
    window.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' && e.target.type !== 'range') return;
      if (!hudOn) {
        if ((e.code === 'Enter' || e.code === 'Space') && !$('#start').disabled) { e.preventDefault(); $('#start').click(); }
        return;
      }
      if (KEYMAP[e.code]) {
        SY.input[KEYMAP[e.code]] = true;
        if (e.code.startsWith('Arrow')) e.preventDefault();
        if (tag === 'input') e.target.blur();
        return;
      }
      if (e.repeat) return;
      switch (e.code) {
        case 'KeyC': UI.cycleCamera(); break;
        case 'KeyP': UI.togglePhoto(); break;
        case 'KeyG': UI.openPanel('garage'); break;
        case 'KeyR': UI.openPanel('routes'); break;
        case 'KeyM': UI.openPanel('music'); break;
        case 'KeyO': UI.toggleAuto(); break;
        case 'KeyN': SY.audio.next(); break;
        case 'KeyF': UI.toggleFullscreen(); break;
        case 'KeyH': setHidden(!uiHidden); break;
        case 'Space': e.preventDefault(); if (SY.world.state.photo) UI.snap(); else SY.audio.toggle(); break;
        case 'Escape':
          if (SY.world.state.photo) UI.togglePhoto();
          else if (panel) UI.closePanel();
          else if (uiHidden) setHidden(false);
          break;
      }
    });
    window.addEventListener('keyup', (e) => {
      if (KEYMAP[e.code]) SY.input[KEYMAP[e.code]] = false;
    });
    window.addEventListener('blur', () => Object.keys(SY.input).forEach((k) => (SY.input[k] = false)));
  }

  /* ---------------- dokunmatik ---------------- */
  function bindTouch() {
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (coarse) document.body.classList.add('touch-ui');
    $$('.t-btn').forEach((b) => {
      const k = b.dataset.key;
      const on = (e) => { e.preventDefault(); SY.input[k] = true; b.classList.add('down'); };
      const off = (e) => { e.preventDefault(); SY.input[k] = false; b.classList.remove('down'); };
      b.addEventListener('pointerdown', on);
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      b.addEventListener('pointerleave', off);
    });
  }

  /* ---------------- boşta gizleme ---------------- */
  function wake() {
    idleT = 0;
    document.body.classList.remove('idle');
  }

  /* ---------------- hız göstergesi ---------------- */
  function buildTicks() {
    const g = $('#speed-ticks');
    const max = P.unit === 'mph' ? 200 : 300;
    const step = P.unit === 'mph' ? 10 : 20;
    let s = '';
    for (let v = 0; v <= max; v += step) {
      const a = ((135 + (v / max) * 270) * Math.PI) / 180;
      const major = v % (step * 2) === 0;
      const r1 = major ? 76 : 79, r2 = 84;
      s += `<line x1="${110 + Math.cos(a) * r1}" y1="${110 + Math.sin(a) * r1}" x2="${110 + Math.cos(a) * r2}" y2="${110 + Math.sin(a) * r2}" stroke="rgba(255,255,255,${major ? 0.35 : 0.15})" stroke-width="${major ? 1.4 : 1}"/>`;
      if (v % (step * 4) === 0) {
        const r3 = 66;
        s += `<text x="${110 + Math.cos(a) * r3}" y="${110 + Math.sin(a) * r3 + 3}" text-anchor="middle" class="tick-l">${v}</text>`;
      }
    }
    g.innerHTML = s;
  }

  /* ---------------- görselleştirici ---------------- */
  function drawViz(cv, bars, big) {
    if (!cv) return;
    const g = cv.getContext('2d');
    const w = cv.width, h = cv.height;
    g.clearRect(0, 0, w, h);
    const f = SY.audio.freq;
    const cs = getComputedStyle(document.documentElement);
    const a1 = cs.getPropertyValue('--accent').trim() || '#fff';
    const a2 = cs.getPropertyValue('--accent2').trim() || '#fff';
    const grd = g.createLinearGradient(0, h, 0, 0);
    grd.addColorStop(0, a2);
    grd.addColorStop(1, a1);
    g.fillStyle = grd;
    const gap = big ? 4 : 5;
    const bw = (w - gap * (bars - 1)) / bars;
    const t = performance.now() / 1000;
    for (let i = 0; i < bars; i++) {
      let v = 0;
      if (f && SY.audio.playing) {
        const idx = Math.floor(Math.pow(i / bars, 1.6) * (f.length * 0.7)) + 1;
        v = f[idx] / 255;
      } else v = 0.06 + Math.sin(t * 2 + i) * 0.03;
      const bh = Math.max(big ? 4 : 6, v * h * (big ? 0.92 : 0.86));
      const x = i * (bw + gap);
      const y = big ? (h - bh) / 2 : h - bh - (h - h * 0.86) / 2;
      const r = Math.min(bw / 2, 6);
      g.beginPath();
      if (g.roundRect) g.roundRect(x, y, bw, bh, r); else g.rect(x, y, bw, bh);
      g.fill();
    }
  }

  function updateNowPlaying() {
    const A = SY.audio;
    const c = A.current();
    $('#np-title').textContent = c.title;
    $('#np-sub').textContent = c.sub;
    const pb = $('#np-play');
    pb.innerHTML = svg(A.playing ? 'pause' : 'play');
    if (panel === 'music') rerender();
    if (A.mode === 'gen') { P.track = A.trackId; save(); }
  }

  function updateIntroMeta() {
    const env = SY.envById(P.env), car = SY.carById(P.car);
    const tr = SY.audio.TRACKS.find((t) => t.id === P.track) || SY.audio.TRACKS[0];
    $('#intro-meta').innerHTML = `<span>${env.name}</span><span class="sep"></span><span>${car.name}</span><span class="sep"></span><span>${tr.name}</span>`;
  }

  /* ---------------- başlangıç ---------------- */
  UI.init = function (prefs) {
    P = prefs;
    applyIcons(document);
    // logo harfleri
    $$('#logo span').forEach((sp, li) => {
      const txt = sp.textContent;
      sp.innerHTML = Array.from(txt).map((ch, i) => `<b style="--i:${i + li * 6}">${ch}</b>`).join('');
    });
    buildTicks();
    bindClicks();
    bindKeys();
    bindTouch();
    SY.audio.onChange(updateNowPlaying);
    window.addEventListener('mousemove', wake, { passive: true });
    window.addEventListener('pointerdown', wake, { passive: true });
    setAccent(SY.envById(P.env));
    $('#trip-env').textContent = SY.envById(P.env).name;
    updateIntroMeta();
    applySettings();
    $('#start').addEventListener('click', start);
  };

  UI.ready = function () {
    const b = $('#start');
    b.disabled = false;
    $('#start-label').textContent = 'Yola çık';
    document.body.classList.add('ready');
  };

  function start() {
    const A = SY.audio;
    A.vol = Object.assign(A.vol, P.vol);
    A.init();
    A.setEngine(SY.carById(P.car).engine);
    A.setAmbience(SY.envById(P.env).ambience);
    A.playTrack(P.track);
    SY.world.start();
    $('#intro').classList.add('gone');
    document.body.classList.add('driving');
    hudOn = true;
    idleT = -6;
    setTimeout(() => $('#hud').classList.add('on'), 500);
    const env = SY.envById(P.env);
    setTimeout(() => UI.titleCard(env.kicker, env.name, env.desc), 900);
    setTimeout(() => $('#keys').classList.add('show'), 2200);
    setTimeout(() => $('#keys').classList.remove('show'), 11000);
    $('#cam-label').textContent = 'Takip';
    $('#scene').focus();
  }

  /* ---------------- kare başına ---------------- */
  let vizT = 0;
  UI.frame = function (dt) {
    const S = SY.world.state;
    if (hudOn) {
      const kmh = SY.world.kmh();
      const sp = P.unit === 'mph' ? kmh * 0.621371 : kmh;
      const max = P.unit === 'mph' ? 200 : 300;
      const txt = String(Math.round(sp));
      if (txt !== lastSpeedTxt) {
        lastSpeedTxt = txt;
        $('#speed').textContent = txt;
        $('#speed-arc').setAttribute('stroke-dashoffset', (424.12 * (1 - U.clamp(sp / max, 0, 1))).toFixed(1));
      }
      const km = P.unit === 'mph' ? (S.trip / 1609.34).toFixed(1) : (S.trip / 1000).toFixed(1);
      if (km !== lastKm) { lastKm = km; $('#trip-km').textContent = km; $('.trip-km small').textContent = P.unit === 'mph' ? 'mil' : 'km'; }
      const sec = Math.floor(S.driveTime);
      const tt = String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
      if (tt !== lastTime) { lastTime = tt; $('#trip-time').textContent = tt; }
      const chip = S.auto ? 'Otopilot' : S.braking ? 'Fren' : SY.input.up ? 'Gaz' : 'Seyir';
      const ce = $('#speed-chip');
      if (ce.textContent !== chip) { ce.textContent = chip; ce.dataset.state = chip; }

      if (P.autohide && !panel && !S.photo) {
        idleT += dt;
        if (idleT > 3.5) document.body.classList.add('idle');
      }
    }
    vizT += dt;
    if (vizT > 1 / 30) {
      vizT = 0;
      if (hudOn) drawViz($('#np-viz'), 7, false);
      if (panel === 'music') drawViz($('#viz-big'), 48, true);
    }
  };

  UI.saveTrip = function () {
    return SY.world.state.trip / 1000;
  };

  window.addEventListener('beforeunload', () => {
    if (!P) return;
    P.totalKm = (P.totalKm || 0) + SY.world.state.trip / 1000;
    SY.world.state.trip = 0;
    save();
  });
})();
