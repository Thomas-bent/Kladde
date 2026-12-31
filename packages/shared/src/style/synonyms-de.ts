import { stemWordDe } from './stemmer-de.js';

export interface SynonymGroup {
  groupLabel: string;
  words: string[];
}

const SYNONYM_GROUPS_DE: readonly SynonymGroup[] = [
  // --- Verben des Sprechens ---
  {
    groupLabel: 'Sprechen (neutral)',
    words: [
      'sagen', 'sprechen', 'äußern', 'bemerken', 'erklären', 'meinen',
      'erzählen', 'berichten', 'mitteilen', 'verkünden', 'betonen',
      'fortfahren', 'anmerken', 'hinzufügen', 'darlegen', 'bekräftigen',
      'gestehen', 'einräumen', 'versichern', 'bestätigen'
    ]
  },
  {
    groupLabel: 'Antworten & Entgegnen',
    words: [
      'antworten', 'entgegnen', 'erwidern', 'versetzen', 'kontern',
      'einwenden', 'einwerfen', 'widersprechen', 'bejahen', 'verneinen',
      'nachhaken', 'fragen', 'erkundigen', 'nachfragen', 'ausweichen'
    ]
  },
  {
    groupLabel: 'Leise sprechen',
    words: [
      'flüstern', 'murmeln', 'raunen', 'hauchen', 'wispern', 'tuscheln',
      'nuscheln', 'brummen', 'brabbeln', 'stammeln', 'stottern', 'stocken',
      'seufzen', 'krächzen'
    ]
  },
  {
    groupLabel: 'Laut & heftig sprechen',
    words: [
      'rufen', 'schreien', 'brüllen', 'kreischen', 'grölen', 'blaffen',
      'bellen', 'wettern', 'donnern', 'poltern', 'fauchen', 'zischen',
      'keifen', 'schimpfen', 'toben', 'flehen', 'betteln', 'befehlen',
      'fordern', 'warnen', 'drohen', 'jammern', 'klagen', 'schluchzen'
    ]
  },
  {
    groupLabel: 'Lachen & Spotten',
    words: [
      'lachen', 'kichern', 'prusten', 'schmunzeln', 'lächeln', 'grinsen',
      'feixen', 'spotten', 'höhnen', 'lästern', 'frotzeln', 'necken',
      'aufziehen', 'sticheln'
    ]
  },

  // --- Verben der Bewegung ---
  {
    groupLabel: 'Gehen & Wandern',
    words: [
      'gehen', 'laufen', 'schreiten', 'wandern', 'spazieren', 'schlendern',
      'bummeln', 'trotten', 'stapfen', 'trampeln', 'marschieren', 'pilgern',
      'streifen', 'umherirren', 'wandeln', 'ziehen', 'aufbrechen', 'treten'
    ]
  },
  {
    groupLabel: 'Heimlich & vorsichtig bewegen',
    words: [
      'schleichen', 'huschen', 'gleiten', 'pirschen', 'kriechen', 'robben',
      'schlüpfen', 'tasten', 'balancieren', 'ducken', 'kauern', 'verharren',
      'erstarren', 'innehalten'
    ]
  },
  {
    groupLabel: 'Schnell & hektisch bewegen',
    words: [
      'eilen', 'rennen', 'sprinten', 'stürzen', 'hetzen', 'rasen',
      'jagen', 'flitzen', 'schießen', 'preschen', 'stürmen', 'springen',
      'hüpfen', 'hechten', 'fliehen', 'entkommen', 'flüchten', 'verfolgen'
    ]
  },
  {
    groupLabel: 'Unsicher bewegen & Fallen',
    words: [
      'stolpern', 'taumeln', 'schwanken', 'wanken', 'torkeln', 'rutschen',
      'gleiten', 'fallen', 'sinken', 'sacken', 'knicken', 'zittern', 'beben'
    ]
  },

  // --- Verben der Wahrnehmung & Berührung ---
  {
    groupLabel: 'Sehen & Blicken',
    words: [
      'sehen', 'blicken', 'schauen', 'gucken', 'starren', 'anstarren',
      'fixieren', 'mustern', 'betrachten', 'beobachten', 'erspähen',
      'entdecken', 'erblicken', 'wahrnehmen', 'bemerken', 'spähen',
      'lugen', 'glotzen', 'schielen', 'blinzeln', 'zwinkern', 'überfliegen',
      'begutachten', 'absuchen', 'erkennen'
    ]
  },
  {
    groupLabel: 'Hören & Riechen',
    words: [
      'hören', 'lauschen', 'horchen', 'aufhorchen', 'vernehmen', 'belauschen',
      'mithören', 'riechen', 'schnuppern', 'wittern', 'atmen', 'einatmen',
      'schnüffeln'
    ]
  },
  {
    groupLabel: 'Spüren & Berühren',
    words: [
      'spüren', 'fühlen', 'empfinden', 'ahnen', 'ertasten', 'berühren',
      'streicheln', 'streifen', 'tasten', 'greifen', 'packen', 'fassen',
      'halten', 'umklammern', 'umfassen', 'drücken', 'pressen', 'klammern',
      'schütteln', 'schieben', 'stoßen'
    ]
  },

  // --- Verben des Denkens & Fühlens ---
  {
    groupLabel: 'Denken & Überlegen',
    words: [
      'denken', 'überlegen', 'grübeln', 'sinnen', 'nachsinnen', 'zweifeln',
      'bezweifeln', 'erwägen', 'abwägen', 'prüfen', 'ahnen', 'vermuten',
      'begreifen', 'verstehen', 'erfassen', 'merken', 'erinnern', 'vergessen',
      'entscheiden', 'beschließen', 'planen', 'träumen'
    ]
  },
  {
    groupLabel: 'Fürchten & Erschrecken',
    words: [
      'fürchten', 'ängstigen', 'bangen', 'befürchten', 'grauen', 'schaudern',
      'frösteln', 'erschrecken', 'zusammenfahren', 'zurückschrecken', 'zögern',
      'zaudern', 'erbleichen', 'erstarren'
    ]
  },
  {
    groupLabel: 'Hoffen, Staunen & Leiden',
    words: [
      'hoffen', 'wünschen', 'sehnen', 'erwarten', 'glauben', 'vertrauen',
      'staunen', 'wundern', 'bewundern', 'lieben', 'mögen', 'schätzen',
      'hassen', 'verachten', 'bereuen', 'verzeihen', 'leiden', 'trauern',
      'weinen', 'heulen', 'stöhnen', 'ächzen', 'keuchen', 'schnaufen', 'würgen'
    ]
  },

  // --- Verben des Handelns ---
  {
    groupLabel: 'Öffnen, Schließen & Verändern',
    words: [
      'öffnen', 'aufschließen', 'aufreißen', 'aufstoßen', 'entsperren',
      'schließen', 'zumachen', 'zuschlagen', 'verriegeln', 'absperren',
      'verbergen', 'verstecken', 'verhüllen', 'zeigen', 'weisen', 'offenbaren',
      'zerbrechen', 'zerstören', 'zerschmettern', 'bauen', 'erschaffen', 'machen',
      'tun', 'handeln', 'geben', 'reichen', 'nehmen', 'holen', 'bringen',
      'werfen', 'schleudern', 'legen', 'stellen', 'setzen', 'ziehen', 'drehen',
      'wenden', 'heben', 'senken', 'schlagen', 'treffen', 'retten', 'flüchten'
    ]
  },

  // --- Adjektive: Licht, Dunkelheit & Temperatur ---
  {
    groupLabel: 'Dunkel & Düster',
    words: [
      'dunkel', 'finster', 'düster', 'schattig', 'trüb', 'trübe', 'fahl',
      'schummrig', 'nachtschwarz', 'pechschwarz', 'lichtlos', 'verhangen',
      'undurchsichtig', 'grau'
    ]
  },
  {
    groupLabel: 'Hell & Leuchtend',
    words: [
      'hell', 'licht', 'strahlend', 'grell', 'leuchtend', 'schimmernd',
      'glänzend', 'funkelnd', 'blendend', 'gleißend', 'klar', 'sonnig',
      'bleich', 'blass', 'weiß'
    ]
  },
  {
    groupLabel: 'Kalt & Nass',
    words: [
      'kalt', 'eiskalt', 'eisig', 'frostig', 'kühl', 'frisch', 'klamm',
      'schneidend', 'bitterkalt', 'nass', 'feucht', 'durchnässt', 'regnerisch',
      'triefend', 'schlüpfrig'
    ]
  },
  {
    groupLabel: 'Warm & Heiß',
    words: [
      'warm', 'lau', 'mild', 'behaglich', 'heimelig', 'heiß', 'glühend',
      'kochend', 'brennend', 'sengend', 'schwül', 'stickig', 'trocken', 'dürr'
    ]
  },

  // --- Adjektive: Alter, Größe, Gewicht & Beschaffenheit ---
  {
    groupLabel: 'Alt & Verwittert',
    words: [
      'alt', 'betagt', 'greis', 'antik', 'altertümlich', 'uralt', 'verfallen',
      'verwittert', 'morsch', 'brüchig', 'abgenutzt', 'rostig', 'staubig',
      'verblasst', 'vergilbt', 'modrig'
    ]
  },
  {
    groupLabel: 'Jung & Neu',
    words: [
      'jung', 'jugendlich', 'neu', 'frisch', 'unberührt', 'modern', 'unverbraucht',
      'zart', 'grün', 'lebendig'
    ]
  },
  {
    groupLabel: 'Groß & Mächtig',
    words: [
      'groß', 'riesig', 'gewaltig', 'mächtig', 'kolossal', 'immens',
      'enorm', 'hoch', 'weit', 'ausgedehnt', 'breit', 'stattlich', 'weitläufig',
      'überragend', 'hünenhaft'
    ]
  },
  {
    groupLabel: 'Klein & Eng',
    words: [
      'klein', 'winzig', 'klitzeklein', 'zierlich', 'schmal', 'eng',
      'gedrungen', 'niedrig', 'knapp', 'gering', 'dürr', 'mickrig',
      'unscheinbar', 'bescheiden'
    ]
  },
  {
    groupLabel: 'Schwer & Leicht',
    words: [
      'schwer', 'wuchtig', 'massig', 'bleiern', 'lastend', 'drückend',
      'schwerfällig', 'plump', 'dicht', 'tief', 'dick', 'leicht', 'zart',
      'federleicht', 'luftig', 'flüchtig', 'dünn', 'fein', 'flach', 'hart',
      'weich', 'rau', 'glatt', 'scharf', 'stumpf', 'spitz'
    ]
  },

  // --- Adjektive: Tempo & Klang ---
  {
    groupLabel: 'Schnell & Plötzlich',
    words: [
      'schnell', 'rasch', 'flink', 'hastig', 'eilig', 'zügig', 'geschwind',
      'stürmisch', 'hektisch', 'plötzlich', 'abrupt', 'ruckartig', 'jäh',
      'unvermittelt', 'augenblicklich'
    ]
  },
  {
    groupLabel: 'Langsam & Träge',
    words: [
      'langsam', 'gemächlich', 'bedächtig', 'träge', 'schleppend', 'zögerlich',
      'behäbig', 'quälend', 'gemessen', 'ruhig', 'allmählich'
    ]
  },
  {
    groupLabel: 'Leise & Still',
    words: [
      'leise', 'still', 'stumm', 'lautlos', 'geräuschlos', 'gedämpft',
      'sanft', 'sacht', 'flüsternd', 'verhalten', 'friedlich', 'stumm'
    ]
  },
  {
    groupLabel: 'Laut & Schrill',
    words: [
      'laut', 'schrill', 'gellend', 'dröhnend', 'ohrenbetäubend', 'donnernd',
      'schallend', 'hallend', 'dumpf', 'heiser', 'knarrend', 'kreischend',
      'rau', 'krächzend'
    ]
  },

  // --- Adjektive: Stimmung, Erscheinung & Charakter ---
  {
    groupLabel: 'Müde & Erschöpft',
    words: [
      'müde', 'erschöpft', 'matt', 'abgespannt', 'ausgelaugt', 'kraftlos',
      'schläfrig', 'benommen', 'geschwächt', 'erledigt', 'platt', 'übernächtigt',
      'träge', 'schlapp'
    ]
  },
  {
    groupLabel: 'Wütend & Zornig',
    words: [
      'wütend', 'zornig', 'aufgebracht', 'erbost', 'gereizt', 'grimmig',
      'verärgert', 'rasend', 'tobend', 'verbittert', 'gehässig', 'feindselig',
      'harsch', 'barsch', 'ungeduldig', 'finster'
    ]
  },
  {
    groupLabel: 'Traurig & Einsam',
    words: [
      'traurig', 'betrübt', 'schwermütig', 'niedergeschlagen', 'melancholisch',
      'bedrückt', 'bekümmert', 'verzweifelt', 'trostlos', 'einsam', 'verlassen',
      'isoliert', 'verloren', 'wehmütig', 'elend', 'jammervoll'
    ]
  },
  {
    groupLabel: 'Froh & Glücklich',
    words: [
      'fröhlich', 'froh', 'heiter', 'glücklich', 'vergnügt', 'gutgelaunt',
      'unbeschwert', 'ausgelassen', 'zufrieden', 'erleichtert', 'hoffnungsvoll',
      'stolz', 'lebhaft', 'munter'
    ]
  },
  {
    groupLabel: 'Schön & Hässlich',
    words: [
      'schön', 'hübsch', 'anmutig', 'lieblich', 'prächtig', 'herrlich',
      'edel', 'elegant', 'reizvoll', 'malerisch', 'makellos', 'fein',
      'wunderbar', 'entzückend'
    ]
  },
  {
    groupLabel: 'Hässlich & Unheimlich',
    words: [
      'hässlich', 'abstoßend', 'entstellt', 'scheußlich', 'unheimlich',
      'gespenstisch', 'schaurig', 'bedrohlich', 'furchterregend', 'gefährlich',
      'tückisch', 'unheilvoll', 'böse', 'grausam', 'finster', 'fremd',
      'seltsam', 'merkwürdig', 'sonderbar', 'eigenartig', 'bizarr'
    ]
  },
  {
    groupLabel: 'Mut, Angst & Stärke',
    words: [
      'stark', 'kräftig', 'robust', 'zäh', 'entschlossen', 'mutig', 'tapfer',
      'unerschrocken', 'kühn', 'schwach', 'zerbrechlich', 'zart', 'hilflos',
      'feige', 'ängstlich', 'nervös', 'angespannt', 'unruhig', 'scheu',
      'verstört', 'geheim', 'verborgen', 'wahr', 'echt', 'falsch', 'ehrlich',
      'treu', 'klug', 'weise', 'scharfsinnig', 'dumm', 'töricht', 'naiv'
    ]
  },

  // --- Nomen: Gefühle & Innere Zustände ---
  {
    groupLabel: 'Angst & Schrecken',
    words: [
      'Angst', 'Furcht', 'Schrecken', 'Panik', 'Grauen', 'Entsetzen',
      'Schauder', 'Beklemmung', 'Unruhe', 'Sorge', 'Bangigkeit', 'Bange',
      'Furchtsamkeit', 'Schock', 'Alptraum'
    ]
  },
  {
    groupLabel: 'Freude & Hoffnung',
    words: [
      'Freude', 'Glück', 'Begeisterung', 'Jubel', 'Wonne', 'Erleichterung',
      'Hoffnung', 'Zuversicht', 'Lust', 'Wärme', 'Trost', 'Vertrauen',
      'Liebe', 'Zuneigung', 'Bewunderung', 'Stolz'
    ]
  },
  {
    groupLabel: 'Wut & Trauer',
    words: [
      'Wut', 'Zorn', 'Ärger', 'Groll', 'Hass', 'Empörung', 'Verachtung',
      'Erbitterung', 'Abneigung', 'Trauer', 'Schmerz', 'Kummer', 'Leid',
      'Wehmut', 'Verzweiflung', 'Elend', 'Schuld', 'Scham', 'Reue'
    ]
  },
  {
    groupLabel: 'Stille, Geheimnis & Gedanken',
    words: [
      'Ruhe', 'Stille', 'Schweigen', 'Frieden', 'Spannung', 'Geheimnis',
      'Rätsel', 'Wahrheit', 'Lüge', 'Täuschung', 'Zweifel', 'Gedanke',
      'Erinnerung', 'Traum', 'Ahnung', 'Gefühl', 'Seele', 'Geist', 'Mut',
      'Kraft', 'Schwäche'
    ]
  },

  // --- Nomen: Natur, Wetter, Licht & Zeit ---
  {
    groupLabel: 'Nebel, Regen & Wetter',
    words: [
      'Nebel', 'Dunst', 'Schleier', 'Rauch', 'Schwaden', 'Wolke', 'Regen',
      'Schauer', 'Nieselregen', 'Wolkenbruch', 'Sturm', 'Wind', 'Böe',
      'Orkan', 'Brise', 'Luftzug', 'Hauch', 'Schnee', 'Eis', 'Frost',
      'Kälte', 'Hitze', 'Blitz', 'Donner', 'Feuer', 'Flamme', 'Glut', 'Asche'
    ]
  },
  {
    groupLabel: 'Nacht, Licht & Schatten',
    words: [
      'Nacht', 'Dunkelheit', 'Finsternis', 'Schatten', 'Dämmerung',
      'Abend', 'Morgen', 'Morgengrauen', 'Tag', 'Licht', 'Schein',
      'Strahl', 'Schimmer', 'Glanz', 'Funken', 'Leuchten', 'Helligkeit',
      'Sonne', 'Mond', 'Stern', 'Himmel'
    ]
  },
  {
    groupLabel: 'Zeit & Moment',
    words: [
      'Zeit', 'Moment', 'Augenblick', 'Sekunde', 'Minute', 'Stunde',
      'Weile', 'Frist', 'Epoche', 'Jahr', 'Ewigkeit', 'Zukunft',
      'Vergangenheit', 'Gegenwart', 'Anfang', 'Beginn', 'Ende', 'Schluss'
    ]
  },

  // --- Nomen: Körper, Sinneseindrücke & Orte ---
  {
    groupLabel: 'Blick, Gesicht & Körper',
    words: [
      'Blick', 'Auge', 'Miene', 'Gesicht', 'Antlitz', 'Stirn', 'Mund',
      'Lippe', 'Hand', 'Finger', 'Faust', 'Herz', 'Brust', 'Atem',
      'Schritt', 'Spur', 'Gestalt', 'Silhouette'
    ]
  },
  {
    groupLabel: 'Stimme & Klang',
    words: [
      'Stimme', 'Laut', 'Geräusch', 'Klang', 'Ton', 'Melodie', 'Ruf',
      'Schrei', 'Flüstern', 'Murmeln', 'Echo', 'Hall', 'Knacken', 'Rauschen',
      'Lärm', 'Getöse'
    ]
  },
  {
    groupLabel: 'Haus, Raum & Tür',
    words: [
      'Haus', 'Gebäude', 'Heim', 'Anwesen', 'Villa', 'Hütte', 'Schloss',
      'Herrenhaus', 'Zimmer', 'Raum', 'Kammer', 'Saal', 'Flur', 'Gang',
      'Tür', 'Pforte', 'Tor', 'Schwelle', 'Fenster', 'Wand', 'Mauer',
      'Dach', 'Treppe', 'Keller'
    ]
  },
  {
    groupLabel: 'Weg, Landschaft & Ort',
    words: [
      'Weg', 'Pfad', 'Straße', 'Gasse', 'Allee', 'Spur', 'Steg', 'Brücke',
      'Platz', 'Stadt', 'Dorf', 'Hafen', 'Ufer', 'Küste', 'Meer', 'See',
      'Fluss', 'Wasser', 'Welle', 'Wald', 'Baum', 'Berg', 'Feld', 'Erde', 'Staub'
    ]
  }
];

