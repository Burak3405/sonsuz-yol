#!/usr/bin/env bash
# Sonsuz Yol — yayın kopyası hazırlar.
# Oyunun kullandığı dosyaları yayin/ klasörüne kopyalar; projeden hiçbir şey silmez.
# Kullanım:  bash yayin-hazirla.sh
# Denetimler: bağlantısı olmayan dosya, eksik dosya, harf farkı, kaynaktan farklı kopya.
set -euo pipefail

KOK="$(cd "$(dirname "$0")" && pwd)"
CIKTI="$KOK/yayin"
cd "$KOK"

# Yayına giren dosyalar. Yeni dosya eklersen buraya da ekle.
DOSYALAR=(
  index.html
  favicon.ico
  favicon.svg
  apple-touch-icon.png
  paylasim.jpg
  css/style.css
  fonts/outfit-latin.woff2
  fonts/outfit-latin-ext.woff2
  fonts/unbounded-latin.woff2
  fonts/unbounded-latin-ext.woff2
  lib/three/three.min.js
  lib/three/BufferGeometryUtils.js
  lib/three/CopyShader.js
  lib/three/LuminosityHighPassShader.js
  lib/three/EffectComposer.js
  lib/three/RenderPass.js
  lib/three/ShaderPass.js
  lib/three/UnrealBloomPass.js
  js/core.js
  js/sky.js
  js/environments.js
  js/cars.js
  js/audio.js
  js/araba-spor.js
  js/araba-muscle.js
  js/araba-pikap.js
  js/araba-minibus.js
  js/world.js
  js/traffic.js
  js/carpisma-his.js
  js/trafik-isik.js
  js/ui.js
  js/main.js
)

# Hiçbir yerden bağlanmadığı hâlde yayına girmesi gerekenler (font lisansı, OFL bunu ister).
EKLER=(
  fonts/OFL-outfit.txt
  fonts/OFL-unbounded.txt
)

hata=0
sorun() { echo "  HATA: $*"; hata=1; }

# 1) yayin/ klasörünü sıfırdan kur (yalnızca bu betiğin yanındaki yayin/ silinir).
[ "$(basename "$CIKTI")" = "yayin" ] || { echo "Beklenmeyen çıktı yolu: $CIKTI"; exit 1; }
rm -rf -- "$CIKTI"
mkdir -p -- "$CIKTI"

echo "Kopyalanıyor…"
for f in "${DOSYALAR[@]}" "${EKLER[@]}"; do
  [ -f "$f" ] || { sorun "kaynakta yok: $f"; continue; }
  mkdir -p -- "$CIKTI/$(dirname "$f")"
  cp -p -- "$f" "$CIKTI/$f"
done

# Yayındaki gerçek dosya adları (Windows büyük-küçük harfi ayırmadığı için ad listesiyle karşılaştırılır).
mevcut="$(cd "$CIKTI" && find . -type f | sed 's#^\./##' | sort)"

# 2) index.html ve style.css içindeki yerel bağlantılar.
baglantilar="$(
  {
    grep -oE '(src|href)="[^"]+"' "$CIKTI/index.html" | sed -E 's/^(src|href)="//; s/"$//'
    # paylaşım görselleri <meta property="og:image" content="…"> içinde durur; tam adres
    # (https://site/alt-yol/paylasim.jpg) de olsa kökteki kendi dosyamızdır, bu yüzden adres kısmı kırpılır
    grep -oE '<meta [^>]*(og:image|twitter:image)"[^>]*>' "$CIKTI/index.html" | grep -oE 'content="[^"]+"' \
      | sed -E 's/^content="//; s/"$//; s#^https?://.*/##'
    grep -oE 'url\([^)]+\)' "$CIKTI/css/style.css" | sed -E "s/^url\(['\"]?//; s/['\"]?\)$//; s#^#css/#; s#^css/\.\./##"
  } | grep -vE '^(https?:|data:|blob:|mailto:|#|css/#)' \
    | sed -E 's/[?#].*$//' | sort -u
)"

echo "Bağlantılar denetleniyor…"
n=0
while IFS= read -r b; do
  [ -z "$b" ] && continue
  n=$((n + 1))
  printf '%s\n' "$mevcut" | grep -qFx -- "$b" || sorun "bağlantı var ama dosya yok (ya da harf farkı): $b"
done <<< "$baglantilar"
echo "  $n yerel bağlantı."

# 3) Bağlantısı olmayan fazla dosya kalmasın.
echo "Fazla dosya denetleniyor…"
while IFS= read -r f; do
  [ "$f" = "index.html" ] && continue
  printf '%s\n' "${EKLER[@]}" | grep -qFx -- "$f" && continue
  printf '%s\n' "$baglantilar" | grep -qFx -- "$f" || sorun "yayında ama hiçbir yerden bağlanmıyor: $f"
done <<< "$mevcut"

# 4) Kopyalar kaynakla birebir aynı mı?
echo "Kopyalar karşılaştırılıyor…"
for f in "${DOSYALAR[@]}" "${EKLER[@]}"; do
  [ -f "$CIKTI/$f" ] && { cmp -s -- "$f" "$CIKTI/$f" || sorun "kopya kaynaktan farklı: $f"; }
done

if [ "$hata" -ne 0 ]; then
  echo "Yayın kopyası HATALI. Yukarıdaki sorunları düzelt."
  exit 1
fi

adet="$(printf '%s\n' "$mevcut" | wc -l | tr -d ' ')"
boyut="$(du -sh "$CIKTI" | cut -f1)"
echo "Tamam: $adet dosya, $boyut → $CIKTI"
