import type {
  AppSettings,
  LanguageToolMatch,
  ParsedImportBook,
  Pinboard,
  ProjectDatabase,
  ProjectMeta,
  ProjectSummary,
  SceneDocument,
  SceneMeta,
  SearchHit,
  SnapshotMeta,
  TimelineData,
  ChapterMeta
} from '@kladde/shared';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {})
    }
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  getSettings: () => requestJson<AppSettings>('/api/settings'),
  saveSettings: (settings: Partial<AppSettings>) =>
    requestJson<AppSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(settings) }),

  listProjects: () => requestJson<ProjectSummary[]>('/api/projects'),
  createProject: (input: {
    title: string;
    subtitle?: string;
    author?: string;
    language?: 'de' | 'en';
    genre?: string;
    coverColor?: string;
    wordGoal?: number;
    dailyWordGoal?: number;
    templateId?: string;
  }) => requestJson<ProjectMeta>('/api/projects', { method: 'POST', body: JSON.stringify(input) }),
  seedDemoProject: () => requestJson<ProjectMeta>('/api/projects/demo', { method: 'POST' }),
  getProject: (id: string) => requestJson<ProjectMeta>(`/api/projects/${id}`),
  saveProject: (project: ProjectMeta) =>
    requestJson<ProjectMeta>(`/api/projects/${project.id}`, { method: 'PUT', body: JSON.stringify(project) }),
  deleteProject: (id: string) => requestJson<void>(`/api/projects/${id}`, { method: 'DELETE' }),
  duplicateProject: (id: string) => requestJson<ProjectSummary>(`/api/projects/${id}/duplicate`, { method: 'POST' }),

  saveStructure: (projectId: string, chapters: ChapterMeta[]) =>
    requestJson<ProjectMeta>(`/api/projects/${projectId}/structure`, {
      method: 'PUT',
      body: JSON.stringify({ chapters })
    }),
  addChapter: (projectId: string, title: string, summary = '') =>
    requestJson<{ project: ProjectMeta; chapter: ChapterMeta }>(`/api/projects/${projectId}/chapters`, {
      method: 'POST',
      body: JSON.stringify({ title, summary })
    }),
  addScene: (projectId: string, chapterId: string, meta: Partial<SceneMeta> & { title?: string }) =>
    requestJson<{ project: ProjectMeta; sceneMeta: SceneMeta; sceneDoc: SceneDocument }>(
      `/api/projects/${projectId}/scenes`,
      { method: 'POST', body: JSON.stringify({ chapterId, ...meta }) }
    ),
  getScene: (projectId: string, sceneId: string) =>
    requestJson<SceneDocument>(`/api/projects/${projectId}/scenes/${sceneId}`),
  saveScene: (projectId: string, scene: SceneDocument) =>
    requestJson<{ scene: SceneDocument; project: ProjectMeta }>(
      `/api/projects/${projectId}/scenes/${scene.id}`,
      { method: 'PUT', body: JSON.stringify(scene) }
    ),
  deleteScene: (projectId: string, sceneId: string) =>
    requestJson<ProjectMeta>(`/api/projects/${projectId}/scenes/${sceneId}`, { method: 'DELETE' }),

  getTextIndex: (projectId: string) =>
    requestJson<Record<string, string>>(`/api/projects/${projectId}/text-index`),
  searchProject: (projectId: string, query: string) =>
    requestJson<{ hits: SearchHit[] }>(`/api/projects/${projectId}/search`, {
      method: 'POST',
      body: JSON.stringify({ query })
    }),

  getDatabase: (projectId: string) => requestJson<ProjectDatabase>(`/api/projects/${projectId}/database`),
  saveDatabase: (projectId: string, db: ProjectDatabase) =>
    requestJson<ProjectDatabase>(`/api/projects/${projectId}/database`, {
      method: 'PUT',
      body: JSON.stringify(db)
    }),

  getTimeline: (projectId: string) => requestJson<TimelineData>(`/api/projects/${projectId}/timeline`),
  saveTimeline: (projectId: string, timeline: TimelineData) =>
    requestJson<TimelineData>(`/api/projects/${projectId}/timeline`, {
      method: 'PUT',
      body: JSON.stringify(timeline)
    }),

  listBoards: (projectId: string) => requestJson<Pinboard[]>(`/api/projects/${projectId}/boards`),
  saveBoard: (projectId: string, board: Pinboard) =>
    requestJson<Pinboard>(`/api/projects/${projectId}/boards/${board.id}`, {
      method: 'PUT',
      body: JSON.stringify(board)
    }),
  deleteBoard: (projectId: string, boardId: string) =>
    requestJson<void>(`/api/projects/${projectId}/boards/${boardId}`, { method: 'DELETE' }),

  listAssets: (projectId: string) => requestJson<{ assets: string[] }>(`/api/projects/${projectId}/assets`),
  uploadAsset: async (projectId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return requestJson<{ filename: string; url: string }>(`/api/projects/${projectId}/assets`, {
      method: 'POST',
      body: fd
    });
  },

  listSnapshots: (projectId: string) =>
    requestJson<{ snapshots: SnapshotMeta[] }>(`/api/projects/${projectId}/snapshots`),
  createSnapshot: (projectId: string, label: string) =>
    requestJson<SnapshotMeta>(`/api/projects/${projectId}/snapshots`, {
      method: 'POST',
      body: JSON.stringify({ label })
    }),
  restoreSnapshot: (projectId: string, snapId: string) =>
    requestJson<{ restored: string; safetySnapshot: SnapshotMeta }>(
      `/api/projects/${projectId}/snapshots/${snapId}/restore`,
      { method: 'POST', body: JSON.stringify({}) }
    ),
  deleteSnapshot: (projectId: string, snapId: string) =>
    requestJson<void>(`/api/projects/${projectId}/snapshots/${snapId}`, { method: 'DELETE' }),

  downloadDocx: async (
    projectId: string,
    options: { format: 'book' | 'normseite'; includeTitlePage: boolean; includeSceneTitles: boolean; chapterIds?: string[] }
  ) => {
    const res = await fetch(`/api/projects/${projectId}/export/docx`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options)
    });
    if (!res.ok) throw new Error(`DOCX-Export fehlgeschlagen (HTTP ${res.status})`);
    const blob = await res.blob();
    const disp = res.headers.get('Content-Disposition') ?? '';
    const match = disp.match(/filename="([^"]+)"/);
    return { blob, filename: match?.[1] ?? 'manuskript.docx' };
  },

  downloadPdf: async (
    projectId: string,
    options: {
      preset: 'a4' | 'a5' | 'normseite';
      includeTitlePage: boolean;
      includeSceneTitles: boolean;
      chapterIds?: string[];
    }
  ) => {
    const res = await fetch(`/api/projects/${projectId}/export/pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options)
    });
    if (!res.ok) throw new Error(`PDF-Export fehlgeschlagen (HTTP ${res.status})`);
    const blob = await res.blob();
    const disp = res.headers.get('Content-Disposition') ?? '';
    const match = disp.match(/filename="([^"]+)"/);
    return { blob, filename: match?.[1] ?? 'manuskript.pdf' };
  },

  downloadMarkdown: async (
    projectId: string,
    options: { includeFrontmatter: boolean; includeSceneTitles: boolean; chapterIds?: string[] }
  ) => {
    const res = await fetch(`/api/projects/${projectId}/export/markdown`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options)
    });
    if (!res.ok) throw new Error(`Markdown-Export fehlgeschlagen (HTTP ${res.status})`);
    const blob = await res.blob();
    const disp = res.headers.get('Content-Disposition') ?? '';
    const match = disp.match(/filename="([^"]+)"/);
    return { blob, filename: match?.[1] ?? 'manuskript.md' };
  },

  previewImport: (text: string, filename: string) =>
    requestJson<ParsedImportBook>('/api/projects/import/preview', {
      method: 'POST',
      body: JSON.stringify({ text, filename })
    }),
  commitImport: (payload: {
    mode: 'new' | 'append';
    text: string;
    filename: string;
    targetProjectId?: string;
    title?: string;
  }) =>
    requestJson<{ project: ProjectMeta; importedChapters: number; importedScenes: number }>(
      '/api/projects/import/commit',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  checkLanguageTool: (text: string, language?: string) =>
    requestJson<{ matches: LanguageToolMatch[] }>('/api/languagetool/check', {
      method: 'POST',
      body: JSON.stringify({ text, language })
    })
};
