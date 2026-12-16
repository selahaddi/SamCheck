# SamCheck — Samsung İkinci El Ekspertiz Uygulaması

İkinci el Samsung telefon almak veya satmak isteyenlerin, cihazı USB kablosuyla bilgisayara bağlayıp saniyeler içinde **menşei (Türkiye / Yurtdışı)**, **yazılımsal müdahale (Knox 0x0 / 0x1, Bootloader, Root)**, **ekran orijinalliği (Hz, FOD EFS UID, dokunmatik çipi)**, **pil sağlığı ve şarj döngüsü** ile **tek tıkla otomatik APK donanım testlerini** ve **donanım imzalı (Google kök sertifikalı) bootloader doğrulamasını** tek ekranda görebileceği masaüstü ekspertiz uygulaması.

---

## Sıfır Bilgiyle Tek Satırda Otomatik Kurulum ve Başlatma

Bilgisayarda **Git, Node.js, npm veya ADB kurulu olmasa bile** aşağıdaki tek satırlık komut eksik olan tüm araçları otomatik olarak kurar, SamCheck'i hazırlar, **Masaüstü / Uygulama kısayolu** ile **`samcheck` terminal komutunu** oluşturur ve uygulamayı açar. *(İmzalı Android test APK'sı depoda hazır olduğu için Java veya Android SDK gerekmez.)*

### Windows 10 / 11 (PowerShell)
Başlat menüsünden **PowerShell**'i açıp şu tek satırı yapıştırıp Enter'a basın:

