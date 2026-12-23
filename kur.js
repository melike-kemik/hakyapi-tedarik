// Döviz kurları: TCMB günlük kur dosyası (döviz satış), olmazsa yedek kaynak (open.er-api.com).
// Hem Electron (main.js) hem ofis sunucusu (sunucu.js) bu dosyayı kullanır.
const ISTEK = () => ({
  cache: 'no-store',
  signal: AbortSignal.timeout(15000),
  headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Tedarik', 'Accept': '*/*' }
});
const neden = (e) => e.message + (e.cause ? ' (' + (e.cause.code || e.cause.message) + ')' : '');

async function tcmbKurlari() {
  const res = await fetch('https://www.tcmb.gov.tr/kurlar/today.xml', ISTEK());
  if (!res.ok) throw new Error('TCMB HTTP ' + res.status);
  const xml = await res.text();
  const al = (kod) => {
    const m = xml.match(new RegExp('CurrencyCode="' + kod + '"[\\s\\S]*?<ForexSelling>([\\d.]+)</ForexSelling>'));
    return m ? parseFloat(m[1]) : null;
  };
  const tarih = (xml.match(/Tarih="([\d.]+)"/) || [])[1] || '';
  const USD = al('USD'), EUR = al('EUR');
  if (!(USD > 0 && EUR > 0)) throw new Error('TCMB yanıtı okunamadı');
  return { USD, EUR, kaynak: 'TCMB döviz satış', tarih };
}

async function yedekKurlar() {
  const res = await fetch('https://open.er-api.com/v6/latest/USD', ISTEK());
  if (!res.ok) throw new Error('Yedek kaynak HTTP ' + res.status);
  const j = await res.json();
  if (!j.rates || !j.rates.TRY || !j.rates.EUR) throw new Error('Yedek kaynak yanıtı okunamadı');
  return { USD: j.rates.TRY, EUR: j.rates.TRY / j.rates.EUR, kaynak: 'open.er-api.com',
           tarih: new Date(j.time_last_update_unix * 1000).toLocaleDateString('tr-TR') };
}

// Sonuç ve hatalar konsola yazılır (sorun tespiti için)
async function kurlariAl() {
  try {
    const r = await tcmbKurlari();
    console.log('[kur] TCMB tamam:', r.USD, r.EUR, r.tarih);
    return r;
  } catch (e1) {
    console.error('[kur] TCMB hatası:', neden(e1));
    try {
      const r = await yedekKurlar();
      console.log('[kur] Yedek kaynak tamam:', r.USD, r.EUR, r.tarih);
      return r;
    } catch (e2) {
      console.error('[kur] Yedek kaynak hatası:', neden(e2));
      return { hata: 'Kur alınamadı: ' + neden(e1) + ' / ' + neden(e2) };
    }
  }
}

module.exports = { kurlariAl };
