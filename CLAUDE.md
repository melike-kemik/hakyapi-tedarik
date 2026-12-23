# HakYapı Tedarik — Claude için notlar

- Firma: **HakYapı Yangın Söndürme Sistemleri** (25.11.2026'da Sistek'ten değişti). Görünen her yerde "HakYapı" kullan; dosya adı, görev adı ve `productName` ASCII "HakYapi".
- Veri kaybı olmasın diye bilerek eski adla kalanlar: `sistek-tedarik-v2`, `sistek-metraj`, `sistek-gomulu-yedek` anahtarları, `window.sistek`, `appId` (`com.sistek.tedarik`), `main.js`'teki eski `userData` klasörü, `yedekYukle`'nin eski "Sistek Tedarik" yedeklerini kabul etmesi, `sunucu-veri/`. Değiştirme.

- Kullanıcıyla Türkçe konuş.
- Electron masaüstü uygulaması (Windows hedefli). Ayrıntılar README.md'de.
- İki çalışma şekli var: Electron masaüstü (`npm start`) ve ofis web sunucusu (`npm run sunucu`, port 3000).
- `main.js`: Electron ana süreci; kurları `kur.js`'den alır (IPC `kurlar`), e-posta IPC'leri (`mail-ayar-oku`, `mail-ayar-kaydet`, `mail-gonder`, nodemailer + safeStorage).
- `kur.js`: TCMB / open.er-api döviz kuru çekme, Electron ve sunucu ortak kullanır.
- `sunucu.js`: ek paket gerektirmeyen Node http sunucusu. `app/index.html`'i, sunucu verisini ve `sunucu-istemci.js`'i `<head>` içine ekleyerek sunar. API: `GET /api/veri`, `PUT /api/veri` (tabanSurum ile, çakışmada 409; tüplerin `kayitMail`/`bildirim` işaretlerini korur), `GET /api/surum`, `GET /api/kurlar`, `GET|PUT /api/mail-ayar`, `POST /api/mail-gonder` (konu "Test e-postası" içeriyorsa doğrudan gönderir, değilse sunucu kendi kaydına göre `tupKontrol()` çalıştırır). Tüp hesapları (`sonrakiTarih`, `tupDurum`, e-posta metinleri) index.html'den kopyalandı — orada değişirse burada da güncelle. Saatte bir `tupKontrol()`. SMTP: `sunucu-veri/eposta-ayar.json`. Veri `sunucu-veri/veri.json`, saatlik yedekler `sunucu-veri/yedekler/`.
- `sunucu-istemci.js`: `window.localStorage`'ı sarar. `costs` + `kaynaklar` + `tupler` + `mail` + gömülü yedek işareti sunucuya (ortak), `selected` + `sepet` + `kur` tarayıcıya (kişisel). `window.sistek` köprüsünü sunucu API'leriyle sağlar. 8 sn'de bir değişiklik kontrolü; 409'da kayıt bazında birleştirip yeniden gönderir. Bu sayede `app/index.html` sunucu için değiştirilmez — index.html'de depolama anahtarı (`sistek-tedarik-v2`) ya da `S`, `renderAll`, `grupTuret`, `toast`, `#mAcilis` adları değişirse bu dosyayı da güncelle.
- `preload.js`: arayüze yalnız `window.sistek.kurlar()` açılır.
- `app/index.html`: tüm arayüz ve hesaplama mantığı tek dosyada (ürün grubu seçimi, sepet, SQL içe aktarma, yedek al/yükle dahil).
- `app/logo.png`: üst barın sağındaki firma logosu (beyaz, şeffaf zemin: yalnız koyu zeminde görünür). Karşılaştırma ekranı grafikleri index.html içinde, kütüphanesiz (SVG/CSS): `renderDash` → `dashCiz` + `dashGenel`; `halka` (pasta), `cubuklar` (yatay çubuk), `tipA` (ipucu), `DASH` (geçici süzgeç, kaydedilmez).
- `app/gorsel/`: PDF fiyat listelerinden çıkarılan ürün görselleri (`<firma>-<no>.png`) ve `harita.js` (`window.GORSEL`: `grup` = firma|grup, `urun` = firma|ürün → dosya adı; `""` = görsel yok, `"*boru"` = temsili çizim, dizi = karışık grup). Kullanan işlevler index.html’de: `gorUrun`, `gorGrup`, `gorKutu`; görselli seçim listesi `secAc`/`secSec`. Yeni/adı değişen gruplar için harita güncellenmeli.
- `veri/`: fiyat listelerinin Excel hali ve gömülü son yedeğin .json kopyası.
- FAF listesi: uygulamanın PDF içe aktarması bu PDF'te farklı modelleri aynı adla birleştiriyor. Doğru hali `veri/FAF_Nisan_2026_Fiyat_Listesi_Duzeltilmis.xlsx` (1.615 fiyat); gömülü yedek de bununla güncellendi (`olusturma` bilerek aynı). FAF PDF'i doğrudan içe aktarılmamalı.
- Çalıştırma: `npm install`, sonra `npm start`. Kurulum dosyası: `npm run dist` → `dist/`.
- Sürüm numarasını değiştirirken `package.json` ve README'deki setup dosya adını birlikte güncelle.
- Windows otomatik başlatma: `Otomatik-Baslatmayi-Ac.bat` → `otomatik-baslat.ps1` (UTF-8 BOM'lu kalmalı; Windows PowerShell 5.1 için) → Görev Zamanlayıcı (SYSTEM, açılışta) → `sunucu-arka-plan.bat`.

## Çalışma şekli
- Geliştirme artık doğrudan bu klasörde (VS Code + Claude Code) yapılıyor; claude.ai sohbetinden zip aktarımı yok.
- Bu bilgisayar ofis sunucusu: sunucu `app/index.html` ve `sunucu-istemci.js`'i her istekte diskten okur → bu dosyalardaki değişiklik için kullanıcıya yalnız "tarayıcıda Ctrl+F5" de.
- `sunucu.js` veya `kur.js` değişirse sunucu yeniden başlatılmalı: kullanıcıya "`Otomatik-Baslatmayi-Ac.bat` → sağ tık → Yönetici olarak çalıştır" de (Görev Zamanlayıcı görevini yeniden başlatır). Otomatik başlatma kurulu değilse açık `Sunucuyu-Baslat.bat` penceresini kapatıp yeniden açsın.
- `main.js` / `preload.js`'e yeni bir `window.sistek.*` işlevi eklenirse aynısını sunucu tarafına da ekle (`sunucu.js` API + `sunucu-istemci.js` içindeki `window.sistek`), yoksa web sürümünde çalışmaz.
- `sunucu-veri/` klasörü gerçek veriyi (fiyatlar, tüpler, SMTP ayarı, yedekler) tutar: asla silme, üzerine yazma veya sürüm kontrolüne ekleme.
- Sürüm yükseltirken: `package.json` version, README'deki setup dosya adı ve index.html alt çubuğundaki "Sürüm x.y" birlikte değişir.
