---
id: TASK-009
title: >-
  15 saniyelik temassiz hayalet dokunma (ghost touch) ve kablo paraziti
  dogrulama akisi
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:39Z'
updated_date: '2026-12-16T16:45:56Z'
labels:
  - faz-2
  - adb
  - apk
  - ekran
milestone: m-2
dependencies:
  - TASK-008
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
priority: high
type: feature
ordinal: 90
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Hayalet dokunma yan sanayi veya catlak ekranin en tipik belirtisidir ancak topraklamasi zayif USB kablolari kapasitif parazit uretebildiginden USB takiliyken gorulen tekil olaylar dogrudan kesin ariza sayilmamalidir.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 getevent -lp ile ABS_MT_TRACKING_ID barindiran dokunmatik eventN dugumu dinamik bulunur
- [x] #2 15 saniye temassiz dinlemede 0 olay Saglam sayilir
- [x] #3 >= 1 olay algilanirsa kablo parazitini elemek icin pil adiminda (kablo sokuluyken) APK icinde 10 sn dogrulama calistirilir
- [x] #4 Kablosuz dogrulamada da kendiliginden dokunma gelirse kritik hayalet dokunma kusuru raporlanir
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
1. electron/inputEventService.ts icinde 15 saniyelik dokunmatik dugumu (ABS_MT_TRACKING_ID) temassiz getevent -lt tarayicisi ekle. 2. USB takiliyken >=1 olay algilanirsa kablo paraziti uyarisi ile kablosuz dogrulama akisina yonlendir. 3. MainActivity.java icine pilde/kablosuz 10 sn hayalet dokunma dogrulamasi ekle; riskEngine.ts icinde dogrulanmis hayalet dokunmayi kritik kusur olarak raporla.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
15 sn temassiz ABS_MT_TRACKING_ID getevent taramasi, kablo paraziti uyarisi, Companion APK v3.3.2 (versionCode=13) icinde pilde 10 sn kablosuz dogrulama ekrani (GhostTouchVerifyView) ve riskEngine.ts/UI/PDF kurallari tamamlandi. APK v2+v3 apksigner ile dogrulandi, 52/52 test ve build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
15 saniyelik cekirdek temassiz hayalet dokunma taramasi ve USB kablo parazitini elemek icin Companion APK v3.3.2 icinde 10 saniyelik pilde kablosuz dogrulama akisi eklendi.
<!-- SECTION:FINAL_SUMMARY:END -->
