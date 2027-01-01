export type SceneStatus = 'entwurf' | 'rohfassung' | 'ueberarbeitet' | 'fertig';
export type EntityType = 'character' | 'location' | 'item' | 'research';
export type Language = 'de' | 'en';
export type ThemeMode = 'light' | 'sepia' | 'dark';
export type EditorLayoutMode = 'paper' | 'flow';
export type PaperFormat = 'book' | 'normseite';
export type FontFamilyMode = 'serif' | 'sans' | 'mono';
export type StickyColor = 'yellow' | 'blue' | 'green' | 'rose' | 'lavender' | 'sand';

export interface Plotline {
  id: string;
  name: string;
  color: string;
  description: string;
}

export interface SceneMeta {
  id: string;
  title: string;
  summary: string;
  status: SceneStatus;
  povEntityId?: string;
  locationEntityId?: string;
  plotlineId?: string;
  timelineDate?: string;
  timelineOrder: number;
  color?: string;
  wordCount: number;
  charCount: number;
}

export interface ChapterMeta {
  id: string;
  title: string;
  summary: string;
  scenes: SceneMeta[];
  wordGoal?: number;
}

export interface ProjectMeta {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  language: Language;
  genre: string;
  coverColor: string;
  wordGoal: number;
  dailyWordGoal: number;
  writingLog: Record<string, number>;
  chapters: ChapterMeta[];
  plotlines: Plotline[];
  scratchpad?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  language: Language;
  genre: string;
  coverColor: string;
  wordGoal: number;
  totalWords: number;
  chapterCount: number;
  sceneCount: number;
  updatedAt: string;
  createdAt: string;
}

export interface StickyNote {
  id: string;
  title: string;
  text: string;
  color: StickyColor;
  collapsed?: boolean;
  createdAt: string;
}

export interface SceneComment {
  id: string;
  text: string;
  author: string;
  resolved: boolean;
  quote?: string;
  createdAt: string;
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  text?: string;
}

export interface SceneDocument {
  id: string;
  content: TipTapNode;
  plainText: string;
  stickyNotes: StickyNote[];
  comments: SceneComment[];
  updatedAt: string;
}

