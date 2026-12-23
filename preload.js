// Arayüze yalnızca gerekli işlemleri açar (güvenli köprü)
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('sistek', {
  kurlar: () => ipcRenderer.invoke('kurlar'),
  mailAyarOku: () => ipcRenderer.invoke('mail-ayar-oku'),
  mailAyarKaydet: (a) => ipcRenderer.invoke('mail-ayar-kaydet', a),
  mailGonder: (m) => ipcRenderer.invoke('mail-gonder', m)
});
