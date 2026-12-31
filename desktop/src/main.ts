import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, dialog, ipcMain, Menu, shell, type MenuItemConstructorOptions } from 'electron';
import { startDesktopServer, type DesktopServerHandle } from './server.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..', '..');
const CLIENT_DIST_DIR = path.join(APP_ROOT, 'client', 'dist');
const ICON_PATH = path.join(__dirname, '..', 'assets', 'icon.png');
const PRELOAD_PATH = path.join(__dirname, 'preload.cjs');

let serverHandle: DesktopServerHandle | null = null;
let mainWindow: BrowserWindow | null = null;
let isClosingServer = false;

function isExternalHttpUrl(rawUrl: string, serverOrigin: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return parsed.origin !== serverOrigin;
  } catch {
    return false;
  }
}

function createWindow(serverUrl: string): BrowserWindow {
  const serverOrigin = new URL(serverUrl).origin;
  const win = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    title: 'Kladde',
    icon: ICON_PATH,
    backgroundColor: '#f3efe6',
    frame: false,
    autoHideMenuBar: true,
    thickFrame: true,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: [`--kladde-version=${app.getVersion()}`]
    }
  });

  win.setMenuBarVisibility(false);
  win.removeMenu();

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;

    const hasPrimaryMod = input.control || input.meta;
    const key = input.key.toLowerCase();

    if (key === 'f5' && !hasPrimaryMod && !input.alt) {
      event.preventDefault();
      if (input.shift) {
        win.webContents.reloadIgnoringCache();
      } else {
        win.webContents.reload();
      }
      return;
    }

    if (hasPrimaryMod && !input.alt && key === 'r') {
      event.preventDefault();
      if (input.shift) {
        win.webContents.reloadIgnoringCache();
      } else {
        win.webContents.reload();
      }
      return;
    }

    if (hasPrimaryMod && !input.alt && (input.key === '=' || input.key === '+' || input.code === 'NumpadAdd')) {
      event.preventDefault();
      win.webContents.setZoomLevel(Math.min(win.webContents.getZoomLevel() + 0.5, 5));
      return;
    }

    if (hasPrimaryMod && !input.alt && (input.key === '-' || input.key === '_' || input.code === 'NumpadSubtract')) {
      event.preventDefault();
      win.webContents.setZoomLevel(Math.max(win.webContents.getZoomLevel() - 0.5, -5));
      return;
    }

    if (hasPrimaryMod && !input.alt && !input.shift && (input.key === '0' || input.code === 'Numpad0')) {
      event.preventDefault();
      win.webContents.setZoomLevel(0);
      return;
    }

    if (!app.isPackaged && hasPrimaryMod && input.shift && !input.alt && key === 'i') {
      event.preventDefault();
      win.webContents.toggleDevTools();
    }
  });

  win.on('maximize', () => {
    if (!win.isDestroyed()) {
      win.webContents.send('kladde:window-maximized', true);
    }
  });

  win.on('unmaximize', () => {
    if (!win.isDestroyed()) {
      win.webContents.send('kladde:window-maximized', false);
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternalHttpUrl(url, serverOrigin) || url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (isExternalHttpUrl(url, serverOrigin)) {
      event.preventDefault();
      void shell.openExternal(url);
    }
  });

  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  void win.loadURL(serverUrl);
  return win;
}

