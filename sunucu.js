// HakYapı Tedarik — ofis sunucusu
// Ofisteki bir Windows bilgisayarda çalışır; diğer bilgisayarlar tarayıcıdan http://<bilgisayar-adı>:3000 ile girer.
// Ortak (sunucu-veri/veri.json): fiyat listeleri, yüklemeler, yangın söndürme tüpleri, bildirim alıcıları.
// Kişiye özel (tarayıcıda): Ürünler & İskonto listesi, sepet, kur ekranı.
// Tüp e-postalarını sunucu gönderir: tarayıcı açık olmasa da saatte bir kontrol edilir, aynı bildirim iki kez gitmez.
// Gerekli: Node.js. E-posta için nodemailer (npm install ile kurulur).
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { kurlariAl } = require('./kur');

const PORT = parseInt(process.env.PORT, 10) || 3000;
const KOK = __dirname;
const VERI_DIR = path.join(KOK, 'sunucu-veri');
const VERI = path.join(VERI_DIR, 'veri.json');
const MAIL_AYAR = path.join(VERI_DIR, 'eposta-ayar.json');
const YEDEK_DIR = path.join(VERI_DIR, 'yedekler');
const YEDEK_SAKLA = 200;                 // en fazla bu kadar otomatik yedek tutulur
const YEDEK_ARALIK = 60 * 60 * 1000;     // en sık saatte bir yedek
const TUP_KONTROL_ARALIK = 60 * 60 * 1000; // tüp bildirim kontrolü: saatte bir

fs.mkdirSync(YEDEK_DIR, { recursive: true });
const zaman = () => new Date().toLocaleString('tr-TR');

// ================= Veri =================
let D = { surum: 0, costs: [], kaynaklar: [], tupler: [], mail: {}, gomulu: null, guncelleme: null };
try { D = { ...D, ...JSON.parse(fs.readFileSync(VERI, 'utf8')) }; }
catch (e) { if (e.code !== 'ENOENT') { console.error('veri.json okunamadı:', e.message); process.exit(1); } }
const ortakVeri = () => ({ surum: D.surum, costs: D.costs, kaynaklar: D.kaynaklar, tupler: D.tupler, mail: D.mail, gomulu: D.gomulu });

let sonYedek = 0;
function yaz() {
  const tmp = VERI + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(D));
  fs.renameSync(tmp, VERI); // yarım yazılmış dosya kalmasın
  if (Date.now() - sonYedek > YEDEK_ARALIK) {
    sonYedek = Date.now();
    const ad = 'veri_' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.json';
    fs.copyFileSync(VERI, path.join(YEDEK_DIR, ad));
    const eski = fs.readdirSync(YEDEK_DIR).filter(f => f.endsWith('.json')).sort();
    for (const f of eski.slice(0, Math.max(0, eski.length - YEDEK_SAKLA))) fs.unlinkSync(path.join(YEDEK_DIR, f));
  }
}

