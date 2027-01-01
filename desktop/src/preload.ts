import { contextBridge, ipcRenderer } from 'electron';

const versionArg = process.argv.find((arg) => arg.startsWith('--kladde-version='));
const version = versionArg ? versionArg.slice('--kladde-version='.length) : '0.0.0';

contextBridge.exposeInMainWorld('kladdeDesktop', {
  isDesktop: true,
  version,
  selectDirectory: (): Promise<string | null> => ipcRenderer.invoke('kladde:select-directory'),
  openFolder: (dirPath: string): Promise<void> => ipcRenderer.invoke('kladde:open-folder', dirPath),
  minimizeWindow: (): Promise<void> => ipcRenderer.invoke('kladde:window-minimize'),
  toggleMaximizeWindow: (): Promise<boolean> => ipcRenderer.invoke('kladde:window-toggle-maximize'),
  closeWindow: (): Promise<void> => ipcRenderer.invoke('kladde:window-close'),
  isWindowMaximized: (): Promise<boolean> => ipcRenderer.invoke('kladde:window-is-maximized'),
  setThemeBackground: (theme: 'light' | 'sepia' | 'dark'): Promise<void> =>
    ipcRenderer.invoke('kladde:set-theme-bg', theme),
  onMaximizedChange: (listener: (maximized: boolean) => void): (() => void) => {
    const wrapped = (_e: unknown, maximized: boolean) => listener(Boolean(maximized));
    ipcRenderer.on('kladde:window-maximized', wrapped);
    return () => {
      ipcRenderer.removeListener('kladde:window-maximized', wrapped);
    };
  }
});
