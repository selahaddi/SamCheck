---
id: TASK-017
title: >-
  CTIA V5.1 kozmetik derecelendirme sihirbazi (A+/A/B/C/D ve SIM tepsisi LDI
  kaydi)
status: To Do
assignee: []
created_date: '2026-12-16T16:07:46Z'
updated_date: '2026-12-16T16:20:42Z'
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
- [ ] #1 Ekran/kamera cami, kasa/arka kapak ve SIM tepsisi LDI durumu icin adim adim sade Turkce secim karti eklenir
- [ ] #2 CTIA V5.1 kurallarina gore otomatik A+/A/B/C/D kozmetik sinif hesaplanir; tetiklenmis LDI veya FRP/MDM kilidi sinifi dusurur
- [ ] #3 Kozmetik sinif ve LDI sonucu resmi PDF raporuna ve gecmis arsivine kaydedilir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
