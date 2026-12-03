/* Sonsuz Yol — trafik ışıkları (fren lambası, çarpışma sonrası dörtlü).
   - Fren lambası: trafik arabası yavaşlarken (hız düşüşü eşiğin altında) stop lambaları
     parlar (bloom), sonra yumuşakça söner. Oyuncuya çarpışmadan önce ipucu verir.
   - Dörtlü: çarpılan araba birkaç saniye turuncu dörtlü yakar. Her trafik arabasına bir kez,
     dört köşeye küçük turuncu lamba eklenir (car.body'ye bağlı → sarsıntıyı izler);
     sönükken gizlidir. Havuz ömrü boyunca yeniden kullanılır, çarpışma başına bir şey üretilmez.
   Yalnız SY.trafik.traffic arabalarına dokunur; oyuncu arabası (SY.world.car) etkilenmez.
   Her trafik arabasının malzemeleri kendine aittir (buildCar → makeMats her seferinde yeni). */
(function () {
  'use strict';
  const SY = window.SY;
  const U = SY.util;
  const W = SY.world;
  if (!SY.trafik) return;

  const TAIL_ON = 7;          // frende stop lambası parlaklığı (oyuncu freniyle aynı)
  const TAIL_OFF = 2.2;       // normal stop lambası (cars.js varsayılanı)
  const BRAKE_RED = new THREE.Color(1, 0.015, 0.04);   // frende stop lambasının rengi
  const BRAKE_DECEL = 1.2;   // m/s² — bundan sert yavaşlayan araba fren yapıyor sayılır
  const BRAKE_HOLD = 0.8;     // s — fren bitince lamba bu kadar daha yanık kalır
  const HAZARD_TIME = 5;      // s — çarpışmadan sonra dörtlü süresi
  const HAZARD_HZ = 1.5;      // yanıp sönme sıklığı
  const HAZARD_DUTY = 0.55;   // her periyotta yanık kalma oranı

  // tüm trafik arabalarının dörtlüleri bunları paylaşır (havuz ömrü boyunca yaşar)
  // doygun turuncu: > 1 olduğu için bloom alır, ama beyaza patlamasın diye yeşil düşük
  const amberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.36, 0.02).multiplyScalar(2.4) });
  const amberGeo = new THREE.BoxGeometry(0.16, 0.06, 0.03);

  const look = new Map();     // trafik kaydı → { lastV, wasActive, brake, hazard, lamps }

  // gövde yerel koordinatında, verilen malzemeli parçaların sınır kutusu
  function partsBox(body, mat, maxY) {
    body.updateMatrixWorld(true);
    const inv = body.matrixWorld.clone().invert();
    const box = new THREE.Box3();
    const m4 = new THREE.Matrix4();
    const b = new THREE.Box3();
    body.children.forEach((m) => {
      if (!m.isMesh || m.material !== mat) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      b.copy(m.geometry.boundingBox).applyMatrix4(m4.multiplyMatrices(inv, m.matrixWorld));
      if (maxY != null && b.min.y > maxY) return;   // örn. Kâşif'in tavan far çubuğu
      box.union(b);
    });
    return box;
  }

  // gövde yüzeyinin (x, y) noktasındaki en ön/arka z'si: dışarıdan gövdeye ışın atılır
  const ray = new THREE.Raycaster();
  function surfaceZ(body, x, y, front, fallback) {
    body.updateMatrixWorld(true);
    const o = body.localToWorld(new THREE.Vector3(x, y, front ? -10 : 10));
    const d = body.localToWorld(new THREE.Vector3(x, y, 0)).sub(o).normalize();
    ray.set(o, d);
    const hit = ray.intersectObjects(body.children.filter((m) => m.isMesh && !m.userData.trafikDortlu), false)[0];
    return hit ? body.worldToLocal(hit.point.clone()).z : fallback;
  }

  function makeLamps(car) {
    const lamps = [];
    const half = car.def.W / 2 - 0.1;
    // stop/far lambasının dış ucunun hemen altına (lambayı örtmesin), gövde yüzeyinin biraz önüne
    const put = (box, front) => {
      if (box.isEmpty()) return;
      const x = Math.min(Math.max(Math.abs(box.min.x), Math.abs(box.max.x)) - 0.06, half);
      const y = Math.max(box.min.y - 0.07, 0.3);
      const z = surfaceZ(car.body, x, y, front, front ? box.min.z : box.max.z) + (front ? -0.025 : 0.025);
      [-1, 1].forEach((s) => {
        const m = new THREE.Mesh(amberGeo, amberMat);
        m.position.set(s * x, y, z);
        m.renderOrder = 5;
        m.visible = false;
        m.userData.trafikDortlu = true;
        car.body.add(m);
        lamps.push(m);
      });
    };
    put(partsBox(car.body, car.mats.head, 1.4), true);
    put(partsBox(car.body, car.mats.tail), false);
    return lamps;
  }

  function stateOf(p) {
    let s = look.get(p);
    if (!s) {
      s = { lastV: p.v, wasActive: false, brake: 0, hazard: 0, lamps: makeLamps(p.car), tailBase: p.car.mats.tail.emissive.clone() };
      look.set(p, s);
    }
    return s;
  }

  function setHazard(s, on) {
    for (let i = 0; i < s.lamps.length; i++) s.lamps[i].visible = on;
  }

  // çarpışma → dörtlü (sayaç sıfırdan başlar, ilk yanış hemen gelir)
  SY.trafik.onHit.push((info) => {
    const s = stateOf(info.p);
    s.hazard = HAZARD_TIME;
  });

  /* Bu sarmalayıcı trafik adımından ÖNCE çalışır: p.v önceki karenin hızıdır.
     Hız farkı bir kare gecikmeyle görülür; fren ipucu için yeterli. */
  function lights(dt) {
    const S = W.state;
    const wdt = S.photo ? 0 : dt;
    const list = SY.trafik.traffic;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const s = stateOf(p);
      const tail = p.car.mats.tail;
      if (!p.active) {
        // geri dönüşen araba temiz başlasın
        if (s.wasActive) {
          s.wasActive = false;
          s.brake = 0;
          s.hazard = 0;
          tail.emissiveIntensity = TAIL_OFF;
          tail.emissive.copy(s.tailBase);
          s.lamps.on = false;
          setHazard(s, false);
        }
        continue;
      }
      if (!s.wasActive) { s.wasActive = true; s.lastV = p.v; }
      if (wdt <= 0) continue;

      const acc = (p.v - s.lastV) / wdt;
      s.lastV = p.v;
      if (acc < -BRAKE_DECEL) s.brake = BRAKE_HOLD;
      else s.brake = Math.max(0, s.brake - wdt);
      const want = s.brake > 0 ? TAIL_ON : TAIL_OFF;
      tail.emissiveIntensity = U.damp(tail.emissiveIntensity, want, want > tail.emissiveIntensity ? 16 : 5, wdt);
      // parladıkça renk koyu kırmızıya kayar: yoksa yeşil/mavi kanallar da eşiği aşar ve
      // lamba bloom altında beyaza döner (gündüz özellikle fren olduğu okunmaz)
      const k = U.clamp((tail.emissiveIntensity - TAIL_OFF) / (TAIL_ON - TAIL_OFF), 0, 1);
      tail.emissive.copy(s.tailBase).lerp(BRAKE_RED, k);

      s.hazard = Math.max(0, s.hazard - wdt);
      const on = s.hazard > 0 && ((HAZARD_TIME - s.hazard) * HAZARD_HZ) % 1 < HAZARD_DUTY;
      if (on !== s.lamps.on) { s.lamps.on = on; setHazard(s, on); }
    }
  }

  const prevUpdate = W.update;
  W.update = function (dt) {
    try { lights(dt); } catch (e) { console.error('[trafik ışık]', e); }
    prevUpdate.call(W, dt);
  };
  SY.trafik.isik = { look, TAIL_ON, TAIL_OFF, BRAKE_DECEL, HAZARD_TIME, HAZARD_HZ };
})();
