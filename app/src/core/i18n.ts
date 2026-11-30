// All visible texts. English is the base, German has exactly the same keys
// (the compiler checks this). Placeholders: {name}.

const en = {
  'app.untitled': 'Untitled',
  'app.loading': 'Loading catalogues…',

  'library.title': 'Library',
  'library.system': 'Truss system',
  'library.hint': 'Click a length to insert. With a truss selected, the new part is attached to its free end.',
  'part.weightUnknown': 'weight unknown',
  'part.unverified': 'Catalogue data not verified yet',
  'library.trusses': 'Trusses',
  'library.platforms': 'Platforms',
  'library.manufacturer': 'Manufacturer',
  'library.platformHint': 'Click a size to insert. With a platform selected, the new one is placed right next to it at the same height.',
  'platform.generic': 'Generic',
  'platform.custom': 'Custom size',
  'platform.indoor': 'indoor',
  'platform.outdoor': 'outdoor',
  'platform.schematicLegs': 'Legs are drawn schematically.',
  'library.fixtures': 'Fixtures',
  'library.loadGdtf': 'Load GDTF…',
  'library.fixtureHint': 'Load GDTF files (e.g. from gdtf-share.com), then click a type to insert. With a truss selected the fixture hangs under it.',
  'library.noTypes': 'No fixture types loaded yet.',
  'fixture.hanging': 'hanging',
  'fixture.standing': 'standing',
  'fixture.channels': '{count} ch',
  'fixture.schematicBox': 'Box drawn schematically (no models in the GDTF).',

  'sel.title': 'Selection',
  'sel.none': 'Nothing selected',
  'sel.length': 'Length',
  'sel.weight': 'Weight',
  'sel.orientation': 'Turn {yaw}° · Tilt {pitch}° · Roll {roll}°',
  'sel.turnOnly': 'Turn {yaw}°',
  'sel.x': 'X (mm)',
  'sel.y': 'Y (mm)',
  'sel.z': 'Height of axis (mm)',
  'sel.height': 'Top of deck (mm)',
  'sel.preset': 'Height preset',
  'sel.presetNone': '–',
  'sel.width': 'Width (mm)',
  'sel.depth': 'Depth (mm)',
  'sel.mode': 'DMX mode',
  'sel.fixtureId': 'Fixture ID',
  'sel.universe': 'Universe',
  'sel.address': 'Address',
  'sel.nextFree': 'Next free',
  'sel.layer': 'Layer',
  'sel.mount': 'Mounting',
  'sel.zHang': 'Height of hang point (mm)',
  'sel.patch': 'Patch {range} ({count} ch)',
  'sel.unpatched': 'Not patched',
  'sel.name': 'Name',
  'sel.position': 'Position (MVR)',
  'sel.positionHint': 'e.g. Front truss',
  'sel.turn': 'Turn 90°',
  'sel.tilt': 'Tilt 90°',
  'sel.roll': 'Roll {step}°',
  'sel.delete': 'Delete',

  'toolbar.new': 'New',
  'toolbar.open': 'Open…',
  'toolbar.save': 'Save',
  'toolbar.saveAs': 'Save as…',
  'toolbar.undo': 'Undo',
  'toolbar.redo': 'Redo',
  'toolbar.fit': 'Fit view',
  'toolbar.exportMvr': 'Export MVR…',
  'toolbar.exportBom': 'Parts list (CSV)…',

  'status.inserted': '{id} inserted',
  'status.attached': '{id} attached to {target}',
  'status.otherSystem': '{id} is a different system than the selection – placed separately',
  'status.noFreeEnd': 'The selection has no free end – placed separately',
  'status.beside': '{id} placed next to {target}',
  'status.noRoom': 'No free side next to the selection – placed separately',
  'status.separate': '{id} does not fit onto the selection – placed separately',
  'status.minHeight': 'Lowest possible height is {mm} mm (deck + frame)',
  'status.gdtfLoaded': '{count} fixture types loaded',
  'status.gdtfFailed': 'Could not read {file}: {message}',
  'status.hung': '{id} hung on {target}',
  'status.patchProblems': '{count} patch problems',
  'status.missingGdtf': 'GDTF file missing for: {files}',
  'status.snapped': 'Snapped to {target}',
  'status.deleted': '{id} deleted',
  'status.undo': 'Undone',
  'status.redo': 'Redone',
  'status.nothingToUndo': 'Nothing to undo',
  'status.nothingToRedo': 'Nothing to redo',
  'status.saved': 'Saved: {path}',
  'status.opened': 'Opened: {path}',
  'status.new': 'New project',
  'status.exported': 'MVR exported: {path}',
  'status.bomSaved': 'Parts list saved: {path}',
  'status.nothingToExport': 'Nothing to export yet',
  'status.error': 'Error: {message}',
  'status.discard': 'Discard unsaved changes?',

  'project.notAProject': 'This is not a StageForge project file.',
  'project.invalidJson': 'The file is not valid JSON.',
  'project.unsupportedVersion': 'Project version {version} is not supported.',
  'project.unknownPart': 'Unknown part {id} was skipped.',
  'project.newUuid': '{id}: missing or duplicate id, a new one was assigned.',
  'project.unknownMode': 'Mode "{mode}" not found in {type}, the first mode is used.',

  'catalog.errorTitle': 'The part catalogues in data/ could not be loaded:',

  'dialog.ok': 'OK',
  'dialog.cancel': 'Cancel',
  'dialog.discard': 'Discard changes',

  'export.title': 'Export MVR',
  'export.unverified': '{count} parts use catalogue data that has not been checked against the manufacturer yet:',
  'export.allVerified': 'All parts use verified catalogue data.',
  'export.patchProblems': 'Patch problems:',
  'export.convention': 'Axes inside the .glb files (spike S1 – until it is clear what grandMA3 expects)',
  'export.conventionA': 'A: millimetres, Z up (like MVR)',
  'export.conventionB': 'B: metres, Y up (glTF standard)',
  'export.export': 'Export',

  'safety.title': 'Safety',
  'safety.long':
    'This program does not perform any structural or load calculations.\n\n' +
    'Weights are guide values for planning only. Catalogue data marked as not verified ' +
    "has not been checked against the manufacturer's documents.\n\n" +
    "Every structure needs the manufacturer's data and load tables and must be checked by a competent person.\n\n" +
    'This software is provided without any warranty (LGPL-2.1-or-later).',
  'safety.short':
    "No structural or load calculation. Weights are guide values. Check every structure with the manufacturer's load tables.",

  'help.keys':
    'Drag a part to move it · left mouse on empty space: orbit · right mouse: pan · wheel: zoom · ' +
    'R turn · K tilt · T roll · Del delete · Ctrl+Z undo · Ctrl+Y redo · F fit view',

  'bom.title': 'Parts list',
  'bom.project': 'Project',
  'bom.date': 'Date',
  'bom.articleNo': 'Article no.',
  'bom.description': 'Description',
  'bom.qty': 'Qty',
  'bom.unitWeight': 'Unit weight (kg)',
  'bom.totalWeight': 'Total weight (kg)',
  'bom.verified': 'Data verified',
  'bom.yes': 'yes',
  'bom.no': 'no',
  'bom.unknown': 'unknown',
  'bom.sum': 'Total (known weights only)',
  'bom.missingWeights': '{count} parts have no weight in the catalogue – the total is too low.',
  'bom.straight': '{manufacturer} {system} straight {length} m',
  'bom.platform': '{manufacturer} platform {size}',
  'bom.customSize': 'custom size',
  'bom.legsMissing': 'Platform legs are not included in this list yet.',
  'patch.overlap': '{a} and {b} overlap in universe {universe} ({from}–{to})',
  'patch.overflow': '{name} runs past address 512 in universe {universe} (up to {last})',
  'patch.duplicateId': 'Fixture ID {id} is used {count} times',
  'patch.unknownMode': '{name}: DMX mode not found in the GDTF',
  'patch.multiBreak': '{name}: mode has several DMX breaks, only break 1 is patched',

  'menu.file': 'File',
  'menu.quit': 'Quit',
  'menu.edit': 'Edit',
  'menu.cut': 'Cut',
  'menu.copy': 'Copy',
  'menu.paste': 'Paste',
  'menu.selectAll': 'Select all',
  'menu.view': 'View',
  'menu.reload': 'Reload',
  'menu.devTools': 'Developer tools',
  'menu.fullscreen': 'Full screen',

  'file.project': 'StageForge project',
  'file.mvr': 'My Virtual Rig',
  'file.csv': 'CSV table',
  'file.gdtf': 'GDTF fixture type'
} as const

