---
id: TASK-003
title: >-
  Derin pil gecmisi (FirstUseDate, LLB, MaxTemp) ve nesil bazli dongu omru
  puanlamasi
status: To Do
assignee: []
created_date: '2026-12-16T16:07:12Z'
updated_date: '2026-12-16T16:20:40Z'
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
- [ ] #1 dumpsys battery icinden FirstUseDate, LLB MAN/CAL/CURRENT/DIFF, mSavedBatteryMaxTemp ve sysfs batt_type ayristirilir
- [ ] #2 mSavedBatteryMaxTemp >= 600 (60 C) degerinde gecmis asiri sicaklik uyarisi uretilir
- [ ] #3 samsungDatabase model tablosuna nesil bazli ratedCycles (500-800 vs 2000) eklenir ve riskEngine/BatteryDetailsView bunu kullanir
- [ ] #4 Sifir/yeni cihazda fabrika test kaynakli <= 15 dongu ve %99 saglik normal kabul edilir
- [ ] #5 Demo cihazlar, PDF raporu ve Vitest testleri guncellenir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
