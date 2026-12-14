#!/usr/bin/env node
'use strict';

const { spawn, execFileSync } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

const rootDir = path.resolve(__dirname, '..');
const homeDir = os.homedir();
const samcheckHome = process.env.SAMCHECK_HOME || path.join(homeDir, '.samcheck');

// Prepend portable Node and ADB directories to PATH if present
const extraPaths = [
  process.platform === 'win32'
    ? path.join(samcheckHome, 'node')
    : path.join(samcheckHome, 'node', 'bin'),
  path.join(samcheckHome, 'platform-tools'),
].filter((p) => fs.existsSync(p));

if (extraPaths.length > 0) {
  process.env.PATH = `${extraPaths.join(path.delimiter)}${path.delimiter}${process.env.PATH || ''}`;
}

const distIndex = path.join(rootDir, 'dist', 'index.html');
const mainJs = path.join(rootDir, 'dist-electron', 'electron', 'main.js');
const adbServiceJs = path.join(rootDir, 'dist-electron', 'electron', 'adbService.js');

function ensurePostinstallBinaries() {
  // npm 11+ (Node 24/26+) skips postinstall scripts unless explicitly approved;
  // verify both esbuild and electron binaries and run their official install.js via execFileSync (safe with spaces in paths).
  const esbuildInstallCandidates = [
    path.join(rootDir, 'node_modules', 'esbuild', 'install.js'),
    path.join(rootDir, 'node_modules', 'vite', 'node_modules', 'esbuild', 'install.js'),
  ];
  for (const scriptPath of esbuildInstallCandidates) {
    if (fs.existsSync(scriptPath)) {
      const binCheck = path.join(
        path.dirname(scriptPath),
        'bin',
        process.platform === 'win32' ? 'esbuild.exe' : 'esbuild'
      );
      if (!fs.existsSync(binCheck)) {
        try {
          execFileSync(process.execPath, [scriptPath], { cwd: path.dirname(scriptPath), stdio: 'inherit' });
        } catch {
          // esbuild install.js resolves @esbuild/<platform> package if already downloaded
        }
      }
    }
  }

  const electronDir = path.join(rootDir, 'node_modules', 'electron');
  const electronPathTxt = path.join(electronDir, 'path.txt');
  const electronInstallJs = path.join(electronDir, 'install.js');
  let electronValid = false;

  if (fs.existsSync(electronPathTxt)) {
    const relExe = fs.readFileSync(electronPathTxt, 'utf8').trim();
    if (relExe && fs.existsSync(path.join(electronDir, 'dist', relExe))) {
      electronValid = true;
    }
  }

  if (!electronValid && fs.existsSync(electronInstallJs)) {
    console.log('[SamCheck] Electron masaüstü motoru indiriliyor (ilk çalıştırma)...');
    try {
      if (fs.existsSync(electronPathTxt)) fs.unlinkSync(electronPathTxt);
    } catch {
      // ignore
    }
    const cleanEnv = { ...process.env };
    delete cleanEnv.ELECTRON_SKIP_BINARY_DOWNLOAD;
    execFileSync(process.execPath, [electronInstallJs], {
      cwd: electronDir,
      env: cleanEnv,
      stdio: 'inherit',
    });
  }
}

function ensureBuilt() {
  if (!fs.existsSync(distIndex) || !fs.existsSync(mainJs)) {
    console.log('[SamCheck] Uygulama dosyaları derleniyor...');
    ensurePostinstallBinaries();
    if (process.platform === 'win32') {
      const npmCliCandidates = [
        path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
        path.join(samcheckHome, 'node', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
      ];
      const npmCli = npmCliCandidates.find((p) => fs.existsSync(p));
      if (npmCli) {
        execFileSync(process.execPath, [npmCli, 'run', 'build'], { cwd: rootDir, stdio: 'inherit' });
      } else {
        execFileSync('cmd.exe', ['/d', '/s', '/c', 'npm.cmd run build'], {
          cwd: rootDir,
          stdio: 'inherit',
        });
      }
    } else {
      execFileSync('npm', ['run', 'build'], { cwd: rootDir, stdio: 'inherit' });
    }
  }
}

const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`
SamCheck — Samsung İkinci El Ekspertiz Uygulaması

Kullanım:
  samcheck            Masaüstü ekspertiz uygulamasını açar
  samcheck --cli      Bağlı Samsung cihazın özet raporunu doğrudan terminalde gösterir
  samcheck --help     Bu yardım bilgisini gösterir
`);
  process.exit(0);
}

