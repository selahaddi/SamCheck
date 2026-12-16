---
id: TASK-012
title: >-
  APK: Pil uzerinde OLED vs Incell/LCD akim farki, yesil cizgi desenleri ve
  Choreographer gercek Hz
status: To Do
assignee: []
created_date: '2026-12-16T16:07:42Z'
updated_date: '2026-12-16T16:20:41Z'
labels:
  - faz-3
  - apk
  - ekran
milestone: m-3
dependencies:
  - TASK-009
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
priority: high
type: feature
ordinal: 120
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Samsungda rootsuz panel seri no okunamadigindan AMOLED yerine takilan ucuz Incell/LCD ekranlar kablo sokuluyken %100 parlaklikta tam siyah ve tam beyaz arasindaki pil akim farkiyla, AMOLED yesil cizgi/mura ise dusuk parlaklik koyu gri desenlerle ve gercek yenileme hizi Choreographer ile dogrulanir.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Kablo cekili adimda tam siyah vs tam beyaz ekranda ortalama CURRENT_NOW mutlak farki olculur; PLS LCD modeller atlanir ve olculemeyen cihazda Olculemedi doner
- [ ] #2 Renk testine %15-25 parlaklikta %5 ve %10 koyu gri (yesil ton/mura) ile %100 parlaklikta %50 gri desenleri eklenir
- [ ] #3 Choreographer.postFrameCallback aktif animasyonda gercek yenileme hizini (60/90/120 Hz) olcer ve 60 Hz guc tasarrufu ayarinda yanlis alarm vermez
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
