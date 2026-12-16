---
id: TASK-012
title: >-
  APK: Pil uzerinde OLED vs Incell/LCD akim farki, yesil cizgi desenleri ve
  Choreographer gercek Hz
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:42Z'
updated_date: '2026-12-16T16:56:33Z'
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
- [x] #1 Kablo cekili adimda tam siyah vs tam beyaz ekranda ortalama CURRENT_NOW mutlak farki olculur; PLS LCD modeller atlanir ve olculemeyen cihazda Olculemedi doner
- [x] #2 Renk testine %15-25 parlaklikta %5 ve %10 koyu gri (yesil ton/mura) ile %100 parlaklikta %50 gri desenleri eklenir
- [x] #3 Choreographer.postFrameCallback aktif animasyonda gercek yenileme hizini (60/90/120 Hz) olcer ve 60 Hz guc tasarrufu ayarinda yanlis alarm vermez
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
1. MainActivity.java AmoledTestView icine %5/%10 dusuk parlaklik koyu gri ve %50 orta gri desenleri ekle. 2. Pilde (kablo cekili) saf siyah vs saf beyaz akim farki olcumu (oledBlackCurrentMa/oledWhiteCurrentMa/oledDeltaCurrentMa) ve Choreographer aktif Hz + sistem refresh rate ayari okumasini ekle. 3. riskEngine.ts icinde PLS LCD ve 60 Hz guc tasarrufu yanlis alarm korumasi ile OLED/LCD fark bulgusunu isle.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
MainActivity.java icine pilde siyah-beyaz OLED akim farki (runOledCurrentProbeOnBattery), %5/%10 dusuk parlaklik koyu gri + %50 orta gri desenleri ve aktif Choreographer Hz + peak_refresh_rate okumasi eklendi. src/shared/audioMetrics.ts ve riskEngine.ts icinde PLS LCD ve 60 Hz guc tasarrufu korumasi eklendi. APK v3.4.0 apksigner ile dogrulandi, 56/56 test ve build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Pilde OLED vs Incell/LCD akim farki olcumu, 8 adimli dusuk parlaklik koyu gri/mura desenleri ve 60 Hz guc tasarrufu korumali gercek Choreographer Hz olcumu eklendi.
<!-- SECTION:FINAL_SUMMARY:END -->