export interface WorldEntity {
  id: string;
  type: EntityType;
  name: string;
  aliases: string[];
  shortDescription: string;
  imageAsset?: string;
  color: string;
  fields: Record<string, string>;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface EntityRelationship {
  id: string;
  sourceId: string;
  targetId: string;
  label: string;
  directed: boolean;
  color?: string;
}

export interface ProjectDatabase {
  entities: WorldEntity[];
  relationships: EntityRelationship[];
}

export interface TimelineOffscreenEvent {
  id: string;
  title: string;
  description: string;
  plotlineId?: string;
  timelineDate?: string;
  timelineOrder: number;
  entityIds: string[];
  color?: string;
}

export interface TimelineData {
  mode: 'order' | 'date';
  offscreenEvents: TimelineOffscreenEvent[];
}

export interface PinboardCard {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  text: string;
  color: StickyColor;
  imageAsset?: string;
  linkedSceneId?: string;
  linkedEntityId?: string;
}

export interface PinboardGroup {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  color: string;
}

export interface PinboardEdge {
  id: string;
  fromCardId: string;
  toCardId: string;
  label: string;
  color: string;
  directed: boolean;
}

export interface PinboardViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface Pinboard {
  id: string;
  name: string;
  cards: PinboardCard[];
  groups: PinboardGroup[];
  edges: PinboardEdge[];
  viewport: PinboardViewport;
  updatedAt: string;
}

export type StyleCategory =
  | 'filler'
  | 'repetition'
  | 'passive'
  | 'longSentence'
  | 'adjective'
  | 'nominal'
  | 'cliche'
  | 'dialogue';

export interface StyleConfig {
  enabled: boolean;
  categories: Record<StyleCategory, boolean>;
  maxSentenceWords: number;
  repetitionDistance: number;
  nominalDensityThreshold: number;
  customFillerWords: string[];
  ignoredWords: string[];
}

export interface LanguageToolConfig {
  enabled: boolean;
  apiUrl: string;
  language: string;
}

export interface AppSettings {
  projectsRootDir: string;
  theme: ThemeMode;
  editorLayoutMode: EditorLayoutMode;
  paperFormat: PaperFormat;
  showPageBreakMarkers: boolean;
  fontFamily: FontFamilyMode;
  fontSize: number;
  lineHeight: number;
  normseiteCharsPerPage: 1500 | 1800;
  autoBackupIntervalMinutes: number;
  maxSnapshots: number;
  styleConfig: StyleConfig;
  languageTool: LanguageToolConfig;
}

export const DEFAULT_STYLE_CONFIG: StyleConfig = {
  enabled: true,
  categories: {
    filler: true,
    repetition: true,
    passive: true,
    longSentence: true,
    adjective: false,
    nominal: true,
    cliche: true,
    dialogue: false
  },
  maxSentenceWords: 25,
  repetitionDistance: 25,
  nominalDensityThreshold: 3,
  customFillerWords: [],
  ignoredWords: []
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  projectsRootDir: '',
  theme: 'light',
  editorLayoutMode: 'paper',
  paperFormat: 'book',
  showPageBreakMarkers: true,
  fontFamily: 'serif',
  fontSize: 18,
  lineHeight: 1.7,
  normseiteCharsPerPage: 1500,
  autoBackupIntervalMinutes: 15,
  maxSnapshots: 20,
  styleConfig: DEFAULT_STYLE_CONFIG,
  languageTool: {
    enabled: false,
    apiUrl: 'http://localhost:8081/v2/check',
    language: 'de-DE'
  }
};

export interface StyleMatch {
  id: string;
  category: StyleCategory;
  from: number;
  to: number;
  text: string;
  message: string;
  suggestion?: string;
}

export interface SentenceLengthBuckets {
  short: number;   // 1–10 Wörter
  medium: number;  // 11–20 Wörter
  long: number;    // 21–30 Wörter
  veryLong: number;// >30 Wörter
}

export interface ReadabilityMetrics {
  fleschScore: number;
  fleschLabel: string;
  wstfScore: number;
  avgSentenceLength: number;
  avgSyllablesPerWord: number;
  wordCount: number;
  sentenceCount: number;
  dialoguePercent: number;
  sentenceLengthBuckets: SentenceLengthBuckets;
}

export interface StyleAnalysisResult {
  matches: StyleMatch[];
  counts: Record<StyleCategory, number>;
  readability: ReadabilityMetrics;
}

export interface EntityMatch {
  entityId: string;
  entityType: EntityType;
  entityName: string;
  matchedText: string;
  from: number;
  to: number;
}

export interface EntitySceneAppearance {
  sceneId: string;
  sceneTitle: string;
  chapterId: string;
  chapterTitle: string;
  matchCount: number;
  isPov: boolean;
  isLocation: boolean;
  snippet: string;
}

export interface SnapshotMeta {
  id: string;
  label: string;
  type: 'auto' | 'manual' | 'pre-restore';
  createdAt: string;
  totalWords: number;
  sceneCount: number;
}

export interface SearchHit {
  kind: 'scene' | 'note' | 'entity';
  id: string;
  sceneId?: string;
  chapterTitle?: string;
  title: string;
  subtitle?: string;
  snippet: string;
  entityType?: EntityType;
}

export interface LanguageToolMatch {
  offset: number;
  length: number;
  message: string;
  shortMessage: string;
  replacements: string[];
  ruleId: string;
  category: string;
}

export interface ParsedImportScene {
  title: string;
  paragraphs: string[];
  content: TipTapNode;
  plainText: string;
  wordCount: number;
}

export interface ParsedImportChapter {
  title: string;
  scenes: ParsedImportScene[];
}

export interface ParsedImportBook {
  suggestedTitle: string;
  chapters: ParsedImportChapter[];
  totalWords: number;
  totalScenes: number;
}

export const SCENE_STATUS_LABELS: Record<SceneStatus, string> = {
  entwurf: 'Entwurf',
  rohfassung: 'Rohfassung',
  ueberarbeitet: 'Überarbeitet',
  fertig: 'Fertig'
};

export const SCENE_STATUS_COLORS: Record<SceneStatus, string> = {
  entwurf: '#B08968',
  rohfassung: '#D4A359',
  ueberarbeitet: '#5B84B1',
  fertig: '#4F8A6B'
};

export const ENTITY_TYPE_LABELS: Record<EntityType, string> = {
  character: 'Figur',
  location: 'Ort',
  item: 'Gegenstand / Begriff',
  research: 'Recherche'
};

export const ENTITY_TYPE_COLORS: Record<EntityType, string> = {
  character: '#8C5A3C',
  location: '#3E6F64',
  item: '#6B5B95',
  research: '#4A6FA5'
};

export const DEFAULT_ENTITY_FIELDS: Record<EntityType, string[]> = {
  character: ['Rolle', 'Alter', 'Aussehen', 'Motivation', 'Konflikt', 'Charakterbogen'],
  location: ['Atmosphäre', 'Geografie / Region', 'Bedeutung für die Handlung', 'Sinnesreize'],
  item: ['Herkunft', 'Aussehen', 'Funktion / Symbolik', 'Aktueller Besitzer'],
  research: ['Thema', 'Quelle / Link', 'Relevanz', 'Offene Fragen']
};

export const STYLE_CATEGORY_LABELS: Record<StyleCategory, string> = {
  filler: 'Füllwörter',
  repetition: 'Wortwiederholungen',
  passive: 'Passiv',
  longSentence: 'Lange Sätze',
  adjective: 'Adjektive',
  nominal: 'Nominalstil',
  cliche: 'Floskeln / Klischees',
  dialogue: 'Dialoge'
};
