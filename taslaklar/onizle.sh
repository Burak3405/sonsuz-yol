#!/usr/bin/env bash
# Araba önizlemesini headless Chrome ile PNG'ye çeker.
# Kullanım: bash taslaklar/onizle.sh <araba-id> <çıktı.png> [gece: 1] [boya: %23hex]
#   ör. bash taslaklar/onizle.sh zirve zirve.png  →  cikti/zirve.png
# Sunucu http://localhost:5173 üzerinde çalışıyor olmalı. Sayfa ve JS dosyaları her seferinde
# benzersiz sorgu ile istenir (önbellek eski dosya veremez); araba başına sabit bir profil klasörü kullanılır.
set -e
CAR="$1"; OUT="$2"; NIGHT="${3:-0}"; PAINT="${4:-}"
if [ -z "$CAR" ] || [ -z "$OUT" ]; then echo "kullanım: onizle.sh <id> <out.png> [1] [%23hex]"; exit 1; fi
# Çıktı yalnızca dosya adıysa (klasörsüz) proje kökündeki cikti/ klasörüne yazılır; cikti/ repoya girmez.
case "$OUT" in */*) ;; *) OUT="$(cd "$(dirname "$0")/.." && pwd)/cikti/$OUT" ;; esac
mkdir -p "$(dirname "$OUT")"
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
PROF="${TEMP:-/tmp}/sonsuzyol-onizle-profil/$CAR"
mkdir -p "$PROF"
URL="http://localhost:5173/taslaklar/araba-onizleme.html?car=$CAR&night=$NIGHT&t=$(date +%s%N)"
if [ -n "$PAINT" ]; then URL="$URL&paint=$PAINT"; fi
OUTW="$(cygpath -w "$(realpath -m "$OUT")")"
"$CHROME" --headless=new --use-angle=swiftshader --enable-unsafe-swiftshader --hide-scrollbars \
  --user-data-dir="$(cygpath -w "$PROF")" --disk-cache-size=1 --window-size=1920,720 --virtual-time-budget=20000 \
  --screenshot="$OUTW" "$URL" >/dev/null 2>&1 || true
if [ -f "$OUT" ]; then echo "yazıldı: $OUT"; else echo "HATA: görüntü oluşmadı"; exit 1; fi
