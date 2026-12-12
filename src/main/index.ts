// Proceso principal de Electron: ventana segura, sin conexiones externas.
// La base de datos local (SQLite con sql.js), los respaldos cifrados y la IA opcional se agregan
// cuando se confirme la propuesta de arquitectura (docs/ARQUITECTURA.md).
import { app, BrowserWindow, ipcMain, session, shell } from 'electron';
import path from 'node:path';

// Permite aislar los datos en pruebas automatizadas.
if (process.env.FINANZASOS_USER_DATA) app.setPath('userData', process.env.FINANZASOS_USER_DATA);

// Interfaz en español de México (formato de fechas y números de los controles nativos).
app.commandLine.appendSwitch('lang', 'es-MX');

let win: BrowserWindow | null = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'FINANZAS OS',
    backgroundColor: '#06222e',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // El corrector ortográfico de Chromium descarga diccionarios de Google: se desactiva para no conectarse a nada.
      spellcheck: false,
    },
  });
  win.once('ready-to-show', () => win?.show());
  // Enlaces externos en el navegador del sistema; la app nunca navega fuera de sí misma.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://') && !url.startsWith(process.env.ELECTRON_RENDERER_URL ?? '__')) e.preventDefault();
  });
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL);
  else win.loadFile(path.join(__dirname, '../renderer/index.html'));
}

function handle(channel: string, fn: (...args: unknown[]) => unknown) {
  ipcMain.handle(channel, async (_e, ...args) => {
    try {
      return { ok: true, data: await fn(...args) };
    } catch (err) {
      console.error(`[${channel}]`, err);
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
}

app.whenReady().then(() => {
  // Sin telemetría ni conexiones: se bloquea cualquier petición de red que no sea a archivos de la propia app.
  session.defaultSession.webRequest.onBeforeRequest((details, cb) => {
    const u = details.url;
    const local = u.startsWith('file://') || u.startsWith('devtools://') || u.startsWith('data:') || (process.env.ELECTRON_RENDERER_URL && u.startsWith(process.env.ELECTRON_RENDERER_URL)) || u.startsWith('ws://localhost');
    cb({ cancel: !local });
  });
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  session.defaultSession.setSpellCheckerEnabled(false);

  handle('app:info', () => ({ version: app.getVersion(), userData: app.getPath('userData') }));
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
