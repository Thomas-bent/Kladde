import { describe, expect, it } from 'vitest';
import {
  analyzeStyle,
  calculateNormseiten,
  countChars,
  countWords,
  DEFAULT_STYLE_CONFIG,
  findEntityAppearancesAcrossScenes,
  findEntityMatches,
  parseImportedText,
  type ProjectMeta,
  type WorldEntity
} from '../index.js';

describe('normseite & counts', () => {
  it('counts German words and characters accurately', () => {
    const text = 'Über dem Nebelhafen zog dichter Küstennebel auf. „Gehen wir!“, sagte Elena.';
    expect(countWords(text)).toBe(11);
    expect(countChars(text)).toBe(text.length);
  });

  it('calculates normseiten for 1500 and 1800 chars/page', () => {
    expect(calculateNormseiten(0, 1500)).toBe(0);
    expect(calculateNormseiten(1500, 1500)).toBe(1);
    expect(calculateNormseiten(2250, 1500)).toBe(1.5);
    expect(calculateNormseiten(1800, 1800)).toBe(1);
  });
});

describe('German style analysis engine', () => {
  it('detects filler words, passive voice, repetitions, long sentences, nominal style, cliches and dialogue', () => {
    const text = [
      'Eigentlich war das Fenster sehr dunkel, und das dunkle Fenster wurde von dem Sturm plötzlich geöffnet.',
      'Die Durchführung der Untersuchung der Sicherung brachte keine Lösung.',
      '„Das ist irgendwie eine seltsame Nacht“, murmelte Elena.',
      'Es war eine kühle, graue, unruhige Nacht, in der der Wind über die Dächer heulte und niemand es wagte, trotz der dringenden Warnung des alten Leuchtturmwärters auch nur einen einzigen Schritt hinaus auf die nasse Mole zu setzen.',
      'Ein kalter Schauer lief ihr den Rücken hinunter.'
    ].join(' ');

    const result = analyzeStyle(text, 'de', {
      ...DEFAULT_STYLE_CONFIG,
      categories: {
        filler: true,
        repetition: true,
        passive: true,
        longSentence: true,
        adjective: true,
        nominal: true,
        cliche: true,
        dialogue: true
      }
    });

    expect(result.counts.filler).toBeGreaterThanOrEqual(3); // eigentlich, sehr, plötzlich, irgendwie
    expect(result.counts.repetition).toBeGreaterThanOrEqual(2); // Fenster, dunkle/dunkel
    expect(result.counts.passive).toBeGreaterThanOrEqual(1); // wurde ... geöffnet
    expect(result.counts.longSentence).toBeGreaterThanOrEqual(1);
    expect(result.counts.nominal).toBeGreaterThanOrEqual(3); // Durchführung, Untersuchung, Sicherung
    expect(result.counts.cliche).toBeGreaterThanOrEqual(1);
    expect(result.counts.dialogue).toBe(1);
    expect(result.readability.fleschScore).toBeGreaterThan(0);
    expect(result.readability.fleschScore).toBeLessThanOrEqual(100);
    expect(result.readability.wstfScore).toBeGreaterThan(0);
    expect(result.readability.dialoguePercent).toBeGreaterThan(0);
  });

  it('does not flag prepositions like "im" as filler words', () => {
    const result = analyzeStyle('Der Wind heulte im Hafen.', 'de', DEFAULT_STYLE_CONFIG);
    const fillerTexts = result.matches.filter((m) => m.category === 'filler').map((m) => m.text.toLowerCase());
    expect(fillerTexts).not.toContain('im');
  });

  it('ignores whitelisted words in repetitions and fillers', () => {
    const result = analyzeStyle('Elena sah den Hafen. Der Hafen lag still.', 'de', {
      ...DEFAULT_STYLE_CONFIG,
      ignoredWords: ['hafen']
    });
    expect(result.counts.repetition).toBe(0);
  });

  it('detects consecutive repeated sentence starts under repetition category', () => {
    const text = 'Er ging zur Tür. Er lauschte einen Moment. Er öffnete sie langsam.';
    const result = analyzeStyle(text, 'de', DEFAULT_STYLE_CONFIG);
    const sentStarts = result.matches.filter((m) => m.id.startsWith('sentstart_'));

    expect(sentStarts).toHaveLength(2);
    expect(sentStarts.every((m) => m.category === 'repetition')).toBe(true);
    expect(sentStarts[0].message).toBe('Wiederholter Satzanfang („Er“)');
    expect(text.slice(sentStarts[0].from, sentStarts[0].to)).toBe('Er');
    expect(text.slice(sentStarts[1].from, sentStarts[1].to)).toBe('Er');
    expect(sentStarts[0].suggestion).toContain('2. Satz in Folge');
    expect(sentStarts[1].suggestion).toContain('3. Satz in Folge');
  });

  it('does not flag non-consecutive identical sentence starts', () => {
    const text = 'Er ging zur Tür. Der Wind heulte draußen. Er atmete tief durch.';
    const result = analyzeStyle(text, 'de', DEFAULT_STYLE_CONFIG);
    const sentStarts = result.matches.filter((m) => m.id.startsWith('sentstart_'));
    expect(sentStarts).toHaveLength(0);
  });

  it('handles punctuation, quotes, ignoredWords and English for sentence-start repetitions', () => {
    const quoted = '„Sie wartete?“ „Sie rief!“';
    const quotedRes = analyzeStyle(quoted, 'de', DEFAULT_STYLE_CONFIG);
    const quotedHits = quotedRes.matches.filter((m) => m.id.startsWith('sentstart_'));
    expect(quotedHits).toHaveLength(1);
    expect(quoted.slice(quotedHits[0].from, quotedHits[0].to)).toBe('Sie');

    const ignoredRes = analyzeStyle('Er ging. Er blieb. Er sah.', 'de', {
      ...DEFAULT_STYLE_CONFIG,
      ignoredWords: ['er']
    });
    expect(ignoredRes.matches.filter((m) => m.id.startsWith('sentstart_'))).toHaveLength(0);

    const enRes = analyzeStyle('She ran away. She hid inside.', 'en', DEFAULT_STYLE_CONFIG);
    const enHits = enRes.matches.filter((m) => m.id.startsWith('sentstart_'));
    expect(enHits).toHaveLength(1);
    expect(enHits[0].message).toBe('Repeated sentence start ("She")');
  });

  it('returns empty matches when style analysis is disabled', () => {
    const result = analyzeStyle('Eigentlich irgendwie sehr ruhig.', 'de', {
      ...DEFAULT_STYLE_CONFIG,
      enabled: false
    });
    expect(result.matches).toHaveLength(0);
    expect(result.readability.wordCount).toBe(4);
  });
});

