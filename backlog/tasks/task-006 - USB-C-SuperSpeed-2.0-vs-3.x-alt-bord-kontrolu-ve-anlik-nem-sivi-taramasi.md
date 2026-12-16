---
id: TASK-006
title: USB-C SuperSpeed (2.0 vs 3.x) alt bord kontrolu ve anlik nem/sivi taramasi
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:14Z'
updated_date: '2026-12-16T16:30:26Z'
labels:
  - faz-1
  - adb
  - risk-engine
milestone: m-1
dependencies:
  - TASK-001
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
modified_files:
  - electron/usbSpeedService.ts
  - electron/adbService.ts
  - src/shared/samsungDatabase.ts
  - src/shared/riskEngine.ts
  - src/components/VerificationReportView.tsx
  - src/components/ReportSheet.tsx
  - src/__tests__/samcheck.test.ts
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
- [x] #1 samsungDatabase model tablosuna supportsUsb3 alani eklenir
- [x] #2 /sys/class/udc/*/current_speed ve host isletim sistemi USB hizi cift kanalli okunur
- [x] #3 USB 3 destekli modelde 2.0 hizi gorulurse kablo/port kontrolu hatirlatan yanlis-alarmsiz uyari gosterilir
- [x] #4 dumpsys usb CONTAMINANT_STATUS_DETECTED ve logcat WaterProtection/isWaterDetected taranir; SIM tepsisi LDI gorsel uyarisi raporda yer alir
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
1. src/shared/samsungDatabase.ts icine supportsUsb3 ekle. 2. electron/usbSpeedService.ts icinde UDC current_speed, Linux host USB hizi ve dumpsys usb/logcat nem ayristiricilarini yaz. 3. adbService.ts buildConnectivity ve riskEngine.ts icine aktif nem uyarisi + USB 3 modelde 2.0 gorulurse kablo/port hatirlatan yanlis-alarmsiz kontrol notu ekle; rapora SIM tepsisi LDI hatirlatmasi koy.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
supportsUsb3 model tablosu, usbSpeedService.ts (UDC current_speed + Linux host USB + dumpsys usb contaminant + logcat WaterProtection) ve kablo/port kaynakli yanlis alarm vermeyen 2.0 bilgi uyarisi + SIM tepsisi LDI hatirlatmasi eklendi. 48/48 test ve build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
USB-C SuperSpeed 2.0/3.x alt bord kontrolu ve aktif nem/sivi taramasi yanlis-alarmsiz olarak eklendi. Dogrulama: npm test (48/48) ve npm run build basarili.
<!-- SECTION:FINAL_SUMMARY:END -->
