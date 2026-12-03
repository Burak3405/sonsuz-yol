**Türkçe** · [English](README.en.md)

# Sonsuz Yol

**▶ Oyna: https://burak3405.github.io/sonsuz-yol/**

![Sonsuz Yol, Yağmurlu Şehir rotası](paylasim.jpg)

Tarayıcıda çalışan, atmosferik ve sonsuz bir sürüş deneyimi. Bir araba ve bir rota seç, müziğini aç, hiç bitmeyen kıvrımlı bir yolda sür. Puan yok, süre yok, dert yok: yalnızca yol.

## Özellikler

- **Koddan modellenmiş 9 araba:** spor coupé, muscle car, pikap, kamp minibüsü, arazi aracı, elektrikli hiper araba ve dahası. Her gövde 2B yan profilden üretiliyor: profil uzatılıyor ve düzenleniyor.
- **6 rota:** Neon Rüya, Altın Çöl, Kutup Işıkları, Sahil Yolu, Yağmurlu Şehir, Sonbahar Ormanı. Her birinin kendi gökyüzü, hava parçacıkları, ışığı, renk ayarı ve ortam sesi var.
- **Üretken müzik:** kodla sentezlenen radyo istasyonları ya da kendi müzik dosyaların. Motor, rüzgâr ve çarpışma sesleri de sentez; hiçbir ses önceden kaydedilmiş değil.
- **Trafik:** çarpışma fiziği, fren ve dörtlü lambaları, güvenli şerit değiştiren otomatik pilot.
- **Kamera modları** (takip, kaput, yan, drone, sinematik), fotoğraf modu ve kalite ayarları.

## Kontroller

| Tuş | İşlev |
|---|---|
| W / ↑, S / ↓ | Hızlan / fren |
| A / ←, D / → | Şerit değiştir |
| C | Kamera modu |
| O | Otomatik pilot |
| G / R / M | Garaj / rotalar / müzik |
| P | Fotoğraf modu (Boşluk fotoğraf çeker) |
| Boşluk | Müziği oynat / duraklat |
| N | Sonraki parça |
| H | Arayüzü gizle |
| F | Tam ekran |

Telefonda ve tablette ekrandaki düğmeler kullanılır.

## Teknik notlar

- Saf HTML, CSS ve JavaScript. Framework yok, derleme adımı yok, çalışırken hiçbir dış sunucuya bağımlı değil. Three.js (r147) ve fontlar projeyle birlikte geliyor.
- **Sonsuz yol:** yol kenarındaki nesneler instanced çiziliyor ve geri dönüştürülüyor; dokular gidilen yola göre kayıyor.
- **Virajlar ve tepeler** vertex shader'da taklit ediliyor: dünya uzaklığın karesiyle bükülüyor, böylece düz bir yol işlemciye yük olmadan kıvrımlı bir yola dönüşüyor.
- **Araba geometrisi:** uzatma kapakları kısıtlı Delaunay ağıyla yeniden örgüleniyor, ardından kabuk sıklaştırılıp C2-pürüzsüz fonksiyonlarla bükülüyor (içe eğim, yuvarlak üst görünüş). Böylece yansımalar temiz kalıyor.
- `yayin-hazirla.sh` yayın kopyasını üretiyor (yalnızca oyunun yüklediği dosyalar) ve eksik bağlantı, büyük-küçük harf uyuşmazlığı ve fazla dosya olup olmadığını denetliyor. GitHub Actions her push'ta bunu çalıştırıp GitHub Pages'e yüklüyor.

### Yerelde çalıştırma

`index.html` dosyasını Chrome ya da Edge'de doğrudan aç veya klasörü sun:

```
python -m http.server 5173
```

## Lisans

Kod: [MIT](LICENSE). Projeyle gelen üçüncü taraf dosyalar kendi lisanslarını korur: Three.js (MIT, `lib/three/`), Unbounded ve Outfit fontları (SIL Open Font License, `fonts/OFL-*.txt`).
