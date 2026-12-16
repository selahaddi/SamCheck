---
id: TASK-010
title: >-
  Kandirilamayan replika avcisi, Widevine L1/L3, Osmocom TACDB IMEI eslesmesi ve
  EFS butunlugu
status: To Do
assignee: []
created_date: '2026-12-16T16:07:40Z'
updated_date: '2026-12-16T16:20:41Z'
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
- [ ] #1 SurfaceFlinger GLES ve APK GL_RENDERER, fiziksel cozunurluk, ABS_MT_SLOT ve sensor profili modelle kiyaslaniyor
- [ ] #2 APK MediaDrm ile Widevine L1/L3 okunur; Knox 0x0+kilitli cihazda L3 gorulurse Play Sistem Guncellemesi uyarisi gosterilir
- [ ] #3 Osmocom TACDB (CC-BY-SA 3.0 lisans atfiyla) ve 2025-2026 TAC tablosu ile IMEI ilk 8 hane model uyumu kontrol edilir
- [ ] #4 Unknown baseband, 004999/null IMEI veya Wi-Fi/BT baslatma hatasi EFS hasari olarak raporlanir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
