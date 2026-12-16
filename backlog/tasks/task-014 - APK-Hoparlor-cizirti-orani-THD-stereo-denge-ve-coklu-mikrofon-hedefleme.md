---
id: TASK-014
title: 'APK: Hoparlor cizirti orani (THD %), stereo denge ve coklu mikrofon hedefleme'
status: To Do
assignee: []
created_date: '2026-12-16T16:07:43Z'
updated_date: '2026-12-16T16:20:42Z'
labels:
  - faz-3
  - apk
milestone: m-3
dependencies:
  - TASK-012
documentation:
  - backlog/docs/roadmap/doc-001 - SamCheck-Fazli-Yapim-Raporu-v3.3.2-v4.0.0.md
priority: medium
type: feature
ordinal: 140
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Tek ton Goertzel olcumu yirtik diyafram veya tikanmis izgaradaki harmonik bozulmayi gostermez. AudioSource.UNPROCESSED ile 1 kHz THD % hesabi, sol/sag stereo dB dengesi ve AudioDeviceInfo uzerinden alt/ust/arka mikrofonlarin ayri hedeflenmesi ses kalitesi eksiklerini net yakalar.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 48 kHz 1 kHz sinus + UNPROCESSED kayit ile 2.-5. harmonik THD % hesaplanir (<%5 temiz, >%10 cizirti uyarisi)
- [ ] #2 setStereoVolume ile L/R kanallar ayri olculur ve > 12 dB fark veya tek tarafli sessizlikte uyari verilir
- [ ] #3 AudioManager.getDevices(GET_DEVICES_INPUTS) ile mevcut dahili mikrofonlar tek tek hedeflenip dogrulanir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm test birim testleri gecer
- [ ] #2 npm run build (tsc, vite, electron) hatasiz tamamlanir
- [ ] #3 APK degistiyse npm run build:apk ve apksigner dogrulamasi yapilir
- [ ] #4 Arayuz ve rapor metinleri sade Turkce ile yazilir
<!-- DOD:END -->
