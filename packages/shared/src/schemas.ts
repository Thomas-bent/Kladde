import { z } from 'zod';

export const safeIdSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Ungültige ID (nur Buchstaben, Zahlen, _ und - erlaubt).');

export const sceneStatusSchema = z.enum(['entwurf', 'rohfassung', 'ueberarbeitet', 'fertig']);
export const entityTypeSchema = z.enum(['character', 'location', 'item', 'research']);
export const stickyColorSchema = z.enum(['yellow', 'blue', 'green', 'rose', 'lavender', 'sand']);

export const styleConfigSchema = z.object({
  enabled: z.boolean(),
  categories: z.object({
    filler: z.boolean(),
    repetition: z.boolean(),
    passive: z.boolean(),
    longSentence: z.boolean(),
    adjective: z.boolean(),
    nominal: z.boolean(),
    cliche: z.boolean(),
    dialogue: z.boolean()
  }),
  maxSentenceWords: z.number().int().min(8).max(80),
  repetitionDistance: z.number().int().min(5).max(100),
  nominalDensityThreshold: z.number().int().min(1).max(10),
  customFillerWords: z.array(z.string().max(60)),
  ignoredWords: z.array(z.string().max(60))
});

export const appSettingsSchema = z.object({
  projectsRootDir: z.string(),
  theme: z.enum(['light', 'sepia', 'dark']),
  editorLayoutMode: z.enum(['paper', 'flow']),
  paperFormat: z.enum(['book', 'normseite']),
  showPageBreakMarkers: z.boolean(),
  fontFamily: z.enum(['serif', 'sans', 'mono']),
  fontSize: z.number().int().min(12).max(28),
  lineHeight: z.number().min(1.2).max(2.6),
  normseiteCharsPerPage: z.union([z.literal(1500), z.literal(1800)]),
  autoBackupIntervalMinutes: z.number().int().min(0).max(240),
  maxSnapshots: z.number().int().min(3).max(200),
  styleConfig: styleConfigSchema,
  languageTool: z.object({
    enabled: z.boolean(),
    apiUrl: z.string().url().or(z.literal('')),
    language: z.string().min(2).max(16)
  })
});

export const plotlineSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  color: z.string().min(3).max(32),
  description: z.string().max(1000).default('')
});

export const sceneMetaSchema = z.object({
  id: safeIdSchema,
  title: z.string().min(1).max(200),
  summary: z.string().max(4000).default(''),
  status: sceneStatusSchema.default('entwurf'),
  povEntityId: z.string().optional(),
  locationEntityId: z.string().optional(),
  plotlineId: z.string().optional(),
  timelineDate: z.string().max(80).optional(),
  timelineOrder: z.number().default(0),
  color: z.string().max(32).optional(),
  wordCount: z.number().int().min(0).default(0),
  charCount: z.number().int().min(0).default(0)
});

export const chapterMetaSchema = z.object({
  id: safeIdSchema,
  title: z.string().min(1).max(200),
  summary: z.string().max(4000).default(''),
  scenes: z.array(sceneMetaSchema),
  wordGoal: z.number().int().min(0).max(500000).optional()
});

export const projectMetaSchema = z.object({
  id: safeIdSchema,
  title: z.string().min(1).max(200),
  subtitle: z.string().max(300).default(''),
  author: z.string().max(150).default(''),
  language: z.enum(['de', 'en']).default('de'),
  genre: z.string().max(100).default(''),
  coverColor: z.string().max(32).default('#6E473B'),
  wordGoal: z.number().int().min(0).max(1000000).default(50000),
  dailyWordGoal: z.number().int().min(0).max(50000).default(1000),
  writingLog: z.record(z.string(), z.number()).default({}),
  chapters: z.array(chapterMetaSchema),
  plotlines: z.array(plotlineSchema),
  scratchpad: z.string().max(200000).optional(),
  createdAt: z.string(),
  updatedAt: z.string()
});

export const createProjectInputSchema = z.object({
  title: z.string().min(1).max(200),
  subtitle: z.string().max(300).optional(),
  author: z.string().max(150).optional(),
  language: z.enum(['de', 'en']).optional(),
  genre: z.string().max(100).optional(),
  coverColor: z.string().max(32).optional(),
  wordGoal: z.number().int().min(0).max(1000000).optional(),
  dailyWordGoal: z.number().int().min(0).max(50000).optional(),
  templateId: z.string().max(64).optional()
});

