---
id: TASK-009
title: >-
  15 saniyelik temassiz hayalet dokunma (ghost touch) ve kablo paraziti
  dogrulama akisi
status: To Do
assignee: []
created_date: '2026-12-16T16:07:39Z'
updated_date: '2026-12-16T16:20:41Z'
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
- [ ] #1 getevent -lp ile ABS_MT_TRACKING_ID barindiran dokunmatik eventN dugumu dinamik bulunur
- [ ] #2 15 saniye temassiz dinlemede 0 olay Saglam sayilir
- [ ] #3 >= 1 olay algilanirsa kablo parazitini elemek icin pil adiminda (kablo sokuluyken) APK icinde 10 sn dogrulama calistirilir
- [ ] #4 Kablosuz dogrulamada da kendiliginden dokunma gelirse kritik hayalet dokunma kusuru raporlanir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
