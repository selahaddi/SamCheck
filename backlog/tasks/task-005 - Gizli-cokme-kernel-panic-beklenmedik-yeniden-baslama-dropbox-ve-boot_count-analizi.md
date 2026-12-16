---
id: TASK-005
title: >-
  Gizli cokme, kernel panic, beklenmedik yeniden baslama (dropbox) ve boot_count
  analizi
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:13Z'
updated_date: '2026-12-16T16:30:26Z'
labels:
  - faz-1
  - adb
  - risk-engine
milestone: m-1
dependencies:
  - TASK-001
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
modified_files:
  - electron/adbService.ts
  - src/shared/types.ts
  - src/shared/riskEngine.ts
  - src/components/VerificationReportView.tsx
  - src/components/ReportSheet.tsx
  - src/__tests__/samcheck.test.ts
priority: high
type: feature
ordinal: 50
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Anakart, RAM veya depolama kararsizligi yasayan cihazlar rastgele kapanir; satici bunu saklayabilir. AOSP BootReceiver ve dropbox kayitlari (SYSTEM_LAST_KMSG, SYSTEM_TOMBSTONE, SYSTEM_RESTART, watchdog) ile sys.boot.reason rootsuz okunarak bu kararsizlik yakalanir; boot_count ise yalnizca son sifirlamadan sonraki acilis sayisi olarak sunulur.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 sys.boot.reason, ro.boot.bootreason, settings global boot_count ve dumpsys dropbox cokme kayitlari okunur
- [x] #2 Acilis nedeninde kernel_panic/watchdog veya son 7 gunde >= 2 sistem cokme kaydi varsa kararsizlik uyarisi verilir
- [x] #3 Fabrika sifirlamasi sonrasi bos dropbox kesin saglam gibi sunulmaz; son sifirlamadan beri kayit yok notu eklenir
- [x] #4 boot_count alani toplam omur sayaci degil son sifirlamadan beri acilis sayisi olarak sade Turkce etiketlenir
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
1. src/shared/types.ts icine DeviceStability ekle. 2. electron/adbService.ts icinde sys.boot.reason, boot_count ve dumpsys dropbox (SYSTEM_LAST_KMSG, TOMBSTONE, RESTART, watchdog) okuyup parseStabilityDiagnostics ile ayristir. 3. riskEngine.ts icine panic/watchdog veya son 7 gunde >=2 cokme kararsizlik uyarisi ekle; bos dropbox ve boot_count etiketlerini yanlis negatif/omur yanılgısına karsi koru.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
parseStabilityDiagnostics ile sys.boot.reason, boot_count ve dumpsys dropbox (SYSTEM_LAST_KMSG, TOMBSTONE, RESTART, watchdog) ayristirildi; bos dropbox ve boot_count yanlis yorum korumasi eklendi. 48/48 test ve build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Gizli cekirdek cokmesi, watchdog ve beklenmedik yeniden baslatma gecmisi taramasi ile son sifirlamadan beri acilis sayisi raporlamasi eklendi. Dogrulama: npm test (48/48) ve npm run build basarili.
<!-- SECTION:FINAL_SUMMARY:END -->
