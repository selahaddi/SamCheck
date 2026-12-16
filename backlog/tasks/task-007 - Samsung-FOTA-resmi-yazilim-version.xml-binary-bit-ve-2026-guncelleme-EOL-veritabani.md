---
id: TASK-007
title: >-
  Samsung FOTA resmi yazilim (version.xml), binary bit ve 2026 guncelleme EOL
  veritabani
status: To Do
assignee: []
created_date: '2026-12-16T16:07:14Z'
updated_date: '2026-12-16T16:20:40Z'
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
- [ ] #1 fotaService fota-cloud-dn.ospserver.net version.xml sorgular; 5 sn zaman asimi ve cevrimdisi sessiz gecis ile ekspertizi bloklamaz
- [ ] #2 ro.build.PDA degeri <latest> ve <upgrade> ile kiyaslanir; sagdan 5. karakter binary bit kontrolu yapilir
- [ ] #3 samsungDatabase icine 2026 aylik / 3 aylik / EOL guncelleme destegi ve bitis yili eklenir
- [ ] #4 Ozet, Dogrulama ve PDF raporunda yazilim orijinalligi ve guncelleme suresi sade Turkce gosterilir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