describe('entityMatcher', () => {
  const entities: WorldEntity[] = [
    {
      id: 'ent_elena',
      type: 'character',
      name: 'Elena Voss',
      aliases: ['Leni', 'Kommissarin Voss'],
      shortDescription: 'Ermittlerin',
      color: '#8C5A3C',
      fields: {},
      notes: '',
      createdAt: '',
      updatedAt: ''
    },
    {
      id: 'ent_ina',
      type: 'character',
      name: 'Ina',
      aliases: [],
      shortDescription: 'Zeugin',
      color: '#3E6F64',
      fields: {},
      notes: '',
      createdAt: '',
      updatedAt: ''
    }
  ];

  it('matches multi-word names and aliases without substring false positives', () => {
    const text = 'Beinahe hätte Kommissarin Voss die Spur verloren. Doch Leni erkannte Ina sofort.';
    const matches = findEntityMatches(text, entities);
    const texts = matches.map((m) => m.matchedText);

    expect(texts).toEqual(['Kommissarin Voss', 'Leni', 'Ina']);
    expect(matches[0].entityId).toBe('ent_elena');
    expect(matches[1].entityId).toBe('ent_elena');
    expect(matches[2].entityId).toBe('ent_ina');
  });

  it('finds appearances across scenes including POV links', () => {
    const project: ProjectMeta = {
      id: 'proj_test',
      title: 'Test',
      subtitle: '',
      author: '',
      language: 'de',
      genre: '',
      coverColor: '#000',
      wordGoal: 1000,
      dailyWordGoal: 200,
      writingLog: {},
      plotlines: [],
      createdAt: '',
      updatedAt: '',
      chapters: [
        {
          id: 'ch_1',
          title: 'Kapitel 1',
          summary: '',
          scenes: [
            { id: 'sc_1', title: 'Ankunft', summary: 'Elena kommt an', status: 'entwurf', povEntityId: 'ent_elena', timelineOrder: 1, wordCount: 5, charCount: 30 },
            { id: 'sc_2', title: 'Hafen', summary: 'Stiller Hafen', status: 'entwurf', timelineOrder: 2, wordCount: 4, charCount: 25 }
          ]
        }
      ]
    };

    const hits = findEntityAppearancesAcrossScenes(entities[0], project, {
      sc_1: 'Leni blickte aufs Meer.',
      sc_2: 'Der Nebel hing über den Booten.'
    });

    expect(hits).toHaveLength(1);
    expect(hits[0].sceneId).toBe('sc_1');
    expect(hits[0].isPov).toBe(true);
    expect(hits[0].matchCount).toBe(1);
  });
});

describe('importParser', () => {
  it('parses Markdown chapters, scenes and dividers cleanly', () => {
    const md = [
      '# Mein Roman',
      '# Kapitel 1: Der Sturm',
      '## Am Steg',
      'Der Regen peitschte über die Planken.',
      '***',
      'In der Ferne blinkte ein Licht.',
      '# Kapitel 2: Morgenlicht',
      'Der Himmel klarte auf.'
    ].join('\n');

    const parsed = parseImportedText(md, 'roman.md');
    expect(parsed.suggestedTitle).toBe('Mein Roman');
    expect(parsed.chapters).toHaveLength(2);
    expect(parsed.chapters[0].title).toBe('Kapitel 1: Der Sturm');
    expect(parsed.chapters[0].scenes).toHaveLength(2);
    expect(parsed.chapters[0].scenes[0].title).toBe('Am Steg');
    expect(parsed.chapters[1].scenes).toHaveLength(1);
    expect(parsed.totalScenes).toBe(3);
  });
});
