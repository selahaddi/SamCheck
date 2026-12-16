---
id: TASK-008
title: Cekirdek seviyesi fiziksel tus ve donanim anahtari motoru (getevent -lp / -lt)
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:38Z'
updated_date: '2026-12-16T16:45:55Z'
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
- [x] #1 getevent -lp ile cihazdaki eventN dugumleri, tuslar ve anlik anahtar durumlari dinamik kesfedilir
- [x] #2 getevent -lt akisi KEY_VOLUMEUP, KEY_VOLUMEDOWN ve KEY_POWER DOWN+UP ciftini yakalar; UP gelmezse takili tus uyarisi verir
- [x] #3 Modelde varsa SW_PEN_INSERTED, SW_LID/SW_MACHINE_COVER ve SW_HEADPHONE_INSERT gecisleri dogrulanir
- [x] #4 Test bitiminde veya USB kopmasinda arka plan getevent alt sureci sizinti birakmadan kapatilir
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
1. electron/inputEventService.ts olustur: parseGeteventDevices (getevent -lp), parseGeteventLine, KernelInputTracker (DOWN+UP, takili tus tespiti, SW_PEN/SW_LID/SW_HEADPHONE) ve yasam dongusu guvenli adb shell getevent -lt yoneticisi. 2. electron/main.ts, preload.ts ve bridge.ts uzerinden IPC bagla; kopmada/cikista alt sureci kapat. 3. PhysicalChecklist.tsx icine cekirdek tus/anahtar testi kontrolunu ekle.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
electron/inputEventService.ts, electron/adbService.ts, electron/main.ts, electron/preload.ts, src/lib/bridge.ts ve PhysicalChecklist.tsx uzerinde root-suz getevent -lp/-lt motoru, DOWN+UP/takili tus, S Pen/Hall/jak anahtari ve kopma/cikis temizligi tamamlandi. 52/52 Vitest testi ve npm run build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Cekirdek seviyesi fiziksel tus ve donanim anahtari dinleyicisi (getevent -lp/-lt) pencere odagindan bagimsiz olarak eklendi; Ses+/-, Guc (takili tus korumali) ve S Pen/Hall/jak anahtarlari canli izleniyor, cikista ve USB kopmasinda alt surec temiz kapatiliyor.
<!-- SECTION:FINAL_SUMMARY:END -->
