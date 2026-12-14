#!/usr/bin/env bash
set -euo pipefail

REPO_URL="https://github.com/selahaddi/SamCheck.git"
ARCHIVE_URL="https://github.com/selahaddi/SamCheck/archive/refs/heads/main.tar.gz"
SAMCHECK_HOME="${SAMCHECK_HOME:-$HOME/.samcheck}"
APP_DIR="$SAMCHECK_HOME/app"
NODE_DIR="$SAMCHECK_HOME/node"
PT_DIR="$SAMCHECK_HOME/platform-tools"
NODE_VERSION="v22.12.0"

OS_TYPE="$(uname -s)"
ARCH_RAW="$(uname -m)"

echo "========================================================"
echo "  SamCheck — Sıfırdan Otomatik Kurulum ve Başlatıcı"
echo "========================================================"
echo "Gerekli tüm araçlar (Git, Node.js, npm, ADB) kontrol edilecek"
echo "ve eksik olanlar otomatik olarak kurulacaktır."
echo ""

mkdir -p "$SAMCHECK_HOME"

# Prioritize previously installed portable tools
if [ -d "$NODE_DIR/bin" ]; then
  export PATH="$NODE_DIR/bin:$PATH"
fi
if [ -d "$PT_DIR" ]; then
  export PATH="$PT_DIR:$PATH"
fi

# Helper: download file with curl or wget
download_file() {
  local url="$1"
  local dest="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL -L "$url" -o "$dest"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$dest" "$url"
  else
    echo "Hata: 'curl' veya 'wget' bulunamadı. Lütfen önce curl kurun."
    exit 1
  fi
}

# Verify a Node.js archive against the release's official SHASUMS256.txt (catches broken downloads)
verify_node_archive() {
  local file="$1" name="$2" sums expected actual
  sums="$SAMCHECK_HOME/SHASUMS256.txt"
  download_file "https://nodejs.org/dist/${NODE_VERSION}/SHASUMS256.txt" "$sums"
  expected="$(grep " ${name}\$" "$sums" | awk '{print $1}')"
  rm -f "$sums"
  if command -v sha256sum >/dev/null 2>&1; then
    actual="$(sha256sum "$file" | awk '{print $1}')"
  else
    actual="$(shasum -a 256 "$file" | awk '{print $1}')"
  fi
  if [ -z "$expected" ] || [ "$expected" != "$actual" ]; then
    rm -f "$file"
    echo "Hata: İndirilen Node.js dosyası resmi SHA256 özetiyle uyuşmuyor (eksik/bozuk indirme). Komutu tekrar çalıştırın."
    exit 1
  fi
}

# 1. Try installing system packages (git, curl, unzip, adb, Electron Linux libs) if missing
install_system_prereqs() {
  if [ "$OS_TYPE" = "Linux" ]; then
    local need_sys=0
    command -v git >/dev/null 2>&1 || need_sys=1
    command -v unzip >/dev/null 2>&1 || need_sys=1
    command -v curl >/dev/null 2>&1 || need_sys=1
    command -v adb >/dev/null 2>&1 || need_sys=1

    if [ "$need_sys" -eq 1 ]; then
      echo "[1/5] Eksik sistem araçları (git / adb / unzip) kuruluyor..."
      if command -v apt-get >/dev/null 2>&1; then
        sudo apt-get update -y && sudo apt-get install -y git curl unzip ca-certificates adb || true
      elif command -v dnf >/dev/null 2>&1; then
        sudo dnf install -y git curl unzip android-tools || true
      elif command -v pacman >/dev/null 2>&1; then
        sudo pacman -Sy --noconfirm git curl unzip android-tools || true
      elif command -v zypper >/dev/null 2>&1; then
        sudo zypper --non-interactive install git curl unzip android-tools || true
      fi
    else
      echo "[1/5] Temel sistem araçları zaten kurulu."
    fi
  elif [ "$OS_TYPE" = "Darwin" ]; then
    if command -v brew >/dev/null 2>&1; then
      command -v git >/dev/null 2>&1 || brew install git || true
      command -v adb >/dev/null 2>&1 || brew install --cask android-platform-tools || true
    fi
    echo "[1/5] macOS ortamı kontrol edildi."
  fi
}

