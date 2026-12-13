// Proceso principal de Electron: ventana segura, base de datos local y archivos (respaldos); sin conexiones externas.
import { app, BrowserWindow, dialog, ipcMain, safeStorage, session, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import initSqlJs from 'sql.js';
import { abrirArchivo } from './db';
import { crearManejadores } from '../shared/db/canales';
import type { LocalDB } from '../shared/db/localdb';
import { preguntarClaude } from '../shared/ia/cliente';
import { MODELO_IA, SISTEMA_IA, type PeticionIa } from '../shared/ia/resumen';

// Permite aislar los datos en pruebas automatizadas.
if (process.env.FINANZASOS_USER_DATA) app.setPath('userData', process.env.FINANZASOS_USER_DATA);

// Interfaz en español de México (formato de fechas y números de los controles nativos).
app.commandLine.appendSwitch('lang', 'es-MX');

let win: BrowserWindow | null = null;
let db: LocalDB;
const dirDatos = () => path.join(app.getPath('userData'), 'datos');
const MAX_ARCHIVO = 50 * 1024 * 1024;
// Clave de la API de Anthropic (asistente opcional): cifrada con el llavero del sistema, fuera de la base y de los respaldos.
const archivoClaveIa = () => path.join(app.getPath('userData'), 'ia-clave.bin');
const cifradoSeguro = () => safeStorage.isEncryptionAvailable() && !(process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text');

// Una sola instancia: dos procesos escribiendo el mismo archivo perderían datos.
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

async function iniciarDatos() {
  const wasm = require.resolve('sql.js/dist/sql-wasm.wasm').replace('app.asar', 'app.asar.unpacked');
  const SQL = await initSqlJs({ wasmBinary: fs.readFileSync(wasm) as unknown as ArrayBuffer });
  db = abrirArchivo(SQL, path.join(dirDatos(), 'finanzas.db'));
  await db.esperarGuardado();
}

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

app.whenReady().then(async () => {
  // El corrector ortográfico de Chromium descarga diccionarios de Google (redirector.gvt1.com) aunque la
  // ventana lo tenga desactivado: sin idiomas y con la descarga apuntando a una dirección local inexistente.
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setSpellCheckerLanguages([]);
  session.defaultSession.setSpellCheckerDictionaryDownloadURL('http://127.0.0.1:9/');
  // Sin telemetría ni conexiones: se bloquea cualquier petición de red que no sea a archivos de la propia app.
  session.defaultSession.webRequest.onBeforeRequest((details, cb) => {
    const u = details.url;
    const local = u.startsWith('file://') || u.startsWith('devtools://') || u.startsWith('data:') || (process.env.ELECTRON_RENDERER_URL && u.startsWith(process.env.ELECTRON_RENDERER_URL)) || u.startsWith('ws://localhost');
    cb({ cancel: !local });
  });
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));

  try {
    await iniciarDatos();
  } catch (e) {
    dialog.showErrorBox('FINANZAS OS no pudo abrir tus datos', `${e instanceof Error ? e.message : String(e)}\n\nTu archivo no se modificó. Carpeta de datos: ${dirDatos()}`);
    app.quit();
    return;
  }
  for (const [canal, fn] of Object.entries(crearManejadores(db))) handle(canal, fn as (...a: unknown[]) => unknown);
  handle('app:info', () => ({ version: app.getVersion(), carpetaDatos: dirDatos() }));
  // Archivos (respaldos y exportaciones): siempre con el diálogo del sistema; la interfaz nunca toca rutas.
  handle('archivo:guardar', async (bytes, nombre, extension) => {
    const r = await dialog.showSaveDialog(win!, { defaultPath: String(nombre), filters: [{ name: String(extension).toUpperCase(), extensions: [String(extension)] }] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, bytes as Uint8Array);
    return path.basename(r.filePath);
  });
  handle('archivo:abrir', async (extensiones, nombreFiltro) => {
    const r = await dialog.showOpenDialog(win!, { properties: ['openFile'], filters: [{ name: String(nombreFiltro ?? 'Respaldo'), extensions: extensiones as string[] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    if (fs.statSync(r.filePaths[0]).size > MAX_ARCHIVO) throw new Error('El archivo es demasiado grande.');
    return { nombre: path.basename(r.filePaths[0]), bytes: new Uint8Array(fs.readFileSync(r.filePaths[0])) };
  });
  // Asistente con IA (opcional): la llamada sale de aquí, nunca de la ventana, y solo a api.anthropic.com.
  handle('ia:estado', () => ({ configurada: fs.existsSync(archivoClaveIa()), cifradoDisponible: cifradoSeguro() }));
  handle('ia:guardarClave', (clave) => {
    const c = String(clave ?? '').trim();
    if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(c)) throw new Error('Esa no parece una clave de la API de Anthropic (empieza con sk-ant-).');
    if (!cifradoSeguro()) throw new Error('Este equipo no tiene un llavero seguro disponible para cifrar la clave; no se guardó.');
    fs.writeFileSync(archivoClaveIa(), safeStorage.encryptString(c), { mode: 0o600 });
    return true;
  });
  handle('ia:borrarClave', () => {
    if (fs.existsSync(archivoClaveIa())) fs.unlinkSync(archivoClaveIa());
    return true;
  });
  handle('ia:preguntar', async (peticion) => {
    const p = peticion as PeticionIa;
    // La ventana no puede cambiar el modelo ni las instrucciones del asistente.
    if (!p || p.modelo !== MODELO_IA || p.sistema !== SISTEMA_IA || typeof p.mensaje !== 'string' || p.mensaje.length > 40_000) throw new Error('Petición no válida.');
    if (!fs.existsSync(archivoClaveIa())) throw new Error('Primero guarda tu clave de la API de Anthropic.');
    return preguntarClaude(safeStorage.decryptString(fs.readFileSync(archivoClaveIa())), p, false);
  });
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