export type MessageKey = keyof typeof en

const de: Record<MessageKey, string> = {
  'app.untitled': 'Unbenannt',
  'app.loading': 'Kataloge werden geladen …',

  'library.title': 'Bibliothek',
  'library.system': 'Traversen-System',
  'library.hint': 'Klick auf eine Länge fügt das Teil ein. Ist eine Traverse ausgewählt, wird das neue Teil an ihr freies Ende gesetzt.',
  'part.weightUnknown': 'Gewicht unbekannt',
  'part.unverified': 'Katalogdaten noch nicht geprüft',
  'library.trusses': 'Traversen',
  'library.platforms': 'Podeste',
  'library.manufacturer': 'Hersteller',
  'library.platformHint': 'Klick auf eine Größe fügt das Podest ein. Ist ein Podest ausgewählt, kommt das neue direkt daneben, in gleicher Höhe.',
  'platform.generic': 'Generisch',
  'platform.custom': 'Freies Maß',
  'platform.indoor': 'innen',
  'platform.outdoor': 'außen',
  'platform.schematicLegs': 'Beine werden schematisch gezeichnet.',
  'library.fixtures': 'Lampen',
  'library.loadGdtf': 'GDTF laden …',
  'library.fixtureHint': 'GDTF-Dateien laden (z. B. von gdtf-share.com), dann auf einen Typ klicken. Ist eine Traverse ausgewählt, hängt die Lampe darunter.',
  'library.noTypes': 'Noch keine Gerätetypen geladen.',
  'fixture.hanging': 'hängend',
  'fixture.standing': 'stehend',
  'fixture.channels': '{count} Kanäle',
  'fixture.schematicBox': 'Box schematisch gezeichnet (keine Modelle in der GDTF).',

  'sel.title': 'Auswahl',
  'sel.none': 'Nichts ausgewählt',
  'sel.length': 'Länge',
  'sel.weight': 'Gewicht',
  'sel.orientation': 'Drehen {yaw}° · Kippen {pitch}° · Rollen {roll}°',
  'sel.turnOnly': 'Drehen {yaw}°',
  'sel.x': 'X (mm)',
  'sel.y': 'Y (mm)',
  'sel.z': 'Höhe Achse (mm)',
  'sel.height': 'Höhe Oberkante (mm)',
  'sel.preset': 'Höhe wählen',
  'sel.presetNone': '–',
  'sel.width': 'Breite (mm)',
  'sel.depth': 'Tiefe (mm)',
  'sel.mode': 'DMX-Mode',
  'sel.fixtureId': 'FixtureID',
  'sel.universe': 'Universe',
  'sel.address': 'Adresse',
  'sel.nextFree': 'Nächste freie',
  'sel.layer': 'Layer',
  'sel.mount': 'Montage',
  'sel.zHang': 'Höhe Aufhängepunkt (mm)',
  'sel.patch': 'Patch {range} ({count} Kanäle)',
  'sel.unpatched': 'Nicht gepatcht',
  'sel.name': 'Name',
  'sel.position': 'Position (MVR)',
  'sel.positionHint': 'z. B. Fronttraverse',
  'sel.turn': 'Drehen 90°',
  'sel.tilt': 'Kippen 90°',
  'sel.roll': 'Rollen {step}°',
  'sel.delete': 'Löschen',

  'toolbar.new': 'Neu',
  'toolbar.open': 'Öffnen …',
  'toolbar.save': 'Speichern',
  'toolbar.saveAs': 'Speichern unter …',
  'toolbar.undo': 'Rückgängig',
  'toolbar.redo': 'Wiederholen',
  'toolbar.fit': 'Alles zeigen',
  'toolbar.exportMvr': 'Export MVR …',
  'toolbar.exportBom': 'Stückliste (CSV) …',

  'status.inserted': '{id} eingefügt',
  'status.attached': '{id} an {target} angesetzt',
  'status.otherSystem': '{id} ist ein anderes System als die Auswahl – separat platziert',
  'status.noFreeEnd': 'Die Auswahl hat kein freies Ende – separat platziert',
  'status.beside': '{id} neben {target} gesetzt',
  'status.noRoom': 'Neben der Auswahl ist kein Platz frei – separat platziert',
  'status.separate': '{id} passt nicht an die Auswahl – separat platziert',
  'status.minHeight': 'Niedrigste mögliche Höhe ist {mm} mm (Belag + Rahmen)',
  'status.gdtfLoaded': '{count} Gerätetypen geladen',
  'status.gdtfFailed': '{file} konnte nicht gelesen werden: {message}',
  'status.hung': '{id} an {target} gehängt',
  'status.patchProblems': '{count} Patch-Probleme',
  'status.missingGdtf': 'GDTF-Datei fehlt für: {files}',
  'status.snapped': 'Eingerastet an {target}',
  'status.deleted': '{id} gelöscht',
  'status.undo': 'Rückgängig gemacht',
  'status.redo': 'Wiederholt',
  'status.nothingToUndo': 'Nichts zum Rückgängigmachen',
  'status.nothingToRedo': 'Nichts zum Wiederholen',
  'status.saved': 'Gespeichert: {path}',
  'status.opened': 'Geöffnet: {path}',
  'status.new': 'Neues Projekt',
  'status.exported': 'MVR exportiert: {path}',
  'status.bomSaved': 'Stückliste gespeichert: {path}',
  'status.nothingToExport': 'Noch nichts zum Exportieren',
  'status.error': 'Fehler: {message}',
  'status.discard': 'Ungespeicherte Änderungen verwerfen?',

  'project.notAProject': 'Das ist keine StageForge-Projektdatei.',
  'project.invalidJson': 'Die Datei ist kein gültiges JSON.',
  'project.unsupportedVersion': 'Projektversion {version} wird nicht unterstützt.',
  'project.unknownPart': 'Unbekanntes Teil {id} wurde übersprungen.',
  'project.newUuid': '{id}: fehlende oder doppelte ID, eine neue wurde vergeben.',
  'project.unknownMode': 'Mode „{mode}“ gibt es in {type} nicht, der erste Mode wird benutzt.',

  'catalog.errorTitle': 'Die Teilekataloge in data/ konnten nicht geladen werden:',

  'dialog.ok': 'OK',
  'dialog.cancel': 'Abbrechen',
  'dialog.discard': 'Änderungen verwerfen',

  'export.title': 'Export MVR',
  'export.unverified': '{count} Teile nutzen Katalogdaten, die noch nicht gegen den Hersteller geprüft sind:',
  'export.allVerified': 'Alle Teile nutzen geprüfte Katalogdaten.',
  'export.patchProblems': 'Patch-Probleme:',
  'export.convention': 'Achsen in den .glb-Dateien (Spike S1 – bis klar ist, was die grandMA3 erwartet)',
  'export.conventionA': 'A: Millimeter, Z oben (wie MVR)',
  'export.conventionB': 'B: Meter, Y oben (glTF-Norm)',
  'export.export': 'Exportieren',

  'safety.title': 'Sicherheit',
  'safety.long':
    'Dieses Programm rechnet keine Statik und keine Lasten.\n\n' +
    'Gewichte sind Richtwerte zum Planen. Als „nicht geprüft“ markierte Katalogdaten ' +
    'wurden noch nicht mit den Unterlagen des Herstellers abgeglichen.\n\n' +
    'Jede Konstruktion braucht die Herstellerangaben und Belastungstabellen und muss von einer sachkundigen Person geprüft werden.\n\n' +
    'Die Software wird ohne jede Gewährleistung bereitgestellt (LGPL-2.1-or-later).',
  'safety.short':
    'Keine Statik, keine Lastberechnung. Gewichte sind Richtwerte. Jede Konstruktion mit den Belastungstabellen des Herstellers prüfen.',

  'help.keys':
    'Teil ziehen: verschieben · linke Maus auf leerer Fläche: Ansicht drehen · rechte Maus: verschieben · Rad: Zoom · ' +
    'R drehen · K kippen · T rollen · Entf löschen · Strg+Z rückgängig · Strg+Y wiederholen · F alles zeigen',

  'bom.title': 'Stückliste',
  'bom.project': 'Projekt',
  'bom.date': 'Datum',
  'bom.articleNo': 'Artikelnummer',
  'bom.description': 'Bezeichnung',
  'bom.qty': 'Anzahl',
  'bom.unitWeight': 'Einzelgewicht (kg)',
  'bom.totalWeight': 'Gesamtgewicht (kg)',
  'bom.verified': 'Daten geprüft',
  'bom.yes': 'ja',
  'bom.no': 'nein',
  'bom.unknown': 'unbekannt',
  'bom.sum': 'Summe (nur bekannte Gewichte)',
  'bom.missingWeights': '{count} Teile haben im Katalog kein Gewicht – die Summe ist zu niedrig.',
  'bom.straight': '{manufacturer} {system} Gerade {length} m',
  'bom.platform': 'Podest {size} – {manufacturer}',
  'bom.customSize': 'Sondermaß',
  'bom.legsMissing': 'Podestbeine sind in dieser Liste noch nicht enthalten.',
  'patch.overlap': '{a} und {b} überschneiden sich in Universe {universe} ({from}–{to})',
  'patch.overflow': '{name} geht in Universe {universe} über Adresse 512 hinaus (bis {last})',
  'patch.duplicateId': 'FixtureID {id} ist {count}-mal vergeben',
  'patch.unknownMode': '{name}: DMX-Mode in der GDTF nicht gefunden',
  'patch.multiBreak': '{name}: Mode hat mehrere DMX-Breaks, nur Break 1 wird gepatcht',

  'menu.file': 'Datei',
  'menu.quit': 'Beenden',
  'menu.edit': 'Bearbeiten',
  'menu.cut': 'Ausschneiden',
  'menu.copy': 'Kopieren',
  'menu.paste': 'Einfügen',
  'menu.selectAll': 'Alles auswählen',
  'menu.view': 'Ansicht',
  'menu.reload': 'Neu laden',
  'menu.devTools': 'Entwicklerwerkzeuge',
  'menu.fullscreen': 'Vollbild',

  'file.project': 'StageForge-Projekt',
  'file.mvr': 'My Virtual Rig',
  'file.csv': 'CSV-Tabelle',
  'file.gdtf': 'GDTF-Gerätetyp'
}

export type Lang = 'en' | 'de'
export type Params = Record<string, string | number>

/** A message that core code hands to the UI, translated there. */
export interface Notice {
  key: MessageKey
  params?: Params
}

export const dictionaries: Record<Lang, Record<MessageKey, string>> = { en, de }

let lang: Lang = 'en'

export function detectLanguage(locale: string): Lang {
  return locale.toLowerCase().startsWith('de') ? 'de' : 'en'
}

export function setLanguage(l: Lang): void {
  lang = l
}

export function getLanguage(): Lang {
  return lang
}

export function t(key: MessageKey, params?: Params): string {
  const text = dictionaries[lang][key]
  if (!params) return text
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m))
}

/** Number in the current language (decimal comma in German). */
export function formatNumber(n: number, maxDigits = 2): string {
  return new Intl.NumberFormat(lang === 'de' ? 'de-DE' : 'en-GB', {
    maximumFractionDigits: maxDigits,
    useGrouping: false
  }).format(n)
}