export const stickyNoteSchema = z.object({
  id: z.string().min(1),
  title: z.string().max(200).default(''),
  text: z.string().max(10000).default(''),
  color: stickyColorSchema.default('yellow'),
  collapsed: z.boolean().optional(),
  createdAt: z.string()
});

export const sceneCommentSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1).max(4000),
  author: z.string().max(120).default('Autor'),
  resolved: z.boolean().default(false),
  quote: z.string().max(400).optional(),
  createdAt: z.string()
});

export const tipTapNodeSchema = z.object({
  type: z.string()
}).passthrough();

export const sceneDocumentSchema = z.object({
  id: safeIdSchema,
  content: tipTapNodeSchema,
  plainText: z.string(),
  stickyNotes: z.array(stickyNoteSchema).default([]),
  comments: z.array(sceneCommentSchema).default([]),
  updatedAt: z.string()
});

export const worldEntitySchema = z.object({
  id: safeIdSchema,
  type: entityTypeSchema,
  name: z.string().min(1).max(200),
  aliases: z.array(z.string().max(120)).default([]),
  shortDescription: z.string().max(600).default(''),
  imageAsset: z.string().max(255).optional(),
  color: z.string().max(32).default('#8C5A3C'),
  fields: z.record(z.string(), z.string()).default({}),
  notes: z.string().max(50000).default(''),
  createdAt: z.string(),
  updatedAt: z.string()
});

export const entityRelationshipSchema = z.object({
  id: z.string().min(1),
  sourceId: z.string().min(1),
  targetId: z.string().min(1),
  label: z.string().max(120).default(''),
  directed: z.boolean().default(false),
  color: z.string().max(32).optional()
});

export const projectDatabaseSchema = z.object({
  entities: z.array(worldEntitySchema),
  relationships: z.array(entityRelationshipSchema)
});

export const timelineOffscreenEventSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(200),
  description: z.string().max(4000).default(''),
  plotlineId: z.string().optional(),
  timelineDate: z.string().max(80).optional(),
  timelineOrder: z.number().default(0),
  entityIds: z.array(z.string()).default([]),
  color: z.string().max(32).optional()
});

export const timelineDataSchema = z.object({
  mode: z.enum(['order', 'date']).default('order'),
  offscreenEvents: z.array(timelineOffscreenEventSchema).default([])
});

export const pinboardCardSchema = z.object({
  id: z.string().min(1),
  x: z.number(),
  y: z.number(),
  width: z.number().min(120).max(1000).default(240),
  height: z.number().min(80).max(800).default(160),
  title: z.string().max(200).default(''),
  text: z.string().max(10000).default(''),
  color: stickyColorSchema.default('yellow'),
  imageAsset: z.string().max(255).optional(),
  linkedSceneId: z.string().optional(),
  linkedEntityId: z.string().optional()
});

export const pinboardGroupSchema = z.object({
  id: z.string().min(1),
  x: z.number(),
  y: z.number(),
  width: z.number().min(150).max(4000),
  height: z.number().min(100).max(3000),
  title: z.string().max(200).default('Gruppe'),
  color: z.string().max(32).default('#8C5A3C')
});

export const pinboardEdgeSchema = z.object({
  id: z.string().min(1),
  fromCardId: z.string().min(1),
  toCardId: z.string().min(1),
  label: z.string().max(120).default(''),
  color: z.string().max(32).default('#8C5A3C'),
  directed: z.boolean().default(true)
});

export const pinboardSchema = z.object({
  id: safeIdSchema,
  name: z.string().min(1).max(150),
  cards: z.array(pinboardCardSchema).default([]),
  groups: z.array(pinboardGroupSchema).default([]),
  edges: z.array(pinboardEdgeSchema).default([]),
  viewport: z.object({
    x: z.number().default(0),
    y: z.number().default(0),
    zoom: z.number().min(0.25).max(2.5).default(1)
  }),
  updatedAt: z.string()
});

export const languageToolCheckSchema = z.object({
  text: z.string().min(1).max(50000),
  language: z.string().min(2).max(16).optional()
});
