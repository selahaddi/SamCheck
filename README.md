# SamCheck `v4.0.0` — Root'suz Samsung İkinci El Donanım Ekspertiz & YÜBİS / Veri Silme Paketi

[![Sürüm](https://img.shields.io/badge/s%C3%BCr%C3%BCm-v4.0.0-0284c7.svg)](https://github.com/selahaddi/SamCheck/releases/tag/v4.0.0)
[![Yardımcı APK](https://img.shields.io/badge/Yard%C4%B1mc%C4%B1%20APK-v3.4.0%20(vCode%2014)-22c55e.svg)](resources/samcheck-companion.apk)
[![Testler](https://img.shields.io/badge/Vitest-60%2F60%20Ge%C3%A7ti-16a34a.svg)](#geli%C5%9Ftirme-ve-test-komutlar%C4%B1)
[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11%20%7C%20Linux%20%7C%20macOS-475569.svg)](#s%C4%B1f%C4%B1r-bilgiyle-tek-sat%C4%B1rda-otomatik-kurulum)

**SamCheck**, ikinci el Samsung Galaxy telefon almak veya satmak isteyen bireysel kullanıcılar ile kurumsal yenileme merkezleri için geliştirilmiş **root gerektirmeyen** masaüstü + Android yardımcı APK ekspertiz yazılımıdır.

Telefonu USB kablosuyla bilgisayara bağlayarak birkaç dakika içinde:
- **Donanım & Ekran Orijinalliği** (OLED vs Incell/LCD pil akım farkı, 60/90/120 Hz, FOD EFS UID, tüm fiziksel kamera lensleri + AF, hoparlör THD cızırtısı, hayalet dokunma),
- **Replika, Müdahale & Gizlilik Avı** (Knox `0x0/0x1`, Google Kök CA Key Attestation, GPU/Widevine L1-L3, IMEI TAC uyumu, casus yazılım/stalkerware, kullanıcı CA sertifikaları),
- **Derin Batarya & Anakart Geçmişi** (One UI 6.1.1+ BSOH/ASOC, nesil bazlı döngü ömrü, `ril.rfcal_date` anakart/kasa çaprazlama, FOTA resmi yazılım & 2026 EOL),
- **2026 Türkiye Mevzuatı & Kurumsal Çıktılar** (e-Devlet IMEI otomasyonu, 54.258 TL / 3 takvim yılı pasaport hat kilidi, CTIA V5.1 kozmetik & SIM LDI, **1 Ağustos 2026 YÜBİS / TS 13906** çevrimdışı QR + SHA-256 PDF rapor ve **NIST SP 800-88 Rev. 2** PDF Veri Silme Sertifikası)

tek ekranda sade Türkçe ile raporlanır.

---

## İçindekiler

- [Sıfır Bilgiyle Tek Satırda Otomatik Kurulum](#s%C4%B1f%C4%B1r-bilgiyle-tek-sat%C4%B1rda-otomatik-kurulum)
- [Kurulumdan Sonra Çalıştırma](#kurulumdan-sonra-%C3%A7al%C4%B1%C5%9Ft%C4%B1rma)
- [Neleri Kontrol Eder? (Tam Kapsam)](#neleri-kontrol-eder-tam-kapsam)
- [YÜBİS / TS 13906, CTIA V5.1 ve NIST SP 800-88 Raporları](#y%C3%BCb%C4%B0s--ts-13906-ctia-v51-ve-nist-sp-800-88-raporlar%C4%B1)
- [Yanlış Alarm Koruması](#yanl%C4%B1%C5%9F-alarm-korumas%C4%B1)
- [Mimari ve Proje Yapısı](#mimari-ve-proje-yap%C4%B1s%C4%B1)
- [Geliştirme ve Test Komutları](#geli%C5%9Ftirme-ve-test-komutlar%C4%B1)
- [Lisans ve Kaynak Atıfları](#lisans-ve-kaynak-at%C4%B1flar%C4%B1)

---

## Sıfır Bilgiyle Tek Satırda Otomatik Kurulum

Bilgisayarda **Git, Node.js, npm veya ADB kurulu olmasa bile** aşağıdaki tek satırlık komut eksik olan tüm araçları otomatik kurar, SamCheck'i hazırlar, **Masaüstü / Uygulama kısayolu** ile **`samcheck` terminal komutunu** oluşturur ve uygulamayı açar. *(İmzalı Android test APK'sı depoda hazır olduğu için Java veya Android SDK gerekmez.)*

### Windows 10 / 11 (PowerShell)

Başlat menüsünden **PowerShell**'i açıp şu tek satırı yapıştırın:

```powershell
[Net.ServicePointManager]::SecurityProtocol='Tls12'; irm https://raw.githubusercontent.com/selahaddi/SamCheck/main/install.ps1 | iex
```

> **Windows Kurulum Notları:**
> - **Otomatik Kurulum:** Git (`core.longpaths=true` ile), Node.js v22 (SHA-256 doğrulamalı), npm, Google Resmi ADB ve Electron eksikse otomatik kurulur; **Masaüstü**, **Başlat Menüsü** ve **`samcheck`** terminal komutu oluşturulur.
> - **Akıllı Güncelleme:** Aynı komutu tekrar çalıştırdığınızda `package-lock.sha256` değişmediyse 110+ MB Electron yeniden indirilmez, yalnızca yeni kod güncellenir.
> - **Samsung USB Sürücüsü:** Telefon kabloyla takıldığında algılanmazsa [Samsung Android USB Driver](https://developer.samsung.com/android-usb-driver) kurulmalıdır (çoğu Windows 10/11 bilgisayarda Windows Update otomatik yükler).
> - **One UI 6+ Otomatik Engelleyici:** Yardımcı APK kurulumu engellenirse telefonda *Ayarlar > Güvenlik ve gizlilik > Otomatik Engelleyici* seçeneğini muayene süresince kapatın.

### Linux (Ubuntu / Debian / Pardus / Fedora / Arch) ve macOS (Terminal)

```bash
curl -fsSL https://raw.githubusercontent.com/selahaddi/SamCheck/main/run.sh | bash
```

---

## Kurulumdan Sonra Çalıştırma

İlk kurulumdan sonra bilgisayarın herhangi bir yerinden:
- **Masaüstü / Uygulamalar menüsünden** `SamCheck` simgesine tıklayabilir, veya
- Herhangi bir terminalden şu komutları kullanabilirsiniz:

```bash
samcheck          # Masaüstü ekspertiz arayüzünü açar
samcheck --cli    # Pencere açmadan bağlı telefonun özet raporunu terminalde gösterir
```

---

## Neleri Kontrol Eder? (Tam Kapsam)

| Alan | Yapılan Root'suz Kontroller |
| :--- | :--- |
| **Batarya & Güç Sağlığı** | • One UI 6.1.1+ için `mSavedBatteryBsoh` > `mSavedBatteryAsoc` önceliği ve `%80/%85` şarj sınırı sapma notu<br>• `mSavedBatteryUsage` tam/yüzdelik ayrımı (eski cihazlarda döngünün `0` sanılmasını önler)<br>• Nesil bazlı döngü ömrü (`500` / `1000` / `2000` döngü), `FirstUseDate`, `LLB MAN/CAL`, `mSavedBatteryMaxTemp >= 60 °C`, `batt_type`<br>• Pil üzerinde (kablo çekili) 20 sn CPU + Flaş + Ekran yük testi ile gerçek voltaj çökmesi (`ΔmV`) |
| **Anakart, Kararlılık & Yazılım** | • `ril.rfcal_date` ile anakart/kasa/pil üretim tarihi çaprazlaması ve sayaç sıfırlama şüphesi<br>• `dumpsys dropbox` (`SYSTEM_LAST_KMSG`, `WATCHDOG`, `tombstone`), `sys.boot.reason` ve `boot_count` analizi<br>• Samsung resmi **FOTA (`version.xml`)** sürüm ve geri dönülemez Binary Bit kontrolü + 2026 güvenlik güncellemesi EOL veritabanı<br>• USB 3.2 SuperSpeed vs USB 2.0 hız kontrolü ve aktif USB nem/sıvı tespiti |
| **Ekran & Dokunmatik** | • **Pilde OLED vs Incell/LCD Akım Farkı:** `%100` parlaklıkta Saf Siyah ↔ Saf Beyaz akım çekişi farkı<br>• **8 Adımlı Tam Ekran Renk Testi:** `%20–22` parlaklıkta `%5` ve `%10` koyu gri (yeşil ton/çizgi/mura), `%50` orta gri ve RGB<br>• `Choreographer` canlı Hz ölçümü (60 Hz Güç Tasarrufu yanlış alarm korumalı) ve `FOD` EFS UID eşleşmesi<br>• **15 sn Çekirdek Hayalet Dokunma (`getevent`):** USB paraziti algılanırsa pilde 10 sn kablosuz doğrulama |
| **Çekirdek Tuşlar & Anahtarlar** | • USB/MTP penceresinden etkilenmeyen `getevent -lp/-lt` dinleyicisi<br>• Ses +, Ses −, Güç tuşu (basma+bırakma ve takılı kalma tespiti) + varsa **S Pen**, **Kapak/Hall**, **Kulaklık Jakı** |
| **Kamera, Ses & Donanım** | • `Camera2 getPhysicalCameraIds()` ile tüm fiziksel lenslerden kare alma ve `CONTROL_AF_TRIGGER_START` odak testi *(S20/S21 telefoto sistem kısıtı korumalı)*<br>• `48 kHz 1 kHz UNPROCESSED` kaydıyla **Hoparlör Cızırtı Oranı (`THD %`)**, Sol/Sağ stereo dB dengesi ve `AudioDeviceInfo` çoklu dahili mikrofon testi<br>• `GnssStatus` GPS uydu/`C/N0`, `NfcAdapter` temassız kart UID, pusula (`TYPE_MAGNETIC_FIELD`), Z Fold/Flip menteşe açısı & çift ekran, Qi kablosuz şarj, UFS 4 KB `fsync` IOPS ve SIM operatör kilidi (`SIM_STATE_NETWORK_LOCKED`) |
| **Replika, Güvenlik & Gizlilik** | • Knox (`0x0/0x1`), Bootloader, `vbmeta`, Root, SELinux, Kurumsal MDM / Knox Guard kilidi<br>• Google Kök CA imzalı donanım **Key Attestation** (gizlenmiş root'a karşı)<br>• `SurfaceFlinger` + APK `GL_RENDERER` GPU, `ABS_MT_SLOT`, **Widevine L1/L3** ve Osmocom TACDB (CC-BY-SA 3.0) **IMEI TAC ↔ Model** eşleşmesi + EFS bütünlüğü<br>• **Casus Yazılım (Stalkerware) Denetimi:** Erişilebilirlik, bildirim okuyucu, Cihaz Yöneticisi, sürekli VPN, ek kullanıcı profili, sideload/Echap IoC, Kablosuz ADB, Samsung Bul, APK `AndroidCAStore` (`user:` CA sertifikaları) ve **CVE-2026-21039** yama uyarısı |

---

## YÜBİS / TS 13906, CTIA V5.1 ve NIST SP 800-88 Raporları

Rapor önizleme penceresinde tek tıkla 3 farklı resmi PDF şablonu seçilebilir:

1. **Standart Alıcı-Satıcı Raporu:** Tüm donanım, pil, menşei, BTK IMEI (2026 **54.258 TL** harç, **120/365 gün**, **3 takvim yılı** pasaport hat kilidi ve `TUR` CSC çapraz kontrolü), fiziksel testler ve **CTIA V5.1 Kozmetik Sınıf (`A+ / A / B / C / D`) + SIM Tepsisi LDI** kaydı.
2. **Kurumsal / YÜBİS (`TS 13906`) Raporu:** 1 Ağustos 2026 Yenilenmiş Ürünler Yönetmeliği uyumlu ek beyanlar (e-Devlet Beyaz Liste, 1 yıl şebeke kullanım trafiği, aktif SIM test çağrısı, değişen parça beyanı ve **6698 sayılı KVKK** beyanı).
3. **Veri Silme Sertifikası (`NIST SP 800-88 Rev. 2 / IEEE 2883`):** Sıfırlama öncesi açık Google (FRP), Samsung Hesabı, Samsung Bul ve MDM engellerini denetler; sıfırlama sonrası yeniden bağlantıda `ro.crypto.state=encrypted`, `0 hesap`, `0 üçüncü parti uygulama` ve `boot_count` ile imzalı sertifika üretir.

> **Çevrimdışı Bütünlük & QR Doğrulama:** Tüm PDF şablonlarının altında dış ağ gerektirmeden üretilen **ISO/IEC 18004 SVG QR kod** ve **FIPS 180-4 SHA-256** özeti bulunur; ayrıca kayıtta `.json` ve `.sha256.txt` dosyaları yanına yazılır.

---

## Yanlış Alarm Koruması

SamCheck yalnızca gerçek donanım/güvenlik kusurlarında puan kırar:
- Stok Samsung pillerdeki `IcAuthenticationResults: [false]` mesajı sahte pil sayılmaz.
- USB 2.0 kablo kullanımı USB-C port arızası sayılmaz.
- Knox `0x0` ve bootloader kilitli cihazda Widevine `L3` görülmesi müdahale değil, *Google Play Sistem Güncellemesi* önerisidir.
- Tabloda yer almayan yeni model IMEI TAC'ları veya Bitwarden/1Password/KeePass gibi meşru şifre yöneticileri yanlış alarm üretmez.
- Kapalı mekânda 0 GPS uydusu veya 60 Hz Güç Tasarrufu ayarı donanım arızası sayılmaz; S20/S21 serisi telefoto sistem kısıtı korunur.

---

## Mimari ve Proje Yapısı

```text
SamCheck/
├── electron/                  # Electron ana süreci, ADB servisleri, USB/FOTA/getevent/gizlilik denetimleri
├── companion-android/         # Sıfır harici bağımlılıklı yerel Android yardımcı APK (v3.4.0, versionCode=14)
├── src/
│   ├── shared/                # Risk motoru, Samsung & TAC veritabanı, CTIA/BTK/YÜBİS/QR/NIST modülleri
│   ├── components/            # React + TypeScript masaüstü arayüzü ve A4 PDF rapor şablonları
│   └── __tests__/             # Vitest birim ve arayüz render testleri (60 test)
├── resources/                 # İmzalı APK ve CC-BY-SA 3.0 atıflı Osmocom TACDB verisi
├── install.ps1 / run.sh       # Windows ve Linux/macOS tek satır kurulum betikleri
└── bin/samcheck.js            # Masaüstü ve --cli terminal başlatıcı
```

---

## Geliştirme ve Test Komutları

```bash
npm test           # 60/60 Vitest birim ve arayüz render testini çalıştırır
npm run build      # TypeScript, Vite ve Electron ana sürecini derler
npm run dev        # Canlı geliştirme modu (Vite + Electron)
npm run cli        # Bağlı cihazın özet ekspertizini terminalde gösterir
npm run build:apk  # companion-android kaynak kodundan APK'yı derler ve apksigner ile imzalar
```

> APK derlemek için `SAMCHECK_SDK_DIR` (varsayılan `/tmp/samcheck-sdk`) veya `ANDROID_HOME` altında JDK + Android `build-tools` + `android.jar` bulunmalıdır. Kalıcı imzalama anahtarı mevcut kurulumlarla uyumluluğu korur.

---

## Lisans ve Kaynak Atıfları

- IMEI TAC model eşleştirme verisinin bir bölümü **Osmocom TACDB** (`http://tacdb.osmocom.org/`) kaynaklı olup **CC-BY-SA 3.0** lisansı kapsamındadır; ayrıntılar için [resources/TACDB-NOTICE.txt](resources/TACDB-NOTICE.txt) dosyasına bakabilirsiniz.
