---
id: TASK-001
title: >-
  Pil sagliginda Bsoh onceligi, dongu bolme korumasi ve IcAuthenticationResults
  engeli
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:10Z'
updated_date: '2026-12-16T16:20:39Z'
labels:
  - faz-0
  - adb
  - pil
milestone: m-0
dependencies: []
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
modified_files:
  - electron/adbService.ts
  - src/shared/types.ts
  - src/components/BatteryDetailsView.tsx
  - src/styles.css
  - src/__tests__/samcheck.test.ts
priority: high
type: bug
ordinal: 10
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
83 sayfalik saha arastirmasina gore One UI 6.1.1+ cihazlarda %80/%85 pil koruma modu acik kullanildiginda mSavedBatteryAsoc 1-4 puan dusuk kalmakta, birincil saglik metrigi olarak mSavedBatteryBsoh esas alinmaktadir. Ayrica bazi S23/S24 ve A serisi cihazlarda mSavedBatteryUsage 100un kati yerine dogrudan kucuk tam sayi (33, 47, 125) dondugunden kosulsuz 100e bolmek donguyu 0-1 gostermektedir. Son olarak IcAuthenticationResults: [false] orijinal S23/S24 cihazlarda da yaygin goruldugunden yan sanayi pil belirtisi sayilmamalidir.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 One UI 6.1.1+ cihazlarda mSavedBatteryBsoh degeri mSavedBatteryAsoc onunde birincil saglik yuzdesi olarak secilir
- [x] #2 Bsoh ile Asoc arasinda >= 3 puan fark varsa pil ekraninda %80/%85 pil koruma kalibrasyon notu gosterilir
- [x] #3 mSavedBatteryUsage < 100 iken cihaz yasi >= 60 gun ise deger 0a bolunmez ve sysfs/ham sayac tahmini olarak isaretlenir
- [x] #4 IcAuthenticationResults: [false] satiri hicbir kosulda fakeBatteryFlag=true uretmez
- [x] #5 Yeni dumpsys battery ornekleriyle Vitest birim testleri eklenir ve tum testler gecer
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
1. src/shared/types.ts DeviceBattery icine bsohPercent, asocPercent, healthSource ve cycleCountIsEstimatedRaw alanlarini ekle.
2. electron/adbService.ts parseBatteryDumpsys icinde mSavedBatteryBsoh onceligini mSavedBatteryAsoc onune al; her iki degeri ayri sakla; IcAuthenticationResults: [false] satirinin asla fakeBatteryFlag=true yapmadigini koru.
3. mSavedBatteryUsage < 100 ve cihaz yasi >= 60 gun (veya sysfs battery_cycle ile ham sayac eslesmesi) durumunda 100e bolup 0a dusurmek yerine sysfs/ham sayac tahmini olarak isaretle; pollConnectedSamsungDeviceInternal icinde uretim tarihi yasi ve sysfs dongusunu gecir.
4. src/components/BatteryDetailsView.tsx icinde BSOH/ASOC etiketini, >= 3 puan farkta %80/%85 pil koruma kalibrasyon notunu ve ham sayac tahmini notunu sade Turkce goster.
5. src/__tests__/samcheck.test.ts icine Bsoh>Asoc, >=3 fark, kucuk mSavedBatteryUsage (47, 125) ve IcAuthenticationResults:[false] birim testlerini ekle.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
parseBatteryDumpsys BSOH>ASOC onceligi, kucuk ham mSavedBatteryUsage korumasi (deviceAgeDays>=60 ve sysfs caprazlama) ve IcAuthenticationResults:[false] yanlis alarm engeli eklendi. BatteryDetailsView BSOH/ASOC etiketi, >=3 puan pil koruma notu ve ham sayac etiketi eklendi. APK degismedi. 43/43 Vitest testi (renderToStaticMarkup UI dogrulamasi dahil) ve npm run build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
One UI 6.1.1+ cihazlarda mSavedBatteryBsoh onceligi saglandi, %80/%85 pil koruma farki (>=3 puan) pil ekraninda sade Turkce notla aciklandi, yasli cihazlarda kucuk mSavedBatteryUsage sayacinin 0a bolunmesi engellendi ve IcAuthenticationResults:[false] yanlis alarmi yasaklandi. Dogrulama: npm test (43/43) ve npm run build basarili.
<!-- SECTION:FINAL_SUMMARY:END -->
