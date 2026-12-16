---
id: TASK-002
title: >-
  One UI 6+ Otomatik Engelleyici (Auto Blocker) rehberi ve APK kurulum hata
  tanisi
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:11Z'
updated_date: '2026-12-16T16:20:40Z'
labels:
  - faz-0
  - adb
  - ui
milestone: m-0
dependencies: []
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
modified_files:
  - src/components/ConnectionGuide.tsx
  - electron/adbService.ts
  - src/__tests__/samcheck.test.ts
priority: high
type: enhancement
ordinal: 20
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
One UI 6 ve uzeri Samsung cihazlarda Ayarlar > Guvenlik ve gizlilik > Otomatik Engelleyici acik oldugunda USB uzerinden yardimci APK kurulumu ve gizli servis kodlari engellenmektedir. Kullanicinin baglanti rehberinde acik yol gormesi ve kurulum reddedildiginde teknik ADB kodu yerine sade Turkce cozum adimi almasi gerekir.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 ConnectionGuide 2. adiminda One UI 6+ Otomatik Engelleyici menusu acik yoluyla yer alir
- [x] #2 adb install kisitlama/dogrulama hatalari (INSTALL_FAILED_VERIFICATION_FAILURE, USER_RESTRICTED vb.) sade Turkce Auto Blocker uyarisina cevrilir
- [x] #3 Birim testleri ve npm run build hatasiz gecer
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
1. src/components/ConnectionGuide.tsx 2. adimdaki Otomatik Engelleyici notunu One UI 6+ acik menu yoluyla (Ayarlar > Guvenlik ve gizlilik > Otomatik Engelleyici) guncelle.
2. electron/adbService.ts icinde formatCompanionInstallError yardimci fonksiyonunu yaz; INSTALL_FAILED_VERIFICATION_FAILURE, INSTALL_FAILED_USER_RESTRICTED vb. hatalari sade Turkce Auto Blocker cozum mesajina cevir ve installCompanionApkRobust + runForcedHardwareTest hata akisina bagla.
3. src/__tests__/samcheck.test.ts icine formatCompanionInstallError birim testlerini ekle ve npm test + npm run build dogrula.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
ConnectionGuide 2. adima One UI 6+ Ayarlar > Guvenlik ve gizlilik > Otomatik Engelleyici yolu eklendi. formatCompanionInstallError ile INSTALL_FAILED_VERIFICATION_FAILURE / USER_RESTRICTED vb. kurulum engelleri sade Turkce Auto Blocker uyarisina cevrildi. APK degismedi. 43/43 Vitest testi (renderToStaticMarkup UI dogrulamasi dahil) ve npm run build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Baglanti rehberine One UI 6+ Otomatik Engelleyici acik menu yolu eklendi ve adb install kisitlama hatalari sade Turkce cozum yonlendirmesine donusturuldu. Dogrulama: npm test (43/43) ve npm run build basarili.
<!-- SECTION:FINAL_SUMMARY:END -->