# 2. Ensure Node.js >= 18 & npm (install portable official Node 20 LTS if missing or old)
ensure_node_and_npm() {
  local need_node=1
  if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
    local major
    major="$(node -v | sed 's/^v//' | cut -d. -f1)"
    if [ "${major:-0}" -ge 18 ]; then
      need_node=0
      echo "[2/5] Node.js $(node -v) ve npm $(npm -v) hazır."
    fi
  fi

  if [ "$need_node" -eq 1 ]; then
    echo "[2/5] Node.js $NODE_VERSION ve npm otomatik indiriliyor (yönetici şifresi gerektirmez)..."
    local node_os="linux"
    local node_arch="x64"
    [ "$OS_TYPE" = "Darwin" ] && node_os="darwin"
    case "$ARCH_RAW" in
      aarch64|arm64) node_arch="arm64" ;;
      x86_64|amd64) node_arch="x64" ;;
    esac

    local node_tar="node-${NODE_VERSION}-${node_os}-${node_arch}.tar.gz"
    local node_url="https://nodejs.org/dist/${NODE_VERSION}/${node_tar}"
    local tmp_tar="$SAMCHECK_HOME/$node_tar"

    download_file "$node_url" "$tmp_tar"
    verify_node_archive "$tmp_tar" "$node_tar"
    rm -rf "$NODE_DIR"
    mkdir -p "$NODE_DIR"
    tar -xzf "$tmp_tar" -C "$NODE_DIR" --strip-components=1
    rm -f "$tmp_tar"

    export PATH="$NODE_DIR/bin:$PATH"
    echo "      Node.js $(node -v) ve npm $(npm -v) kuruldu."
  fi
}

# 3. Ensure Google ADB (platform-tools) is available even without sudo/apt
ensure_adb() {
  if command -v adb >/dev/null 2>&1; then
    echo "[3/5] ADB hazır ($(command -v adb))."
    return
  fi

  echo "[3/5] Google Resmi Android ADB (platform-tools) indiriliyor..."
  local pt_url="https://dl.google.com/android/repository/platform-tools-latest-linux.zip"
  [ "$OS_TYPE" = "Darwin" ] && pt_url="https://dl.google.com/android/repository/platform-tools-latest-darwin.zip"

  local tmp_zip="$SAMCHECK_HOME/platform-tools.zip"
  download_file "$pt_url" "$tmp_zip"
  rm -rf "$PT_DIR"
  unzip -q -o "$tmp_zip" -d "$SAMCHECK_HOME"
  rm -f "$tmp_zip"
  chmod +x "$PT_DIR/adb" || true
  export PATH="$PT_DIR:$PATH"
  echo "      ADB kuruldu: $PT_DIR/adb"
}

# 4. Clone / Update SamCheck (or download tarball if git is unavailable)
sync_samcheck_repo() {
  NEED_BUILD=0
  if command -v git >/dev/null 2>&1; then
    if [ ! -d "$APP_DIR/.git" ]; then
      echo "[4/5] SamCheck GitHub'dan indiriliyor ($APP_DIR)..."
      rm -rf "$APP_DIR"
      git clone --depth 1 "$REPO_URL" "$APP_DIR"
      NEED_BUILD=1
    else
      cd "$APP_DIR"
      local old_rev new_rev
      old_rev="$(git rev-parse HEAD 2>/dev/null || echo '')"
      echo "[4/5] SamCheck güncellemeleri kontrol ediliyor..."
      if git fetch origin main --quiet 2>/dev/null; then
        git reset --hard origin/main --quiet 2>/dev/null || echo "      UYARI: Güncelleme uygulanamadı; mevcut sürümle devam ediliyor."
      else
        echo "      UYARI: Güncelleme kontrol edilemedi (internet?). Mevcut sürümle devam ediliyor."
      fi
      new_rev="$(git rev-parse HEAD 2>/dev/null || echo '')"
      if [ "$old_rev" != "$new_rev" ] || [ ! -d "$APP_DIR/node_modules" ] || [ ! -f "$APP_DIR/dist-electron/electron/main.js" ] || [ ! -f "$APP_DIR/dist/index.html" ]; then
        NEED_BUILD=1
      fi
    fi
  else
    echo "[4/5] Git bulunamadığı için SamCheck doğrudan arşiv olarak indiriliyor..."
    local tmp_src="$SAMCHECK_HOME/samcheck-main.tar.gz"
    download_file "$ARCHIVE_URL" "$tmp_src"
    rm -rf "$APP_DIR"
    mkdir -p "$APP_DIR"
    tar -xzf "$tmp_src" -C "$APP_DIR" --strip-components=1
    rm -f "$tmp_src"
    NEED_BUILD=1
  fi

  cd "$APP_DIR"
  if [ "$NEED_BUILD" -eq 1 ]; then
    echo "      Uygulama bağımlılıkları kuruluyor ve derleniyor (ilk sefer ~30 sn)..."
    # npm ci installs exactly the versions in package-lock.json (reproducible); fall back to install
    if [ -f package-lock.json ]; then
      npm ci --no-audit --no-fund || npm install --no-audit --no-fund
    else
      npm install --no-audit --no-fund
    fi
    for esb in "$APP_DIR/node_modules/esbuild/install.js" "$APP_DIR/node_modules/vite/node_modules/esbuild/install.js"; do
      if [ -f "$esb" ] && [ ! -f "$(dirname "$esb")/bin/esbuild" ]; then
        node "$esb" || true
      fi
    done
    if [ -f "$APP_DIR/node_modules/electron/install.js" ]; then
      if [ ! -f "$APP_DIR/node_modules/electron/path.txt" ] || [ ! -d "$APP_DIR/node_modules/electron/dist" ]; then
        echo "      Electron masaüstü motoru indiriliyor..."
        rm -f "$APP_DIR/node_modules/electron/path.txt"
        node "$APP_DIR/node_modules/electron/install.js"
      fi
    fi
    npm run build
    enable_electron_sandbox
  else
    echo "      SamCheck zaten en güncel sürümde."
  fi
}

