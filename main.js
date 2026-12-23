// HakYapı Tedarik - Electron ana süreci (Windows masaüstü uygulaması)
const { app, BrowserWindow, Menu, shell, ipcMain, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');

// Uygulamanın eski adı "Sistek Tedarik" idi. O adla kurulmuş bilgisayarlarda veri klasörü (fiyatlar, sepet,
// e-posta ayarı) kaybolmasın diye eski klasör varsa aynen kullanılmaya devam eder.
const eskiVeri = path.join(app.getPath('appData'), 'Sistek Tedarik');
if (fs.existsSync(eskiVeri)) app.setPath('userData', eskiVeri);

// Döviz kurları kur.js içinde (ofis sunucusu da aynı dosyayı kullanır)
const { kurlariAl } = require('./kur');
ipcMain.handle('kurlar', () => kurlariAl());

// ---- E-posta bildirimleri (yangın söndürme tüpü değişimine 3 ay kala) ----
// SMTP ayarları bu bilgisayarda userData/eposta-ayar.json içinde; şifre Windows şifrelemesiyle (safeStorage) saklanır.
const ayarYolu = () => path.join(app.getPath('userData'), 'eposta-ayar.json');
function ayarOku() { try { return JSON.parse(fs.readFileSync(ayarYolu(), 'utf8')); } catch (e) { return {}; } }
function sifreCoz(a) {
  if (!a.sifre) return '';
  try {
    const b = Buffer.from(a.sifre, 'base64');
    return a.sifreSifreli && safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(b) : b.toString('utf8');
  } catch (e) { return ''; }
}
ipcMain.handle('mail-ayar-oku', () => {
  const a = ayarOku();
  return { host: a.host || '', port: a.port || '', secure: !!a.secure, kullanici: a.kullanici || '', gonderen: a.gonderen || '',
           sifreVar: !!a.sifre, acilis: app.getLoginItemSettings().openAtLogin };
});
ipcMain.handle('mail-ayar-kaydet', (e, y) => {
  const eski = ayarOku();
  const yeni = { host: String(y.host || '').trim(), port: +y.port || 587, secure: !!y.secure,
                 kullanici: String(y.kullanici || '').trim(), gonderen: String(y.gonderen || '').trim() };
  if (y.sifre) {
    const sifrele = safeStorage.isEncryptionAvailable();
    yeni.sifre = (sifrele ? safeStorage.encryptString(y.sifre) : Buffer.from(y.sifre, 'utf8')).toString('base64');
    yeni.sifreSifreli = sifrele;
  } else { yeni.sifre = eski.sifre; yeni.sifreSifreli = eski.sifreSifreli; }
  fs.writeFileSync(ayarYolu(), JSON.stringify(yeni));
  if (typeof y.acilis === 'boolean') app.setLoginItemSettings({ openAtLogin: y.acilis });
  return { ok: true };
});
ipcMain.handle('mail-gonder', async (e, m) => {
  const a = ayarOku();
  if (!a.host || !a.kullanici || !a.sifre) return { ok: false, hata: 'E-posta (SMTP) ayarları eksik — Bildirim ayarlarını doldurun' };
  try {
    const nodemailer = require('nodemailer');
    const t = nodemailer.createTransport({ host: a.host, port: a.port || 587, secure: !!a.secure,
                                           auth: { user: a.kullanici, pass: sifreCoz(a) } });
    await t.sendMail({ from: a.gonderen ? `"${a.gonderen}" <${a.kullanici}>` : a.kullanici,
                       to: m.to, subject: m.subject, html: m.html, text: m.text });
    return { ok: true };
  } catch (err) { return { ok: false, hata: err.message }; }
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 640,
    title: 'HakYapı Tedarik',
    backgroundColor: '#1E1C1B',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.loadFile(path.join(__dirname, 'app', 'index.html'));

  // F12: geliştirici araçlarını aç/kapat (hata ayıklama için)
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
  });

  // Dış bağlantılar varsayılan tarayıcıda açılsın
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

Menu.setApplicationMenu(null);

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
