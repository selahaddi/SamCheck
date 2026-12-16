---
id: TASK-007
title: >-
  Samsung FOTA resmi yazilim (version.xml), binary bit ve 2026 guncelleme EOL
  veritabani
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:14Z'
updated_date: '2026-12-16T16:30:26Z'
labels:
  - faz-1
  - risk-engine
  - ui
  - pdf-rapor
milestone: m-1
dependencies:
  - TASK-001
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
modified_files:
  - electron/fotaService.ts
  - electron/adbService.ts
  - src/shared/samsungDatabase.ts
  - src/shared/riskEngine.ts
  - src/components/Dashboard.tsx
  - src/components/VerificationReportView.tsx
  - src/components/ReportSheet.tsx
  - src/__tests__/samcheck.test.ts
priority: high
type: feature
ordinal: 70
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
CSC degistirilmis cihazlar resmi OTA guncellemesi alamaz, binary bit yukselince eski surume donulemez ve S21 gibi modeller Subat 2026 itibariyla guncelleme destegini kaybetmistir. Masaustunden Samsung FOTA version.xml sorgusu ve 2026 guncelleme kapsam tablosu aliciya gercek yazilim omrunu gosterir.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 fotaService fota-cloud-dn.ospserver.net version.xml sorgular; 5 sn zaman asimi ve cevrimdisi sessiz gecis ile ekspertizi bloklamaz
- [x] #2 ro.build.PDA degeri <latest> ve <upgrade> ile kiyaslanir; sagdan 5. karakter binary bit kontrolu yapilir
- [x] #3 samsungDatabase icine 2026 aylik / 3 aylik / EOL guncelleme destegi ve bitis yili eklenir
- [x] #4 Ozet, Dogrulama ve PDF raporunda yazilim orijinalligi ve guncelleme suresi sade Turkce gosterilir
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
1. electron/fotaService.ts olustur (version.xml 5 sn timeout + onbellek + cevrimdisi sessiz gecis + PDA <latest>/<upgrade> ve sagdan 5. karakter binary bit kontrolu). 2. src/shared/samsungDatabase.ts icine 2026 aylik/3 aylik/EOL guncelleme destegi ekle. 3. adbService.ts, riskEngine.ts, Dashboard.tsx, VerificationReportView.tsx ve ReportSheet.tsx uzerinde sade Turkce goster.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
fotaService.ts (5 sn timeout, onbellek, cevrimdisi sessiz gecis, <latest>/<upgrade> PDA ve sagdan 5. karakter binary bit) ve 2026 guncelleme EOL veritabani eklendi; Ozet, Dogrulama ve PDF render testleri gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Samsung FOTA resmi yazilim/binary bit denetimi ve 2026 aylik/3 aylik/EOL guncelleme destegi veritabani eklenerek Ozet, Dogrulama ve PDF ekranlarina baglandi. Dogrulama: npm test (48/48) ve npm run build basarili.
<!-- SECTION:FINAL_SUMMARY:END -->
