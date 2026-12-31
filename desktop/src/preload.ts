import { contextBridge, ipcRenderer } from 'electron';

const versionArg = process.argv.find((arg) => arg.startsWith('--kladde-version='));
const version = versionArg ? versionArg.slice('--kladde-version='.length) : '0.0.0';

contextBridge.exposeInMainWorld('kladdeDesktop', {
  isDesktop: true,
  version,
  selectDirectory: (): Promise<string | null> => ipcRenderer.invoke('kladde:select-directory'),
  openFolder: (dirPath: string): Promise<void> => ipcRenderer.invoke('kladde:open-folder', dirPath)
});
