---
id: TASK-017
title: >-
  CTIA V5.1 kozmetik derecelendirme sihirbazi (A+/A/B/C/D ve SIM tepsisi LDI
  kaydi)
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:46Z'
updated_date: '2026-12-16T17:04:59Z'
labels:
  - faz-4
  - ui
  - pdf-rapor
milestone: m-4
dependencies:
  - TASK-006
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
priority: medium
type: feature
ordinal: 170
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Donanim testleri cihazin fiziksel cizik, catlak ve SIM tepsisindeki fiziksel sivi temas etiketini (LDI) belgelemez. CTIA Wireless Device Grading Scales V5.1 uyumlu sade Turkce kozmetik sihirbazi cihaza A+/A/B/C/D sinifi vererek alici-satici anlasmazliklarini onler.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Ekran/kamera cami, kasa/arka kapak ve SIM tepsisi LDI durumu icin adim adim sade Turkce secim karti eklenir
- [x] #2 CTIA V5.1 kurallarina gore otomatik A+/A/B/C/D kozmetik sinif hesaplanir; tetiklenmis LDI veya FRP/MDM kilidi sinifi dusurur
- [x] #3 Kozmetik sinif ve LDI sonucu resmi PDF raporuna ve gecmis arsivine kaydedilir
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
1. src/shared/cosmeticGrading.ts olustur (CTIA V5.1 A+/A/B/C/D hesaplayici, SIM tepsisi LDI ve FRP/MDM sinif dusurme). 2. PhysicalChecklist.tsx icine adim adim sade Turkce kozmetik + LDI sihirbaz karti ekle. 3. App.tsx, gecmis arsivi, VerificationReportView.tsx ve ReportSheet.tsx icine kozmetik sinif ve LDI sonucunu bagla.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
src/shared/cosmeticGrading.ts (CTIA V5.1 A+/A/B/C/D + tetiklenmis SIM tepsisi LDI ve FRP/MDM sinif dusurme), PhysicalChecklist.tsx kozmetik sihirbazi, App.tsx gecmis kaydi ve ReportSheet PDF entegrasyonu tamamlandi. 60/60 test ve build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
CTIA V5.1 uyumlu A+/A/B/C/D kozmetik derecelendirme sihirbazi ve SIM tepsisi LDI kaydi eklendi, gecmis arsivine ve PDF raporuna baglandi.
<!-- SECTION:FINAL_SUMMARY:END -->
