import path from 'node:path';
import {
  countChars,
  countWords,
  todayIsoDate,
  type Pinboard,
  type ProjectDatabase,
  type ProjectMeta,
  type SceneDocument,
  type TimelineData,
  type TipTapNode
} from '@kladde/shared';
import { writeFileAtomic } from './settingsService.js';
import { ensureProjectSubdirs, generateUniqueProjectId, getProject, getProjectDir, listProjects } from './storageService.js';
import { createSnapshot } from './snapshotService.js';

export const DEMO_PROJECT_ID = 'schatten-ueber-dem-nebelhafen';

export interface SeedDemoProjectResult {
  project: ProjectMeta;
  created: boolean;
}

let inFlightDemoSeed: Promise<ProjectMeta> | null = null;

function makeDoc(paragraphs: string[]): { content: TipTapNode; plainText: string } {
  return {
    content: {
      type: 'doc',
      content: paragraphs.map((p) => ({
        type: 'paragraph',
        content: [{ type: 'text', text: p }]
      }))
    },
    plainText: paragraphs.join('\n\n')
  };
}

async function getExistingDemoProject(): Promise<ProjectMeta | null> {
  try {
    return await getProject(DEMO_PROJECT_ID);
  } catch (err) {
    if ((err as { status?: number })?.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function ensureDemoProjectIfEmpty(): Promise<ProjectMeta | null> {
  const existing = await listProjects();
  if (existing.length > 0) return null;
  const { project, created } = await seedDemoProjectWithStatus();
  return created ? project : null;
}

export async function seedDemoProjectWithStatus(options?: { forceNew?: boolean }): Promise<SeedDemoProjectResult> {
  const forceNew = options?.forceNew === true;

  if (forceNew) {
    const project = await createDemoProjectOnDisk(true);
    return { project, created: true };
  }

  if (inFlightDemoSeed) {
    const project = await inFlightDemoSeed;
    return { project, created: false };
  }

  let created = false;
  const seedPromise = (async () => {
    const existing = await getExistingDemoProject();
    if (existing) {
      return existing;
    }
    created = true;
    return createDemoProjectOnDisk(false);
  })();

  inFlightDemoSeed = seedPromise;
  try {
    const project = await seedPromise;
    return { project, created };
  } finally {
    if (inFlightDemoSeed === seedPromise) {
      inFlightDemoSeed = null;
    }
  }
}

export async function seedDemoProject(options?: { forceNew?: boolean }): Promise<ProjectMeta> {
  const { project } = await seedDemoProjectWithStatus(options);
  return project;
}

async function createDemoProjectOnDisk(forceNew: boolean): Promise<ProjectMeta> {
  const id = forceNew
    ? await generateUniqueProjectId('Schatten über dem Nebelhafen')
    : DEMO_PROJECT_ID;
  const dir = await getProjectDir(id);
  await ensureProjectSubdirs(dir);
  const now = new Date().toISOString();
  const today = todayIsoDate();

  const scenes: {
    id: string;
    chapterId: string;
    title: string;
    summary: string;
    status: 'entwurf' | 'rohfassung' | 'ueberarbeitet' | 'fertig';
    povEntityId: string;
    locationEntityId: string;
    plotlineId: string;
    timelineDate: string;
    timelineOrder: number;
    paragraphs: string[];
    stickyNotes: SceneDocument['stickyNotes'];
    comments: SceneDocument['comments'];
  }[] = [
    {
      id: 'scn_001',
      chapterId: 'ch_1',
      title: 'Ankunft im Nebel',
      summary: 'Elena Voss erreicht Nebelhafen mit der letzten Fähre und spürt sofort, dass im Dorf etwas verschwiegen wird.',
      status: 'ueberarbeitet',
      povEntityId: 'ent_elena',
      locationEntityId: 'ent_nebelhafen',
      plotlineId: 'pl_case',
      timelineDate: '2026-10-14 18:30',
      timelineOrder: 1,
      paragraphs: [
        'Die letzte Fähre schob sich träge durch das graue Wasser der Bucht, und der Nebel über dem Nebelhafen schien irgendwie noch dichter als vor zwölf Jahren. Eigentlich hatte Elena Voss geschworen, diesen Ort niemals wieder zu betreten, doch der anonyme Brief in ihrer Manteltasche ließ ihr halt keine Wahl.',
        'Am hölzernen Anleger wartete bereits Kapitän Johann Bruns. Sein Regenmantel glänzte nass im Licht der einzigen Laterne, während die schwere Holztür der Wartehalle vom Wind aufgerissen und gegen die Mauer geschlagen wurde.',
        '„Du bist spät, Leni“, sagte Johann mit rauer Stimme. „Das Dorf hat nicht erwartet, dass du zurückkommst.“',
        '„Ich bin nicht als Leni hier“, antwortete Kommissarin Voss ruhig und umklammerte den kühlen Messingkompass in ihrer Jackentasche. „Wo wurde das Boot gefunden?“',
        'Johann blickte stumm hinaus zum Alten Leuchtturm, dessen schwacher Lichtkegel die Wolkenwand schnitt, bevor er schließlich den Blick senkte und die alte Holzplanke unter seinen schweren Stiefeln knarrte, während in der Ferne eine Boje monoton durch den Abend läutete, als wolle sie jeden Fremden vor den Untiefen warnen, die unter der ruhigen Wasseroberfläche schlummerten.'
      ],
      stickyNotes: [
        {
          id: 'note_1',
          title: 'Atmosphäre schärfen',
          text: 'Salzgeruch und das Klopfen der Fender an die Kaimauer noch deutlicher herausarbeiten.',
          color: 'yellow',
          createdAt: now
        },
        {
          id: 'note_2',
          title: 'Stil-Check',
          text: 'Füllwörter („irgendwie“, „eigentlich“, „halt“) und den langen letzten Satz überarbeiten.',
          color: 'rose',
          createdAt: now
        }
      ],
      comments: [
        {
          id: 'cmt_1',
          text: 'Den Messingkompass hier nur beiläufig erwähnen — die Auflösung folgt erst in Kapitel 3.',
          author: 'Elena-Notiz',
          resolved: false,
          quote: 'Messingkompass',
          createdAt: now
        }
      ]
    },
    {
      id: 'scn_002',
      chapterId: 'ch_1',
      title: 'Das verlassene Boot',
      summary: 'Elena und Henrik untersuchen den treibenden Kutter am Südpier und entdecken ein nasses Logbuch.',
      status: 'rohfassung',
      povEntityId: 'ent_elena',
      locationEntityId: 'ent_nebelhafen',
      plotlineId: 'pl_case',
      timelineDate: '2026-10-14 20:15',
      timelineOrder: 2,
      paragraphs: [
        'Unter der Hafenlampe wirkte das Boot noch unheimlicher als in der Dämmerung. Die Seitenwand war beschädigt, das Tauwerk wurde sauber durchtrennt, und an Deck lag das durchnässte Logbuch der Nordstern.',
        'Henrik Lindner leuchtete mit seiner Taschenlampe in die Kajüte. „Keine Kampfspuren“, murmelte er. „Fast so, als wäre der Mann freiwillig von Bord gegangen.“',
        '„Oder als hätte jemand jede Spur gründlich entfernt“, entgegnete Elena. Ihr Blick fiel auf die letzte Seite des Logbuchs. Ein einzelnes Datum war mit roter Tinte eingekreist: der 14. Oktober 1984.',
        'Ein kalter Schauer lief ihr den Rücken hinunter. In genau dieser Nacht war ihr Vater verschwunden.'
      ],
      stickyNotes: [
        {
          id: 'note_3',
          title: 'Hinweis',
          text: 'Logbuch-Eintrag muss exakt mit dem Gezeitenkalender 1984 zusammenpassen.',
          color: 'blue',
          createdAt: now
        }
      ],
      comments: []
    },
    {
      id: 'scn_003',
      chapterId: 'ch_2',
      title: 'Stimmen in der Kaschemme',
      summary: 'In der Hafenkaschemme „Zum Anker“ stößt Elena auf eine Mauer des Schweigens und auf Bürgermeister Falk.',
      status: 'entwurf',
      povEntityId: 'ent_elena',
      locationEntityId: 'ent_anker',
      plotlineId: 'pl_secret',
      timelineDate: '2026-10-14 22:00',
      timelineOrder: 3,
      paragraphs: [
        'Die Hafenkaschemme „Zum Anker“ roch nach altem Tabak, nassem Segeltuch und geschmortem Fisch. Als Elena die Tür öffnete, verstummten die Gespräche an den Tischen fast augenblicklich.',
        'Nur Bürgermeister Falk hob sein Glas mit einem sehr höflichen, aber völlig freudlosen Lächeln. „Frau Kommissarin, welch eine Überraschung! Wir dachten schon, die Kreisstadt hätte uns vergessen.“',
        '„Die Kreisstadt vergisst keinen vermissten Hafenmeister, Herr Falk“, sagte Elena. „Vor allem nicht, wenn die Sicherung der Beweise durch die Durchführung einer bloßen Befragung nicht ausreicht.“',
        'Dr. Clara Merten, die schweigend an der Theke saß, warf Elena einen schnellen, warnenden Blick zu und schob einen zusammengefalteten Zettel unter ihr Glas.'
      ],
      stickyNotes: [
        {
          id: 'note_4',
          title: 'Nominalstil reduzieren',
          text: 'Elenas Replik über die „Durchführung einer Befragung“ natürlicher formulieren.',
          color: 'lavender',
          createdAt: now
        }
      ],
      comments: []
    },
    {
      id: 'scn_004',
      chapterId: 'ch_2',
      title: 'Ein alter Fehler',
      summary: 'Clara verrät Elena in einer Seitenstraße, dass ihr Vater 1984 nicht verunglückt ist.',
      status: 'entwurf',
      povEntityId: 'ent_clara',
      locationEntityId: 'ent_nebelhafen',
      plotlineId: 'pl_past',
      timelineDate: '2026-10-14 23:10',
      timelineOrder: 4,
      paragraphs: [
        '„Dein Vater hat mich damals gebeten, die Berichte zu verschließen“, flüsterte Dr. Clara Merten, während der Regen leise auf das Pflaster trommelte. „Er wollte dich schützen, Leni.“',
        '„Wovor?“, fragte Elena. Die Frage klang schärfer, als sie es beabsichtigt hatte.',
        '„Vor dem, was im Alten Leuchtturm versteckt wurde“, antwortete Clara. „Und vor den Männern, die seit dem Herbst 1984 darüber wachen.“'
      ],
      stickyNotes: [],
      comments: []
    },
    {
      id: 'scn_005',
      chapterId: 'ch_3',
      title: 'Die Wendeltreppe',
      summary: 'Bei Sturm steigt Elena mit Henrik hinauf in die Laternenkammer des Alten Leuchtturms.',
      status: 'rohfassung',
      povEntityId: 'ent_elena',
      locationEntityId: 'ent_leuchtturm',
      plotlineId: 'pl_case',
      timelineDate: '2026-10-15 01:20',
      timelineOrder: 5,
      paragraphs: [
        'Der Alte Leuchtturm ächzte im Sturm wie ein lebendiges Tier. Jede Stufe der eisernen Wendeltreppe hallte wider, und das Licht von Henriks Lampe malte schwankende Schatten an die feuchte Steinwand.',
        '„Siehst du das?“, rief Henrik gegen das Heulen des Windes an. Neben dem Schaltkasten lag ein zweiter Messingkompass, exakt wie derjenige in Elenas Tasche, doch sein Glas war gesprungen und die Nadel zeigte starr auf Nordwest.',
        'Elena legte ihre Hand auf die kalte Messingkante. Im Boden der Kammer zeichnete sich deutlich die Fuge einer verborgenen Falltür ab.'
      ],
      stickyNotes: [
        {
          id: 'note_5',
          title: 'Cliffhanger',
          text: 'Hier könnte das Licht kurz ausfallen, bevor sie die Falltür öffnet.',
          color: 'green',
          createdAt: now
        }
      ],
      comments: []
    },
    {
      id: 'scn_006',
      chapterId: 'ch_3',
      title: 'Was die Flut verbarg',
      summary: 'Unter dem Leuchtturm entdeckt Elena die Akte des Bürgermeisters und eine Nachricht ihres Vaters.',
      status: 'entwurf',
      povEntityId: 'ent_elena',
      locationEntityId: 'ent_leuchtturm',
      plotlineId: 'pl_past',
      timelineDate: '2026-10-15 02:05',
      timelineOrder: 6,
      paragraphs: [
        'Die schmale Kammer unter dem Turmboden war staubtrocken. Auf einem verrosteten Tisch standen zwei versiegelte Metallkisten, und daneben lag ein Brief mit der vertrauten Handschrift ihres Vaters.',
        '„Falls du das hier liest, Leni“, begann die erste Zeile, „dann hat die Wahrheit endlich die Ebbe abgewartet.“',
        'Draußen brach der erste graue Streifen Dämmerung über die Nordsee herein. Zum ersten Mal seit zwölf Jahren spürte Elena keine Kälte mehr.'
      ],
      stickyNotes: [],
      comments: []
    }
  ];

  const chapterDefs = [
    { id: 'ch_1', title: 'Kapitel 1: Rückkehr bei Niedrigwasser', summary: 'Elena kehrt nach zwölf Jahren in ihren Heimatort zurück und findet ein geheimnisvolles Boot.' },
    { id: 'ch_2', title: 'Kapitel 2: Mauer des Schweigens', summary: 'Im Ort verweigern die Zeugen jede Auskunft — nur Ärztin Clara wagt ein erstes Geständnis.' },
    { id: 'ch_3', title: 'Kapitel 3: Der Alte Leuchtturm', summary: 'Im Sturm enthüllt die Laternenkammer das Geheimnis von 1984.' }
  ];

  let totalWords = 0;
  const chapters = chapterDefs.map((ch) => {
    const chScenes = scenes
      .filter((s) => s.chapterId === ch.id)
      .map((s) => {
        const { content, plainText } = makeDoc(s.paragraphs);
        const wc = countWords(plainText);
        const cc = countChars(plainText);
        totalWords += wc;
        return {
          meta: {
            id: s.id,
            title: s.title,
            summary: s.summary,
            status: s.status,
            povEntityId: s.povEntityId,
            locationEntityId: s.locationEntityId,
            plotlineId: s.plotlineId,
            timelineDate: s.timelineDate,
            timelineOrder: s.timelineOrder,
            wordCount: wc,
            charCount: cc
          },
          doc: {
            id: s.id,
            content,
            plainText,
            stickyNotes: s.stickyNotes,
            comments: s.comments,
            updatedAt: now
          } satisfies SceneDocument
        };
      });

    return { ch, chScenes };
  });

  const meta: ProjectMeta = {
    id,
    title: 'Schatten über dem Nebelhafen',
    subtitle: 'Ein Nordsee-Kriminalroman (Beispielprojekt)',
    author: 'Beispiel-Autor',
    language: 'de',
    genre: 'Krimi / Mystery',
    coverColor: '#3E5C63',
    wordGoal: 45000,
    dailyWordGoal: 1200,
    writingLog: { [today]: totalWords },
    plotlines: [
      { id: 'pl_case', name: 'Ermittlung', color: '#8C5A3C', description: 'Die Suche nach dem vermissten Hafenmeister und dem Boot.' },
      { id: 'pl_past', name: 'Elenas Vergangenheit', color: '#4A6FA5', description: 'Das Verschwinden ihres Vaters im Herbst 1984.' },
      { id: 'pl_secret', name: 'Das Dorfgeheimnis', color: '#3E6F64', description: 'Die Verstrickung von Bürgermeister Falk und den Honoratioren.' }
    ],
    chapters: chapters.map(({ ch, chScenes }) => ({
      id: ch.id,
      title: ch.title,
      summary: ch.summary,
      scenes: chScenes.map((x) => x.meta)
    })),
    createdAt: now,
    updatedAt: now
  };

  const database: ProjectDatabase = {
    entities: [
      {
        id: 'ent_elena',
        type: 'character',
        name: 'Elena Voss',
        aliases: ['Leni', 'Kommissarin Voss', 'Elena'],
        shortDescription: 'Hauptkommissarin aus der Kreisstadt, kehrte nach zwölf Jahren in ihre alte Heimat zurück.',
        color: '#8C5A3C',
        fields: {
          Rolle: 'Protagonistin / Ermittlerin',
          Alter: '36',
          Aussehen: 'Dunkelblonde Haare, wetterfester blauer Parka, wacher Blick',
          Motivation: 'Die Wahrheit über den vermissten Hafenmeister und ihren Vater herausfinden',
          Konflikt: 'Zwischen Pflichtgefühl und den Verletzungen ihrer Vergangenheit',
          Charakterbogen: 'Vom misstrauischen Ausreißer zur selbstbestimmten Aufklärerin'
        },
        notes: 'Trägt stets den alten Messingkompass ihres Vaters in der Jackentasche.',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'ent_henrik',
        type: 'character',
        name: 'Henrik Lindner',
        aliases: ['Henrik'],
        shortDescription: 'Junger Polizeiobermeister aus Nebelhafen, loyal aber vorsichtig gegenüber den Dorfältesten.',
        color: '#A06D4A',
        fields: {
          Rolle: 'Partner / Nebenfigur',
          Alter: '29',
          Aussehen: 'Hochgewachsen, Wollmütze, kräftige Hände',
          Motivation: 'Endlich eigenständig echte Ermittlungsarbeit leisten',
          Konflikt: 'Muss sich gegen Bürgermeister Falk behaupten'
        },
        notes: 'Kennt jede Sandbank und jedes Boot in der Bucht.',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'ent_johann',
        type: 'character',
        name: 'Johann Bruns',
        aliases: ['Kapitän Johann Bruns', 'Johann'],
        shortDescription: 'Pensionierter Fährkapitän und enger Freund von Elenas verschwundenem Vater.',
        color: '#6E5849',
        fields: {
          Rolle: 'Mentor / Zeuge',
          Alter: '68',
          Aussehen: 'Wettergegerbtes Gesicht, grauer Vollbart, Ölzeug',
          Motivation: 'Elena warnen, ohne selbst das Schweigegelübde zu brechen'
        },
        notes: 'Führte früher die Nordstern zusammen mit Elenas Vater.',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'ent_clara',
        type: 'character',
        name: 'Dr. Clara Merten',
        aliases: ['Clara'],
        shortDescription: 'Dorfärztin in Nebelhafen. Verwahrte jahrelang das Wissen über die Nacht von 1984.',
        color: '#7A5980',
        fields: {
          Rolle: 'Vertraute / Geheimnisträgerin',
          Alter: '61',
          Aussehen: 'Silbernes Haar zum Knoten gebunden, randlose Brille',
          Motivation: 'Ihr langes Schweigen endlich wiedergutmachen'
        },
        notes: 'Übergibt Elena in der Kaschemme die geheime Nachricht.',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'ent_falk',
        type: 'character',
        name: 'Bürgermeister Falk',
        aliases: ['Herr Falk', 'Falk'],
        shortDescription: 'Ehrgeiziger Bürgermeister von Nebelhafen, der das Image des Ortes um jeden Preis schützt.',
        color: '#9B4D4D',
        fields: {
          Rolle: 'Antagonist',
          Alter: '58',
          Aussehen: 'Gepflegter Tweedmantel, kühles Lächeln',
          Motivation: 'Die Vorgänge von 1984 für immer unter Verschluss halten'
        },
        notes: 'Pflegt gute Verbindungen bis in die Kreisverwaltung.',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'ent_nebelhafen',
        type: 'location',
        name: 'Nebelhafen',
        aliases: ['Hafen'],
        shortDescription: 'Abgelegenes Fischerdorf an der Nordseeküste, häufig von dichtem Seenebel umschlossen.',
        color: '#3E6F64',
        fields: {
          Atmosphäre: 'Rau, salzig, verschwiegen, karge Backsteinhäuser',
          'Geografie / Region': 'Nordseeküste, Tidegewässer',
          Sinnesreize: 'Möwenschreie, Nebelhorn, Teer- und Tanggeruch'
        },
        notes: 'Nur über eine einzige Deichstraße oder die kleine Fähre erreichbar.',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'ent_leuchtturm',
        type: 'location',
        name: 'Alter Leuchtturm',
        aliases: ['Leuchtturm', 'Alten Leuchtturm'],
        shortDescription: 'Stillgelegter Backsteinturm auf der Westklippe mit einer verborgenen Kammer unter dem Boden.',
        color: '#2F5D52',
        fields: {
          Atmosphäre: 'Zugig, hallend, geheimnisvoll',
          'Bedeutung für die Handlung': 'Schlüsselort im Finale (Kapitel 3)'
        },
        notes: 'Die eiserne Wendeltreppe hat 118 Stufen.',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'ent_anker',
        type: 'location',
        name: 'Hafenkaschemme „Zum Anker“',
        aliases: ['Zum Anker', 'Kaschemme'],
        shortDescription: 'Urige Kneipe direkt am Nordkai, Treffpunkt der Fischer und Ort des Schweigens.',
        color: '#4E7D70',
        fields: {
          Atmosphäre: 'Dunkel, rauchig, gedämpfte Gespräche'
        },
        notes: 'Über der Theke hängt ein vergilbtes Foto der Nordstern.',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'ent_kompass',
        type: 'item',
        name: 'Messingkompass',
        aliases: ['Kompass'],
        shortDescription: 'Ein altes nautisches Instrument mit Gravur — existiert in doppelter Ausführung.',
        color: '#6B5B95',
        fields: {
          Herkunft: 'Nachlass von Elenas Vater',
          'Funktion / Symbolik': 'Verbindet Vergangenheit und Gegenwart; Nadel zeigt auf das Versteck'
        },
        notes: 'Auf der Rückseite sind die Koordinaten der Westklippe eingeritzt.',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'ent_logbuch',
        type: 'item',
        name: 'Logbuch der Nordstern',
        aliases: ['Logbuch', 'Nordstern'],
        shortDescription: 'Wasserfestes Kapitänsbuch mit einem rot eingekreisten Eintrag vom 14. Oktober 1984.',
        color: '#7E6BA8',
        fields: {
          Herkunft: 'Gefunden auf dem verlassenen Kutter',
          'Aktueller Besitzer': 'Elena Voss (Asservat)'
        },
        notes: 'Mehrere Seiten zwischen August und Oktober 1984 wurden herausgerissen.',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'ent_res_tide',
        type: 'research',
        name: 'Gezeitenkalender 1984',
        aliases: [],
        shortDescription: 'Recherche-Notiz zu Springflut und Niedrigwasser am 14. Oktober 1984.',
        color: '#4A6FA5',
        fields: {
          Thema: 'Chronologie / Plausibilität',
          Relevanz: 'Niedrigwasser um 23:40 Uhr ermöglichte das Betreten der Klippe'
        },
        notes: 'Sturmwarnung an der deutschen Bucht in der Nacht vom 14. auf den 15. Oktober.',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'ent_res_sar',
        type: 'research',
        name: 'Seenotrettung Nordsee',
        aliases: [],
        shortDescription: 'Abläufe der Küstenwache und Funkprotokolle auf Kanal 16.',
        color: '#5A7EB5',
        fields: {
          Thema: 'Polizei- & Küstenverfahren',
          'Offene Fragen': 'Wie lange bleiben UKW-Protokolle aus den 80ern archiviert?'
        },
        notes: 'Prüfen, ob ein privater Leuchtturm-Wärter damals noch offizielles Funkrecht hatte.',
        createdAt: now,
        updatedAt: now
      }
    ],
    relationships: [
      { id: 'rel_1', sourceId: 'ent_elena', targetId: 'ent_henrik', label: 'Ermittlungspartner', directed: false, color: '#8C5A3C' },
      { id: 'rel_2', sourceId: 'ent_elena', targetId: 'ent_johann', label: 'alter Familienfreund', directed: false, color: '#6E5849' },
      { id: 'rel_3', sourceId: 'ent_elena', targetId: 'ent_falk', label: 'offenes Misstrauen', directed: true, color: '#9B4D4D' },
      { id: 'rel_4', sourceId: 'ent_clara', targetId: 'ent_elena', label: 'warnt heimlich', directed: true, color: '#7A5980' },
      { id: 'rel_5', sourceId: 'ent_falk', targetId: 'ent_leuchtturm', label: 'schützt Geheimnis in', directed: true, color: '#3E6F64' },
      { id: 'rel_6', sourceId: 'ent_johann', targetId: 'ent_logbuch', label: 'kannte Kapitän der', directed: true, color: '#6B5B95' }
    ]
  };

  const timeline: TimelineData = {
    mode: 'order',
    offscreenEvents: [
      {
        id: 'evt_1984',
        title: 'Sturmnacht & Verschwinden von Elenas Vater',
        description: 'In der Nacht vom 14. Oktober 1984 läuft die Nordstern bei schwerer See ein. Elenas Vater verschwindet spurlos.',
        plotlineId: 'pl_past',
        timelineDate: '1984-10-14',
        timelineOrder: -10,
        entityIds: ['ent_elena', 'ent_johann', 'ent_clara', 'ent_logbuch'],
        color: '#4A6FA5'
      },
      {
        id: 'evt_brief',
        title: 'Anonymer Brief an Kommissarin Voss',
        description: 'Ein vergilbter Umschlag ohne Absender trifft in der Kreisstadt ein und ruft Elena zurück nach Nebelhafen.',
        plotlineId: 'pl_case',
        timelineDate: '2026-10-13',
        timelineOrder: 0,
        entityIds: ['ent_elena', 'ent_clara'],
        color: '#8C5A3C'
      }
    ]
  };

  const boardMain: Pinboard = {
    id: 'brd_main',
    name: 'Haupthandlung & Indizien',
    groups: [
      { id: 'grp_akt1', x: 40, y: 40, width: 320, height: 420, title: 'Akt I — Ankunft', color: '#8C5A3C' },
      { id: 'grp_akt2', x: 410, y: 40, width: 320, height: 420, title: 'Akt II — Recherche', color: '#3E6F64' },
      { id: 'grp_akt3', x: 780, y: 40, width: 320, height: 420, title: 'Akt III — Leuchtturm', color: '#4A6FA5' }
    ],
    cards: [
      { id: 'crd_1', x: 70, y: 95, width: 260, height: 145, title: 'Fähre & Warnung', text: 'Elena kehrt nach 12 Jahren zurück. Johann wirkt nervös.', color: 'yellow', linkedSceneId: 'scn_001' },
      { id: 'crd_2', x: 70, y: 270, width: 260, height: 145, title: 'Fund des Logbuchs', text: 'Das durchtrennte Tauwerk und der rote Kreis um 14.10.1984.', color: 'blue', linkedSceneId: 'scn_002' },
      { id: 'crd_3', x: 440, y: 95, width: 260, height: 145, title: 'Konfrontation mit Falk', text: 'In der Kaschemme blockt der Bürgermeister jede Frage ab.', color: 'rose', linkedSceneId: 'scn_003' },
      { id: 'crd_4', x: 440, y: 270, width: 260, height: 145, title: 'Claras Geständnis', text: 'Der Vater hat die Akten freiwillig verborgen.', color: 'lavender', linkedSceneId: 'scn_004' },
      { id: 'crd_5', x: 810, y: 95, width: 260, height: 145, title: 'Zweiter Kompass', text: 'Die gesprungene Nadel weist auf die Falltür hin.', color: 'green', linkedSceneId: 'scn_005' },
      { id: 'crd_6', x: 810, y: 270, width: 260, height: 145, title: 'Die Metallkisten', text: 'Auflösung der Nacht von 1984 & versöhnlicher Ausklang.', color: 'sand', linkedSceneId: 'scn_006' }
    ],
    edges: [
      { id: 'edg_1', fromCardId: 'crd_1', toCardId: 'crd_2', label: 'führt zum Pier', color: '#8C5A3C', directed: true },
      { id: 'edg_2', fromCardId: 'crd_2', toCardId: 'crd_3', label: 'verdächtigt Dorf', color: '#3E6F64', directed: true },
      { id: 'edg_3', fromCardId: 'crd_3', toCardId: 'crd_4', label: 'heimlicher Hinweis', color: '#7A5980', directed: true },
      { id: 'edg_4', fromCardId: 'crd_4', toCardId: 'crd_5', label: 'Spur zum Turm', color: '#4A6FA5', directed: true },
      { id: 'edg_5', fromCardId: 'crd_5', toCardId: 'crd_6', label: 'enthüllt', color: '#4A6FA5', directed: true }
    ],
    viewport: { x: 20, y: 20, zoom: 0.92 },
    updatedAt: now
  };

  const boardRel: Pinboard = {
    id: 'brd_rel',
    name: 'Beziehungsgeflecht',
    groups: [],
    cards: [
      { id: 'rcrd_1', x: 340, y: 60, width: 230, height: 130, title: 'Elena Voss', text: 'Sucht Wahrheit über 1984 und den vermissten Hafenmeister.', color: 'sand', linkedEntityId: 'ent_elena' },
      { id: 'rcrd_2', x: 80, y: 260, width: 220, height: 120, title: 'Bürgermeister Falk', text: 'Kontrolliert das Schweigen im Ort.', color: 'rose', linkedEntityId: 'ent_falk' },
      { id: 'rcrd_3', x: 610, y: 260, width: 220, height: 120, title: 'Dr. Clara Merten', text: 'Hütet den Schlüssel zur Vorgeschichte.', color: 'lavender', linkedEntityId: 'ent_clara' }
    ],
    edges: [
      { id: 'redg_1', fromCardId: 'rcrd_1', toCardId: 'rcrd_2', label: 'Gegenspieler', color: '#9B4D4D', directed: false },
      { id: 'redg_2', fromCardId: 'rcrd_3', toCardId: 'rcrd_1', label: 'vertraut sich an', color: '#7A5980', directed: true }
    ],
    viewport: { x: 40, y: 30, zoom: 1 },
    updatedAt: now
  };

  await writeFileAtomic(path.join(dir, 'project.json'), JSON.stringify(meta, null, 2));
  for (const { chScenes } of chapters) {
    for (const item of chScenes) {
      await writeFileAtomic(path.join(dir, 'scenes', `${item.meta.id}.json`), JSON.stringify(item.doc, null, 2));
    }
  }
  await writeFileAtomic(path.join(dir, 'database.json'), JSON.stringify(database, null, 2));
  await writeFileAtomic(path.join(dir, 'timeline.json'), JSON.stringify(timeline, null, 2));
  await writeFileAtomic(path.join(dir, 'boards', `${boardMain.id}.json`), JSON.stringify(boardMain, null, 2));
  await writeFileAtomic(path.join(dir, 'boards', `${boardRel.id}.json`), JSON.stringify(boardRel, null, 2));

  await createSnapshot(id, 'Start-Sicherung (Beispielprojekt)', 'manual');
  return meta;
}
