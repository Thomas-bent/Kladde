import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appSettingsSchema, DEFAULT_APP_SETTINGS, type AppSettings } from '@kladde/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// server/src/services -> repo root is 3 levels up
export const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

let customSettingsPath: string | null = null;

export function setSettingsFilePathForTests(filePath: string | null): void {
  customSettingsPath = filePath;
}

export function getSettingsFilePath(): string {
  const envPath = process.env.KLADDE_SETTINGS_PATH?.trim();
  return customSettingsPath ?? (envPath ? path.resolve(envPath) : path.join(REPO_ROOT, 'app-settings.json'));
}

export async function writeFileAtomic(targetPath: string, content: string | Buffer): Promise<void> {
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, content);
  await fs.rename(tmpPath, targetPath);
}

export async function loadSettings(): Promise<AppSettings> {
  const envDefaultRoot = process.env.KLADDE_DEFAULT_PROJECTS_DIR?.trim();
  const defaultRoot = envDefaultRoot ? path.resolve(envDefaultRoot) : path.join(REPO_ROOT, 'projects');
  const filePath = getSettingsFilePath();

  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    const merged: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      ...parsed,
      projectsRootDir:
        typeof parsed.projectsRootDir === 'string' && parsed.projectsRootDir.trim()
          ? path.resolve(parsed.projectsRootDir)
          : defaultRoot,
      styleConfig: {
        ...DEFAULT_APP_SETTINGS.styleConfig,
        ...(parsed.styleConfig ?? {}),
        categories: {
          ...DEFAULT_APP_SETTINGS.styleConfig.categories,
          ...(parsed.styleConfig?.categories ?? {})
        }
      },
      languageTool: {
        ...DEFAULT_APP_SETTINGS.languageTool,
        ...(parsed.languageTool ?? {})
      }
    };
    const validated = appSettingsSchema.parse(merged);
    await fs.mkdir(validated.projectsRootDir, { recursive: true });
    return validated;
  } catch {
    const fallback: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      projectsRootDir: defaultRoot
    };
    await fs.mkdir(fallback.projectsRootDir, { recursive: true });
    return fallback;
  }
}

export async function saveSettings(input: Partial<AppSettings>): Promise<AppSettings> {
  const current = await loadSettings();
  const merged: AppSettings = {
    ...current,
    ...input,
    projectsRootDir: input.projectsRootDir?.trim()
      ? path.resolve(input.projectsRootDir.trim())
      : current.projectsRootDir,
    styleConfig: input.styleConfig
      ? {
          ...current.styleConfig,
          ...input.styleConfig,
          categories: {
            ...current.styleConfig.categories,
            ...(input.styleConfig.categories ?? {})
          }
        }
      : current.styleConfig,
    languageTool: input.languageTool
      ? {
          ...current.languageTool,
          ...input.languageTool
        }
      : current.languageTool
  };

  const validated = appSettingsSchema.parse(merged);
  await fs.mkdir(validated.projectsRootDir, { recursive: true });
  await writeFileAtomic(getSettingsFilePath(), JSON.stringify(validated, null, 2));
  return validated;
}
