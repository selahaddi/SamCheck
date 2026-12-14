# SamCheck — Samsung İkinci El Ekspertiz Uygulaması

İkinci el Samsung telefon almak veya satmak isteyenlerin, cihazı USB kablosuyla bilgisayara bağlayıp saniyeler içinde **menşei (Türkiye / Yurtdışı)**, **yazılımsal müdahale (Knox 0x0 / 0x1, Bootloader, Root)**, **ekran orijinalliği (Hz, FOD EFS UID, dokunmatik çipi)**, **pil sağlığı ve şarj döngüsü** ile **8 adımlı canlı APK donanım testlerini** tek ekranda görebileceği masaüstü ekspertiz uygulaması.

---

## Sıfır Bilgiyle Tek Satırda Otomatik Kurulum ve Başlatma

Bilgisayarda **Git, Node.js, npm veya ADB kurulu olmasa bile** aşağıdaki tek satırlık komut eksik olan tüm araçları otomatik olarak kurar, SamCheck'i hazırlar, **Masaüstü / Uygulama kısayolu** ile **`samcheck` terminal komutunu** oluşturur ve uygulamayı açar. *(İmzalı Android test APK'sı depoda hazır olduğu için Java veya Android SDK gerekmez.)*

### Windows 10 / 11 (PowerShell)
Başlat menüsünden **PowerShell**'i açıp şu tek satırı yapıştırıp Enter'a basın:

```powershell
irm https://raw.githubusercontent.com/selahaddi/SamCheck/main/install.ps1 | iex
```
> **Not:** Windows'ta Samsung telefonun USB'den tanınması için bilgisayarda Samsung USB sürücüsü yoksa [Samsung Android USB Driver](https://developer.samsung.com/android-usb-driver) kurulu olmalıdır (çoğu Windows 10/11 bilgisayarda Windows Update otomatik yükler).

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
5. **Yerel Android Yardımcı Test APK'sı (`com.samcheck.companion` v2.0):**
   - Tek tıkla USB üzerinden telefona kurulur (izinler otomatik tanımlanır) ve iş bitince tek tıkla telefondan silinir.
   - Çentik dahil %100 parlaklık Saf Siyah (LCD sızıntısı) / AMOLED Yanık testi, `*#0*#` çapraz (`X`) ızgara & 10 parmak dokunmatik, ekran altı yakınlık/ışık/jiroskop sensörleri, üst ahize vs ana hoparlör, canlı mikrofon `dB`, yan ses tuşları, titreşim, kamera `OIS`, arka fener ve barometre kasa vakum testi içerir.
   - Her test sonucu çift kanallı USB senkronizasyonuyla anında masaüstüne ve **Resmi A4 PDF Ekspertiz Raporu**na işlenir.
6. **Örnek Cihaz (Demo) Modu:** Telefon bağlı değilken 4 hazır senaryo ile tüm arayüzü ve PDF çıktısını inceleme.

## Geliştirme Komutları

```bash
npm run dev        # Canlı geliştirme modu (Vite + Electron)
npm test           # Birim testlerini çalıştır
npm run build      # Masaüstü uygulamasını derle
npm run build:apk  # companion-android kaynak kodundan APK'yı yeniden derle ve imzala
```
