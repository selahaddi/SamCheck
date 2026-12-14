#!/usr/bin/env bash
set -euo pipefail

REPO_URL="https://github.com/selahaddi/SamCheck.git"
INSTALL_DIR="${SAMCHECK_HOME:-$HOME/.samcheck}"

echo "============================================"
echo "  SamCheck — Samsung Ekspertiz Başlatıcı"
echo "============================================"

for cmd in git node npm; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Hata: '$cmd' kurulu değil. Lütfen önce $cmd kurun."
    exit 1
  fi
done

if ! command -v adb >/dev/null 2>&1; then
  echo "Uyarı: 'adb' bulunamadı. Gerçek telefon okumak için android-tools / platform-tools kurmalısınız."
  echo "  Ubuntu/Debian: sudo apt install adb"
  echo "  macOS        : brew install android-platform-tools"
fi

NEED_BUILD=0
if [ ! -d "$INSTALL_DIR/.git" ]; then
  echo "[1/3] SamCheck indiriliyor ($INSTALL_DIR)..."
  git clone --depth 1 "$REPO_URL" "$INSTALL_DIR"
  NEED_BUILD=1
else
  cd "$INSTALL_DIR"
  OLD_REV="$(git rev-parse HEAD)"
  echo "[1/3] Güncellemeler kontrol ediliyor..."
  git pull --ff-only origin main >/dev/null 2>&1 || true
  NEW_REV="$(git rev-parse HEAD)"
  if [ "$OLD_REV" != "$NEW_REV" ] || [ ! -d "$INSTALL_DIR/node_modules" ] || [ ! -f "$INSTALL_DIR/dist-electron/electron/main.js" ]; then
    NEED_BUILD=1
  fi
fi

cd "$INSTALL_DIR"
if [ "$NEED_BUILD" -eq 1 ]; then
  echo "[2/3] Bağımlılıklar kuruluyor ve uygulama derleniyor..."
  npm install --no-audit --no-fund
  npm run build
else
  echo "[2/3] Uygulama zaten güncel, derleme atlanıyor."
fi

echo "[3/3] SamCheck başlatılıyor..."
exec node "$INSTALL_DIR/bin/samcheck.js" "$@"
