---
id: TASK-008
title: Cekirdek seviyesi fiziksel tus ve donanim anahtari motoru (getevent -lp / -lt)
status: To Do
assignee: []
created_date: '2026-12-16T16:07:38Z'
updated_date: '2026-12-16T16:20:41Z'
labels:
  - faz-2
  - adb
  - ui
milestone: m-2
dependencies:
  - TASK-005
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
priority: high
type: feature
ordinal: 80
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Yardimci APK icindeki onKeyDown yontemi MTP veya sistem penceresi uste ciktiginda fiziksel tuslari kacirmaktadir. AOSP shell.te Android 10-16 boyunca /dev/input/* okuma (getevent) iznini korudugundan pencere odagindan bagimsiz olarak Ses+/-, Guc, Bixby ve varsa S Pen/Hall/jak anahtarlarini dinlemek sorunu kokten cozer.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 getevent -lp ile cihazdaki eventN dugumleri, tuslar ve anlik anahtar durumlari dinamik kesfedilir
- [ ] #2 getevent -lt akisi KEY_VOLUMEUP, KEY_VOLUMEDOWN ve KEY_POWER DOWN+UP ciftini yakalar; UP gelmezse takili tus uyarisi verir
- [ ] #3 Modelde varsa SW_PEN_INSERTED, SW_LID/SW_MACHINE_COVER ve SW_HEADPHONE_INSERT gecisleri dogrulanir
- [ ] #4 Test bitiminde veya USB kopmasinda arka plan getevent alt sureci sizinti birakmadan kapatilir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
