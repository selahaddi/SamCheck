---
id: TASK-019
title: >-
  NIST SP 800-88 Rev. 2 / IEEE 2883 dogrulanmis satis oncesi sifirlama ve PDF
  Veri Silme Sertifikasi
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:47Z'
updated_date: '2026-12-16T17:04:59Z'
labels:
  - faz-4
  - guvenlik
  - pdf-rapor
  - ui
milestone: m-4
dependencies:
  - TASK-005
  - TASK-011
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
priority: medium
type: feature
ordinal: 190
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Satici telefonu fabrika ayarlarina dondurmeden once Google (FRP) ve Samsung Bul hesaplarini kapatmazsa cihaz kilitlenir; sifirlama sonrasinda ise hicbir hesap ve kullanici uygulamasinin kalmadigini belgeleyen denetlenebilir PDF Veri Silme Sertifikasi gerekir.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Sifirlama oncesi ro.crypto.state=encrypted, Google FRP ve Samsung Bul kapali kontrolu yapilir; acik kilit varsa sifirlama engellenir/uyarilir
- [x] #2 Kullaniciya telefon ayarlarindan fabrika sifirlamasi adimi sade Turkce rehberle gosterilir
- [x] #3 Sifirlama sonrasi yeniden baglantida 0 hesap, 0 ucuncu parti uygulama ve boot_count dogrulanarak A4 PDF Veri Silme Sertifikasi olusturulur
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
1. electron/adbService.ts icinde ro.crypto.state ve 3. parti paket sayisini oku. 2. src/shared/dataWipeCert.ts olustur (NIST SP 800-88 Rev. 2 / IEEE 2883 sifirlama oncesi FRP/Samsung Bul/sifreleme kontrolu ve sifirlama sonrasi 0 hesap / 0 3. parti uygulama / boot_count dogrulamasi). 3. ToolboxView.tsx icinde rehberli sifirlama karti ve ReportModal/ReportSheet uzerinde A4 PDF Veri Silme Sertifikasi ekle.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
electron/adbService.ts icinde ro.crypto.state ve 3. parti paket sayisi okunuyor. src/shared/dataWipeCert.ts (sifirlama oncesi FRP/Samsung Bul/MDM engeli ve sifirlama sonrasi 0 hesap/0 uygulama/boot_count dogrulamasi), ToolboxView.tsx sade Turkce sifirlama rehberi ve ReportSheet.tsx NIST SP 800-88 Rev. 2 / IEEE 2883 A4 PDF Veri Silme Sertifikasi tamamlandi. 60/60 test ve build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
NIST SP 800-88 Rev. 2 / IEEE 2883 uyumlu satis oncesi kilit kontrollu guvenli sifirlama rehberi ve QR/SHA-256 dogrulamali PDF Veri Silme Sertifikasi tamamlandi.
<!-- SECTION:FINAL_SUMMARY:END -->
