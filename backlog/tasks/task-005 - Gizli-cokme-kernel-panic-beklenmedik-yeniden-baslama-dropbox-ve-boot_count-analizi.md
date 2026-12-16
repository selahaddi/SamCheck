---
id: TASK-005
title: >-
  Gizli cokme, kernel panic, beklenmedik yeniden baslama (dropbox) ve boot_count
  analizi
status: To Do
assignee: []
created_date: '2026-12-16T16:07:13Z'
updated_date: '2026-12-16T16:20:40Z'
labels:
  - faz-1
  - adb
  - risk-engine
milestone: m-1
dependencies:
  - TASK-001
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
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
- [ ] #1 sys.boot.reason, ro.boot.bootreason, settings global boot_count ve dumpsys dropbox cokme kayitlari okunur
- [ ] #2 Acilis nedeninde kernel_panic/watchdog veya son 7 gunde >= 2 sistem cokme kaydi varsa kararsizlik uyarisi verilir
- [ ] #3 Fabrika sifirlamasi sonrasi bos dropbox kesin saglam gibi sunulmaz; son sifirlamadan beri kayit yok notu eklenir
- [ ] #4 boot_count alani toplam omur sayaci degil son sifirlamadan beri acilis sayisi olarak sade Turkce etiketlenir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
