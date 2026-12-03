#!/usr/bin/env bash
# Paylaşım (og:image) görselini headless Chrome ile 1200×630 PNG olarak çeker.
# Kullanım: bash taslaklar/paylasim-gorseli.sh <rota> <araba> <çıktı.png> [yazı: 1|0]
#   ör. bash taslaklar/paylasim-gorseli.sh city zirve sehir.png  →  cikti/sehir.png
# Sunucu http://localhost:5173 üzerinde çalışıyor olmalı.
set -e
ENV="$1"; CAR="$2"; OUT="$3"; YAZI="${4:-1}"
if [ -z "$ENV" ] || [ -z "$CAR" ] || [ -z "$OUT" ]; then echo "kullanım: paylasim-gorseli.sh <rota> <araba> <çıktı.png> [1|0]"; exit 1; fi
# Çıktı yalnızca dosya adıysa (klasörsüz) proje kökündeki cikti/ klasörüne yazılır; cikti/ repoya girmez.
case "$OUT" in */*) ;; *) OUT="$(cd "$(dirname "$0")/.." && pwd)/cikti/$OUT" ;; esac
mkdir -p "$(dirname "$OUT")"
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
PROF="${TEMP:-/tmp}/sonsuzyol-og-profil/$ENV-$CAR"
mkdir -p "$PROF"
URL="http://localhost:5173/taslaklar/paylasim-gorseli.html?env=$ENV&car=$CAR&yazi=$YAZI&t=$(date +%s%N)"
OUTW="$(cygpath -w "$(realpath -m "$OUT")")"
"$CHROME" --headless=new --use-angle=swiftshader --enable-unsafe-swiftshader --hide-scrollbars \
  --user-data-dir="$(cygpath -w "$PROF")" --disk-cache-size=1 --window-size=1200,630 --virtual-time-budget=25000 \
  --screenshot="$OUTW" "$URL" >/dev/null 2>&1 || true
if [ -f "$OUT" ]; then echo "yazıldı: $OUT"; else echo "HATA: görüntü oluşmadı"; exit 1; fi
