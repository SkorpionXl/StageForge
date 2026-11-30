# Pflichtenheft – StageForge (Desktop-App)

Stand: 30.11.2026 · Version des Dokuments: 0.4 · Autor: Ben

## 1. Ziel

Ein kostenloses, offenes Desktop-Programm für Windows, macOS und Linux, mit dem man **Bühnenpodeste, Traversen und Lampen** planen und das Rig als **MVR** für die **grandMA3** exportieren kann.

Es ersetzt nicht Vectorworks Spotlight komplett. Es deckt das ab, was die meisten wirklich brauchen:
Rig zeichnen → Stückliste → MVR in die MA.

## 2. Zielgruppe

- Hobby-Lichtleute, Schul- und Gemeindetechnik, kleine Verleiher, Azubis
- Leute ohne CAD-Erfahrung → Bedienung muss ohne CAD-Wissen gehen
- Nicht die Zielgruppe: Großproduktionen mit Statiknachweis, Braceworks-Ersatz

## 3. Grundsatzentscheidungen

| Thema | Entscheidung |
|---|---|
| Plattform | Eigenständige Desktop-App für **Windows, macOS, Linux** (Entwicklung auf Linux) |
| Technik | **Electron + TypeScript + Three.js**, Build mit electron-vite, Installer mit electron-builder |
| Warum nicht C++/Qt | geprüft am 25.11.2026: Qt Quick 3D erzwingt GPL-3, libMVRgdtf hat eine Eigenlizenz (GPL-Verträglichkeit unklar), schreibt kein glTF, braucht Boost + Xerces; für Anfänger deutlich schwerer |
| Warum nicht FreeCAD | Entscheidung vom 24.11.2026: eigenes Programm statt Addon; das FreeCAD-Addon liegt in `archive/freecad/` |
| Sprache Code/Oberfläche | Englisch im Code, Oberfläche Deutsch + Englisch |
| Lizenz | **LGPL-2.1-or-later**; alle Abhängigkeiten MIT o. ä. |
| MVR | eigener Writer (XML in ZIP, `jszip`) – MVR 1.6 ist einfach genug |
| GDTF | eigener Reader für Modes, Kanäle und Abmessungen (XML in ZIP) |
| Teile-Daten | JSON-Kataloge in `data/`, getrennt vom Code, geprüft mit JSON-Schema |
| 3D im MVR | `.glb` (glTF 2.0) aus Three.js `GLTFExporter` – Achsen-Konvention per Spike S1 |
| Traversen-Geometrie | wird **parametrisch erzeugt**, nicht als fertige Modelle mitgeliefert |

## 4. Umfang v0.1 (Muss)

### 4.1 Traversen
- Systeme **Global Truss F31, F32, F33, F34** (Standardserie, nicht P/PL)
- Teile: alle Geraden, Ecken (2- bis 6-Weg), T-Stücke, Kreuze, Bodenplatten
- Kreisbögen: erste Daten sind drin (nicht vollständig), Geometrie folgt in v0.2
- Sonderteile (Spindel, variable Ecke, Multibox-Abstandshalter, C30-85/95) folgen später
- Einfügen aus einer **Teile-Bibliothek** (Panel mit System → Teiletyp → Länge)
- **Anschlusspunkte** an jedem Ende: neues Teil rastet am offenen Ende ein, Ausrichtung automatisch
- Drehen um die eigene Achse in 90°-Schritten (bei F33: 120°)
- Drehen in der Draufsicht und Kippen (senkrecht stellen, z. B. für Türme) in 90°-Schritten
- Eigenschaften je Teil: Artikelnummer, Länge, Gewicht, System, Position (MVR), Name

### 4.2 Podeste
- **Generisch**: 2×1, 2×0,5, 1×1, 1×0,5 m und frei wählbar
- **Bütec Standard**: 2×1 und 2×0,5 m, indoor/outdoor
- Höhe = Oberkante Podest, frei einstellbar, mit Presets (20–120 cm)
- Raster-Fang: Podeste rasten Kante an Kante ein
- Beine werden als einfache Stäbe gezeichnet

