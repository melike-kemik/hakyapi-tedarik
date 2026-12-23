# HakYapı Tedarik — Windows Uygulaması

Tedarikçi firmaların alış maliyetlerini içe aktarır, ürün bazında iskonto girilmesini sağlar ve hangi firmadan alım yapılırsa en uygun olacağını gösterir.

## Ekranlar
Sekmeler üst çubukta: **Maliyet Fiyatları · Ürünler & İskonto · Karşılaştırma** (uygulama Maliyet Fiyatları ile açılır). Fiyat listeleri yalnızca "Dosyadan al" alanından (veya "Ekstra veri ekleme" ile yapıştırarak) yüklenir.
- **Ürün seçimi** – Her satırda önce ürün grubu (PDF'teki bölüm başlığı, ör. "Duyar Flanş Adaptörü") seçilir, ardından o gruptaki ürün listeden seçilir. Sonradan yüklenen dosyalarda da gruplama uygulanır: Excel/CSV'de "Grup", "Ürün Grubu" veya "Kategori" sütunu okunur (yoksa grup ürün adından türetilir); PDF/Word'de tablo başlığı grup olur ve önizlemede grup sütunundan düzenlenebilir. Ürün listesinde fiyat gösterilmez; fiyat ürün seçildikten sonra satırda görünür.
- **Sepet** – Ürünler & İskonto ekranında her satırda ⊖ adet ⊕ seçici (elle de yazılabilir) ve sepet butonu vardır. Adet yalnızca ⊖ ⊕ veya elle girişle değişir; sepet butonu ürünü sepete ekler, miktarı arttırmaz. Sepetteki ürünün adedi satırla eşit tutulur. Sayfanın altındaki Sepet bölümü en son eklenenleri, alınacak firmayı, tutarları ve sepet toplamını gösterir. Excel dosyasında ayrı "Sepet" sayfası olarak da gelir.
1. **Karşılaştırma** – En uygun toplam, tek firmadan en uygun seçenek, ürün bazlı en ucuz firma, firma sıralaması, sipariş dağılımı ve fiyat değişimleri (▲ artış / ▼ azalış). Sonuç Excel'e aktarılabilir.
2. **Ürünler & İskonto** – Ürünler satır satır yazılır (veya toplu yapıştırılır), yanına iskonto (% veya ₺) girilir.
3. **Maliyet Fiyatları** – Excel (.xlsx) / CSV dosyası ya da yapıştırma ile fiyat listesi alınır. Sütunlar: `Firma, Ürün, Birim, Fiyat` + isteğe bağlı `Para Birimi` (TRY/USD/EUR) ve `Liste Tarihi`. USD/EUR fiyatlar ekrandaki kurla TL’ye çevrilerek karşılaştırılır. Aynı firma + ürün tekrar yüklenince eski fiyat saklanır ve değişim hesaplanır.
   - **Metrekareye Göre Tahmini Adet Belirleme (Otomatik Metraj):** "Dosyadan al" bölümünün hemen altında yer alır (`PROJE_TESISAT` → `TEHLIKE_SINIFI` / `METRAJ_KURAL_PARAMETRELERI` / `K_FAKTORU` → `PROJE_MALZEME_LISTESI`). Binanın en ve boyu manuel girildiğinde; tehlike sınıfı (Düşük / Orta / Yüksek), kat ve zon sayısı ile tavan yüksekliğine göre sprinkler, aksesuar, branşman/ana hat/kolon yangın borusu, alarm vanası, kat/zon kelebek vana ve akış anahtarı setleri, yardımcı armatürler, yangın dolabı ve hidrant adetleri otomatik hesaplanır; kayıtlı fiyatlardan en uygun ürün ve tedarikçiyle eşleştirilip tek tıkla **Ürünler & İskonto** listesine, sepete veya Excel'e aktarılır.
- **Veri sil** – Pencerenin en altındaki buton. Yüklenen her dosya (PDF, Excel, Word, yapıştırma, hazır listeler) ayrı listelenir; silinecekler seçilir, ikinci bir onaydan sonra yalnız seçilen yüklemelere ait fiyatlar silinir.

## Kurulum (geliştirici bilgisayarı, Windows)
Gerekli: [Node.js 20+](https://nodejs.org)

```bat
cd HakYapi_Tedarik
npm install
npm start          :: uygulamayı geliştirme modunda açar
npm run dist       :: dist\ klasörüne Windows kurulum dosyası (HakYapi Tedarik Setup 3.4.0.exe) üretir
```

## Ofis sunucusu (web uygulaması)
Ofisteki sürekli açık bir Windows bilgisayarda `Sunucuyu-Baslat.bat` çalıştırılır (veya `npm run sunucu`). Diğer bilgisayarlar Edge/Chrome ile `http://<bilgisayar-adı>:3000` adresine girer; isterlerse adres çubuğundaki "Uygulamayı yükle" ile masaüstüne kısayol eklerler.
- **Ortak:** fiyat listeleri, yüklemeler, yangın söndürme tüpleri ve bildirim alıcıları (biri değiştirince diğerlerinde birkaç saniye içinde görünür; aynı anda yapılan değişiklikler birleştirilir).
- **Kişiye özel:** Ürünler & İskonto listesi, sepet ve kur ekranı (her tarayıcıda ayrı).
- **Tüp e-postaları sunucudan gider:** kayıt ve 3 ay kala hatırlatma e-postalarını sunucu gönderir; kimsenin tarayıcısı açık olmasa da saatte bir kontrol edilir, aynı bildirim iki kez gitmez. SMTP ayarları (Bildirim ayarları penceresi) sunucu bilgisayarında `sunucu-veri/eposta-ayar.json` içinde saklanır, şifre tarayıcılara gönderilmez. Bu dosyaya yalnız sunucu bilgisayarını kullananlar erişebilmeli; e-posta için ayrı bir uygulama şifresi kullanın.
- Veriler `sunucu-veri/veri.json` dosyasındadır; saatte en fazla bir otomatik yedek `sunucu-veri/yedekler/` klasörüne alınır (son 200 yedek tutulur).
- **Otomatik başlatma:** `Otomatik-Baslatmayi-Ac.bat` (sağ tık → Yönetici olarak çalıştır) sunucuyu Görev Zamanlayıcı'ya ekler: bilgisayar açılınca, kimse oturum açmasa da arka planda başlar, çökerse 1 dk içinde yeniden başlar; güvenlik duvarında 3000 portunu açar. Kayıtlar `sunucu-veri/sunucu.log`. Geri almak için `Otomatik-Baslatmayi-Kapat.bat`.
- Gerekli: Node.js ve `npm install` (e-posta için nodemailer). Port değiştirmek için: `set PORT=8080` sonra `node sunucu.js`.

## Klasör yapısı
```
HakYapi_Tedarik/
├─ main.js          Electron ana süreci (pencere)
├─ kur.js           döviz kurları (TCMB / yedek kaynak)
├─ sunucu.js        ofis web sunucusu (veri, kur, e-posta)
├─ sunucu-istemci.js tarayıcı ↔ sunucu veri eşitleme
├─ Sunucuyu-Baslat.bat · Otomatik-Baslatmayi-Ac.bat · Otomatik-Baslatmayi-Kapat.bat
├─ package.json     bağımlılıklar + Windows kurulum ayarları
└─ app/
   └─ index.html    arayüz ve tüm hesaplama mantığı
```

## Hazır fiyat verisi
Uygulama ilk açılışta şu listelerle gelir (toplam 1.449 kalem, `veri/` klasöründe Excel hali de var):
- **Duyar Vana** – Ocak 2026 Fiyat Listesi, “Duyar U-Bolt (Sprinkler) Tee” (s.6) ve sonrası; USD / EUR / TL karışık.
- **Çayırova Boru (ÇYB)** – 20.04.2026 Fiyat Listesi, s.1, "Su ve Yangın Tesisat Boruları / TS EN 10255 Orta Seri" tablosu: Çap ve Kırmızı Boyalı Yangın Borusu fiyatı (TL/m).

Döviz kurları Maliyet Fiyatları ekranından güncellenir.

## Döviz kurları (otomatik)
Uygulama açılışta ve her 30 dakikada bir **TCMB günlük kurlarından (döviz satış)** USD ve EUR kurunu alır (`main.js`). TCMB'ye ulaşılamazsa yedek kaynak (open.er-api.com) denenir; hiçbir kaynağa ulaşılamazsa son alınan kur kullanılır ve ekranda uyarı gösterilir. Elle kur girişi yoktur; "Yenile" butonu anında günceller.

## Dosyadan fiyat alma
- **Excel / CSV:** Firma · Ürün · Birim · Fiyat başlıkları varsa doğrudan alınır.
- **SQL (.sql):** MySQL / PostgreSQL / SQL Server dökümlerindeki `CREATE TABLE` ve `INSERT INTO … VALUES` satırları okunur. Fiyat ve ürün sütunu olan tablo (birden fazlaysa en çok satırlısı) seçilir; Türkçe veya İngilizce sütun adları (firma/supplier, ürün/product_name, grup/category, birim/unit, fiyat/purchase_price, para birimi/currency, tarih/date) otomatik eşlenir. Firma sütunu yoksa önizlemede firma adı girilir.
- **PDF / Word (.docx):** Firma adı (kayıtlı firmayla eşleşme, şirket unvanı, dosya adı, belge bilgisi veya web adresinden) ve liste tarihi dosyadan otomatik bulunur; elle girilmez (gerekirse "değiştir"). Dosyadaki tablo başlıkları ürün grubu olur; açılan pencerede eklenecek gruplar veya tek tek ürünler seçilir; istenmeyen ürünler "Seçili ürünleri kaldır" ile listeden çıkarılır. Fiyat sütunu, para birimi gibi seçenekler "Gelişmiş ayarlar" altındadır. Eski .doc dosyaları Word'de .docx olarak kaydedilmelidir.
- Matris düzenli karmaşık PDF tablolarında (ör. sıcaklık × malzeme sprinkler tabloları) ürün adlarını önizlemede kontrol edin.

## Yangın söndürme tüpü değişim takibi ve e-posta bildirimi
- **Sepetin üstündeki "Yangın söndürme tüpü" anahtarı** açılınca maliyet verilerinden bağımsız bir bölüm açılır: tüp türü (KKT, CO2, köpüklü, biyolojik, otomatik tavan tipi), kapasite, konum, adet, son dolum/değişim tarihi ve kaç yılda bir değişeceği girilip "+ Tüp ekle" ile takibe alınır; listede tüm alanlar sonradan düzenlenebilir.
- Ürünler & İskonto'da seçilen ürün yangın söndürme tüpüyse (adı/grubu "söndürme tüpü", "söndürücü", "KKT", "CO2 tüpü" vb. içeriyorsa) satırda **son dolum/değişim tarihi** ve **kaç yılda bir değişmesi gerektiği** sorulur; sonraki değişim tarihi ve kalan süre hesaplanır.
- Sayfanın altındaki **Yangın söndürme tüpü değişim takibi** bölümünde tüm tüpler, durumları (normal / son 3 ay / süresi geçti) ve bildirim durumu listelenir.
- **Alıcılar:** varsayılan olarak ornek@firma.com.tr ("Bildirim ayarları"ndan virgülle ayırarak değiştirilebilir).
- **Kayıt e-postası:** tüp bilgisi (tarih + periyot) girildiğinde ya da değiştirildiğinde alıcılara kayıt özeti gönderilir.
- **Otomatik e-posta:** Değişime 3 ay kala (veya süre geçmişse) "Bildirim ayarları"nda girilen adres(ler)e tek bir özet e-posta gönderilir; aynı değişim için tekrar gönderilmez. Kontrol uygulama açılışında ve açık kaldığı sürece 6 saatte bir yapılır. "Windows açıldığında başlat" seçeneği önerilir.
- Gönderim, girilen SMTP hesabıyla yapılır (Gmail / Outlook-Office 365 / Yandex / şirket sunucusu). Gmail ve Outlook için **uygulama şifresi** gerekir. Şifre `%APPDATA%\HakYapi Tedarik\eposta-ayar.json` (daha önce "Sistek Tedarik" adıyla kurulmuş bilgisayarlarda `%APPDATA%\Sistek Tedarik\`) içinde Windows şifrelemesiyle (safeStorage) saklanır. Gönderim için `nodemailer` paketi kullanılır (`npm install` ile kurulur).

## Veri hakkında
Tedarikçi fiyat listeleri, ürün görselleri ve kayıt yedekleri ticari veri olduğu için bu depoya eklenmedi. Uygulama boş açılır; fiyat listeleri "Dosyadan al" ile Excel/CSV/PDF olarak yüklenebilir.

## Bilgisayarlar arası veri taşıma
Veriler her bilgisayarın/tarayıcının kendi deposunda tutulur. Taşımak için alt çubuktaki **Yedek al** ile tüm fiyatlar, yüklemeler, ürün listesi ve sepet tek bir `.json` dosyasına kaydedilir; diğer bilgisayarda **Yedeği yükle** ile bu dosya seçilir. Yedek mevcut verilerle birleştirilir (aynı firma + ürün güncellenir, yeniler eklenir).

## Notlar
- Veriler şimdilik bilgisayarın kendisinde (uygulama içi yerel depolama) saklanır.
- Birden fazla kullanıcının aynı veriyi görmesi için "Ofis sunucusu" bölümüne bakın.
