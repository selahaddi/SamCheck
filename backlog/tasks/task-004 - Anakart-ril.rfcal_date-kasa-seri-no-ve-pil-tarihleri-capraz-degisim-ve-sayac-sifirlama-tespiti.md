---
id: TASK-004
title: >-
  Anakart (ril.rfcal_date), kasa seri no ve pil tarihleri capraz degisim ve
  sayac sifirlama tespiti
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:12Z'
updated_date: '2026-12-16T16:30:25Z'
labels:
  - faz-1
  - adb
  - pil
  - risk-engine
milestone: m-1
dependencies:
  - TASK-003
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
modified_files:
  - electron/adbService.ts
  - src/shared/samsungDatabase.ts
  - src/shared/riskEngine.ts
  - src/components/VerificationReportView.tsx
  - src/components/ReportSheet.tsx
  - src/__tests__/samcheck.test.ts
priority: high
type: feature
ordinal: 40
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Samsungda rootsuz parca seri eslestirmesi bulunmadigindan anakart degisimi ril.rfcal_date (ve cift SIMde ril.rfcal_date2) ile seri no uretim tarihinin karsilastirilmasiyla, pil degisimi veya Self Repair Assistant uzerinden sayac sifirlamasi ise LLB MAN / FirstUseDate ile cihaz uretim tarihinin caprazlanmasiyla yakalanir.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 getprop ril.rfcal_date ve ril.rfcal_date2 hem YYYYMMDD hem YYYY.MM.DD biciminde guvenle ayristirilir
- [x] #2 Anakart kalibrasyon tarihi ile seri no uretim tarihi > 90 gun farkliysa anakart/kasa degisim suphesi uretilir
- [x] #3 LLB MAN tarihi cihaz uretim tarihinden > 45 gun yeniyse pil degisimi uyarisi uretilir (onceki tarihli stok pil normal sayilir)
- [x] #4 Cihaz yasi >= 18 ay iken FirstUseDate/LLB CAL son 3 ay ve dongu < 30 ise pil degisimi veya sayac sifirlama suphesi uretilir
- [x] #5 Tarih farki ve sayac sifirlama senaryolari Vitest testleriyle dogrulanir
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
1. src/shared/samsungDatabase.ts icine YYYYMMDD ve YYYY.MM.DD uyumlu parseFlexibleDateUtcMs ekle. 2. electron/adbService.ts icinde ril.rfcal_date ve ril.rfcal_date2 okuyup DeviceIdentity icine yaz. 3. src/shared/riskEngine.ts icinde anakart-seri >90 gun farki, LLB MAN >45 gun yeni pil uyarisi ve >=18 ay cihazda son 3 ay FirstUseDate/LLB CAL + <30 dongu sayac sifirlama suphesi kurallarini ekle. 4. VerificationReportView ve ReportSheet uzerinde goster.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
parseFlexibleSamsungDate (YYYYMMDD & YYYY.MM.DD), ril.rfcal_date/rfcal_date2 okumasi ve >90 gun anakart-kasa, >45 gun yeni pil LLB MAN, >=18 ay cihazda son 3 ay FirstUseDate/LLB CAL + <30 dongu sayac sifirlama kurallari eklendi. 48/48 test ve build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Anakart RF kalibrasyon tarihi ile seri no ve pil tarihlerinin capraz kontroluyle anakart/kasa/pil degisimi ve sayac sifirlama suphesi tespiti tamamlandi. Dogrulama: npm test (48/48) ve npm run build basarili.
<!-- SECTION:FINAL_SUMMARY:END -->