// Map common irregular German verb/adjective forms to their curated dictionary lemma
const IRREGULAR_DE_TO_BASE: Readonly<Record<string, string>> = {
  sah: 'sehen',
  sahen: 'sehen',
  sieht: 'sehen',
  gesehen: 'sehen',
  ging: 'gehen',
  gingen: 'gehen',
  gegangen: 'gehen',
  sprach: 'sprechen',
  sprachen: 'sprechen',
  spricht: 'sprechen',
  gesprochen: 'sprechen',
  lief: 'laufen',
  liefen: 'laufen',
  läuft: 'laufen',
  gelaufen: 'laufen',
  rief: 'rufen',
  riefen: 'rufen',
  gerufen: 'rufen',
  dachte: 'denken',
  dachten: 'denken',
  gedacht: 'denken',
  schwieg: 'schweigen',
  schwiegen: 'schweigen',
  geschwiegen: 'schweigen',
  rannte: 'rennen',
  rannten: 'rennen',
  gerannt: 'rennen',
  schlich: 'schleichen',
  schlichen: 'schleichen',
  geschlichen: 'schleichen',
  fiel: 'fallen',
  fielen: 'fallen',
  gefallen: 'fallen',
  sank: 'sinken',
  sanken: 'sinken',
  gesunken: 'sinken',
  roch: 'riechen',
  rochen: 'riechen',
  gerochen: 'riechen',
  griff: 'greifen',
  griffen: 'greifen',
  gegriffen: 'greifen',
  hielt: 'halten',
  hielten: 'halten',
  gehalten: 'halten',
  zog: 'ziehen',
  zogen: 'ziehen',
  gezogen: 'ziehen',
  schlug: 'schlagen',
  schlugen: 'schlagen',
  geschlagen: 'schlagen',
  gab: 'geben',
  gaben: 'geben',
  gibt: 'geben',
  gegeben: 'geben',
  nahm: 'nehmen',
  nahmen: 'nehmen',
  nimmt: 'nehmen',
  genommen: 'nehmen',
  traf: 'treffen',
  trafen: 'treffen',
  trifft: 'treffen',
  getroffen: 'treffen',
  warf: 'werfen',
  warfen: 'werfen',
  wirft: 'werfen',
  geworfen: 'werfen',
  schrie: 'schreien',
  schrien: 'schreien',
  geschrien: 'schreien',
  erschrak: 'erschrecken',
  erschrocken: 'erschrecken',
  erschrickt: 'erschrecken',
  schloss: 'schließen',
  schlossen: 'schließen',
  geschlossen: 'schließen',
  begann: 'beginn',
  begannen: 'beginn',
  verbarg: 'verbergen',
  verborgen: 'verbergen',
  sprachst: 'sprechen',
  sahst: 'sehen',
  gingst: 'gehen',
  ältere: 'alt',
  älteren: 'alt',
  ältest: 'alt',
  größer: 'groß',
  größere: 'groß',
  größeren: 'groß',
  kälter: 'kalt',
  kältere: 'kalt',
  kälteren: 'kalt',
  wärmer: 'warm',
  wärmere: 'warm',
  wärmeren: 'warm',
  jünger: 'jung',
  jüngere: 'jung',
  jüngeren: 'jung',
  dunkler: 'dunkel',
  dunklere: 'dunkel',
  dunkleren: 'dunkel'
};

