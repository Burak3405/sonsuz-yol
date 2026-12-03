/* Sonsuz Yol — başlatıcı */
(function () {
  'use strict';
  const SY = window.SY;

  function fatal(msg) {
    const el = document.getElementById('fatal');
    el.innerHTML = '<div><b>Yol açılamadı</b><span>' + msg + '</span></div>';
    el.classList.add('show');
  }

  function loadPrefs() {
    const d = {
      env: 'neon', car: 'aurora', paint: {}, track: 'gece', quality: 'balanced', unit: 'kmh',
      shake: true, blur: true, autohide: true, underglow: false, traffic: true, totalKm: 0,
      vol: { master: 1, music: 0.7, engine: 0.6, ambient: 0.15 },
    };
    const p = Object.assign({}, d, SY.store.get('prefs', {}));
    // eski kayıtlardaki ses düzeyleri yeni varsayılanlara bir kez taşınır (ortam sesi yoruyordu)
    if (p.volV !== 2) { p.vol = Object.assign({}, p.vol, { engine: d.vol.engine, ambient: d.vol.ambient }); p.volV = 2; }
    p.vol = Object.assign({}, d.vol, p.vol || {});
    p.paint = p.paint || {};
    if (!SY.ENVS.some((e) => e.id === p.env)) p.env = d.env;
    if (!SY.CARS.some((c) => c.id === p.car)) p.car = d.car;
    if (!SY.audio.TRACKS.some((t) => t.id === p.track)) p.track = d.track;
    return p;
  }

  function boot() {
    if (!window.THREE || !THREE.EffectComposer || !THREE.UnrealBloomPass || !THREE.BufferGeometryUtils) {
      fatal('3D kütüphanesi yüklenemedi. lib/three klasörünün index.html ile aynı yerde durduğundan emin ol.');
      return;
    }
    const probe = document.createElement('canvas');
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) {
      fatal('Tarayıcın WebGL desteklemiyor. Güncel bir Chrome, Edge, Firefox ya da Safari dene.');
      return;
    }

    const prefs = (SY.prefs = loadPrefs());
    SY.savePrefs = () => SY.store.set('prefs', SY.prefs);

    try {
      SY.world.quality = prefs.quality;
      SY.world.init(document.getElementById('scene'));
      SY.world.state.shake = prefs.shake;
      SY.world.state.blur = prefs.blur;
      SY.world.state.underglow = prefs.underglow;
      SY.world.setCar(prefs.car, prefs.paint[prefs.car]);
      SY.world.setEnvironment(prefs.env);
    } catch (e) {
      console.error(e);
      fatal('Sahne kurulurken bir sorun oluştu: ' + (e && e.message ? e.message : e));
      return;
    }
    SY.ui.init(prefs);

    let last = performance.now();
    let warm = 0;
    function loop(now) {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      try {
        SY.audio.update(dt);
        SY.world.update(dt);
        SY.ui.frame(dt);
      } catch (e) {
        console.error(e);
      }
      if (warm < 3 && ++warm === 3) SY.ui.ready();
    }
    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
