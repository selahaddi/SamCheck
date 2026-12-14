#!/usr/bin/env node
'use strict';

const { spawn, execSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const rootDir = path.resolve(__dirname, '..');
const distIndex = path.join(rootDir, 'dist', 'index.html');
const mainJs = path.join(rootDir, 'dist-electron', 'electron', 'main.js');
const adbServiceJs = path.join(rootDir, 'dist-electron', 'electron', 'adbService.js');

function ensureElectronBinary() {
  const electronPathTxt = path.join(rootDir, 'node_modules', 'electron', 'path.txt');
  const electronInstallJs = path.join(rootDir, 'node_modules', 'electron', 'install.js');
  if (!fs.existsSync(electronPathTxt) && fs.existsSync(electronInstallJs)) {
    console.log('[SamCheck] Electron masaüstü motoru indiriliyor (ilk sefer)...');
    execSync(`"${process.execPath}" "${electronInstallJs}"`, { cwd: rootDir, stdio: 'inherit' });
  }
}

function ensureBuilt() {
  if (!fs.existsSync(distIndex) || !fs.existsSync(mainJs)) {
    console.log('[SamCheck] İlk çalıştırma derlemesi yapılıyor...');
    const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    execSync(`${npmCmd} run build`, { cwd: rootDir, stdio: 'inherit' });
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
      console.log(` SAMCHECK EKSPERTİZ ÖZETİ  |  ${r.verdictTitle.toUpperCase()} (${r.score}/100)`);
      console.log('=================================================');
      console.log(` Model        : ${r.identity.marketingName} (${r.identity.modelCode})`);
      console.log(` Seri No      : ${r.identity.serialNumber}`);
      console.log(` Üretim       : ${r.identity.manufactureDateLabel}`);
      console.log(` Menşei       : ${r.identity.originBadgeText} (${r.identity.cscCountryLabel})`);
      console.log(` Yazılım      : ${r.software.oneUiVersion} • ${r.software.androidVersion} (Yama: ${r.software.securityPatchDate})`);
      console.log(` Knox Sayacı  : ${r.security.knoxRawValue}`);
      console.log(` Bootloader   : ${r.security.bootloaderLocked === false ? 'AÇIK (Riskli)' : 'Kilitli (Güvenli)'}`);
      console.log(` Root         : ${r.security.isRooted ? 'TESPİT EDİLDİ' : 'Yok (Temiz)'}`);
      console.log(
        ` Batarya      : %${r.battery.healthPercent ?? '?'} (${r.battery.healthStatusLabel}) • ${
          r.battery.cycleCount ?? '?'
        } Döngü • %${r.battery.currentLevelPercent} • ${r.battery.temperatureCelsius}°C`
      );
      console.log(
        ` Depolama     : ${r.storage.marketingCapacityGb} GB (${r.storage.usedGb} GB Dolu / %${r.storage.usedPercent})`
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
  ensureElectronBinary();
  const electronPath = require('electron');
  const electronArgs = process.platform === 'linux' ? ['--no-sandbox', rootDir] : [rootDir];
  const child = spawn(electronPath, electronArgs, {
    cwd: rootDir,
    stdio: 'inherit',
  });
  child.on('exit', (code) => {
    process.exit(code ?? 0);
  });
}
