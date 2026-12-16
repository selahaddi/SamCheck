---
id: TASK-013
title: >-
  APK: Tum fiziksel kamera lenslerini (getPhysicalCameraIds) tek tek acma ve AF
  kilidi testi
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:43Z'
updated_date: '2026-12-16T16:56:33Z'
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
- [x] #1 CameraCharacteristics.getPhysicalCameraIds() ve setPhysicalCameraId() ile erisilebilir her fiziksel lensten ayri kare alinir
- [x] #2 Otomatik odak destekli lenslerde CONTROL_AF_TRIGGER_START gonderilip 2 sn icinde odak tepkisi dogrulanir
- [x] #3 S20/S21/S21 FE modellerinde telefoto lensin 3. parti erisime kapali olmasi ariza sayilmaz ve stok kamera uyarisi gosterilir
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
1. MainActivity.java kamera testinde API 28+ getPhysicalCameraIds + OutputConfiguration.setPhysicalCameraId + ImageReader ile her erisilebilir fiziksel lensten gercek kare al ve AF desteklilerde CONTROL_AF_TRIGGER_START tepkisini dogrula. 2. Telemetriye fiziksel lens sayisi/basari/AF/ozet alanlarini ekle. 3. riskEngine.ts icinde S20/S21/S21 FE telefoto kisiti korumasini uygula.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
MainActivity.java kamera testinde API 28+ getPhysicalCameraIds + OutputConfiguration.setPhysicalCameraId + ImageReader ile her fiziksel lensten gercek kare alimi ve CONTROL_AF_TRIGGER_START ile odak kilidi tepkisi eklendi. riskEngine.ts icinde S20/S21/S21 FE telefoto kisiti yanlis alarm korumasi eklendi. 56/56 test ve build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Camera2 getPhysicalCameraIds ile tum erisilebilir fiziksel lenslerden kare alimi, otomatik odaklama (AF) testi ve S20/S21 serisi telefoto kisiti korumasi tamamlandi.
<!-- SECTION:FINAL_SUMMARY:END -->
