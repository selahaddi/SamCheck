---
id: TASK-010
title: >-
  Kandirilamayan replika avcisi, Widevine L1/L3, Osmocom TACDB IMEI eslesmesi ve
  EFS butunlugu
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:40Z'
updated_date: '2026-12-16T16:45:56Z'
labels:
  - faz-2
  - adb
  - apk
  - guvenlik
  - risk-engine
milestone: m-2
dependencies:
  - TASK-008
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
priority: high
type: feature
ordinal: 100
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Replika telefonlar getprop degerlerini taklit etse de SurfaceFlinger/APK GL_RENDERER, gercek ekran cozunurlugu, getevent ABS_MT_SLOT parmak kapasitesi, sensor saticilari, Google Kok CA Key Attestation ve Widevine L1/L3 birlikte kandirilamaz. Klon IMEIler ise CC-BY-SA 3.0 lisansli Osmocom TACDB ile model uyumu uzerinden yakalanir.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 SurfaceFlinger GLES ve APK GL_RENDERER, fiziksel cozunurluk, ABS_MT_SLOT ve sensor profili modelle kiyaslaniyor
- [x] #2 APK MediaDrm ile Widevine L1/L3 okunur; Knox 0x0+kilitli cihazda L3 gorulurse Play Sistem Guncellemesi uyarisi gosterilir
- [x] #3 Osmocom TACDB (CC-BY-SA 3.0 lisans atfiyla) ve 2025-2026 TAC tablosu ile IMEI ilk 8 hane model uyumu kontrol edilir
- [x] #4 Unknown baseband, 004999/null IMEI veya Wi-Fi/BT baslatma hatasi EFS hasari olarak raporlanir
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
1. adbService.ts icinde SurfaceFlinger GLES, getevent -lp ABS_MT_SLOT ve EFS/baseband/IMEI(004999) verilerini oku. 2. resources/tacdb-samsung.json (CC-BY-SA 3.0 atifli Osmocom + 2025-2026 Samsung TAC) ve src/shared/tacDatabase.ts olustur. 3. MainActivity.java icine MediaDrm Widevine L1/L3 okumasi ekle. 4. riskEngine.ts, VerificationReportView ve ReportSheet uzerinde replika/Widevine/TAC/EFS bulgularini goster.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
SurfaceFlinger GLES + APK GL_RENDERER, ABS_MT_SLOT parmak kapasitesi, MediaDrm Widevine L1/L3 (Knox 0x0 yanlis alarm korumali), CC-BY-SA 3.0 Osmocom TACDB tabanli tacdb-samsung.json / tacDatabase.ts ve EFS/unknown baseband/004999 kontrolleri tamamlandi. 52/52 test ve build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Kandirilamayan replika avcisi (GPU, ABS_MT_SLOT, Widevine L1/L3), CC-BY-SA 3.0 atifli IMEI TAC-model eslesmesi ve EFS butunluk denetimi tamamlandi.
<!-- SECTION:FINAL_SUMMARY:END -->