interface IndexedEntry {
  word: string;
  lower: string;
  groupIndex: number;
}

const EXACT_INDEX = new Map<string, IndexedEntry[]>();
const STEM_INDEX = new Map<string, IndexedEntry[]>();

function normalizeUmlauts(word: string): string {
  return word.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');
}

/**
 * Generates stem keys for a German word, including syncopated -el/-er forms
 * (e.g. "dunkel" <-> "dunkl", "finster" <-> "finstr") so inflected forms like
 * "dunklen" or "finsteren" match their base entry cleanly.
 */
function getStemKeys(lower: string): string[] {
  const keys = new Set<string>();
  const primary = stemWordDe(lower);
  if (primary.length >= 2) keys.add(primary);

  // Handle syncopated adjectives/verbs ending in -el / -er (dunkel -> dunkl, edel -> edl, finster -> finstr)
  if (lower.length >= 5 && /e[lr]$/.test(lower)) {
    const sync = normalizeUmlauts(lower.slice(0, -2) + lower.slice(-1));
    if (sync.length >= 3) keys.add(sync);
  }
  if (primary.length >= 5 && /e[lr]$/.test(primary)) {
    const sync = normalizeUmlauts(primary.slice(0, -2) + primary.slice(-1));
    if (sync.length >= 3) keys.add(sync);
  }
  return Array.from(keys);
}