function buildMacAppMenu(serverUrl: string): Menu {
  const template: MenuItemConstructorOptions[] = [
    {
      label: 'Kladde',
      submenu: [
        {
          label: 'Über Kladde',
          click: () => {
            const parent = BrowserWindow.getFocusedWindow() ?? mainWindow ?? undefined;
            const message = `Kladde v${app.getVersion()}`;
            const detail =
              'Lokales Schreibprogramm für Roman- und Buchprojekte.\n100 % offline, ohne KI, datenschutzfreundlich auf deinem Rechner.';
            if (parent) {
              void dialog.showMessageBox(parent, {
                type: 'info',
                title: 'Über Kladde',
                message,
                detail,
                buttons: ['OK']
              });
            } else {
              void dialog.showMessageBox({
                type: 'info',
                title: 'Über Kladde',
                message,
                detail,
                buttons: ['OK']
              });
            }
          }
        },
        { type: 'separator' },
        {
          label: 'Neues Fenster',
          accelerator: 'Cmd+N',
          click: () => {
            createWindow(serverUrl);
          }
        },
        { type: 'separator' },
        { role: 'quit', label: 'Kladde beenden' }
      ]
    },
    {
      label: 'Bearbeiten',
      submenu: [
        { role: 'undo', label: 'Rückgängig' },
        { role: 'redo', label: 'Wiederholen' },
        { type: 'separator' },
        { role: 'cut', label: 'Ausschneiden' },
        { role: 'copy', label: 'Kopieren' },
        { role: 'paste', label: 'Einfügen' },
        { role: 'delete', label: 'Löschen' },
        { type: 'separator' },
        { role: 'selectAll', label: 'Alles auswählen' }
      ]
    },
    {
      label: 'Ansicht',
      submenu: [
        { role: 'reload', label: 'Neu laden' },
        { role: 'forceReload', label: 'Vollständig neu laden' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Originalgröße' },
        { role: 'zoomIn', label: 'Vergrößern' },
        { role: 'zoomOut', label: 'Verkleinern' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Vollbild' },
        ...(app.isPackaged
          ? []
          : [
              { type: 'separator' as const },
              { role: 'toggleDevTools' as const, label: 'Entwicklerwerkzeuge' }
            ])
      ]
    }
  ];

  return Menu.buildFromTemplate(template);
}

function registerIpcHandlers(): void {
  ipcMain.handle('kladde:window-minimize', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize();
  });

  ipcMain.handle('kladde:window-toggle-maximize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return false;
    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
    return Boolean(win.isMaximized());
  });

  ipcMain.handle('kladde:window-close', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close();
  });

  ipcMain.handle('kladde:window-is-maximized', (event) => {
    return Boolean(BrowserWindow.fromWebContents(event.sender)?.isMaximized());
  });

  ipcMain.handle('kladde:select-directory', async () => {
    const parent = BrowserWindow.getFocusedWindow() ?? mainWindow ?? undefined;
    const options: Electron.OpenDialogOptions = {
      title: 'Projektordner wählen',
      properties: ['openDirectory', 'createDirectory']
    };
    const result = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipcMain.handle('kladde:open-folder', async (_event, dirPath: unknown) => {
    if (typeof dirPath !== 'string' || !dirPath.trim()) {
      throw new Error('Ungültiger Ordnerpfad.');
    }
    const resolved = path.resolve(dirPath.trim());
    const errorMessage = await shell.openPath(resolved);
    if (errorMessage) {
      throw new Error(`Ordner konnte nicht geöffnet werden: ${errorMessage}`);
    }
  });
}

async function bootstrap(): Promise<void> {
  const settingsPath = path.join(app.getPath('userData'), 'app-settings.json');
  const defaultProjectsDir = path.join(app.getPath('documents'), 'Kladde');

  // Set environment variables as early as possible in the main process
  process.env.KLADDE_SETTINGS_PATH = settingsPath;
  process.env.KLADDE_DEFAULT_PROJECTS_DIR = defaultProjectsDir;

  serverHandle = await startDesktopServer({
    clientDistDir: CLIENT_DIST_DIR,
    settingsPath,
    defaultProjectsDir,
    port: 0
  });

  registerIpcHandlers();
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(buildMacAppMenu(serverHandle.url));
  } else {
    Menu.setApplicationMenu(null);
  }
  mainWindow = createWindow(serverHandle.url);
}

async function shutdownServer(): Promise<void> {
  if (!serverHandle || isClosingServer) return;
  isClosingServer = true;
  try {
    await serverHandle.close();
  } catch (err) {
    console.warn('[Kladde Desktop] Fehler beim Beenden des lokalen Servers:', err);
  } finally {
    serverHandle = null;
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.setName('Kladde');

  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    } else if (serverHandle) {
      mainWindow = createWindow(serverHandle.url);
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && serverHandle) {
      mainWindow = createWindow(serverHandle.url);
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('before-quit', () => {
    void shutdownServer();
  });

  void app.whenReady().then(() => {
    bootstrap().catch((err) => {
      const detail = err instanceof Error ? err.message : String(err);
      dialog.showErrorBox('Kladde konnte nicht gestartet werden', detail);
      app.quit();
    });
  });
}
