---
id: TASK-018
title: >-
  1 Agustos 2026 YUBIS / TS 13906 kurumsal rapor sablonu ve cevrimdisi QR
  SHA-256 dogrulamasi
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:47Z'
updated_date: '2026-12-16T17:04:59Z'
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
- [x] #1 Rapor penceresinde Standart Alici-Satici ve Kurumsal/YUBIS Uyumlu form secenegi sunulur
- [x] #2 YUBIS formunda e-Devlet Beyaz Liste, 1 yil kullanim trafigi teyidi, aktif SIM test cagrisi onayi, degisen parca beyani, kozmetik sinif ve KVKK 6698 gizlilik beyani bulunur
- [x] #3 Tum PDF ciktilarda dis ag gerektirmeden uretilen SVG QR kod (rapor ID, model, seri/IMEI maskesi, puan, karar, SHA-256) A4 tasmadan yazdirilir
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
1. src/shared/offlineQrSvg.ts olustur (dis ag ve harici paket gerektirmeyen saf TS ISO 18004 QR SVG uretici + senkron SHA-256). 2. ReportModal.tsx ve ReportSheet.tsx icine Standart Alici-Satici ile 1 Agustos 2026 Kurumsal/YUBIS (TS 13906) form secenegi ekle (Beyaz Liste, 1 yil trafik, aktif SIM cagri, degisen parca, kozmetik sinif, KVKK 6698). 3. Tum PDF ciktilara A4 tasmayan SVG QR + SHA-256 dogrulama blogu yerlestir.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
src/shared/offlineQrSvg.ts (saf TS FIPS 180-4 SHA-256 + ISO/IEC 18004 cevrimdisi SVG QR uretici), ReportModal.tsx sablon secici (Standart / Kurumsal YUBIS TS 13906 / Veri Silme Sertifikasi) ve ReportSheet.tsx YUBIS + KVKK 6698 + A4 uyumlu QR SHA-256 dogrulama blogu tamamlandi. 60/60 test ve build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
1 Agustos 2026 YUBIS / TS 13906 kurumsal ekspertiz raporu sablonu, KVKK 6698 beyani ve dis ag gerektirmeyen cevrimdisi SVG QR + SHA-256 butunluk dogrulamasi tamamlandi.
<!-- SECTION:FINAL_SUMMARY:END -->
