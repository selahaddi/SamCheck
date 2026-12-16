---
updated_date: '2026-12-16T16:20:21Z'
title: Root-suz Teshis Sinirlari ve Elenen Cikmaz Sokaklar
id: decision-001
date: '2026-12-16T16:06:15Z'
status: accepted
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
83 sayfalık Deep Research raporu kapsamında, stok (root'suz, uid 2000 u:r:shell:s0) Samsung One UI 2–8 (Android 10–16) cihazlarda hangi donanım/yazılım verilerinin gerçekten okunabildiği ve hangilerinin SELinux veya OEM kısıtları nedeniyle çalışmadığı incelendi.
<!-- SECTION:CONTEXT:END -->

## Decision

<!-- SECTION:DECISION:BEGIN -->
Root'suz çalışmadığı veya yüksek yanlış alarm ürettiği kanıtlanan yöntemler kapsam dışı bırakıldı:
1. /sys/class/lcd/panel/* (lcd_type, octa_id, window_type) ve /sys/class/camera/rear/rear_camfw — init.*.rc içinde chown system radio/system ile kilitli, One UI 5–8 shell okuma kanıtı yok.
2. /sys/class/sec/tsp/cmd* — vendor.samsung.hardware.sysinput HAL yetkisinde, Permission denied verir.
3. VoldNativeService::getStorageLifeTime (UFS donanım ömrü) — ENFORCE_SYSTEM_OR_ROOT ile kilitli; Android 15 Storage Health API yalnızca @SystemApi.
4. dumpsys battery içindeki IcAuthenticationResults: [false] — fabrika çıkışı orijinal S23/S23+/S24 Ultra cihazlarda da yaygın şekilde [false] dönmektedir; ASLA yan sanayi pil kanıtı sayılmaz.
5. Android 14+ BatteryManager SOH/Cycle/Date API'leri (pm grant BATTERY_STATS) — Samsung cihazların çoğunda boş/eksik döner; birincil kaynak dumpsys battery (Bsoh/Asoc/Usage/LLB/FirstUseDate) olmalıdır.
6. am broadcast android.provider.Telephony.SECRET_CODE ve servis menüsü am start — Android 14+ ve Auto Blocker tarafından engelli.
7. Sideload APK ile Play Integrity API — UNRECOGNIZED_VERSION / UNLICENSED döner; yerine çevrimdışı Google Kök CA zincirli Android Key Attestation kullanılır.
8. S20/S21/S21 FE telefoto Camera2 erişimi ve Z Fold/Flip 1 derece hassasiyetli menteşe açısı — 3. parti uygulamalara kapalıdır; kaba 0/90/180 adım ve kullanıcı gözlemi kullanılır.
<!-- SECTION:DECISION:END -->

## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
Mühendislik zamanı yalnızca root'suz kesin çalışan kanallara (dumpsys battery Bsoh/LLB/MaxTemp, getprop ril.rfcal_date, getevent -lt/-lp, dumpsys dropbox, dumpsys usb, FOTA version.xml, SurfaceFlinger GLES, Key Attestation, Widevine MediaDrm, Osmocom TACDB, AndroidCAStore, Camera2 fiziksel lens/AF, AudioTrack/AudioRecord THD, GnssStatus, NfcAdapter) harcanacak ve yanlış alarm riski en aza indirilecektir.
<!-- SECTION:CONSEQUENCES:END -->

## Alternatives

<!-- SECTION:ALTERNATIVES:BEGIN -->
adb root / su gerektiren yöntemler veya ücretli kapalı kaynak sunucu sorguları (GSMA Device Check, harici SIM-lock API) tercih edilmedi; tüm temel ekspertiz çevrimdışı veya açık kaynak/resmi uç noktalarla ücretsiz çalışacaktır.
<!-- SECTION:ALTERNATIVES:END -->

