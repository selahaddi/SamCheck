---
id: TASK-016
title: >-
  2026 BTK IMEI kayit, 54.258 TL harc, 3 takvim yili hat kilidi ve Samsung TR
  garanti capraz motoru
status: To Do
assignee: []
created_date: '2026-12-16T16:07:45Z'
updated_date: '2026-12-16T16:20:42Z'
labels:
  - faz-4
  - turkiye-mevzuat
  - risk-engine
  - ui
milestone: m-4
dependencies:
  - TASK-007
  - TASK-010
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
priority: high
type: feature
ordinal: 160
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
2026 Turkiye mevzuatinda 54.258 TL IMEI harci, 120 gun kayitsiz kullanim, 365 gun basvuru suresi ve pasaport kayitli cihazlarda 3 takvim yili boyunca yalnizca kayit sahibinin T.C. kimligine ait hatlarla calisma kisiti alici icin kritik risktir. Ayrica TUR CSC + pasaport/kayitsiz BTK uyusmazligi sonradan CSC degisikligini yakalar.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 turkeyRegulations.ts icinde 2026 BTK harci (54.258 TL), 120 gun ve 365 gun sabitleri guncellenebilir sekilde tanimlanir
- [ ] #2 Pasaport kayitli cihazlarda 3 takvim yili tek kimlik hat kilidi kritik uyari olarak puan ve rapora yansir
- [ ] #3 Aktif CSC TUR iken BTK sonucu pasaport veya kayitsiz cikarsa paralel ithalat / CSC degisimi uyarisi uretilir
- [ ] #4 Arac Kutusunda Samsung Turkiye garanti sorgulama web sayfasi kisayolu yer alir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