```powershell
[Net.ServicePointManager]::SecurityProtocol='Tls12'; irm https://raw.githubusercontent.com/selahaddi/SamCheck/main/install.ps1 | iex
```
> **Windows Kurulum Notları:**
> - **Otomatik Kurulum:** Git, Node.js v22 (SHA-256 doğrulamalı), npm, Google Resmi ADB ve Electron motoru eksikse otomatik kurulur; **Masaüstü**, **Başlat Menüsü** ve **`samcheck`** terminal komutu oluşturulur.
> - **Samsung USB Sürücüsü:** Telefon kabloyla takıldığında algılanmazsa [Samsung Android USB Driver](https://developer.samsung.com/android-usb-driver) kurulmalıdır (çoğu Windows 10/11 bilgisayarda Windows Update otomatik yükler).
> - **Yeni Terminal Penceresi:** İlk kurulumdan sonra `samcheck` komutunu terminalden kullanmak için yeni bir PowerShell/CMD penceresi açmanız yeterlidir (veya doğrudan Masaüstü / Başlat Menüsü simgesine tıklayabilirsiniz).
> - **Güncelleme:** Aynı tek satırlık komutu tekrar çalıştırdığınızda açık SamCheck/ADB kilitleri güvenle kapatılır ve yalnızca yeni sürüm varsa güncellenir.

### Linux (Ubuntu / Debian / Pardus / Fedora / Arch) ve macOS (Terminal)
Terminali açıp şu tek satırı yapıştırıp Enter'a basın:

```bash
curl -fsSL https://raw.githubusercontent.com/selahaddi/SamCheck/main/run.sh | bash
```

---

## Kurulumdan Sonra İstediğiniz Zaman Çalıştırma

İlk kurulum tamamlandıktan sonra bilgisayarın herhangi bir yerinden:
- **Masaüstü / Uygulamalar menüsünden** `SamCheck` simgesine tıklayabilir, veya
- Herhangi bir terminalden şu komutları çağırabilirsiniz:

```bash
samcheck          # Masaüstü ekspertiz arayüzünü açar
samcheck --cli    # Pencere açmadan bağlı telefonun özet raporunu terminalde gösterir
```

Güncelleme almak istediğinizde yukarıdaki tek satırlık komutu tekrar çalıştırmanız yeterlidir; yalnızca yeni sürüm varsa günceller, yoksa doğrudan açar.

---

## Öne Çıkan Özellikler

1. **Adım Adım Bağlantı & İzin Rehberi:** Telefon bağlı değilken USB hata ayıklama adımlarını sade Türkçe ile anlatır; ekran onayı gerekiyorsa anında uyarır.
2. **Kimlik ve Menşei (TR / Yurtdışı):** Seri numarasından üretim ay/yılını çözer; hem `CSC` kodundan (`TUR` vs `EUX`/`MID`/`XSG` vb.) hem de donanım model sonekinden (`U`, `N`, `0` vb.) Türkiye garantili / yurtdışı ayrımını yapar ve tek tıkla **e-Devlet IMEI Sorgulama** sayfasını açar.
3. **Güvenlik ve Müdahale:** Knox sayacı (`0x0` / `0x1`), Bootloader kilidi, Root ve resmi yazılım kontrolü.
4. **Ekran ve Donanım Orijinalliği:** Modelin fabrika yenileme hızıyla (`60`/`90`/`120 Hz`) takılı ekranı karşılaştırır, ekran altı parmak izi `Sensor UID` / `EFS UID` kalibrasyon eşleşmesini ve dokunmatik çip üreticisini (`MELFAS`, `SEC`, `STM` vb.) okur.
5. **Yerel Android Yardımcı Test APK'sı (`com.samcheck.companion` v3.3.1):**
   - Tek tıkla USB üzerinden telefona kurulur (izinler otomatik tanımlanır) ve iş bitince tek tıkla telefondan silinir.
   - Çentik dahil %100 parlaklık Saf Siyah (LCD sızıntısı) / AMOLED Yanık testi, `*#0*#` çapraz (`X`) ızgara & 10 parmak dokunmatik, ekran altı yakınlık/ışık/jiroskop sensörleri, üst ahize vs ana hoparlör, canlı mikrofon `dB`, yan ses tuşları, titreşim, kamera `OIS`, arka fener ve barometre kasa vakum testi içerir.
   - Her test sonucu çift kanallı USB senkronizasyonuyla anında masaüstüne ve **Resmi A4 PDF Ekspertiz Raporu**na işlenir.
6. **Tek Tıkla Otomatik & Yönlendirmeli Ekspertiz (v3.3):**
   - APK'yı otomatik kurar; kamera, titreşim, hoparlör↔mikrofon, üst ahize, üst mikrofon, arka fener, RAM, depolama ve pil yük testini kendisi yapar.
   - Yan ses tuşları (hangi tuşun algılanmadığını ayrı ayrı bildirir), sensörler ve kasa/barometre kontrolleri telefonun yönlendirdiği adımlarla algılanır; otomatik doğrulanan maddeler hem masaüstünde hem telefonda elle onay listesinden kalkar.
   - Pil yük adımında telefon ne zaman kabloyu **ÇIKARMANIZ** ve ne zaman **TEKRAR TAKMANIZ** gerektiğini yazıyla ve titreşimle söyler; yeniden açılışta tamamlanan sonuçlar korunur.
7. **Gizlenmiş Root'a Karşı Donanım İmzası:** Telefonun güvenli donanımı bootloader kilidini Google kök sertifikasına bağlı imzayla kanıtlar; sistem "kilitli" derken donanım "açık" diyorsa gizlenmiş müdahale olarak raporlanır.
8. **Hesap Kilidi, Şebeke ve Bağlantı:** Google/Samsung hesabı (FRP kilidi riski), SIM/şebeke, Wi-Fi anteni (2.4/5 GHz tarama), Bluetooth ve şarj soketi otomatik kontrol edilir; şüpheli/gizleme uygulamaları taranır.
9. **e-Devlet IMEI Otomasyonu:** IMEI alanı otomatik doldurulur; doğrulama kodunu girip sorguladığınızda sonuç okunur ve BTK durumu önerilir.
10. **Otomatik Kayıt ve Bütünlük:** Tüm kontroller bitince muayene dosyaya kendiliğinden kaydedilir; PDF'in yanına veri kopyası (.json) ve değiştirilmediğini kanıtlayan SHA-256 dosyası yazılır. "Muayeneyi Bitir" telefondan SamCheck izlerini temizler.
11. **Örnek Cihaz (Demo) Modu:** Telefon bağlı değilken 4 hazır senaryo ile tüm arayüzü ve PDF çıktısını inceleme.

## Geliştirme Komutları

```bash
npm run dev        # Canlı geliştirme modu (Vite + Electron)
npm test           # Birim testlerini çalıştır
npm run build      # Masaüstü uygulamasını derle
npm run build:apk  # companion-android kaynak kodundan APK'yı yeniden derle ve imzala
```
