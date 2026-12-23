// HakYapı Tedarik — tarayıcı tarafı sunucu bağlantısı (sunucu.js tarafından index.html'e eklenir)
// index.html verileri localStorage'a yazar; bu dosya o yazmaları yakalar:
//  - fiyatlar, yüklemeler, yangın söndürme tüpleri, bildirim alıcıları → ofis sunucusuna, herkes için ortak
//  - ürün listesi, sepet, kur → bu tarayıcıda, kişiye özel
// Başka bir kullanıcı ortak veriyi değiştirirse birkaç saniye içinde ekrana yansır.
// window.sistek (Electron'daki köprü) burada sunucu adresleriyle sağlanır: kurlar, e-posta ayarları, e-posta gönderimi.
(function () {
  const SRV = window.__SUNUCU; if (!SRV) return;
  const KEY = 'sistek-tedarik-v2', YEREL = KEY + '-yerel', GOMULU = 'sistek-gomulu-yedek';
  const ORTAK = ['costs', 'kaynaklar', 'tupler', 'mail'];   // sunucuda tutulan alanlar
  const KISISEL = ['selected', 'sepet', 'kur'];             // tarayıcıda kalan alanlar
  const gercek = window.localStorage;
  const yerelOku = k => { try { return gercek.getItem(k); } catch (e) { return null; } };
  const yerelYaz = (k, v) => { try { gercek.setItem(k, v); } catch (e) {} };

  const ortakAl = d => ({ costs: d.costs || [], kaynaklar: d.kaynaklar || [], tupler: d.tupler || [], mail: d.mail || {}, gomulu: d.gomulu || null });
  let surum = SRV.surum;
  let ortak = ortakAl(SRV);
  let sonGonderilen = JSON.stringify(ortak);
  let bekleyen = null, gonderiliyor = null;

  const mesaj = m => { try { if (typeof toast === 'function') toast(m); } catch (e) {} };
  const sunucuDurum = (ok) => {
    let el = document.getElementById('sunucuDurum');
    if (!el) {
      el = document.createElement('div'); el.id = 'sunucuDurum';
      el.style.cssText = 'position:fixed;left:50%;bottom:62px;transform:translateX(-50%);z-index:9999;padding:7px 14px;border-radius:8px;background:#C42B1C;color:#fff;font:600 13px "Segoe UI",system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);display:none';
      el.textContent = 'Sunucuya bağlanılamıyor — değişiklikler kaydedilmiyor. Sunucu bilgisayarının açık olduğundan emin olun.';
      (document.body || document.documentElement).appendChild(el);
    }
    el.style.display = ok ? 'none' : 'block';
  };
  // Sunucuda "Windows açıldığında başlat" seçeneği anlamsız (sunucu kendisi otomatik başlar) → gizle
  const stil = document.createElement('style');
  stil.textContent = 'label:has(#mAcilis){display:none!important}';
  document.head.appendChild(stil);

  // ---- Ekrana uygula (index.html'deki genel değişkenler: S, grupTuret, renderAll)
  function ekranaUygula(d) {
    ortak = ortakAl(d); surum = d.surum;
    try {
      S.costs = ortak.costs.map(c => ({ pb: 'TRY', ...c }));
      S.kaynaklar = ortak.kaynaklar;
      S.tupler = ortak.tupler;
      S.mail = { alici: '', ...ortak.mail };
      if (typeof grupTuret === 'function') for (const c of S.costs) if (!c.grup) c.grup = grupTuret(c.urun);
      ortak.costs = S.costs;
      if (typeof renderAll === 'function') renderAll();
    } catch (e) { console.warn('Ekran güncellenemedi', e); }
    sonGonderilen = JSON.stringify(ortak);
  }
  async function sunucudanAl() {
    const r = await fetch('/api/veri', { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  // ---- Çakışma: taban (son ortak hal) → yerel (bu kullanıcı) değişikliklerini sv (sunucudaki güncel hal) üzerine uygula
  // Alan sırasından bağımsız karşılaştırma ({a,b} ile {b,a} aynı sayılır)
  const duz = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.keys(v).sort().reduce((o, a) => (o[a] = v[a], o), {}) : v);
  function listeBirlestir(taban, yerel, sv, anahtar) {
    const tMap = new Map(taban.map(x => [anahtar(x), duz(x)]));
    const yMap = new Map(yerel.map(x => [anahtar(x), x]));
    const sonuc = new Map(sv.map(x => [anahtar(x), x]));
    for (const [k, x] of yMap) if (tMap.get(k) !== duz(x)) sonuc.set(k, x); // eklenen / değişen
    for (const k of tMap.keys()) if (!yMap.has(k)) sonuc.delete(k);                     // silinen
    return [...sonuc.values()];
  }
  function birlestir(taban, yerel, sv) {
    return {
      costs: listeBirlestir(taban.costs, yerel.costs, sv.costs || [], c => c.firma + '||' + c.urun),
      kaynaklar: listeBirlestir(taban.kaynaklar, yerel.kaynaklar, sv.kaynaklar || [], k => k.id),
      tupler: listeBirlestir(taban.tupler, yerel.tupler, sv.tupler || [], t => t.id),
      mail: duz(yerel.mail) !== duz(taban.mail) ? yerel.mail : (sv.mail || {}),
      gomulu: yerel.gomulu || sv.gomulu
    };
  }

  // ---- Sunucuya gönder
  async function gonderIc() {
    const govde = JSON.stringify(ortak);
    if (govde === sonGonderilen) return;
    try {
      const r = await fetch('/api/veri', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tabanSurum: surum, ...ortak }) });
      if (r.status === 409) {
        // Başka biri araya girdi: bu kullanıcının değişikliklerini güncel verinin üzerine uygula ve tekrar gönder
        const taban = JSON.parse(sonGonderilen), sv = await sunucudanAl();
        const b = birlestir(taban, ortak, sv);
        ekranaUygula({ ...b, surum: sv.surum });
        sonGonderilen = JSON.stringify(ortakAl(sv));
        return gonderIc();
      }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      surum = (await r.json()).surum; sonGonderilen = govde;
      sunucuDurum(true);
    } catch (e) {
      console.warn('Sunucuya kaydedilemedi', e); sunucuDurum(false);
      bekleyen = setTimeout(gonder, 5000); // bağlantı gelince tekrar dene
    }
  }
  function gonder() {
    bekleyen = null;
    if (gonderiliyor) return gonderiliyor.then(gonder);
    gonderiliyor = gonderIc().finally(() => { gonderiliyor = null; });
    return gonderiliyor;
  }
  const gonderPlanla = () => { clearTimeout(bekleyen); bekleyen = setTimeout(gonder, 400); };
  async function hemenGonder() { clearTimeout(bekleyen); bekleyen = null; await gonder(); }

  // ---- Electron köprüsünün sunucu karşılığı
  const api = (yol, yontem, veri) => fetch(yol, { method: yontem || 'GET', cache: 'no-store',
    headers: veri ? { 'Content-Type': 'application/json' } : undefined, body: veri ? JSON.stringify(veri) : undefined })
    .then(r => r.json()).catch(e => ({ ok: false, hata: 'Sunucuya ulaşılamadı: ' + e.message }));
  window.sistek = {
    kurlar: () => api('/api/kurlar'),
    mailAyarOku: () => api('/api/mail-ayar'),
    mailAyarKaydet: (a) => api('/api/mail-ayar', 'PUT', a),
    // Tüp e-postalarını sunucu ortak kayda göre gönderir; önce bu tarayıcıdaki son değişiklikler sunucuya iletilir
    mailGonder: async (m) => {
      await hemenGonder();
      const r = await api('/api/mail-gonder', 'POST', m);
      try { const d = await sunucudanAl(); if (d.surum !== surum) ekranaUygula(d); } catch (e) {}
      return r;
    }
  };

  // ---- localStorage yerine geçen depo
  const depo = {
    getItem(k) {
      if (k === KEY) {
        if (!ortak.costs.length && !ortak.gomulu && !yerelOku(YEREL)) return null; // ilk açılış
        let yerel = {}; try { yerel = JSON.parse(yerelOku(YEREL) || '{}'); } catch (e) {}
        return JSON.stringify({ ...yerel, costs: ortak.costs, kaynaklar: ortak.kaynaklar, tupler: ortak.tupler, mail: ortak.mail });
      }
      if (k === GOMULU) return ortak.gomulu;
      return yerelOku(k);
    },
    setItem(k, v) {
      v = String(v);
      if (k === KEY) {
        const d = JSON.parse(v), kisisel = {};
        for (const a of KISISEL) kisisel[a] = d[a];
        yerelYaz(YEREL, JSON.stringify(kisisel));
        for (const a of ORTAK) if (d[a] !== undefined) ortak[a] = d[a];
        return gonderPlanla();
      }
      if (k === GOMULU) { ortak.gomulu = v; return gonderPlanla(); }
      yerelYaz(k, v);
    },
    removeItem(k) { try { gercek.removeItem(k); } catch (e) {} },
    clear() { try { gercek.clear(); } catch (e) {} },
    key(i) { try { return gercek.key(i); } catch (e) { return null; } },
    get length() { try { return gercek.length; } catch (e) { return 0; } }
  };
  Object.defineProperty(window, 'localStorage', { value: depo, configurable: true });

  // ---- Diğer kullanıcıların değişikliklerini izle
  setInterval(async () => {
    if (bekleyen || gonderiliyor || document.hidden) return;
    try {
      const r = await fetch('/api/surum', { cache: 'no-store' });
      const { surum: s } = await r.json();
      sunucuDurum(true);
      if (s !== surum && !bekleyen && !gonderiliyor) {
        const d = await sunucudanAl();
        if (bekleyen || gonderiliyor) return;
        const fiyatDegisti = JSON.stringify(d.costs) !== JSON.stringify(ortak.costs);
        ekranaUygula(d);
        if (fiyatDegisti) mesaj('Fiyatlar başka bir kullanıcı tarafından güncellendi');
      }
    } catch (e) { sunucuDurum(false); }
  }, 8000);
  window.addEventListener('beforeunload', e => { if (bekleyen || gonderiliyor) { e.preventDefault(); e.returnValue = ''; } });
})();
