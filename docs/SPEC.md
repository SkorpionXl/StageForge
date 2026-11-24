# Pflichtenheft – FreeCAD Stage Workbench (Arbeitstitel)

Stand: 24.11.2026 · Version des Dokuments: 0.2 · Autor: Ben

## 1. Ziel

Ein kostenloses, offenes FreeCAD-Addon, mit dem man **Bühnenpodeste, Traversen und Lampen** planen und das Rig als **MVR** für die **grandMA3** exportieren kann.

Es ersetzt nicht Vectorworks Spotlight komplett. Es deckt das ab, was die meisten wirklich brauchen:
Rig zeichnen → Stückliste → MVR in die MA.

## 2. Zielgruppe

- Hobby-Lichtleute, Schul- und Gemeindetechnik, kleine Verleiher, Azubis
- Leute, die mit FreeCAD noch nie gearbeitet haben → Bedienung muss ohne CAD-Wissen gehen
- Nicht die Zielgruppe: Großproduktionen mit Statiknachweis, Braceworks-Ersatz

## 3. Grundsatzentscheidungen

| Thema | Entscheidung |
|---|---|
| Plattform | FreeCAD **1.1** oder neuer |
| Addon-Struktur | „Modern namespaced addon“ (`freecad/<Name>/init_gui.py`, `package.xml`) |
| Sprache Code/Oberfläche | Englisch als Basis, deutsche Übersetzung (Qt-Translation) |
| Lizenz | **LGPL-2.1-or-later** (wie FreeCAD) |
| MVR-Bibliothek | `pymvr` (MIT, reines Python, keine Abhängigkeiten) |
| GDTF-Bibliothek | `pygdtf` zum Auslesen von Modes und Kanälen |
| Teile-Daten | JSON-Kataloge in `data/`, getrennt vom Code |
| 3D im MVR | `.glb` (glTF 2.0) – Konvention wird per Spike geklärt (Kap. 9) |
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
- Darstellung in FreeCAD: einfache Platzhalter-Box in der Größe aus der GDTF – das echte 3D-Modell zeigt die MA aus der GDTF
- Patch-Kollisionen werden gemeldet (gleiche Adresse doppelt, Bereich überschreitet 512)

### 4.4 Export
- **MVR 1.6** (DIN SPEC 15801) mit
  - Traversen als `Truss` + `.glb`
  - Podeste als `SceneObject` + `.glb`
  - Lampen als `Fixture` mit GDTF im Archiv, Mode, Adresse, FixtureID
  - Layern und Positionen
- **Stückliste** als CSV: Artikelnummer, Bezeichnung, Anzahl, Einzel- und Gesamtgewicht
- Hinweis im Export-Dialog, wenn Teile mit `verified: false` benutzt werden

### 4.5 Bedienung
- Eine Werkbank „Stage“ mit Toolbar: Traverse · Podest · Lampe · Export MVR · Stückliste
- Alle Eingaben über Panels links (Task-Panel), keine Python-Konsole nötig
- Englisch und Deutsch

## 5. Nicht in v0.1

- Statik / Lastberechnung (ausdrücklich nie als Nachweis)
- MVR-Import
- GDTF-Share-Download aus dem Plugin
- Motoren/Kettenzüge, Kabel, Ground-Support-Türme als fertige Baugruppen
- 2D-Pläne (TechDraw)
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

### 6.2 FreeCAD-Objekte (Python Feature)
| Objekt | wichtigste Eigenschaften |
|---|---|
| `StageTruss` | CatalogId, System, Length, Weight, Roll, MvrPosition, MvrUuid |
| `StagePlatform` | CatalogId, Width, Depth, Height, LegType |
| `StageFixture` | GdtfFile, GdtfMode, FixtureId, Universe, Address, MvrUuid |
| `StageLayer` | Gruppe, wird zu MVR-Layer |

Jedes Objekt bekommt beim Anlegen eine feste UUID, damit ein späterer Re-Export in der MA dieselben Objekte trifft.

## 7. MVR-Zuordnung

| FreeCAD | MVR-Knoten | Geometrie |
|---|---|---|
| StageTruss | `Truss` | `Geometry3D` → `.glb` (gleiche Teile per `Symdef`/`Symbol` nur einmal im Archiv) |
| StagePlatform | `SceneObject` | `Geometry3D` → `.glb` |
| StageFixture | `Fixture` | aus GDTF (kein eigenes Mesh) |
| StageLayer | `Layer` | – |
| Position-Feld | `AUXData/Position` | – |

Koordinaten: FreeCAD arbeitet in mm, Z oben – genau wie MVR. Die Placement-Matrix geht 1:1 in den `Matrix`-Knoten (u, v, w, o).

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
| S1 | Erwartet die MA `.glb` in mm/Z-oben oder glTF-Standard m/Y-oben? | `spikes/mvr_axis_test.py` – beide MVR in MA3 onPC importieren |
| S2 | Kann FreeCAD 1.1 selbst `.glb` schreiben, und welche Achsen-Konvention nutzt es? | in Claude Code testen |
| S3 | Darf `pymvr` mitgeliefert werden oder kommt es auf die Allow-List? | Issue bei FreeCAD/Addons stellen, sonst `_vendor/` |
| S4 | Wie sehen Ecken/T-Stücke geometrisch aus (Schenkellänge)? | offizielle Global-Truss-Zeichnungen, echtes Teil messen |
| S5 | Bütec: Podesthöhe = Beinlänge + ? | bei SLD/Chapel nachmessen |
| S6 | Gewichte der Teile | alle `verified: false` gegen Global-Truss-Datenblatt prüfen |

## 10. Roadmap

| Version | Inhalt |
|---|---|
| v0.1 | Kapitel 4 – Traversen, Podeste, Lampen, MVR-Export, Stückliste |
| v0.2 | Kreisbögen, Türme als Baugruppe, Kettenzüge als Objekt, 2D-Plan mit TechDraw |
| v0.3 | MVR-Import, GDTF-Share-Anbindung, F34P/PL + F44 |
| v0.4 | Weitere Hersteller (Prolyte, Eurotruss, Milos), weitere Podeste |
| v1.0 | Aufnahme in den FreeCAD Addon Manager, Doku + Video-Tutorial |

## 11. Sicherheit

Das Plugin rechnet **keine Statik und keine Lasten**. Gewichte sind Richtwerte zum Planen.
Jede Konstruktion braucht die Herstellerangaben, die Belastungstabellen und eine sachkundige Person.

- **Lastangaben der Hersteller** (z. B. `load_kn_m2` bei Bütec) dürfen in `data/` stehen. Angezeigt werden sie frühestens nach v0.1 und nur mit Quelle und dem Hinweis „Herstellerangabe, vom Plugin nicht geprüft“.
- **Sicherheitshinweis** an vier Stellen: README, einmalig beim ersten Start der Workbench, Export-Dialog, Stücklisten-Kopf.
- **Haftung**: Keine eigenen AGB. Der Gewährleistungs- und Haftungsausschluss der LGPL-2.1 gilt. Vor v1.0 (Addon Manager) rechtlich prüfen lassen.
