---
id: TASK-016
title: >-
  2026 BTK IMEI kayit, 54.258 TL harc, 3 takvim yili hat kilidi ve Samsung TR
  garanti capraz motoru
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:45Z'
updated_date: '2026-12-16T17:04:58Z'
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
- [x] #1 turkeyRegulations.ts icinde 2026 BTK harci (54.258 TL), 120 gun ve 365 gun sabitleri guncellenebilir sekilde tanimlanir
- [x] #2 Pasaport kayitli cihazlarda 3 takvim yili tek kimlik hat kilidi kritik uyari olarak puan ve rapora yansir
- [x] #3 Aktif CSC TUR iken BTK sonucu pasaport veya kayitsiz cikarsa paralel ithalat / CSC degisimi uyarisi uretilir
- [x] #4 Arac Kutusunda Samsung Turkiye garanti sorgulama web sayfasi kisayolu yer alir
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
1. src/shared/turkeyRegulations.ts olustur (2026 BTK harci 54.258 TL, 120 gun, 365 gun, 3 takvim yili hat kilidi, Samsung TR garanti URL ve capraz denetim). 2. riskEngine.ts icinde pasaport 3 takvim yili tek kimlik hat kilidi kritik uyarisi ve TUR CSC + pasaport/kayitsiz uyusmazligi ekle. 3. main.ts/preload.ts/bridge.ts ve ToolboxView.tsx icine Samsung Turkiye garanti sorgulama kisayolu ekle.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
src/shared/turkeyRegulations.ts olusturuldu (54.258 TL harc, 120 gun, 365 gun, 3 takvim yili hat kilidi, Samsung TR garanti URL). riskEngine.ts icinde pasaport 3 yil kritik uyarisi ve TUR CSC uyusmazligi eklendi; ToolboxView icinde Samsung Turkiye Garanti Sorgula kisayolu eklendi. 60/60 Vitest ve npm run build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
2026 Turkiye BTK IMEI kurallari (54.258 TL harc, 120/365 gun, 3 takvim yili tek kimlik hat kilidi), TUR CSC capraz uyarisi ve Samsung Turkiye garanti sorgulama kisayolu tamamlandi.
<!-- SECTION:FINAL_SUMMARY:END -->