ensureBuilt();

if (args.includes('--cli') || args.includes('--check')) {
  const { pollConnectedSamsungDevice } = require(adbServiceJs);
  pollConnectedSamsungDevice(true)
    .then((state) => {
      if (state.status === 'disconnected') {
        console.log('SamCheck: USB ile bağlı Samsung cihaz bulunamadı.');
        process.exit(1);
      }
      if (state.status === 'unauthorized') {
        console.log(
          `SamCheck: Cihaz (${state.adbSerial}) algılandı — lütfen telefon ekranından "İzin Ver"e dokunun.`
        );
        process.exit(1);
      }
      if (state.status !== 'connected' || !state.report) {
        console.log(`SamCheck: Hata (${state.status}): ${state.errorMessage || 'Okunamadı'}`);
        process.exit(1);
      }

      const r = state.report;
      const dh = r.displayHardware;
      console.log('\n=================================================');
      console.log(` SAMCHECK EKSPERTİZ ÖZETİ  |  ${r.verdictTitle.toLocaleUpperCase('tr-TR')} (${r.score}/100)`);
      console.log('=================================================');
      console.log(` Model        : ${r.identity.marketingName} (${r.identity.modelCode})`);
      console.log(` Seri No      : ${r.identity.serialNumber}`);
      console.log(` Üretim       : ${r.identity.manufactureDateLabel}`);
      console.log(` Menşei       : ${r.identity.originBadgeText} (${r.identity.cscCountryLabel})`);
      console.log(
        ` Yazılım      : ${r.software.oneUiVersion} • ${r.software.androidVersion} (Yama: ${r.software.securityPatchDate})`
      );
      console.log(` Knox Sayacı  : ${r.security.knoxRawValue}`);
      console.log(
        ` Bootloader   : ${
          r.security.bootloaderLocked === false
            ? 'AÇIK (Riskli)'
            : r.security.bootloaderLocked === true
            ? 'Kilitli (Güvenli)'
            : 'Doğrulanamadı'
        }`
      );
      console.log(
        ` SELinux      : ${
          r.security.selinuxEnforcing === true
            ? 'Enforcing (Güvenli)'
            : r.security.selinuxEnforcing === false
            ? 'PERMISSIVE (Riskli!)'
            : 'Okunamadı'
        }`
      );
      if (r.security.mdmOwnerDetected || r.security.knoxGuardState) {
        console.log(
          ` Knox Guard   : ${r.security.knoxGuardState || '-'} • Kurumsal MDM: ${
            r.security.mdmOwnerDetected ? 'AKTİF (RİSKLİ!)' : 'Yok'
          }`
        );
      }
      console.log(` Root         : ${r.security.isRooted ? 'TESPİT EDİLDİ' : 'Yok (Temiz)'}`);
      console.log(
        ` Batarya      : %${r.battery.healthPercent ?? '?'} (${r.battery.healthStatusLabel}) • ${
          r.battery.cycleCount ?? '?'
        } Döngü • %${r.battery.currentLevelPercent} • ${
          r.battery.temperatureCelsius !== null ? `${r.battery.temperatureCelsius}°C` : 'Okunamadı'
        }`
      );
      console.log(
        ` Depolama     : ${
          r.storage.readFailed
            ? 'Okunamadı'
            : `${r.storage.marketingCapacityGb} GB (${r.storage.usedGb} GB Dolu / %${r.storage.usedPercent})`
        }`
      );
      console.log(
        ` Ekran/FOD    : ${dh.expectedPanelType} (${dh.reportedMaxHz ?? '?'} Hz) • Touch IC: ${
          dh.touchIcVendor || '-'
        } • FOD UID: ${
          dh.fpUidMatched === true
            ? 'Orijinal Eşleşti'
            : dh.fpUidMatched === false
            ? 'UYUŞMAZLIK!'
            : '-'
        }`
      );
      const c = r.connectivity;
      if (c) {
        console.log(
          ` Şebeke       : SIM ${c.simInserted === true ? 'takılı' : c.simInserted === false ? 'yok' : '?'} • ${
            c.voiceServiceState || '-'
          }${c.networkType ? ` (${c.networkType})` : ''}${c.signalLevel !== null ? ` • Sinyal ${c.signalLevel}/4` : ''}`
        );
        console.log(
          ` Şarj Soketi  : ${
            c.chargingPortOk === true ? `Çalışıyor (+${c.chargingCurrentMa} mA)` : c.chargingPortOk === false ? 'AKIM YOK!' : 'Ölçülemedi'
          } • Bluetooth: ${c.bluetoothState || '-'}`
        );
      }
      if (r.accounts) {
        console.log(
          ` Hesaplar     : Google ${r.accounts.googleAccountCount} • Samsung ${r.accounts.samsungAccountCount} (toplam ${r.accounts.totalAccountCount})`
        );
      }
      console.log(` IMEI 1       : ${r.identity.imei1 || 'Okunamadı'}${r.identity.imei2 ? ` • IMEI 2: ${r.identity.imei2}` : ''}`);
      console.log('-------------------------------------------------');
      for (const f of r.findings) {
        const tag =
          f.severity === 'critical'
            ? '[KRİTİK]'
            : f.severity === 'warning'
            ? '[UYARI] '
            : f.severity === 'info'
            ? '[BİLGİ] '
            : '[TEMİZ] ';
        console.log(` ${tag} ${f.title}`);
      }
      console.log('=================================================\n');
      process.exit(0);
    })
    .catch((err) => {
      console.error('SamCheck CLI hatası:', err.message);
      process.exit(1);
    });
} else {
  ensurePostinstallBinaries();
  const electronPath = require('electron');
  launchElectron(electronPath, linuxNeedsNoSandbox());
}

