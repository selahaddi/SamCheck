---
id: TASK-019
title: >-
  NIST SP 800-88 Rev. 2 / IEEE 2883 dogrulanmis satis oncesi sifirlama ve PDF
  Veri Silme Sertifikasi
status: To Do
assignee: []
created_date: '2026-12-16T16:07:47Z'
updated_date: '2026-12-16T16:20:43Z'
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
- [ ] #1 Sifirlama oncesi ro.crypto.state=encrypted, Google FRP ve Samsung Bul kapali kontrolu yapilir; acik kilit varsa sifirlama engellenir/uyarilir
- [ ] #2 Kullaniciya telefon ayarlarindan fabrika sifirlamasi adimi sade Turkce rehberle gosterilir
- [ ] #3 Sifirlama sonrasi yeniden baglantida 0 hesap, 0 ucuncu parti uygulama ve boot_count dogrulanarak A4 PDF Veri Silme Sertifikasi olusturulur
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
