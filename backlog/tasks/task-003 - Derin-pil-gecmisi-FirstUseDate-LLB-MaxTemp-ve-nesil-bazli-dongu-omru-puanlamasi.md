---
id: TASK-003
title: >-
  Derin pil gecmisi (FirstUseDate, LLB, MaxTemp) ve nesil bazli dongu omru
  puanlamasi
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:12Z'
updated_date: '2026-12-16T16:30:25Z'
labels:
  - faz-1
  - adb
  - pil
  - risk-engine
milestone: m-1
dependencies:
  - TASK-001
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
modified_files:
  - electron/adbService.ts
  - src/shared/types.ts
  - src/shared/samsungDatabase.ts
  - src/shared/riskEngine.ts
  - src/components/BatteryDetailsView.tsx
  - src/components/ReportSheet.tsx
  - src/shared/demoDevices.ts
  - src/__tests__/samcheck.test.ts
priority: high
type: feature
ordinal: 30
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
S23 oncesi cihazlar ~500 donguye, S25/Z Fold7/A56 nesli ise ~2000 donguye gore tasarlanmistir; tek sabit esik yeni cihazlari yanlis yipranmis veya eski cihazlari fazla iyi gosterir. Ek olarak dumpsys battery icindeki FirstUseDate, LLB CAL/MAN/CURRENT/DIFF, mSavedBatteryMaxTemp ve batt_type alanlari asiri isinma ve pil yasini gosterir.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 dumpsys battery icinden FirstUseDate, LLB MAN/CAL/CURRENT/DIFF, mSavedBatteryMaxTemp ve sysfs batt_type ayristirilir
- [x] #2 mSavedBatteryMaxTemp >= 600 (60 C) degerinde gecmis asiri sicaklik uyarisi uretilir
- [x] #3 samsungDatabase model tablosuna nesil bazli ratedCycles (500-800 vs 2000) eklenir ve riskEngine/BatteryDetailsView bunu kullanir
- [x] #4 Sifir/yeni cihazda fabrika test kaynakli <= 15 dongu ve %99 saglik normal kabul edilir
- [x] #5 Demo cihazlar, PDF raporu ve Vitest testleri guncellenir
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
1. src/shared/types.ts DeviceBattery icine FirstUseDate, LLB MAN/CAL/CURRENT/DIFF, maxTempHistoryCelsius, batteryTypeCode ve ratedCycles ekle. 2. electron/adbService.ts parseBatteryDumpsys ve sysfs batt_type ayristirmasini genislet. 3. src/shared/samsungDatabase.ts icine nesil bazli ratedCycles (500/1000/2000) ekle. 4. riskEngine.ts, BatteryDetailsView.tsx, ReportSheet.tsx ve demoDevices.ts guncelle; MaxTemp>=60C uyarisi ve <=15 dongu sifir cihaz toleransi ekle.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
FirstUseDate, LLB MAN/CAL/CURRENT/DIFF, mSavedBatteryMaxTemp, sysfs batt_type ve model bazli ratedCycles (500/1000/2000) eklendi. APK degismedi. 48/48 test ve npm run build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Derin pil gecmisi alanlari, >=60C asiri sicaklik gecmis uyarisi, nesil bazli pil dongu omru (S23 500 vs S25/Fold7 2000) ve sifir cihaz <=15 dongu toleransi eklendi. Dogrulama: npm test (48/48) ve npm run build basarili.
<!-- SECTION:FINAL_SUMMARY:END -->
