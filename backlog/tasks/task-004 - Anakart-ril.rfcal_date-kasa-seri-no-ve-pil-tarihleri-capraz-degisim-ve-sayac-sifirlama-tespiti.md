---
id: TASK-004
title: >-
  Anakart (ril.rfcal_date), kasa seri no ve pil tarihleri capraz degisim ve
  sayac sifirlama tespiti
status: To Do
assignee: []
created_date: '2026-12-16T16:07:12Z'
updated_date: '2026-12-16T16:20:40Z'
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
- [ ] #1 getprop ril.rfcal_date ve ril.rfcal_date2 hem YYYYMMDD hem YYYY.MM.DD biciminde guvenle ayristirilir
- [ ] #2 Anakart kalibrasyon tarihi ile seri no uretim tarihi > 90 gun farkliysa anakart/kasa degisim suphesi uretilir
- [ ] #3 LLB MAN tarihi cihaz uretim tarihinden > 45 gun yeniyse pil degisimi uyarisi uretilir (onceki tarihli stok pil normal sayilir)
- [ ] #4 Cihaz yasi >= 18 ay iken FirstUseDate/LLB CAL son 3 ay ve dongu < 30 ise pil degisimi veya sayac sifirlama suphesi uretilir
- [ ] #5 Tarih farki ve sayac sifirlama senaryolari Vitest testleriyle dogrulanir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