# Linux: Chromium's sandbox needs either unprivileged user namespaces or a setuid chrome-sandbox.
# Ubuntu 23.10+ blocks user namespaces via AppArmor, so offer to make chrome-sandbox setuid root
# (the officially documented fix). If that is declined, the launcher falls back to --no-sandbox.
enable_electron_sandbox() {
  [ "$OS_TYPE" = "Linux" ] || return 0
  local sb="$APP_DIR/node_modules/electron/dist/chrome-sandbox"
  [ -f "$sb" ] || return 0
  local restricted=0
  if [ -f /proc/sys/kernel/apparmor_restrict_unprivileged_userns ] && [ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns)" = "1" ]; then
    restricted=1
  fi
  if [ -f /proc/sys/kernel/unprivileged_userns_clone ] && [ "$(cat /proc/sys/kernel/unprivileged_userns_clone)" = "0" ]; then
    restricted=1
  fi
  [ "$restricted" -eq 1 ] || return 0
  if command -v sudo >/dev/null 2>&1; then
    echo "      Güvenli tarayıcı korumasını (sandbox) etkinleştirmek için yönetici şifresi istenebilir..."
    sudo chown root:root "$sb" && sudo chmod 4755 "$sb" || echo "      UYARI: Sandbox etkinleştirilemedi; uygulama korumasız modda açılacak."
  fi
}

# 5. Install permanent `samcheck` terminal command & Linux Desktop App Entry
install_shortcuts() {
  mkdir -p "$HOME/.local/bin"
  # Remove any previous symlink so redirection never overwrites $APP_DIR/bin/samcheck.js
  rm -f "$HOME/.local/bin/samcheck"
  cat > "$HOME/.local/bin/samcheck" <<EOF
#!/usr/bin/env bash
export PATH="$NODE_DIR/bin:$PT_DIR:\$PATH"
exec node "$APP_DIR/bin/samcheck.js" "\$@"
EOF
  chmod +x "$HOME/.local/bin/samcheck"

  # Ensure ~/.local/bin is in shell profile for future terminals
  for rc in "$HOME/.bashrc" "$HOME/.zshrc"; do
    if [ -f "$rc" ] && ! grep -q '.local/bin' "$rc" 2>/dev/null; then
      echo 'export PATH="$HOME/.local/bin:$PATH"' >> "$rc"
    fi
  done

  if [ "$OS_TYPE" = "Linux" ]; then
    mkdir -p "$HOME/.local/share/applications"
    cat > "$HOME/.local/share/applications/samcheck.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=SamCheck
Comment=Samsung İkinci El Cihaz Ekspertiz Uygulaması
Exec=$HOME/.local/bin/samcheck
Terminal=false
Categories=Utility;System;
EOF
  fi
}

install_system_prereqs
ensure_node_and_npm
ensure_adb
sync_samcheck_repo
install_shortcuts

echo "[5/5] Kurulum tamamlandı! Bundan sonra terminalden sadece 'samcheck' yazabilirsiniz."
echo "      SamCheck açılıyor..."
exec "$HOME/.local/bin/samcheck" "$@"
