---
id: TASK-018
title: >-
  1 Agustos 2026 YUBIS / TS 13906 kurumsal rapor sablonu ve cevrimdisi QR
  SHA-256 dogrulamasi
status: To Do
assignee: []
created_date: '2026-12-16T16:07:47Z'
updated_date: '2026-12-16T16:20:43Z'
labels:
  - faz-4
  - turkiye-mevzuat
  - pdf-rapor
milestone: m-4
dependencies:
  - TASK-016
  - TASK-017
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
priority: medium
type: feature
ordinal: 180
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
1 Agustos 2026da yururluge giren Ticaret Bakanligi Yenilenmis Urunler Yonetmeligi (YUBIS / TS 13906) sertifika ve rapor zorunluluklari getirmektedir. Ayrica basili veya paylasilan PDF uzerinde rapor kimligi, skor ve SHA-256 ozetini tasiyan cevrimdisi QR kod sahtecilik girisimlerini onler.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Rapor penceresinde Standart Alici-Satici ve Kurumsal/YUBIS Uyumlu form secenegi sunulur
- [ ] #2 YUBIS formunda e-Devlet Beyaz Liste, 1 yil kullanim trafigi teyidi, aktif SIM test cagrisi onayi, degisen parca beyani, kozmetik sinif ve KVKK 6698 gizlilik beyani bulunur
- [ ] #3 Tum PDF ciktilarda dis ag gerektirmeden uretilen SVG QR kod (rapor ID, model, seri/IMEI maskesi, puan, karar, SHA-256) A4 tasmadan yazdirilir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
