---
id: TASK-013
title: >-
  APK: Tum fiziksel kamera lenslerini (getPhysicalCameraIds) tek tek acma ve AF
  kilidi testi
status: To Do
assignee: []
created_date: '2026-12-16T16:07:43Z'
updated_date: '2026-12-16T16:20:42Z'
labels:
  - faz-3
  - apk
milestone: m-3
dependencies:
  - TASK-012
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
priority: medium
type: feature
ordinal: 130
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Mevcut kamera testi yalnizca mantiksal kameralari acmaktadir; ultra genis, telefoto ve periskop lenslerin tek tek kare verdigi ve odak motorlarinin calistigi dogrulanmalidir. Galaxy S20/S21/S21 FE telefoto sistem kisiti korunmalidir.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 CameraCharacteristics.getPhysicalCameraIds() ve setPhysicalCameraId() ile erisilebilir her fiziksel lensten ayri kare alinir
- [ ] #2 Otomatik odak destekli lenslerde CONTROL_AF_TRIGGER_START gonderilip 2 sn icinde odak tepkisi dogrulanir
- [ ] #3 S20/S21/S21 FE modellerinde telefoto lensin 3. parti erisime kapali olmasi ariza sayilmaz ve stok kamera uyarisi gosterilir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