/**
 * Chromium's sandbox protects the PC from web content (e.g. the e-Devlet window). It is only
 * disabled on Linux when it cannot start: no setuid chrome-sandbox AND user namespaces blocked
 * (Ubuntu 23.10+ AppArmor). SAMCHECK_NO_SANDBOX=1 forces it off.
 */
function linuxNeedsNoSandbox() {
  if (process.platform !== 'linux') return false;
  if (process.env.SAMCHECK_NO_SANDBOX === '1') return true;
  try {
    const st = fs.statSync(path.join(rootDir, 'node_modules', 'electron', 'dist', 'chrome-sandbox'));
    if (st.uid === 0 && (st.mode & 0o4000) !== 0) return false;
  } catch {
    // no chrome-sandbox helper: rely on user namespaces below
  }
  const read = (p) => {
    try {
      return fs.readFileSync(p, 'utf8').trim();
    } catch {
      return null;
    }
  };
  if (read('/proc/sys/kernel/apparmor_restrict_unprivileged_userns') === '1') return true;
  if (read('/proc/sys/kernel/unprivileged_userns_clone') === '0') return true;
  return false;
}

function launchElectron(electronPath, noSandbox) {
  const electronArgs = noSandbox ? ['--no-sandbox', rootDir] : [rootDir];
  const startedAt = Date.now();
  const child = spawn(electronPath, electronArgs, {
    cwd: rootDir,
    stdio: 'inherit',
    windowsHide: false,
  });
  child.on('exit', (code) => {
    // Sandbox start-up failure crashes within seconds: retry once without it instead of failing
    if (process.platform === 'linux' && !noSandbox && code && Date.now() - startedAt < 8000) {
      console.log('[SamCheck] Güvenli mod (sandbox) bu sistemde açılamadı; uyumluluk modunda yeniden başlatılıyor...');
      launchElectron(electronPath, true);
      return;
    }
    process.exit(code ?? 0);
  });
}
