---
id: TASK-014
title: 'APK: Hoparlor cizirti orani (THD %), stereo denge ve coklu mikrofon hedefleme'
status: Done
assignee:
  - '@antigravity'
created_date: '2026-12-16T16:07:43Z'
updated_date: '2026-12-16T16:56:33Z'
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
- [x] #1 48 kHz 1 kHz sinus + UNPROCESSED kayit ile 2.-5. harmonik THD % hesaplanir (<%5 temiz, >%10 cizirti uyarisi)
- [x] #2 setStereoVolume ile L/R kanallar ayri olculur ve > 12 dB fark veya tek tarafli sessizlikte uyari verilir
- [x] #3 AudioManager.getDevices(GET_DEVICES_INPUTS) ile mevcut dahili mikrofonlar tek tek hedeflenip dogrulanir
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
1. MainActivity.java icinde 48 kHz 1 kHz sinus + UNPROCESSED kayitla 2.-5. harmonik THD % hesabi, setStereoVolume ile L/R stereo dB dengesi ve AudioManager.getDevices(GET_DEVICES_INPUTS) + setPreferredDevice ile coklu dahili mikrofon testini ekle. 2. src/shared/audioMetrics.ts icinde THD/stereo esik degerlendirme yardimcilarini yaz ve riskEngine.ts'ye bagla.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
MainActivity.java icinde 48 kHz 1 kHz sinus + AudioSource.UNPROCESSED 2.-5. harmonik THD %, setStereoVolume L/R denge testi ve AudioManager.getDevices(GET_DEVICES_INPUTS) + setPreferredDevice coklu mikrofon testi eklendi. src/shared/audioMetrics.ts ve riskEngine.ts ile esikler ve sade Turkce uyarilar baglandi. 56/56 test ve build gecti.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Hoparlor harmonik bozulma/cizirti orani (THD %), stereo sol/sag dB dengesi ve dahili mikrofonlarin tek tek hedeflenerek dogrulanmasi eklendi.
<!-- SECTION:FINAL_SUMMARY:END -->
