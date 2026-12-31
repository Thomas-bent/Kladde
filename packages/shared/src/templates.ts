export interface BookTemplatePlotline {
  name: string;
  color: string;
  description: string;
}

export interface BookTemplateScene {
  title: string;
  summary: string;
  plotlineIndex?: number;
}

export interface BookTemplateChapter {
  title: string;
  summary: string;
  scenes: BookTemplateScene[];
}

export interface BookTemplate {
  id: string;
  name: string;
  subtitle: string;
  genre: string;
  wordGoal: number;
  dailyWordGoal: number;
  coverColor: string;
  plotlines: BookTemplatePlotline[];
  chapters: BookTemplateChapter[];
}

export const BOOK_TEMPLATES: BookTemplate[] = [
  {
    id: 'blank',
    name: 'Leeres Buch',
    subtitle: '1 Kapitel, 1 Szene — frei starten',
    genre: 'Roman',
    wordGoal: 50000,
    dailyWordGoal: 1000,
    coverColor: '#7A4E3A',
    plotlines: [
      {
        name: 'Haupthandlung',
        color: '#8C5A3C',
        description: 'Zentraler Handlungsbogen'
      }
    ],
    chapters: [
      {
        title: 'Kapitel 1',
        summary: '',
        scenes: [
          {
            title: 'Szene 1',
            summary: '',
            plotlineIndex: 0
          }
        ]
      }
    ]
  },
  {
    id: 'three-act',
    name: 'Drei-Akt-Struktur (Roman)',
    subtitle: '3 Kapitel, 7 Szenen, 2 Handlungsstränge',
    genre: 'Roman',
    wordGoal: 65000,
    dailyWordGoal: 1200,
    coverColor: '#3E5C63',
    plotlines: [
      {
        name: 'Haupthandlung',
        color: '#8C5A3C',
        description: 'Äußerer Konflikt und zentraler Handlungsbogen'
      },
      {
        name: 'Nebenhandlung',
        color: '#3E6F64',
        description: 'Innere Entwicklung, Beziehungen und Subtext'
      }
    ],
    chapters: [
      {
        title: 'Akt I – Exposition',
        summary: 'Ausgangswelt, Hauptfigur und das auslösende Ereignis.',
        scenes: [
          {
            title: 'Ausgangswelt & Einführung',
            summary: 'Stelle die Hauptfigur, ihren Alltag und den latenten Mangel oder Wunsch vor.',
            plotlineIndex: 0
          },
          {
            title: 'Auslösendes Ereignis',
            summary: 'Ein Vorfall bricht die Routine auf und zwingt die Figur zum Handeln.',
            plotlineIndex: 0
          }
        ]
      },
      {
        title: 'Akt II – Konfrontation',
        summary: 'Steigende Hindernisse, Mittelpunkt und Tiefpunkt.',
        scenes: [
          {
            title: 'Aufbruch & erste Hindernisse',
            summary: 'Die Figur betritt unbekanntes Terrain und scheitert zunächst an neuen Widerständen.',
            plotlineIndex: 0
          },
          {
            title: 'Mittelpunkt (Wendepunkt)',
            summary: 'Eine Erkenntnis oder Enthüllung verändert den Einsatz und dreht die Dynamik.',
            plotlineIndex: 1
          },
          {
            title: 'Tiefpunkt & Krise',
            summary: 'Der Plan scheitert scheinbar endgültig; innerer und äußerer Konflikt eskalieren.',
            plotlineIndex: 0
          }
        ]
      },
      {
        title: 'Akt III – Auflösung',
        summary: 'Entscheidender Showdown und neue Ordnung.',
        scenes: [
          {
            title: 'Finale / Showdown',
            summary: 'Die Hauptfigur stellt sich dem Kernkonflikt mit allem, was sie gelernt hat.',
            plotlineIndex: 0
          },
          {
            title: 'Auflösung & Ausklang',
            summary: 'Zeige die Folgen des Finales und die veränderte Welt oder Haltung der Figur.',
            plotlineIndex: 1
          }
        ]
      }
    ]
  },
  {
    id: 'heros-journey',
    name: 'Heldenreise (12 Stationen)',
    subtitle: '4 Kapitel, 12 Stationen, 2 Handlungsstränge',
    genre: 'Fantasy / Abenteuer',
    wordGoal: 80000,
    dailyWordGoal: 1500,
    coverColor: '#4F6348',
    plotlines: [
      {
        name: 'Äußere Reise',
        color: '#8C5A3C',
        description: 'Abenteuer, Prüfungen und Mission'
      },
      {
        name: 'Innerer Wandel',
        color: '#5E4B6B',
        description: 'Selbstzweifel, Reifung und Erkenntnis'
      }
    ],
    chapters: [
      {
        title: 'Teil I – Aufbruch',
        summary: 'Die gewohnte Welt wird durch den Ruf zum Abenteuer erschüttert.',
        scenes: [
          {
            title: '1. Gewohnte Welt',
            summary: 'Der vertraute Alltag der Figur vor Beginn der eigentlichen Reise.',
            plotlineIndex: 0
          },
          {
            title: '2. Ruf des Abenteuers',
            summary: 'Eine Aufgabe, Gefahr oder Einladung fordert zum Aufbruch auf.',
            plotlineIndex: 0
          },
          {
            title: '3. Weigerung',
            summary: 'Zweifel, Angst oder Pflichten lassen die Figur zunächst zögern.',
            plotlineIndex: 1
          },
          {
            title: '4. Begegnung mit dem Mentor',
            summary: 'Rat, Werkzeug oder Ermutigung helfen, das Zögern zu überwinden.',
            plotlineIndex: 1
          }
        ]
      },
      {
        title: 'Teil II – In der besonderen Welt',
        summary: 'Neue Regeln, Verbündete, Gegner und Vorbereitung auf die Prüfung.',
        scenes: [
          {
            title: '5. Überschreiten der ersten Schwelle',
            summary: 'Der Punkt ohne Wiederkehr: Die Figur betritt die unbekannte Welt.',
            plotlineIndex: 0
          },
          {
            title: '6. Prüfungen, Verbündete und Feinde',
            summary: 'Erste Bewährungsproben zeigen, wem zu trauen ist und wie die neue Welt funktioniert.',
            plotlineIndex: 0
          },
          {
            title: '7. Vordringen zur tiefsten Höhle',
            summary: 'Vorbereitung auf die größte Gefahr – äußerlich wie innerlich.',
            plotlineIndex: 1
          }
        ]
      },
      {
        title: 'Teil III – Die Feuerprobe',
        summary: 'Der tiefste Abgrund und das errungene Ziel.',
        scenes: [
          {
            title: '8. Die entscheidende Prüfung',
            summary: 'Konfrontation mit der größten Angst oder dem mächtigsten Widersacher.',
            plotlineIndex: 0
          },
          {
            title: '9. Belohnung (Ergreifen des Schwertes)',
            summary: 'Die Figur überlebt die Krise und gewinnt Wissen, Macht oder Klarheit.',
            plotlineIndex: 1
          }
        ]
      },
      {
        title: 'Teil IV – Die Rückkehr',
        summary: 'Rückweg, letzte Läuterung und Heimkehr mit neuem Wert.',
        scenes: [
          {
            title: '10. Der Rückweg',
            summary: 'Der Entschluss zur Heimkehr löst eine letzte Verfolgung oder Hürde aus.',
            plotlineIndex: 0
          },
          {
            title: '11. Auferstehung',
            summary: 'Letzte Bewährungsprobe, in der die Figur den inneren Wandel endgültig beweist.',
            plotlineIndex: 1
          },
          {
            title: '12. Rückkehr mit dem Elixier',
            summary: 'Die Figur kehrt verändert zurück und bringt ihrer Welt Heilung, Wahrheit oder Hoffnung.',
            plotlineIndex: 0
          }
        ]
      }
    ]
  },
  {
    id: 'crime-mystery',
    name: 'Krimi / Ermittlungsroman',
    subtitle: '4 Kapitel, 8 Szenen, 3 Stränge',
    genre: 'Krimi / Thriller',
    wordGoal: 60000,
    dailyWordGoal: 1200,
    coverColor: '#3D4E6B',
    plotlines: [
      {
        name: 'Ermittlung',
        color: '#3D4E6B',
        description: 'Tatort, Indizien und systematische Aufklärung'
      },
      {
        name: 'Verdächtige',
        color: '#8C4343',
        description: 'Motive, Alibis und falsche Fährten'
      },
      {
        name: 'Privat',
        color: '#4F6348',
        description: 'Persönliche Konflikte und Preis der Wahrheit'
      }
    ],
    chapters: [
      {
        title: 'Tat & Fund',
        summary: 'Das Verbrechen wird entdeckt und die Ermittlung beginnt.',
        scenes: [
          {
            title: 'Entdeckung der Tat',
            summary: 'Der Fund des Opfers oder Verbrechens setzt den Ton und wirft die zentrale Frage auf.',
            plotlineIndex: 0
          },
          {
            title: 'Erste Spurensicherung & Umfeld',
            summary: 'Tatortdetails, Zeugen und ein erster Widerspruch deuten auf mehr als Zufall hin.',
            plotlineIndex: 0
          }
        ]
      },
      {
        title: 'Spurensuche & falsche Fährte',
        summary: 'Verhöre, Verdachtsmomente und erste Irrwege.',
        scenes: [
          {
            title: 'Erste Verhöre & Motive',
            summary: 'Mehrere Figuren haben Geheimnisse, Motive oder löchrige Alibis.',
            plotlineIndex: 1
          },
          {
            title: 'Falsche Fährte & privater Druck',
            summary: 'Ein scheinbar klarer Verdacht führt in die Irre, während private Konflikte eskalieren.',
            plotlineIndex: 2
          }
        ]
      },
      {
        title: 'Wendepunkt',
        summary: 'Ein neues Indiz stellt die bisherige Theorie auf den Kopf.',
        scenes: [
          {
            title: 'Alibi bricht zusammen',
            summary: 'Ein übersehenes Detail verbindet die losen Fäden und entlarvt den wahren Zusammenhang.',
            plotlineIndex: 0
          },
          {
            title: 'Zuspitzung & persönliche Gefahr',
            summary: 'Die Ermittlung kommt der Wahrheit gefährlich nahe und fordert ein persönliches Opfer.',
            plotlineIndex: 2
          }
        ]
      },
      {
        title: 'Aufklärung',
        summary: 'Entlarvung des Täters und Ausklang.',
        scenes: [
          {
            title: 'Konfrontation & Geständnis',
            summary: 'Die Täterfigur wird gestellt; Motiv, Ablauf und letzte Wendung kommen ans Licht.',
            plotlineIndex: 1
          },
          {
            title: 'Nachklang & Abschluss',
            summary: 'Folgen des Falls für das Umfeld und den weiteren Weg der Ermittlerfigur.',
            plotlineIndex: 0
          }
        ]
      }
    ]
  },
  {
    id: 'nonfiction',
    name: 'Sachbuch / Ratgeber',
    subtitle: '4 Kapitel, 6 strukturierte Abschnitte',
    genre: 'Sachbuch / Ratgeber',
    wordGoal: 35000,
    dailyWordGoal: 1000,
    coverColor: '#5E4B6B',
    plotlines: [
      {
        name: 'Kernkonzept',
        color: '#5E4B6B',
        description: 'Argumentation, Einordnung und Hauptthesen'
      },
      {
        name: 'Praxis & Beispiele',
        color: '#3E6F64',
        description: 'Übungen, Fallbeispiele und konkrete Anwendung'
      }
    ],
    chapters: [
      {
        title: 'Einleitung',
        summary: 'Ausgangslage, Zielgruppe und Nutzenversprechen des Buchs.',
        scenes: [
          {
            title: 'Problem, Versprechen & Lesernutzen',
            summary: 'Welches Problem löst dieses Buch, für wen ist es geschrieben und was ändert sich nach dem Lesen?',
            plotlineIndex: 0
          }
        ]
      },
      {
        title: 'Grundlagen',
        summary: 'Zentrale Begriffe, Modelle und häufige Denkfehler.',
        scenes: [
          {
            title: 'Kontext & Schlüsselbegriffe',
            summary: 'Lege das gemeinsame Verständnis fest und erkläre die wichtigsten Prinzipien verständlich.',
            plotlineIndex: 0
          },
          {
            title: 'Häufige Irrtümer & Ursachen',
            summary: 'Räume mit Mythen auf und zeige, warum gängige Ansätze oft scheitern.',
            plotlineIndex: 0
          }
        ]
      },
      {
        title: 'Praxisteil',
        summary: 'Konkrete Umsetzung mit Beispielen und Übungen.',
        scenes: [
          {
            title: 'Schritt-für-Schritt-Methode',
            summary: 'Strukturiere das Vorgehen in nachvollziehbare, direkt anwendbare Schritte.',
            plotlineIndex: 1
          },
          {
            title: 'Fallbeispiele & Übungen',
            summary: 'Veranschauliche die Methode anhand konkreter Situationen und Reflexionsfragen.',
            plotlineIndex: 1
          }
        ]
      },
      {
        title: 'Fazit & Anhang',
        summary: 'Verdichtung der Kernaussagen und Umsetzungshilfen.',
        scenes: [
          {
            title: 'Zusammenfassung, Checkliste & nächste Schritte',
            summary: 'Bündele die wichtigsten Erkenntnisse, ergänze Quellen und gib einen klaren Startimpuls.',
            plotlineIndex: 0
          }
        ]
      }
    ]
  }
];

export function getBookTemplate(id?: string): BookTemplate {
  if (!id) return BOOK_TEMPLATES[0];
  return BOOK_TEMPLATES.find((t) => t.id === id) ?? BOOK_TEMPLATES[0];
}