// ================= Yangın söndürme tüpü takibi (app/index.html'deki hesaplarla aynı) =================
const iso = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const isoBugun = () => iso(new Date());
const trTarih = s => { if (!s) return '—'; const [y, m, d] = s.split('-'); return `${d}.${m}.${y}`; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function sonrakiTarih(t) {
  if (!t || !t.tarih || !(+t.yil > 0)) return null;
  const [y, m, d] = t.tarih.split('-').map(Number);
  return iso(new Date(y + Math.floor(+t.yil), m - 1 + Math.round((+t.yil % 1) * 12), d));
}
const kalanGun = s => Math.round((new Date(s + 'T00:00:00') - new Date(isoBugun() + 'T00:00:00')) / 864e5);
function ucAyOnce(s) { const [y, m, d] = s.split('-').map(Number); return iso(new Date(y, m - 4, d)); }
function tupDurum(t) {
  const n = sonrakiTarih(t); if (!n) return { n: null };
  const k = kalanGun(n);
  if (k < 0) return { n, k, cls: 'gec' };
  if (isoBugun() >= ucAyOnce(n)) return { n, k, cls: 'yak' };
  return { n, k, cls: 'ok' };
}
const tupAd = t => t.urun || [t.kapasite, t.tur ? t.tur.replace(/ \(.*\)/, '') : '', 'Yangın Söndürme Tüpü'].filter(Boolean).join(' ');
const kayitAnahtar = t => `${t.tarih}|${t.yil}|${t.adet || 1}|${t.konum || ''}`;
const TD = 'padding:6px 10px;border-bottom:1px solid #eee', TH = 'padding:6px 10px;text-align:left';
const sarmal = (baslik, giris, basliklar, satirlar) => `<div style="font-family:Segoe UI,Arial,sans-serif;color:#1F1A17"><h2 style="color:#D3201B;margin:0 0 8px">${baslik}</h2><p>${giris}</p>
  <table style="border-collapse:collapse;font-size:14px"><tr style="background:#FBF5F2;color:#7A3B33">${basliklar.map(b => `<th style="${TH}">${b}</th>`).join('')}</tr>${satirlar}</table>
  <p style="color:#6E6762;font-size:12px;margin-top:16px">Bu e-posta HakYapı Tedarik uygulaması tarafından otomatik gönderilmiştir.</p></div>`;
const konum = t => t.konum ? ` <span style="color:#6E6762">(${esc(t.konum)})</span>` : '';
const kalanYazi = d => d.k < 0 ? Math.abs(d.k) + ' gün geçti' : d.k + ' gün kaldı';

function kayitMetni(liste) {
  return {
    subject: `HakYapı Tedarik · ${liste.length} yangın söndürme tüpü takibe alındı`,
    html: sarmal('Yangın söndürme tüpü kaydı', 'Aşağıdaki tüp bilgileri girildi. Değişime 3 ay kala bu adrese ayrıca hatırlatma gönderilecek.',
      ['Tüp', 'Adet', 'Son dolum/değişim', 'Periyot', 'Sonraki değişim', 'Hatırlatma'],
      liste.map(t => { const d = tupDurum(t); return `<tr><td style="${TD}">${esc(tupAd(t))}${konum(t)}${t.kayitMail ? ' <span style="color:#8A5A00">· güncellendi</span>' : ''}</td><td style="${TD};text-align:right">${t.adet || 1}</td><td style="${TD}">${trTarih(t.tarih)}</td><td style="${TD}">${t.yil} yıl</td><td style="${TD}"><b>${trTarih(d.n)}</b></td><td style="${TD}">${trTarih(ucAyOnce(d.n))}</td></tr>`; }).join('')),
    text: liste.map(t => { const d = tupDurum(t); return `${tupAd(t)}${t.konum ? ' – ' + t.konum : ''} (${t.adet || 1} adet) — son değişim ${trTarih(t.tarih)}, ${t.yil} yılda bir, sonraki değişim ${trTarih(d.n)}, hatırlatma ${trTarih(ucAyOnce(d.n))}`; }).join('\n')
  };
}
function bildirimMetni(liste) {
  return {
    subject: `HakYapı Tedarik · ${liste.length} yangın söndürme tüpünün değişim zamanı yaklaşıyor`,
    html: sarmal('Yangın söndürme tüpü değişim hatırlatması', 'Aşağıdaki tüplerin değişimine <b>3 aydan az</b> süre kaldı veya süresi geçti:',
      ['Ürün', 'Adet', 'Son değişim', 'Değişim tarihi', 'Kalan'],
      liste.map(({ t, d }) => `<tr><td style="${TD}">${esc(tupAd(t))}${konum(t)}</td><td style="${TD};text-align:right">${t.adet || 1}</td><td style="${TD}">${trTarih(t.tarih)}</td><td style="${TD}"><b>${trTarih(d.n)}</b></td><td style="${TD};color:${d.k < 0 ? '#C42B1C' : '#8A5A00'}"><b>${kalanYazi(d)}</b></td></tr>`).join('')),
    text: liste.map(({ t, d }) => `${tupAd(t)}${t.konum ? ' – ' + t.konum : ''} (${t.adet || 1} adet) — değişim: ${trTarih(d.n)} (${kalanYazi(d)})`).join('\n')
  };
}

// ================= E-posta =================
// SMTP ayarları sunucu bilgisayarında sunucu-veri/eposta-ayar.json içinde durur (şifre tarayıcılara hiç gönderilmez).
function mailAyarOku() { try { return JSON.parse(fs.readFileSync(MAIL_AYAR, 'utf8')); } catch (e) { return {}; } }
// Kopyala-yapıştırda gelen boşluklar: Gmail uygulama şifresi "abcd efgh ijkl mnop" gibi gösterilir ama boşluksuz kullanılmalı
const sifreDuzelt = (s, host) => /gmail|googlemail/i.test(host || '') ? String(s).replace(/\s+/g, '') : String(s).trim();
const sifreCoz = a => a.sifre ? sifreDuzelt(Buffer.from(a.sifre, 'base64').toString('utf8'), a.host) : '';
async function mailGonder(m) {
  const a = mailAyarOku();
  if (!a.host || !a.kullanici || !a.sifre) return { ok: false, hata: 'E-posta (SMTP) ayarları eksik — Bildirim ayarlarını doldurun' };
  let nodemailer;
  try { nodemailer = require('nodemailer'); }
  catch (e) { return { ok: false, hata: 'nodemailer kurulu değil — sunucu bilgisayarında HakYapi_Tedarik klasöründe "npm install" çalıştırın' }; }
  try {
    const t = nodemailer.createTransport({ host: a.host, port: a.port || 587, secure: !!a.secure, auth: { user: a.kullanici, pass: sifreCoz(a) } });
    await t.sendMail({ from: a.gonderen ? `"${a.gonderen}" <${a.kullanici}>` : a.kullanici, to: m.to, subject: m.subject, html: m.html, text: m.text });
    console.log(`[e-posta] ${zaman()} · ${m.to} · ${m.subject}`);
    return { ok: true };
  } catch (err) {
    console.error(`[e-posta] ${zaman()} · gönderilemedi: ${err.message}`);
    return { ok: false, hata: err.message };
  }
}

// Bekleyen kayıt / hatırlatma e-postalarını gönderir. Aynı anda tek kontrol çalışır.
let tupKilit = Promise.resolve();
function tupKontrol() {
  const is = tupKilit.then(async () => {
    const alici = D.mail && D.mail.alici;
    if (!alici || !D.tupler.length) return { ok: true, gonderilen: 0 };
    let degisti = false, hata = null, gonderilen = 0;
    const kayit = D.tupler.filter(t => t.tarih && +t.yil > 0 && t.kayitMail !== kayitAnahtar(t));
    if (kayit.length) {
      const r = await mailGonder({ to: alici, ...kayitMetni(kayit) });
      if (r.ok) { kayit.forEach(t => t.kayitMail = kayitAnahtar(t)); degisti = true; gonderilen += kayit.length; } else hata = r.hata;
    }
    const liste = D.tupler.map(t => ({ t, d: tupDurum(t) })).filter(x => x.d.n && (x.d.cls === 'yak' || x.d.cls === 'gec') && !(x.t.bildirim && x.t.bildirim[x.d.n]));
    if (liste.length && !hata) {
      const r = await mailGonder({ to: alici, ...bildirimMetni(liste) });
      if (r.ok) { const z = Date.now(); liste.forEach(({ t, d }) => { t.bildirim = t.bildirim || {}; t.bildirim[d.n] = z; }); degisti = true; gonderilen += liste.length; } else hata = r.hata;
    }
    if (degisti) { D.surum++; D.guncelleme = new Date().toISOString(); yaz(); }
    return hata ? { ok: false, hata } : { ok: true, gonderilen };
  });
  tupKilit = is.catch(() => {});
  return is;
}

// Gönderim işaretleri (kayitMail, bildirim) sunucuda kalır; eski bir tarayıcı kaydı bunları silemez → tekrar e-posta gitmez
function isaretleriKoru(gelen) {
  const eski = new Map(D.tupler.map(t => [t.id, t]));
  for (const t of gelen) {
    const e = t && eski.get(t.id); if (!e) continue;
    t.bildirim = { ...(e.bildirim || {}), ...(t.bildirim || {}) };
    if (e.kayitMail && e.kayitMail === kayitAnahtar(t)) t.kayitMail = e.kayitMail;
  }
  return gelen;
}

// ================= Yardımcılar =================
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const IZINLI = ['/app/', '/node_modules/xlsx/dist/', '/node_modules/pdfjs-dist/build/']; // yalnız bunlar dışarı açılır

function json(res, kod, obj) {
  res.writeHead(kod, { 'Content-Type': TUR['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function govdeOku(req, sinir = 100 * 1024 * 1024) {
  return new Promise((ok, hata) => {
    const parcalar = []; let boy = 0;
    req.on('data', p => { boy += p.length; if (boy > sinir) { hata(new Error('çok büyük')); req.destroy(); } else parcalar.push(p); });
    req.on('end', () => ok(Buffer.concat(parcalar).toString('utf8')));
    req.on('error', hata);
  });
}
function dosyaGonder(res, yol) {
  fs.stat(yol, (e, st) => {
    if (e || !st.isFile()) return json(res, 404, { hata: 'bulunamadı' });
    res.writeHead(200, { 'Content-Type': TUR[path.extname(yol).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(yol).pipe(res);
  });
}
// Arayüz: index.html'e sunucu verisi ve bağlantı betiği eklenir (index.html'in kendisi değiştirilmez)
function arayuz(res) {
  let html;
  try { html = fs.readFileSync(path.join(KOK, 'app', 'index.html'), 'utf8'); }
  catch (e) { return json(res, 500, { hata: 'app/index.html okunamadı' }); }
  const ilk = JSON.stringify(ortakVeri()).replace(/</g, '\\u003c');
  html = html.replace(/<head>/i, m => m + `\n<script>window.__SUNUCU=${ilk};</script><script src="/sunucu-istemci.js"></script>`);
  res.writeHead(200, { 'Content-Type': TUR['.html'], 'Cache-Control': 'no-store' });
  res.end(html);
}
// Test e-postası kötüye kullanılmasın: saatte en fazla 20
let testSay = [];

// ================= Sunucu =================
const sunucu = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch { return json(res, 400, { hata: 'geçersiz adres' }); }
  const p = decodeURIComponent(url.pathname);
  try {
    if (p === '/' || p === '/app' || p === '/index.html') { res.writeHead(302, { Location: '/app/' }); return res.end(); }
    if (p === '/app/' || p === '/app/index.html') return arayuz(res);
    if (p === '/sunucu-istemci.js') return dosyaGonder(res, path.join(KOK, 'sunucu-istemci.js'));

    if (p === '/api/surum' && req.method === 'GET') return json(res, 200, { surum: D.surum, guncelleme: D.guncelleme });
    if (p === '/api/veri' && req.method === 'GET') return json(res, 200, ortakVeri());
    if (p === '/api/veri' && req.method === 'PUT') {
      const g = JSON.parse(await govdeOku(req));
      if (!Array.isArray(g.costs) || !Array.isArray(g.kaynaklar)) return json(res, 400, { hata: 'eksik veri' });
      if (g.tabanSurum !== D.surum) return json(res, 409, { hata: 'çakışma', surum: D.surum });
      D = { surum: D.surum + 1, costs: g.costs, kaynaklar: g.kaynaklar,
            tupler: Array.isArray(g.tupler) ? isaretleriKoru(g.tupler) : D.tupler,
            mail: g.mail && typeof g.mail === 'object' ? g.mail : D.mail,
            gomulu: g.gomulu ?? D.gomulu, guncelleme: new Date().toISOString() };
      yaz();
      console.log(`[veri] ${zaman()} · ${req.socket.remoteAddress} · sürüm ${D.surum} · ${D.costs.length} fiyat · ${D.tupler.length} tüp`);
      return json(res, 200, { surum: D.surum });
    }
    if (p === '/api/kurlar' && req.method === 'GET') return json(res, 200, await kurlariAl());

    // --- E-posta ayarları (şifre geri gönderilmez)
    if (p === '/api/mail-ayar' && req.method === 'GET') {
      const a = mailAyarOku();
      return json(res, 200, { host: a.host || '', port: a.port || '', secure: !!a.secure, kullanici: a.kullanici || '', gonderen: a.gonderen || '', sifreVar: !!a.sifre, acilis: true });
    }
    if (p === '/api/mail-ayar' && req.method === 'PUT') {
      const y = JSON.parse(await govdeOku(req, 64 * 1024)), eski = mailAyarOku();
      const yeni = { host: String(y.host || '').trim(), port: +y.port || 587, secure: !!y.secure,
                     kullanici: String(y.kullanici || '').replace(/\s+/g, ''), gonderen: String(y.gonderen || '').trim(),
                     sifre: y.sifre ? Buffer.from(sifreDuzelt(y.sifre, y.host), 'utf8').toString('base64') : eski.sifre };
      fs.writeFileSync(MAIL_AYAR, JSON.stringify(yeni));
      console.log(`[e-posta] ${zaman()} · ayarlar güncellendi (${req.socket.remoteAddress})`);
      return json(res, 200, { ok: true });
    }
    // --- E-posta gönder: test e-postası doğrudan gider; tüp e-postalarını sunucu kendi kaydına göre gönderir
    if (p === '/api/mail-gonder' && req.method === 'POST') {
      const m = JSON.parse(await govdeOku(req, 2 * 1024 * 1024));
      if (/Test e-postası/i.test(m.subject || '')) {
        testSay = testSay.filter(z => Date.now() - z < 3600e3);
        if (testSay.length >= 20) return json(res, 429, { ok: false, hata: 'Çok fazla test e-postası, biraz sonra deneyin' });
        testSay.push(Date.now());
        return json(res, 200, await mailGonder({ to: String(m.to || ''), subject: m.subject, html: m.html, text: m.text }));
      }
      return json(res, 200, await tupKontrol());
    }

    if (req.method === 'GET' && IZINLI.some(k => p.startsWith(k)) && !p.includes('..')) return dosyaGonder(res, path.join(KOK, p));
    json(res, 404, { hata: 'bulunamadı' });
  } catch (e) {
    console.error('[hata]', p, e.message);
    if (!res.headersSent) json(res, 500, { hata: e.message });
  }
});

sunucu.on('error', e => {
  if (e.code === 'EADDRINUSE') console.error(`\n${PORT} numaralı port kullanımda. Sunucu zaten açık olabilir (otomatik başlatma kuruluysa arka planda çalışıyordur).\n`);
  else console.error(e);
  process.exit(1);
});

sunucu.listen(PORT, '0.0.0.0', () => {
  const ipler = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
  console.log(`\n  HakYapı Tedarik sunucusu çalışıyor (${zaman()})`);
  console.log(`  Bu bilgisayardan : http://localhost:${PORT}`);
  console.log(`  Ofisten          : http://${os.hostname()}:${PORT}`);
  for (const ip of ipler) console.log(`                     http://${ip}:${PORT}`);
  console.log(`  Kayıtlı          : ${D.costs.length} fiyat · ${D.tupler.length} tüp · veri: ${VERI}`);
  console.log('  Kapatmak için bu pencerede Ctrl+C\n');
  // Tüp hatırlatmaları: açılıştan kısa süre sonra ve saatte bir (tarayıcı açık olmasa da)
  const kontrol = () => tupKontrol().then(r => { if (!r.ok) console.error('[tüp] kontrol:', r.hata); }).catch(e => console.error('[tüp]', e.message));
  setTimeout(kontrol, 15000);
  setInterval(kontrol, TUP_KONTROL_ARALIK);
});
