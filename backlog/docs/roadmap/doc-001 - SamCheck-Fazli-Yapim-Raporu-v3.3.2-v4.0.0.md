---
id: doc-001
title: SamCheck Fazli Yapim Raporu (v3.3.2 -> v4.0.0)
type: specification
created_date: '2026-12-16T16:06:14Z'
updated_date: '2026-12-16T16:20:21Z'
tags:
  - roadmap
  - v3.4
  - v3.5
  - v3.6
  - v4.0
  - deep-research
---
# SamCheck — Detaylı Fazlı Yapım Raporu (v3.3.2 → v4.0.0)

Bu belge, 83 sayfalık araştırma raporundaki **root'suz çalıştığı kanıtlanmış** tüm kontrolleri SamCheck'e hatasız ve adım adım eklemek için hazırlanmış ana yapım kılavuzudur. Bundan sonraki tüm kodlama aşamaları bu rapordaki faz sırasına, eşik değerlerine ve yanlış alarm kurallarına göre yürütülecektir.

> [!IMPORTANT]
> **Temel İlkeler (Tüm Fazlar İçin Geçerli):**
> 1. **Root Yok & Telefona Zarar Yok:** Yalnızca `adb shell` okuma komutları ve izinli yardımcı APK ölçümü kullanılır. Gizli menülerde sıfırlama/güncelleme tetikleyen hiçbir komut çalıştırılmaz.
> 2. **Yanlış Alarm Koruması:** İzin engeli (`Permission denied`), kapalı ayar, USB kablo paraziti veya modelin desteklememesi **asla** "Donanım Arızalı" sayılmaz; `"Ölçülemedi / Kısıtlı"` olarak ayrılır.
> 3. **Sade Türkçe Arayüz:** Teknik terimler (`mSavedBatteryBsoh`, `SYSTEM_LAST_KMSG`, `THD` vb.) arka planda kalır; kullanıcıya düz, anlaşılır Türkçe açıklamalar gösterilir.
> 4. **Çıkmaz Sokak Yasağı:** Araştırma raporunda root'suz çalışmadığı kanıtlanan yollara (`/sys/class/lcd/panel/*`, `/sys/class/camera/rear/*`, UFS donanım ömür sayacı, `am broadcast SECRET_CODE`, sideload Play Integrity, `IcAuthenticationResults: [false]`) kod ve zaman harcanmaz.

---

## Genel Faz Haritası

```mermaid
flowchart TD
  F0["Faz 0 (v3.3.2)\nAcil Doğruluk Düzeltmeleri\n(Pil Bsoh, Döngü Bölmesi, Oto. Engelleyici)"] --> F1["Faz 1 (v3.4.0)\nParça Tarih Çaprazlama, Çökme Geçmişi,\nUSB Hızı/Nem, FOTA & Güncelleme Ömrü"]
  F1 --> F2["Faz 2 (v3.5.0)\nÇekirdek Tuş & Hayalet Dokunma (getevent),\nReplika/TAC/Widevine, Casus Yazılım & Gizlilik"]
  F2 --> F3["Faz 3 (v3.6.0 — APK v3.4)\nOLED Akım Farkı, Çoklu Fiziksel Kamera + AF,\nHoparlör Cızırtı (THD), GPS/NFC/Katlanabilir/UFS 4KB"]
  F3 --> F4["Faz 4 (v4.0.0)\n2026 BTK Risk Motoru, CTIA Kozmetik Not (A-E),\nYÜBİS Şablonu, QR İmza & Veri Silme Sertifikası"]
```

---

## Faz 0 — Acil Doğruluk Düzeltmeleri ve Ön Korumalar (`v3.3.2`)

**Amaç:** Mevcut kodda araştırma raporuyla ortaya çıkan 3 ölçüm/rehber eksiğini yeni özelliklere geçmeden önce düzeltmek.

