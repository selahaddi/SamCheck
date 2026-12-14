# SamCheck — Samsung İkinci El Ekspertiz Uygulaması

İkinci el Samsung telefon almak veya satmak isteyenlerin, cihazı USB kablosuyla bilgisayara bağlayıp saniyeler içinde **menşei (Türkiye / Yurtdışı)**, **yazılımsal müdahale (Knox 0x0 / 0x1, Bootloader, Root)**, **ekran orijinalliği (Hz, FOD EFS UID, dokunmatik çipi)**, **pil sağlığı ve şarj döngüsü** ile **8 adımlı canlı APK donanım testlerini** tek ekranda görebileceği masaüstü ekspertiz uygulaması.

---

## Herhangi Bir Bilgisayardan Terminal ile Hemen Çalıştırma

> **Gereksinimler:** Bilgisayarda `Node.js` (v18+), `git` ve `adb` (`android-tools` / `platform-tools`) kurulu olması yeterlidir. İmzalı Android test APK'sı (`resources/samcheck-companion.apk`) depoda hazır geldiği için başka bilgisayarlarda Android SDK veya Java kurmanıza gerek yoktur.

### Yöntem 1: Tek Satırda İndir, Güncelle ve Aç (Linux / macOS)
Herhangi bir cihazda terminalden şu tek satırı çalıştırmanız yeterlidir (ilk seferde `~/.samcheck` klasörüne kurar, sonraki çalıştırmalarda otomatik günceller ve saniyeler içinde açar):

```bash
curl -fsSL https://raw.githubusercontent.com/selahaddi/SamCheck/main/run.sh | bash
```

### Yöntem 2: Kalıcı `samcheck` Komutu Olarak Kurma (Linux / macOS / Windows)
Bir kez kurduktan sonra herhangi bir klasörden sadece `samcheck` yazarak çağırabilirsiniz:

```bash
npm install -g git+https://github.com/selahaddi/SamCheck.git

# Masaüstü arayüzünü açmak için:
samcheck

# Arayüz açmadan bağlı Samsung telefonun özetini doğrudan terminalde görmek için:
samcheck --cli
```

### Yöntem 3: Klasik Klonlama
```bash
git clone https://github.com/selahaddi/SamCheck.git
cd SamCheck
npm install
npm start
```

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