function appendToMap<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

// Build lookup indices once at module load (deduplicating words within each group)
const NORMALIZED_GROUPS: SynonymGroup[] = SYNONYM_GROUPS_DE.map((group) => {
  const seen = new Set<string>();
  const uniqueWords: string[] = [];
  for (const w of group.words) {
    const trimmed = w.trim();
    const lower = trimmed.toLocaleLowerCase('de-DE');
    if (!trimmed || seen.has(lower)) continue;
    seen.add(lower);
    uniqueWords.push(trimmed);
  }
  return { groupLabel: group.groupLabel, words: uniqueWords };
});

NORMALIZED_GROUPS.forEach((group, groupIndex) => {
  for (const word of group.words) {
    const lower = word.toLocaleLowerCase('de-DE');
    const entry: IndexedEntry = { word, lower, groupIndex };
    appendToMap(EXACT_INDEX, lower, entry);
    for (const key of getStemKeys(lower)) {
      appendToMap(STEM_INDEX, key, entry);
    }
  }
});

function cleanQuery(raw: string): { cleaned: string; lower: string; capitalized: boolean } {
  const stripped = raw
    .trim()
    .replace(/^[„“"«»'’.,;:!?()[\]{}–—…\-]+|[„“"«»'’.,;:!?()[\]{}–—…\-]+$/g, '')
    .trim();
  if (!stripped) {
    return { cleaned: '', lower: '', capitalized: false };
  }
  const firstChar = stripped[0];
  const capitalized =
    firstChar === firstChar.toLocaleUpperCase('de-DE') &&
    firstChar !== firstChar.toLocaleLowerCase('de-DE');
  return {
    cleaned: stripped,
    lower: stripped.toLocaleLowerCase('de-DE'),
    capitalized
  };
}

function applyCapitalization(word: string, capitalize: boolean): string {
  if (!capitalize || !word) return word;
  return word[0].toLocaleUpperCase('de-DE') + word.slice(1);
}

/**
 * Looks up German literary synonyms offline for an exact or inflected query word.
 * Excludes the query word (and its matched base lemma) from returned suggestions,
 * and preserves initial capitalization if the query was capitalized.
 */
export function findSynonymsDe(query: string): SynonymGroup[] {
  const { lower, capitalized } = cleanQuery(query);
  if (!lower) return [];

  const matchedGroupIndices = new Set<number>();
  const excludedLowers = new Set<string>([lower]);

  // 1. Exact match
  const exactHits = EXACT_INDEX.get(lower);
  if (exactHits && exactHits.length > 0) {
    for (const hit of exactHits) {
      matchedGroupIndices.add(hit.groupIndex);
      excludedLowers.add(hit.lower);
    }
  }

  // 2. Irregular base mapping (e.g. "sah" -> "sehen", "ging" -> "gehen")
  if (matchedGroupIndices.size === 0) {
    const base = IRREGULAR_DE_TO_BASE[lower];
    if (base) {
      const baseHits = EXACT_INDEX.get(base);
      if (baseHits && baseHits.length > 0) {
        for (const hit of baseHits) {
          matchedGroupIndices.add(hit.groupIndex);
          excludedLowers.add(hit.lower);
        }
      }
    }
  }

  // 3. Stem match for inflected forms (e.g. "sagte" -> "sagen", "dunklen" -> "dunkel")
  if (matchedGroupIndices.size === 0) {
    const stemKeys = getStemKeys(lower);
    for (const key of stemKeys) {
      const stemHits = STEM_INDEX.get(key);
      if (stemHits && stemHits.length > 0) {
        for (const hit of stemHits) {
          matchedGroupIndices.add(hit.groupIndex);
          excludedLowers.add(hit.lower);
        }
      }
    }
  }

  if (matchedGroupIndices.size === 0) return [];

  const results: SynonymGroup[] = [];
  for (const idx of matchedGroupIndices) {
    const group = NORMALIZED_GROUPS[idx];
    const words = group.words
      .filter((w) => !excludedLowers.has(w.toLocaleLowerCase('de-DE')))
      .map((w) => applyCapitalization(w, capitalized));
    if (words.length > 0) {
      results.push({ groupLabel: group.groupLabel, words });
    }
  }

  return results;
}
