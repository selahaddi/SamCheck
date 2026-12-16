---
id: TASK-015
title: >-
  APK: GPS uydu/C-N0, NFC kart algilama, pusula, katlanabilir mentese/cift
  ekran, Qi, UFS 4KB ve SIM kilit
status: To Do
assignee: []
created_date: '2026-12-16T16:07:44Z'
updated_date: '2026-12-16T16:20:42Z'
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
- [ ] #1 ADB pm grant ACCESS_FINE_LOCATION + READ_PHONE_STATE ile GnssStatus C/N0 olculur ve kapali bina icinde sinyal yoklugu ariza sayilmaz
- [ ] #2 NfcAdapter.enableReaderMode ile temassiz kart/etiket UID algilamasi ve TYPE_MAGNETIC_FIELD (20-75 uT) pusula testi calisir
- [ ] #3 Z Fold/Flip cihazlarda kaba 0/90/180 mentese acisi + FoldingFeature + kapak/ic ekran ve 2. on kamera testi aktiflesir
- [ ] #4 Kablosuz sarj/PowerShare gecisi, 4 KB fsync UFS rastgele hizi ve takili SIM SIM_STATE_NETWORK_LOCKED kontrolu eklenir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
