---
id: TASK-006
title: USB-C SuperSpeed (2.0 vs 3.x) alt bord kontrolu ve anlik nem/sivi taramasi
status: To Do
assignee: []
created_date: '2026-12-16T16:07:14Z'
updated_date: '2026-12-16T16:20:40Z'
labels:
  - faz-1
  - adb
  - risk-engine
milestone: m-1
dependencies:
  - TASK-001
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
priority: medium
type: feature
ordinal: 60
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
USB 3.2 destekli Galaxy S/Note/Z Fold modellerinde ucuz yan sanayi sarj soketi (alt bord) veya hasarli pinler baglantiyi USB 2.0 hizina dusurur. Ayrica dumpsys usb contaminant ve logcat nem olaylari anlik sivi uyarisini yakalar. Her iki kontrolde de kablo/port kaynakli yanlis alarmlar ve gecmis sivi sayaci kisiti korunmalidir.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 samsungDatabase model tablosuna supportsUsb3 alani eklenir
- [ ] #2 /sys/class/udc/*/current_speed ve host isletim sistemi USB hizi cift kanalli okunur
- [ ] #3 USB 3 destekli modelde 2.0 hizi gorulurse kablo/port kontrolu hatirlatan yanlis-alarmsiz uyari gosterilir
- [ ] #4 dumpsys usb CONTAMINANT_STATUS_DETECTED ve logcat WaterProtection/isWaterDetected taranir; SIM tepsisi LDI gorsel uyarisi raporda yer alir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