### 4.3 Lampen
- Lampe aus **lokaler GDTF-Datei** einfügen
- Mode aus der GDTF wählen (Dropdown)
- Felder: FixtureID, Universe, Adresse, Name, Position, Layer
- An Traverse hängen (Lampe rastet auf Gurtrohr) oder frei stehend
- Darstellung in der App: einfache Platzhalter-Box in der Größe aus der GDTF – das echte 3D-Modell zeigt die MA aus der GDTF
- Patch-Kollisionen werden gemeldet (gleiche Adresse doppelt, Bereich überschreitet 512, FixtureID doppelt)
- Neue Lampe bekommt die nächste FixtureID und die nächste freie Adresse; gepatcht wird DMX-Break 1 (Modes mit mehreren Breaks werden gemeldet)
- Kanalzahl je Mode aus der GDTF, auch bei Segment-Modes (GeometryReference/Break)
- Die benutzten GDTF-Dateien werden in die Projektdatei eingebettet, damit ein Projekt eine einzige Datei bleibt

### 4.4 Export
- **MVR 1.6** (DIN SPEC 15801) mit
  - Traversen als `Truss` + `.glb`
  - Podeste als `SceneObject` + `.glb`
  - Lampen als `Fixture` mit GDTF im Archiv, Mode, Adresse, FixtureID
  - Layern und Positionen
- **Stückliste** als CSV: Artikelnummer, Bezeichnung, Anzahl, Einzel- und Gesamtgewicht, „Daten geprüft“; Semikolon als Trenner, UTF-8 mit BOM (Excel), Dezimalkomma bei deutscher Oberfläche
- Export-Dialog mit Sicherheitshinweis und Hinweis, wenn Teile mit `verified: false` benutzt werden

### 4.5 Bedienung
- Ein Fenster: 3D-Ansicht mit Boden-Raster, Seitenleiste mit Bibliothek (Traverse · Podest · Lampe) und Eigenschaften der Auswahl
- Ziehen mit der Maus, Einrasten, Drehen per Taste/Knopf, Rückgängig/Wiederholen
- Projekt speichern/öffnen als `.json`, Export MVR, Stückliste CSV über normale Datei-Dialoge
- Englisch und Deutsch

## 5. Nicht in v0.1

- Statik / Lastberechnung (ausdrücklich nie als Nachweis)
- MVR-Import
- GDTF-Share-Download aus der App
- Motoren/Kettenzüge, Kabel, Ground-Support-Türme als fertige Baugruppen
- 2D-Pläne / Druck
- Kreisbogen-Geometrie, F34P/PL, F44 und andere Hersteller

## 6. Datenmodell

### 6.1 Kataloge (`data/`)
Ein JSON pro System bzw. Hersteller. Jedes Teil hat:

```
id, kind (straight | corner | t_joint | cross | box_corner | base_plate | circle_part | platform),
Maße in mm, weight_kg, source, verified (true/false), geometry (für Ecken etc.)
```

Profil je System: Typ (tube | ladder | triangle | square), Gurtabstand, Rohrdurchmesser.
Aus dem Profil + Länge wird jede Gerade erzeugt.

### 6.2 Projekt-Objekte (TypeScript, `app/src/core/`)
Gespeichert wird nur, was der Nutzer festlegt. Maße und Gewichte kommen beim Öffnen immer frisch aus dem Katalog.

| Objekt | wichtigste Felder |
|---|---|
| `PlacedTruss` | uuid, catalogId, x, y, z (Anfang der Achse, mm), yaw, pitch, roll, name, position |
| `PlacedPlatform` | uuid, catalogId, name, x, y (Mitte), height (Oberkante), yaw (90°-Schritte), width/depth (nur bei freiem Maß) |
| `PlacedFixture` | uuid, fixtureType (GDTF-Dateiname), mode, fixtureId, universe, address (leer = ungepatcht), name, position, layer, x, y, z (Aufhängepunkt), yaw, mount (hängend/stehend) |
| `Layer` | uuid, name – wird zu MVR-Layer |

Jedes Objekt bekommt beim Anlegen eine feste UUID, damit ein späterer Re-Export in der MA dieselben Objekte trifft. Kopien bekommen eine neue UUID.

## 7. MVR-Zuordnung

| Projekt | MVR-Knoten | Geometrie |
|---|---|---|
| PlacedTruss | `Truss` | `Geometry3D` → `.glb` (gleiche Teile per `Symdef`/`Symbol` nur einmal im Archiv) |
| PlacedPlatform | `SceneObject` | `Geometry3D` → `.glb` |
| PlacedFixture | `Fixture` mit GDTFSpec, GDTFMode, FixtureID, FixtureIDNumeric, UnitNumber, Addresses | aus GDTF (kein eigenes Mesh, GDTF-Datei liegt im Archiv) |
| Layer | `Layer` | – |
| Position-Feld | `AUXData/Position` | – |