### Yapılacak Maddeler
1. **Pil Sağlığında `Bsoh` Önceliği:**
   - **Mevcut Durum:** [adbService.ts](electron/adbService.ts#L155) önce `mSavedBatteryAsoc`, yoksa `mSavedBatteryBsoh` okuyor.
   - **Yeni Kural:** One UI 6.1.1+ cihazlarda `mSavedBatteryBsoh` mevcutsa ve `0 < Bsoh <= 105` (veya yüzdebirlik `500..10500`) aralığındaysa birincil sağlık yüzdesi olarak `Bsoh` alınır; `Asoc` ayrıca saklanır. İkisi arasında `≥ 3` puan fark varsa pil ekranında *"Pil koruma modu (%80/%85 sınırı) nedeniyle kalibrasyon farkı olabilir"* bilgi notu gösterilir. Eski One UI sürümlerinde `Bsoh` yoksa `Asoc` kullanılmaya devam eder.
2. **Şarj Döngüsü (`mSavedBatteryUsage`) Küçük Sayı Koruması:**
   - **Mevcut Durum:** [adbService.ts](electron/adbService.ts#L175) her değeri koşulsuz `Math.floor(usageVal / 100)` yapıyor.
   - **Yeni Kural:**
     - Sysfs `/sys/class/power_supply/battery/battery_cycle` veya `dumpsys battery` `Cycle count` alanı geçerli pozitif tam sayı dönüyorsa önce onunla çaprazlanır.
     - `mSavedBatteryUsage` değeri `< 100` ise ve cihaz üretim/ilk kullanım yaşı `≥ 60 gün` ise değer `0` döngüye yuvarlanmaz; ham sayaç değeriyle birlikte *"Tahmini döngü (cihaz ham sayaç bildiriyor)"* olarak işaretlenir.
3. **`IcAuthenticationResults` Yanlış Alarm Koruması:**
   - `dumpsys battery` ayrıştırıcısına açık yorum ve birim testi eklenerek `IcAuthenticationResults: [false]` satırının **asla** sahte/yan sanayi pil bayrağı (`fakeBatteryFlag`) olarak yorumlanmaması garanti altına alınır.
4. **One UI 6+ Otomatik Engelleyici (Auto Blocker) Rehberi ve Hata Tanısı:**
   - [ConnectionGuide.tsx](src/components/ConnectionGuide.tsx) 2. adımına açık menü yolu eklenir: *"One UI 6 ve üzeri telefonlarda **Ayarlar > Güvenlik ve gizlilik > Otomatik Engelleyici** açıksa ekspertiz süresince kapatın."*
   - [adbService.ts](electron/adbService.ts) içinde yardımcı APK kurulumu (`adb install`) `INSTALL_FAILED_VERIFICATION_FAILURE` / `INSTALL_FAILED_USER_RESTRICTED` veya blok hatası döndürdüğünde kullanıcıya teknik hata yerine doğrudan *"Telefonda Otomatik Engelleyici açık olduğu için test uygulaması kurulamadı; Ayarlar > Güvenlik ve gizlilik > Otomatik Engelleyici menüsünden kapatıp tekrar deneyin"* mesajı gösterilir.

### Değişecek Dosyalar
- [electron/adbService.ts](electron/adbService.ts), [src/shared/types.ts](src/shared/types.ts), [src/components/ConnectionGuide.tsx](src/components/ConnectionGuide.tsx), [src/components/BatteryDetailsView.tsx](src/components/BatteryDetailsView.tsx), [src/__tests__/samcheck.test.ts](src/__tests__/samcheck.test.ts).

### Faz 0 Kabul Kriterleri
- One UI 6.1.1+ (`Bsoh` + `Asoc` farklı), küçük `mSavedBatteryUsage` (`47`, `125`) ve `IcAuthenticationResults: [false]` içeren gerçekçi `dumpsys battery` örnekleriyle yeni birim testlerinin geçmesi.

---

## Faz 1 — Parça Değişimi Çaprazlaması, Kararsızlık Geçmişi, USB Hızı/Nem ve Resmi Yazılım Ömrü (`v3.4.0`)

**Amaç:** Yardımcı APK'yı değiştirmeden, yalnızca ADB ve masaüstü katmanıyla anakart/kasa/pil değişim ipuçlarını, gizli çökme geçmişini, yan sanayi şarj soketini ve resmi yazılım/güncelleme ömrünü yakalamak.

### Yapılacak Maddeler

#### 1.1. Derin Pil Geçmişi, Aşırı Isınma İzleri ve Nesil Bazlı Döngü Ömrü
- **Okunacak Alanlar (`dumpsys battery` & `sysfs`):**
  - `FirstUseDate` (veya `battery FirstUseDate`): Pilin/cihazın ilk kullanım tarihi (`YYYYMMDD`).
  - `LLB CAL` (ilk kalibrasyon tarihi), `LLB MAN` (varsa pil üretim tarihi), `LLB CURRENT` ve `LLB DIFF` (kalibrasyondan beri geçen hafta).
  - `mSavedBatteryMaxTemp`: Pilin bugüne kadar gördüğü en yüksek sıcaklık (`610` → `61.0 °C`).
  - `/sys/class/power_supply/battery/batt_type` (okunabiliyorsa hücre kimliği).
- **Yorumlama Eşikleri ve Yanlış Alarm Koruması:**
  - `mSavedBatteryMaxTemp >= 600` (`≥ 60.0 °C`): **Uyarı** — *"Pil geçmişte aşırı sıcaklığa (X °C) maruz kalmış."*
  - **Nesil Bazlı Döngü Ömrü ([samsungDatabase.ts](src/shared/samsungDatabase.ts)):** Model tablosuna `ratedCycles` alanı eklenir. Galaxy S25 / S26 / Z Fold7 / Z Flip7 / A56 / A36 nesli için `2000` döngü; S23 ve öncesi / eski A-M serisi için `500`–`800` döngü esas alınır (ör. 400 döngü S22'de yıpranmaya yakınken S25'te ömrün yalnızca `%20`'sidir).
  - Kutudan yeni çıkmış cihazlarda fabrika testleri kaynaklı `≤ 15` döngü ve `%99` sağlık normal kabul edilir.

#### 1.2. Anakart, Kasa ve Pil Tarih Çaprazlaması (`ril.rfcal_date`)
- **Komut:** `getprop ril.rfcal_date` ve çift SIM'de `getprop ril.rfcal_date2` (`YYYYMMDD` ve `YYYY.MM.DD` biçimlerinin ikisi de ayrıştırılır).
- **Çapraz Kurallar ([riskEngine.ts](src/shared/riskEngine.ts)):**
  1. **Anakart ↔ Kasa Uyumu:** `ril.rfcal_date` (anakart fabrika RF kalibrasyon tarihi) ile seri numarasından çözülen üretim ayı/yılı arasında **`> 90 gün`** fark varsa → **Uyarı:** *"Anakart kalibrasyon tarihi ile cihaz seri numarası üretim tarihi uyuşmuyor (anakart veya kasa değişimi şüphesi)."*
  2. **Pil Üretim Tarihi ↔ Cihaz Üretim Tarihi:** `LLB MAN` doluysa ve cihazın üretim tarihinden **`> 45 gün` sonraysa** → **Bilgi/Uyarı:** *"Pil, telefondan daha yeni bir tarihte üretilmiş (pil değişmiş)."* (Pilin telefondan birkaç ay *önce* üretilmiş olması normal stok akışıdır, uyarı verilmez.)
  3. **Sayaç Sıfırlama / Pil Değişimi Şüphesi:** Cihaz üretim tarihi `≥ 18 ay` eski olduğu halde `FirstUseDate` / `LLB CAL` son 3 ay içindeyse ve döngü sayısı `< 30` ise → **Bilgi/Uyarı:** *"Cihaz yaşı eski ancak pil sayacı yeni tarihli; pil yakın zamanda değiştirilmiş veya Self Repair Assistant ile sayaç sıfırlanmış olabilir."*

#### 1.3. Gizli Çökme, Kendi Kendine Kapanma ve Kararsızlık Taraması
- **Komutlar (`readStaticDeviceData` içinde tek çağrıda):**
  - `getprop sys.boot.reason` ve `getprop ro.boot.bootreason`
  - `settings get global boot_count`
  - `dumpsys dropbox 2>/dev/null | grep -E "SYSTEM_LAST_KMSG|SYSTEM_TOMBSTONE|SYSTEM_RESTART|system_server_crash|watchdog" | tail -n 40`
- **Yorumlama Eşikleri:**
  - Son açılış nedeninde `kernel_panic`, `watchdog`, `tz_err`, `modem_err` varsa veya DropBox'ta yakın tarihli `≥ 2` adet `SYSTEM_LAST_KMSG` / `watchdog` kaydı varsa → **Kritik/Uyarı:** *"Telefon geçmişinde çekirdek çökmesi / beklenmedik kapanma kayıtları bulundu (anakart, bellek veya güç entegresi kararsızlığı olabilir)."*
  - Fabrika sıfırlamasından hemen sonra DropBox boş olacağı için kayıt olmaması "kesin sağlam" değil, *"Son sıfırlamadan beri çökme kaydı yok"* olarak gösterilir.
  - `boot_count` değeri raporda *"Son sıfırlamadan beri açılış sayısı"* olarak gösterilir (toplam ömür sayacı olmadığı açıkça belirtilir).

#### 1.4. USB-C Bağlantı Hızı (Yan Sanayi Şarj Soketi) ve Nem Kontrolü
- **Model Veritabanı:** [samsungDatabase.ts](src/shared/samsungDatabase.ts) içine `supportsUsb3: boolean` alanı eklenir (`Galaxy S9–S26`, `Note9–Note20 Ultra`, `Z Fold` serileri `true`; A/M ve Z Flip serilerinin USB 2.0 olanları `false`).
- **Okuma Yöntemi (Çift Kanallı):**
  1. ADB: `cat /sys/class/udc/*/current_speed /sys/class/udc/*/maximum_speed 2>/dev/null` (`super-speed` / `super-speed-plus` = USB 3.x, `high-speed` = USB 2.0).
  2. İşletim Sistemi (Host) Yedeği: Linux'ta `/sys/bus/usb/devices/*/speed` (`480` vs `5000`/`10000`), Windows'ta bağlı Samsung USB cihaz bilgisi (okunabiliyorsa).
- **Yorumlama ve Yanlış Alarm Koruması:**
  - `supportsUsb3 === true` olan bir telefon `high-speed (USB 2.0)` hızında bağlanmışsa doğrudan "Bozuk" denmez! Çünkü kullanıcının kullandığı kablo (kutudan çıkan 3A şarj kablosu bile çoğu zaman USB 2.0'dır!) veya bilgisayar portu USB 2.0 olabilir.
  - Bunun yerine **Bilgi/Kontrol Notu** üretilir: *"Bu model USB 3.2 yüksek hız destekliyor ancak şu an USB 2.0 hızında bağlı. Mavi uçlu bir USB 3 kablosu ve port kullanıyorsanız şarj soketi (alt bord) yan sanayi veya hasarlı olabilir."* (Ayarlar veya Araç Kutusu'nda *"USB 3.x kablo kullanıyorum, soket hızını doğrula"* seçeneğiyle kesinleştirilebilir.)
- **Nem / Sıvı Uyarısı:**
  - `dumpsys usb` içinde `contaminantDetectionStatus` / `CONTAMINANT_STATUS_DETECTED` ve `logcat -d -t 500 | grep -iE "WaterProtection|isWaterDetected"` kontrol edilir. Aktif nem varsa uyarı verilir; her raporda *"Yazılımsal kontrol geçmiş sıvı temasını saklamaz; SIM tepsisi yuvasındaki sıvı temas etiketini (pembe/kırmızı renk) gözle kontrol edin"* hatırlatması yer alır.

#### 1.5. Samsung FOTA Resmi Yazılım, Binary Bit ve Güncelleme Kopukluğu Denetimi
- **Uç Nokta (Masaüstü Ana Süreç — [electron/fotaService.ts](electron/fotaService.ts)):**
  - `https://fota-cloud-dn.ospserver.net/firmware/<CSC>/<MODEL>/version.xml` (5 sn zaman aşımı, cihaz başına oturum önbelleği, internet yoksa sessizce `"Çevrimdışı — kontrol edilemedi"` döner, ekspertizi asla bloklamaz).
- **Okunan ve Karşılaştırılan Değerler:**
  - Cihazdaki `ro.build.PDA` (veya `ro.build.version.incremental`) ile `version.xml` içindeki `<latest>` ve `<upgrade>` sürümleri karşılaştırılır.
  - Sağdan 5. karakterdeki **Bootloader Binary Bit** (`1–9`, `A–Z`) ayrıştırılır.
- **Yorumlama:**
  - PDA sürümü `<latest>` ile aynı → *"En güncel resmi Samsung yazılımı yüklü."*
  - PDA `<upgrade>` listesinde var → *"Resmi yazılım yüklü, yeni güncelleme mevcut."*
  - PDA listede hiç yok veya aktif CSC için `AccessDenied` dönüyor → **Uyarı:** *"Cihazdaki yazılım bu bölge kodunun (CSC) resmi güncelleme listesinde bulunamadı. Bölge kodu değiştirilmiş (otomatik güncelleme alamaz) veya test/beta yazılım yüklenmiş olabilir."*
  - Cihaz binary bit > resmi en son bit → **Uyarı:** *"Standart sürümden daha yüksek bootloader revizyonu (eski sürüme geri dönülemez)."*

#### 1.6. 2026 Samsung Güvenlik Güncellemesi Ömrü (EOL Veritabanı)
- [samsungDatabase.ts](src/shared/samsungDatabase.ts) içine 2026 resmi kapsamına göre her model için `updateSupport: { cadence: 'monthly' | 'quarterly' | 'eol'; eolYear?: number; note?: string }` eklenir:
  - **Aylık:** S23, S24, S25, S26 serileri (S24–S26 7 yıl destek), Z Fold5–7, Z Flip5–7, A56/A55/A54.
  - **3 Aylık:** S22 serisi, S21 FE 5G, Z Fold4/Flip4, A36/A35/A34/A33, A26/A25/A24, A16/A15/A14, A06/A05s/A05, A73, M35/M15.
  - **Desteği Biten (EOL):** S21 / S21+ / S21 Ultra (Şubat 2026 itibarıyla kesildi), S20 ve öncesi, Note20 ve öncesi, Z Fold3/Flip3 ve öncesi, A52/A72/A51/A50 ve öncesi.
- Arayüzde ve PDF raporunda alıcıya net Türkçe rozet gösterilir: *"Güvenlik Güncellemesi: Aylık Alıyor (2031'e kadar)"* veya *"Güvenlik Desteği Sona Erdi (Şubat 2026)"*.

### Değişecek / Yeni Dosyalar
- Yeni: `electron/fotaService.ts`, `electron/usbSpeedService.ts`
- Güncellenecek: [electron/adbService.ts](electron/adbService.ts), [src/shared/types.ts](src/shared/types.ts), [src/shared/samsungDatabase.ts](src/shared/samsungDatabase.ts), [src/shared/riskEngine.ts](src/shared/riskEngine.ts), [src/components/Dashboard.tsx](src/components/Dashboard.tsx), [src/components/BatteryDetailsView.tsx](src/components/BatteryDetailsView.tsx), [src/components/VerificationReportView.tsx](src/components/VerificationReportView.tsx), [src/components/ReportSheet.tsx](src/components/ReportSheet.tsx), [src/shared/demoDevices.ts](src/shared/demoDevices.ts), [src/__tests__/samcheck.test.ts](src/__tests__/samcheck.test.ts).

### Faz 1 Kabul Kriterleri
- Tüm yeni ayrıştırıcıların (`ril.rfcal_date`, `FirstUseDate/LLB/MaxTemp`, `dropbox`, `dumpsys usb`, `version.xml` PDA/binary bit) birim testleriyle doğrulanması.
- İnternet kapalıyken FOTA kontrolünün takılmadan çalışması.
- Demo cihazlarda ve PDF çıktısında yeni parça/yazılım/pil ömrü satırlarının eksiksiz görünmesi.

---

## Faz 2 — Çekirdek Girdi Motoru (`getevent`), Sahte/Replika Avcısı ve Casus Yazılım Denetimi (`v3.5.0`)

**Amaç:** Tuş testini pencere odağından kurtarmak, hayalet dokunmayı yakalamak, sahte/replika/klon telefonları çoklu donanım sinyaliyle tespit etmek ve telefonda bırakılmış casus yazılım / gizli profil / sertifikaları taramak.

### Yapılacak Maddeler

#### 2.1. Pencereden Bağımsız Fiziksel Tuş ve Donanım Anahtarı Motoru (`getevent`)
- **Yeni Servis (`electron/inputEventService.ts`):**
  - `adb shell getevent -lp` ile cihazın tüm girdi düğümlerini (`/dev/input/eventN`), desteklenen tuşlarını, dokunmatik parmak kapasitesini (`ABS_MT_SLOT` max + 1) ve o anki anahtar durumlarını (`*` işaretiyle S Pen takılı mı, kapak kapalı mı, jak takılı mı) keşfeder.
  - Otomatik veya manuel tuş testi başladığında arka planda `adb shell getevent -lt` akışını dinler (test bitince veya telefon sökülünce süreç güvenle kapatılır).
- **Yakalanacak Olaylar:**
  - `KEY_VOLUMEUP`, `KEY_VOLUMEDOWN` (`DOWN` + `UP` çifti birlikte görülmeli; `DOWN` gelip `UP` gelmiyorsa *"Tuş takılı kalıyor"* uyarısı!).
  - `KEY_POWER` (Güç/Yan tuş) ve varsa Bixby/Özel tuş.
  - Modelde varsa: `SW_PEN_INSERTED` (S Pen çıkarma/takma), `SW_LID` / `SW_MACHINE_COVER` (katlanma veya mıknatıslı kılıf sensörü), `SW_HEADPHONE_INSERT` (3.5 mm kulaklık girişi olan modellerde).
- **Sonuç:** Telefon ekranında Samsung MTP/USB penceresi veya bildirim üste çıksa bile basılan her fiziksel tuş masaüstünden %100 yakalanır ve otomatik onaylanır.

#### 2.2. 15 Saniyelik Temassız Hayalet Dokunma (Ghost Touch) Taraması
- **İşleyiş:** Testler sekmesinde (veya otomatik ekspertiz başında) kullanıcıya *"15 saniye boyunca telefon ekranına hiç dokunmayın"* sayacı gösterilirken dokunmatik `eventN` düğümü `getevent -lt` ile dinlenir.
- **Eşik ve Kablo Paraziti Koruması:**
  - `0` dokunma olayı (`BTN_TOUCH DOWN` veya yeni `ABS_MT_TRACKING_ID`) → **Sağlam**.
  - `≥ 1` olay algılanırsa: Topraklaması zayıf şarj/USB kabloları parazit yapabildiği için hemen kesin arıza yazılmaz; *"USB bağlıyken ekranda kendiliğinden dokunma sinyali görüldü — kablo parazitini elemek için pil yük adımında (kablo çekiliyken) 10 saniye tekrar doğrulanacak"* uyarısı üretilir. Kablo çekiliyken de yardımcı APK dokunma algılarsa **Kritik Kusur: Hayalet Dokunma (Arızalı / Yan Sanayi Ekran)** olarak raporlanır.

#### 2.3. Kandırılamayan Replika / Sahte Telefon ve Klon IMEI Tespiti
- **Çoklu Donanım Füzyonu (Tek Sinyale Kör Güven Yok):**
  1. **Ekran Kartı (GPU) Doğrulaması:** `dumpsys SurfaceFlinger | grep -i "GLES:"` ve APK `GL_RENDERER` çıktısı (ör. `Adreno (TM) 750`, `ANGLE (...) Samsung Xclipse 940`, `Mali-G...`) model veritabanındaki beklenen yonga ailesiyle karşılaştırılır (ör. S24 Ultra görünümlü cihazda eski `Mali-400` / düşük `PowerVR` çıkması = **Kesin Replika**).
  2. **Donanım İmzası + Fiziksel Çözünürlük + Dokunmatik Kapasite:** Mevcut Google Kök CA Key Attestation + fiziksel ekran genişliği + `getevent -lp` dokunmatik kontrolcü adı ve `ABS_MT_SLOT` (< 5 parmak kapasiteli sahte panel tespiti).
  3. **Widevine DRM Güvenlik Seviyesi (APK):** Yardımcı APK `MediaDrm(WIDEVINE_UUID).getPropertyString("securityLevel")` (`L1` / `L3`) okur. `L3` çıkarsa Knox/Bootloader durumuyla çaprazlanır: Knox `0x1` veya bootloader açıksa *"Yazılım müdahalesi nedeniyle HD yayın sertifikası (Widevine L1) kaybedilmiş"*, Knox `0x0` ve kilitliyse *"Widevine L3 — Google Play Sistem Güncellemesi eksik veya donanım anahtarı sorunlu olabilir"* şeklinde yanlış alarmsız raporlanır.
  4. **IMEI İlk 8 Hane (TAC) ↔ Model Uyumu:**
     - Açık lisanslı **Osmocom TACDB (CC-BY-SA 3.0)** verisinden yalnızca Samsung TAC kayıtları ayrı, lisans atıflı bir açık veri dosyası (`resources/tacdb-samsung.json` + `NOTICE`) olarak paketlenir ve 2025–2026 modelleri için kendi doğrulanan TAC önek tablomuzla desteklenir.
     - IMEI'nin ilk 8 hanesi başka bir marka veya tamamen farklı bir telefon modeliyle (ör. tuşlu Nokia/eski J7 IMEI'si S24 Ultra'ya atılmış!) eşleşiyorsa → **Kritik Risk: Klonlanmış / Başka Cihaza Ait IMEI!** (Veritabanında kaydı bulunmayan yepyeni bir TAC ise yanlış alarm verilmez, yalnızca Luhn kontrolü uygulanır.)
  5. **EFS ve Modem Bütünlüğü:** `basebandVersion` boş/`unknown`, IMEI `null` / `000000000000000` / `004999...` test IMEI'si veya `dumpsys wifi` / `bluetooth_manager` donanım adresi başlatma hatası varsa → **Kritik Risk: EFS / Modem Bölümü Hasarlı.**

#### 2.4. Casus Yazılım (Stalkerware), Gizli Profil ve Trafik Dinleme (CA) Taraması
- **ADB Kontrolleri:**
  - `settings get secure enabled_accessibility_services` (erişilebilirlik yetkisi almış 3. parti paketler)
  - `settings get secure enabled_notification_listeners` (bildirimleri okuyan 3. parti paketler)
  - `dumpsys device_policy` içindeki aktif **Cihaz Yöneticileri (Active Admins)**
  - `settings get global always_on_vpn_app` (sürekli açık VPN)
  - `pm list users` (ikinci kullanıcı, gizli profil veya Özel Alan varlığı)
  - `pm list packages -3 -i` (Play Store ve Galaxy Store dışından elle/sideload yüklenmiş paketler + bilinen açık kaynak casus yazılım paket adları)
  - `settings get global adb_wifi_enabled` (açık unutulmuş Kablosuz Hata Ayıklama uyarısı)
  - **Samsung Bul & Hırsızlık Koruması:** `settings get secure fmm_unlock_recovery` ve güvenlik yaması `< 2026-07-01` olan cihazlarda Temmuz 2026 güvenlik yaması (`CVE-2026-21039`) güncelleme tavsiyesi.
- **APK Kontrolü (Kullanıcı CA Sertifikaları — MITM):**
  - ADB'nin okuyamadığı kullanıcı sertifikalarını yardımcı APK `KeyStore.getInstance("AndroidCAStore")` üzerinden `"user:"` önekiyle izin istemeden sayar ve sertifika konu (subject) adlarını raporlar. Normal kullanıcı telefonunda `0` olmalıdır; varsa *"Şifreli internet trafiğini izleyebilen kullanıcı sertifikası yüklü — sıfırlama şart"* uyarısı verilir.
- **Yanlış Alarm Koruması:** Samsung, Google ve bilinen meşru erişilebilirlik/şifre yöneticisi paketleri beyaz listede tutulur; meşru bir uygulama yetki almışsa "Casus Yazılım" yerine *"Satış öncesi kontrol edilmesi gereken özel yetkili uygulama"* olarak yumuşak uyarı verilir.

### Değişecek / Yeni Dosyalar
- Yeni: `electron/inputEventService.ts`, `src/shared/tacDatabase.ts`, `resources/tacdb-samsung.json` (CC-BY-SA 3.0 lisans atfıyla)
- Güncellenecek: [companion-android/java/com/samcheck/companion/MainActivity.java](companion-android/java/com/samcheck/companion/MainActivity.java) (Widevine + `AndroidCAStore` + kablosuz hayalet dokunma sayacı), [electron/adbService.ts](electron/adbService.ts), [src/shared/types.ts](src/shared/types.ts), [src/shared/samsungDatabase.ts](src/shared/samsungDatabase.ts), [src/shared/riskEngine.ts](src/shared/riskEngine.ts), [src/shared/apkVerdicts.ts](src/shared/apkVerdicts.ts), [src/components/PhysicalChecklist.tsx](src/components/PhysicalChecklist.tsx), [src/components/ToolboxView.tsx](src/components/ToolboxView.tsx), [src/components/VerificationReportView.tsx](src/components/VerificationReportView.tsx), [src/components/ReportSheet.tsx](src/components/ReportSheet.tsx).

### Faz 2 Kabul Kriterleri
- `getevent -lp` ve `getevent -lt` çıktı ayrıştırıcılarının (farklı `eventN` numaraları, takılı kalan tuş, hayalet dokunma, S Pen/SW_LID) birim testlerinden geçmesi.
- Klon IMEI (farklı model TAC), replika GPU, Widevine L3 ve kullanıcı CA sertifikası senaryolarının birim testlerinden geçmesi ve APK'nın (`npm run build:apk`) hatasız derlenip imzalanması.

---

## Faz 3 — Yardımcı APK `v3.4` Gelişmiş Donanım Laboratuvarı (`v3.6.0`)

**Amaç:** Telefonun üzerindeki her fiziksel bileşeni (tüm kamera lensleri ve odak motorları, hoparlör diyafram kalitesi, tüm mikrofonlar, AMOLED güç imzası ve yeşil çizgi desenleri, GPS/NFC/pusula, katlanabilir menteşe ve UFS 4 KB rastgele hız) derinlemesine ölçmek.

### Yapılacak Maddeler

#### 3.1. Yan Sanayi Incell/LCD vs. Orijinal AMOLED Ekran Doğrulama Paketi
1. **Siyah vs. Beyaz Ekran Güç Farkı Testi (Şarjsız / Pil Adımında):**
   - Kablo çekili olduğu adımda %100 parlaklıkta 4 saniye tam siyah (`#000000`) ve 4 saniye tam beyaz (`#FFFFFF`) ekran gösterilirken `BATTERY_PROPERTY_CURRENT_NOW` ortalamaları alınır (`|ΔI|`).
   - Orijinal AMOLED siyah ekranda pikselleri kapattığı için beyaz ekranda belirgin ek akım (`ΔI`) çeker; yan sanayi LCD ekranda arka ışık ikisinde de yanık kaldığı için fark çok düşüktür. (PLS LCD fabrikalı A05/A06/A14/A23 modellerinde bu test otomatik atlanır; akım yenilemeyen cihazlarda `"Ölçülemedi"` döner.)
2. **AMOLED Yeşil Çizgi, Ton (Mura) ve Yanık Desenleri:**
   - Mevcut renk testine düşük parlaklıkta (`%20`) **`#0D0D0D` (%5 koyu gri)** ve **`#1A1A1A` (%10 gri)** (yeşil/pembe ton ve leke için), tam siyah üzerinde dikey çizgi kontrolü ve `%100` parlaklıkta **`#808080` (%50 gri)** + tam beyaz (klavye/durum çubuğu yanığı için) adımları sade Türkçe gözlem ipuçlarıyla eklenir.
3. **Gerçek Yenileme Hızı (Hz) Ölçümü:**
   - Aktif animasyon sırasında `Choreographer.postFrameCallback()` medyan kare aralığı (`~8.33 ms` = 120 Hz, `~11.1 ms` = 90 Hz, `~16.6 ms` = 60 Hz) ölçülür; güç tasarrufu veya Standart (60 Hz) ayarı açıksa kullanıcıya yanlış arıza yerine *"Telefon ayarlarında ekran 60 Hz (Standart) modunda veya Güç Tasarrufu açık"* bilgisi verilir.

#### 3.2. Tüm Fiziksel Kamera Lensleri ve Otomatik Odak (AF) Kilidi
- Camera2 `CameraCharacteristics.getPhysicalCameraIds()` ve Android 10+ `OutputConfiguration.setPhysicalCameraId()` kullanılarak arka/ön mantıksal kameraların altındaki her erişilebilir fiziksel lens (ana, ultra geniş, telefoto/periskop, ön) sırayla açılır.
- Odak destekleyen lenslerde `CONTROL_AF_TRIGGER_START` gönderilip 2 saniye içinde odak motorunun tepki verdiği (`FOCUSED_LOCKED` / `LENS_FOCUS_DISTANCE` değişimi) doğrulanır.
- **Samsung İstisnası:** Galaxy S20, S21 ve S21 FE modellerinde Samsung telefoto lensi üçüncü parti uygulamalara kapattığı için bu modellerde telefoto lensin listede görünmemesi arıza sayılmaz; kullanıcıya *"Bu modelde yakınlaştırma lensi sistem kısıtı nedeniyle yalnızca telefonun kendi Kamera uygulamasından kontrol edilebilir"* notu düşülür.

#### 3.3. Gelişmiş Akustik: Hoparlör Cızırtı Oranı (THD %), Stereo Denge ve Çoklu Mikrofon
- **Hoparlör Cızırtı / Bozulma (THD %):** `AudioTrack` ile 48 kHz 1 kHz saf sinüs çalınırken `AudioSource.UNPROCESSED` (desteklenmiyorsa `MIC`) ile kayıt alınır; temel frekans ($V_1$) ve 2.–5. harmonikler ($V_2..V_5$) üzerinden THD yüzdesi hesaplanır (`<%5` temiz, `%5–10` ortam gürültüsü/sınırda, `>%10` hoparlör cızırtısı / diyafram sürtmesi uyarısı).
- **Stereo Denge:** Sağ ve sol kanallar ayrı çalınarak iki hoparlör arasındaki ses seviyesi farkı ölçülür (`> 12 dB` fark veya tek tarafta sessizlik = tıkalı ızgara / arızalı hoparlör uyarısı).
- **Çoklu Mikrofon:** `AudioManager.getDevices(GET_DEVICES_INPUTS)` ile alt, üst ve varsa arka kamera mikrofonları ayrı ayrı hedeflenip sinyal-gürültü oranı doğrulanır.

#### 3.4. GPS (GNSS), NFC, Pusula, Katlanabilir Menteşe, Kablosuz Şarj ve UFS 4 KB Hız
- **GPS Anten (`GnssStatus`):** ADB kurulum sırasında `ACCESS_FINE_LOCATION` iznini otomatik verir (`pm grant`). Açık alanda veya pencere kenarında uydu sayısı ve en güçlü 4 uydunun ortalama sinyal gücü (`C/N0` dB-Hz) ölçülür. Kapalı bina içinde sinyal alınamazsa **asla** arıza sayılmaz, *"Kapalı ortam — pencere kenarında deneyin"* olarak gösterilir.
- **NFC Kart Okuma:** `NfcAdapter.enableReaderMode` ile kullanıcıdan herhangi bir temassız kartı/etiketi telefonun arkasına yaklaştırması istenir; kart içeriği okunmadan yalnızca antenin etiketi algıladığı (`UID` varlığı) doğrulanır (arka kapak değişiminde unutulan/kopan NFC antenini yakalar).
- **Pusula (Manyetometre):** `TYPE_MAGNETIC_FIELD` bileşke şiddetinin makul Dünya alanı aralığında (`20–75 µT`) olduğu ve telefon çevrildiğinde değiştiği doğrulanır.
- **Katlanabilir Cihazlar (Z Fold / Z Flip):** Yalnızca katlanabilir modellerde aktifleşir; `TYPE_HINGE_ANGLE` kaba adımları (`0° / 90° / 180°`) + `SW_LID` geçişi ile kapak ve iç ekran dokunmatik/ön kamera geçişi doğrulanır.
- **Kablosuz Şarj & PowerShare:** İsteğe bağlı adımda telefon Qi şarj pedine konduğunda `BATTERY_PLUGGED_WIRELESS` geçişi algılanır.
- **UFS 4 KB Rastgele Hız & Sınıf Kontrolü:** Mevcut ardışık okuma/yazma testine ek olarak `4 KB` rastgele yazma/okuma (`fsync`) ölçümü yapılır ve kapasiteye göre beklenen depolama sınıfıyla (ör. S24/S25 128 GB = UFS 3.1, 256 GB+ = UFS 4.0) karşılaştırılır.
- **Operatör (SIM) Kilidi:** Telefonda SIM kart takılıysa `TelephonyManager.getSimState() == SIM_STATE_NETWORK_LOCKED` kontrolüyle yurt dışı operatör kilidi yakalanır.

### Değişecek Dosyalar
- [companion-android/AndroidManifest.xml](companion-android/AndroidManifest.xml) (`ACCESS_FINE_LOCATION`, `READ_PHONE_STATE` — ADB `pm grant` ile otomatik verilir), [companion-android/java/com/samcheck/companion/MainActivity.java](companion-android/java/com/samcheck/companion/MainActivity.java), [electron/adbService.ts](electron/adbService.ts), [src/shared/types.ts](src/shared/types.ts), [src/shared/apkVerdicts.ts](src/shared/apkVerdicts.ts), [src/shared/riskEngine.ts](src/shared/riskEngine.ts), [src/components/PhysicalChecklist.tsx](src/components/PhysicalChecklist.tsx), [src/components/ReportSheet.tsx](src/components/ReportSheet.tsx).

### Faz 3 Kabul Kriterleri
- APK `v3.4.0`'ın sıfır dış bağımlılıkla `npm run build:apk` üzerinden derlenmesi, `apksigner` ile doğrulanması ve boyutunun hafif (< 100 KB) kalması.
- Kapalı ortam GPS, S20/S21 telefoto kısıtı, LCD A-serisi ekran ve 60 Hz güç tasarrufu durumlarında yanlış alarm üretilmediğinin birim testleriyle kanıtlanması.

---

## Faz 4 — Türkiye 2026 Mevzuatı, Kozmetik Notlandırma ve Veri Silme Sertifikası (`v4.0.0`)

**Amaç:** SamCheck'i hem bireysel ikinci el alıcı/satıcılar hem de Türkiye'deki telefon esnafı ve yenileme noktaları için uçtan uca yasal mevzuata uyumlu, kozmetik dereceli ve doğrulanabilir sertifikalı bir platforma dönüştürmek.

### Yapılacak Maddeler

#### 4.1. 2026 BTK IMEI Kayıt, Harç ve Hat Kısıtı Risk Motoru
- **Yapılandırılabilir Mevzuat Sabitleri (`src/shared/turkeyRegulations.ts`):**
  - 2026 yolcu beraberi kayıt harcı: **54.258 TL** (yıllık tebliğe göre kolay güncellenebilir sabit + kullanıcı tarafından güncellenebilir alan).
  - Kayıtsız kullanım sınırı: Her takvim yılında fiziksel/eSIM IMEI başına **120 gün**, yurda girişten itibaren **365 gün** başvuru sınırı.
  - **Kritik Alıcı Koruması (3 Takvim Yılı Hat Kilidi):** e-Devlet sonucu *"Kayıtlı (Yolcu Beraberi / Pasaport)"* çıktığında alıcıya çok net kırmızı/kehribar uyarı gösterilir: *"Pasaport kayıtlı telefonlar, kayıt tarihinden itibaren 3 takvim yılı boyunca yalnızca kayıt yaptıran kişinin T.C. kimlik numarasına ait hatlarla çalışır. Başka birinin hattını takıp arama yaparak mutlaka deneyin!"*
  - **CSC ↔ BTK Çapraz Kontrolü:** Telefonun yazılım bölge kodu `TUR` görünüyor ancak BTK sonucu *"Kayıt Dışı"* veya *"Yolcu Beraberi"* ise → *"Telefonun bölge kodu yazılımla Türkiye (TUR) yapılmış ancak cihaz resmi Türkiye distribütör ithalatı değil!"* uyarısı üretilir.
  - Araç Kutusu'na IMEI/Seri kopyalayarak tek tıkla resmi **Samsung Türkiye Garanti Sorgulama** sayfasını açma kısayolu eklenir.

#### 4.2. Uluslararası Standartta Kozmetik Derecelendirme Sihirbazı (CTIA V5.1)
- Testler veya Rapor ekranına 30 saniyede tamamlanan görsel/sade Türkçe **Kozmetik Durum** kartı eklenir:
  - **Ekran ve Kamera Camı:** Çiziksiz / Kılcal çizik / Derin çizik / Çatlak
  - **Kasa ve Arka Kapak:** Sıfır ayarında / Hafif kılıf izi / Ezilme veya darbe / Kırık veya kapak açılmış
  - **SIM Tepsisi Sıvı Etiketi (LDI):** Beyaz (Temiz) / Pembe-Kırmızı (Sıvı teması!) / Görünmüyor
- Seçimlere ve donanım/kilit durumuna göre otomatik **Kozmetik Sınıf (`A+ / A / B / C / D`)** hesaplanır ve PDF raporunun üst başlığına basılır.

#### 4.3. 1 Ağustos 2026 Yenilenmiş Ürünler Yönetmeliği (YÜBİS / TS 13906) Şablonu ve QR Doğrulama
- PDF rapor penceresine **"Standart Alıcı-Satıcı Raporu"** yanında **"Kurumsal / YÜBİS Uyumlu Ekspertiz Formu"** görünüm seçeneği eklenir:
  - Değişen parça beyan alanı, aktif SIM ile en az 1 başarılı test çağrısı onayı, e-Devlet Beyaz Liste durumu, A/B/C kozmetik sınıf, işletme/uzman kaşe alanı ve KVKK 6698 kapsamında *telefonun içindeki özel fotoğraf/mesaj içeriklerinin incelenmediği* beyanı.
- Raporun sağ üst köşesine çevrimdışı üretilen bir **QR Kod** eklenir: QR okutulduğunda rapor kimliği, cihaz modeli, seri/IMEI maskesi, tarih, puan, karar ve dosyanın **SHA-256 bütünlük özeti** görüntülenir (rapor üzerinde sonradan PDF düzenleyiciyle yapılan sahteciliği ortaya çıkarır).

#### 4.4. Doğrulanmış Veri Silme Sertifikası (NIST SP 800-88 Rev. 2 / IEEE 2883)
- Araç Kutusu'na **"Satış Öncesi Güvenli Sıfırlama & Silme Sertifikası"** akışı eklenir:
  1. **Sıfırlama Öncesi Kontrol:** Depolama şifrelemesinin aktif olduğu (`ro.crypto.state == encrypted`), Google (FRP) ve Samsung Bul hesaplarından çıkış yapıldığı doğrulanır (hesap açıksa sıfırlama sonrası kilitleneceği konusunda satıcıyı uyarır!).
  2. **Sıfırlama Adımı:** Kullanıcıya telefonun *Ayarlar > Genel yönetim > Sıfırla > Fabrika ayarlarına sıfırla* adımı gösterilir.
  3. **Sıfırlama Sonrası Doğrulama:** Telefon yeniden açılıp USB hata ayıklama ile tekrar bağlandığında `0` hesap, `0` kullanıcı uygulaması ve yeni sıfırlanmış `boot_count` teyit edilerek satıcı ve alıcıya imzalı A4 **PDF Kriptografik Veri Silme Sertifikası** üretilir.

### Değişecek / Yeni Dosyalar
- Yeni: `src/shared/turkeyRegulations.ts`, `src/shared/cosmeticGrading.ts`, `src/shared/qrGenerator.ts` (sıfır dış bağımlılıklı hafif SVG QR üretici veya mevcut paket kontrolü), `src/components/CosmeticGradingCard.tsx`, `src/components/ErasureWizardModal.tsx`, `src/components/ErasureCertificateSheet.tsx`
- Güncellenecek: [src/shared/riskEngine.ts](src/shared/riskEngine.ts), [src/components/ToolboxView.tsx](src/components/ToolboxView.tsx), [src/components/ReportModal.tsx](src/components/ReportModal.tsx), [src/components/ReportSheet.tsx](src/components/ReportSheet.tsx), [src/App.tsx](src/App.tsx).

### Faz 4 Kabul Kriterleri
- Pasaport kayıtlı + TUR CSC çakışması, CTIA kozmetik sınıf hesaplaması, QR kod üretimi ve sıfırlama öncesi/sonrası doğrulama mantığının birim testlerinden geçmesi.
- Hem Standart PDF raporunun hem Kurumsal/YÜBİS PDF raporunun hem de Veri Silme Sertifikasının A4 sayfa düzeninde taşmadan (`break-inside: avoid`) üretilmesi.

---

## Yapım Süreci İşleyiş Kuralları

1. **Faz Sırasıyla İlerleme:** Her faz tamamlandığında `npm test`, `npm run build` (ve APK değiştiyse `npm run build:apk`) çalıştırılıp tüm testlerin geçtiği doğrulanmadan bir sonraki faza geçilmeyecek.
2. **Canlı Cihaz Doğrulaması:** Telefon bağladığınızda ilgili fazdaki tüm yeni okumalar gerçek cihaz üzerinde de sınanacak.
3. **Hafıza Güncellemesi:** Tamamlanan her fazın ardından proje hafızası (`samcheck-memory`) güncellenerek nerede kalındığı kayıt altında tutulacak.
