---
id: TASK-015
title: >-
  APK: GPS uydu/C-N0, NFC kart algilama, pusula, katlanabilir mentese/cift
  ekran, Qi, UFS 4KB ve SIM kilit
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:44Z'
updated_date: '2026-12-16T16:56:33Z'
labels:
  - faz-3
  - apk
  - adb
milestone: m-3
dependencies:
  - TASK-012
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
priority: medium
type: feature
ordinal: 150
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Arka kapak degisimi veya darbe sonrasi kopan NFC bobini, arizali GPS anteni, donmus pusula, Z Fold/Flip mentese ve cift ekran gecis kusurlari, kablosuz sarj bobini, yipranmis UFS 4 KB rastgele hizi ve takili SIMde operator kilidi bu gorevde kapsanir.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 ADB pm grant ACCESS_FINE_LOCATION + READ_PHONE_STATE ile GnssStatus C/N0 olculur ve kapali bina icinde sinyal yoklugu ariza sayilmaz
- [x] #2 NfcAdapter.enableReaderMode ile temassiz kart/etiket UID algilamasi ve TYPE_MAGNETIC_FIELD (20-75 uT) pusula testi calisir
- [x] #3 Z Fold/Flip cihazlarda kaba 0/90/180 mentese acisi + FoldingFeature + kapak/ic ekran ve 2. on kamera testi aktiflesir
- [x] #4 Kablosuz sarj/PowerShare gecisi, 4 KB fsync UFS rastgele hizi ve takili SIM SIM_STATE_NETWORK_LOCKED kontrolu eklenir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 npm test birim testleri gecer
- [x] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [x] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [x] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. AndroidManifest.xml'e ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION, READ_PHONE_STATE ekle; adbService.ts icinde otomatik pm grant ve gsm.sim.state NETWORK_LOCKED kontrolu ekle. 2. MainActivity.java icine GnssStatus C/N0 (bina ici yanlis alarm korumali), NfcAdapter.enableReaderMode UID okuma, TYPE_MAGNETIC_FIELD pusula, TYPE_HINGE_ANGLE/DisplayManager katlanabilir kontrolu, BATTERY_PLUGGED_WIRELESS Qi tespiti, 4 KB fsync UFS IOPS ve SIM_STATE_NETWORK_LOCKED ekle. 3. riskEngine.ts, UI ve PDF raporuna sade Turkce isle.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
AndroidManifest.xml (ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION, READ_PHONE_STATE) ve adbService.ts otomatik pm grant + gsm.sim.state NETWORK_LOCKED guncellendi. MainActivity.java icinde GnssStatus C/N0 (kapali mekan korumali), NfcAdapter.enableReaderMode UID, TYPE_MAGNETIC_FIELD pusula, TYPE_HINGE_ANGLE/DisplayManager katlanabilir kontrolu, BATTERY_PLUGGED_WIRELESS Qi, 4 KB fsync UFS IOPS ve SIM_STATE_NETWORK_LOCKED eklendi. 56/56 test ve build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
GPS/GNSS C/N0, NFC aktif kart okuma, pusula, katlanabilir mentese/cift ekran, Qi kablosuz sarj, UFS 4 KB rastgele fsync IOPS ve SIM operator kilidi denetimleri eklendi.
<!-- SECTION:FINAL_SUMMARY:END -->