Koordinaten: Die App arbeitet intern in mm, Z oben – genau wie MVR (auch die Three.js-Szene). Die Lage geht 1:1 in den `Matrix`-Knoten (u, v, w, o), Drehung = Rz(yaw)·Ry(pitch)·Rx(roll). Umrechnung für `.glb` nur in `app/src/renderer/src/gltf.ts`.

Lampen: GDTF zeichnet Geräte hängend (Nullpunkt = Mitte Grundplatte, Körper nach unten). Hängend = Matrix ohne Drehung, stehend = um 180° um X gedreht. Adresse im MVR: `<Address break="0">` mit absoluter Adresse (Universe − 1) · 512 + Adresse.

## 8. Abnahmetest v0.1

Ein Testprojekt, das komplett durchlaufen muss:

1. 8 × 6 m F34-Rechteck auf 4 Ecken C30, Höhe 5 m
2. 4 Türme aus F34 mit Bodenplatten
3. 12 Lampen aus einer GDTF, gepatcht auf Universe 1
4. Bühne aus 6 Bütec 2×1 m auf 80 cm
5. Export MVR → Import in **grandMA3 onPC 2.x**:
   - Traversen, Podeste und Lampen an der richtigen Stelle und in richtiger Größe
   - Lampen mit richtiger Adresse und FixtureID im Patch
6. Stückliste stimmt mit Handzählung überein

## 9. Offene Fragen und Spikes

| # | Frage | Wie klären |
|---|---|---|
| S1 | Erwartet die MA `.glb` in mm/Z-oben oder glTF-Standard m/Y-oben? | in der App einmal mit A, einmal mit B exportieren (oder `spikes/mvr_axis_test.py`), beide in MA3 onPC importieren |
| S2 | ~~Kann FreeCAD `.glb` schreiben?~~ | entfällt: Three.js `GLTFExporter` schreibt `.glb` (geprüft im Prototyp) |
| S3 | ~~`pymvr` mitliefern?~~ | entfällt: eigener MVR-Writer in TypeScript |
| S4 | Wie sehen Ecken/T-Stücke geometrisch aus (Schenkellänge)? | offizielle Global-Truss-Zeichnungen, echtes Teil messen |
| S5 | Bütec: Podesthöhe = Beinlänge + ? | bei SLD/Chapel nachmessen. Bis dahin: Beine schematisch gezeichnet, nicht in der Stückliste |
| S6 | Gewichte der Teile | alle `verified: false` gegen Global-Truss-Datenblatt prüfen |

## 10. Roadmap

| Version | Inhalt |
|---|---|
| v0.1 | Kapitel 4 – Traversen, Podeste, Lampen, MVR-Export, Stückliste, Installer für Win/Mac/Linux |
| v0.2 | Kreisbögen, Türme als Baugruppe, Kettenzüge als Objekt, 2D-Plan (Draufsicht drucken) |
| v0.3 | MVR-Import, GDTF-Share-Anbindung, F34P/PL + F44 |
| v0.4 | Weitere Hersteller (Prolyte, Eurotruss, Milos), weitere Podeste |
| v1.0 | Signierte Installer, Auto-Update, Doku + Video-Tutorial |

## 11. Sicherheit

Das Programm rechnet **keine Statik und keine Lasten**. Gewichte sind Richtwerte zum Planen.
Jede Konstruktion braucht die Herstellerangaben, die Belastungstabellen und eine sachkundige Person.

- **Lastangaben der Hersteller** (z. B. `load_kn_m2` bei Bütec) dürfen in `data/` stehen. Angezeigt werden sie frühestens nach v0.1 und nur mit Quelle und dem Hinweis „Herstellerangabe, vom Programm nicht geprüft“.
- **Sicherheitshinweis** an vier Stellen: README, einmalig beim ersten Start der App, Export-Dialog, Stücklisten-Kopf.
- **Haftung**: Keine eigenen AGB. Der Gewährleistungs- und Haftungsausschluss der LGPL-2.1 gilt. Vor v1.0 rechtlich prüfen lassen.
