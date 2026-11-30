# Stage Planner – Scope v0.2

Eigenständiges Programm (kein FreeCAD-Plugin mehr). Nummern in eckigen Klammern verweisen auf `funktionen-gesamt.md`.

## Ziel von v0.2
Ein Lichtplaner kann eine Bühne mit Traversen, Podesten, Kettenzügen und Scheinwerfern aufbauen, Gewichte sehen, DMX patchen und das Ganze als **MVR-Datei in grandMA3 laden**. Alles andere ist bewusst draußen.

**Erfolgskriterium:** Eine Beispielplanung (1 Bühne, 2 Traversen, 4 Kettenzüge, 12 Scheinwerfer) lässt sich als `.mvr` exportieren und in grandMA3 (oder MA3-OnPC) importieren, mit korrekter Position, Rotation, Fixture-Typ und Patch.

---

## Muss in v0.2 (Reihenfolge = Bauabfolge)

### Block A – Grundgerüst
- [1] Projektdatei speichern/laden
- [2] Einheiten (intern immer mm)
- [4] Klassen mit Sichtbarkeit
- [7] Eigenschaften-Panel
- [8] Snapping (Punkt, Raster, Verbindungsstelle)
- [33] 3D-Viewer (Orbit, Pan, Zoom, Draufsicht)
- [21] Verschieben, Rotieren, Spiegeln
- [22] Duplizieren (Reihe/Raster)

### Block B – Bühne und Traversen
- [62] Bühnenpodest rechteckig (Maße, Höhe, Gewicht)
- [129] Traverse aus Bibliothek (nur Global Truss)
- [130] Gerade Stücke in Standardlängen
- [131] Ecken und T-Stücke
- [132] Auto-Connect
- [136] Hängeposition (benannt, Gruppe)
- [137] Last wandert mit der Hängeposition
- [138] Länge und Gewicht je Hängeposition
- [139] Kettenzug (Position, WLL, Eigengewicht, Kettenlänge)
- [144] Gewichtssumme fürs ganze Rig

### Block C – Licht
- [85] Scheinwerfer platzieren
- [86] GDTF zuweisen (DMX-Modus, Footprint, Geometrie)
- [89] Fokuspunkt
- [90] Auf Fokuspunkt ausrichten (Pan/Tilt)
- [97] Nummerierung (Gerätenummer, Kanal) nach Auswahlreihenfolge
- [99] Suchen und Ändern (nur Kanal/Adresse/Typ)

### Block D – Patch und Export
- [119] DMX-Patch-Tabelle
- [120] Konflikterkennung
- [121] Freie Adressblöcke automatisch zuweisen
- [122] **MVR-Export**
- [214] Stückliste (Traversen, Podeste, Kettenzüge, Scheinwerfer), Export als CSV

---

## Kann in v0.2, wenn Zeit ist
- [18] Basis-2D (Linie, Rechteck, Text) für Hallenumriss
- [47] Bild/PDF als Hintergrund
- [145] Systemprüfung (lose Traversen, Kettenzug ohne Last)
- [218] PDF-Export der Draufsicht

## Zusatzanforderungen (keine Vectorworks-Funktion, aber nötig für ein eigenes Programm)
- Undo/Redo
- GLB-Import für 3D-Modelle von Fixtures (MVR braucht Geometrie)

## Bewusst NICHT in v0.2
Alles andere, besonders:
- Statik (146–148), Bridles (141)
- Kabel und Strom (Abschnitt 10), Video und Audio (Abschnitt 11)
- Rendering und Previz (Abschnitt 12), Live-DMX (125–127)
- MVR-Import (123) → **v0.3**
- Vorhänge, Bestuhlung, Treppen, Zelte (63–73)
- Mehrbenutzer, ConnectCAD-Ersatz, Scripting

---

## Technische Hinweise für Claude Code

### Datenmodell (Kern)
- Szene = Baum aus Objekten mit eindeutiger **UUID** (MVR verlangt UUIDs).
- Jedes Objekt hat eine **4×4-Transformationsmatrix** relativ zum Eltern-Objekt.
- Typen: `Layer`, `Truss`, `StageDeck`, `Hoist`, `HangingPosition` (Gruppe), `Fixture`, `FocusPoint`.
- Hängeposition ist Eltern-Gruppe: Wird sie bewegt, bewegen sich Kinder mit.
- Gewichte und Maße kommen aus Bibliotheksdateien (JSON), nicht hartcodiert.

### Bibliotheken
- Traversen als JSON: Hersteller, Typ, Länge, Gewicht, Querschnitt, Verbindungspunkte (Position + Richtung), 3D-Modell.
- Zuerst nur Global Truss. Struktur muss weitere Hersteller ohne Code-Änderung erlauben.
- Datenquellen für Maße/Gewichte: Herstellerdatenblätter. **Nicht raten**, fehlende Werte als `null` markieren.

### MVR / GDTF
- MVR ist ein ZIP mit `GeneralSceneDescription.xml`, den 3D-Dateien und den eingebetteten `.gdtf`-Dateien.
- GDTF ist ebenfalls ein ZIP mit `description.xml`. Daraus Modi, Kanäle und Footprint lesen.
- Offizielle Spezifikation (DIN SPEC 15800/15801) und GDTF-Share (gdtf-share.com) vor der Umsetzung lesen. Koordinatensystem, Einheiten und Achsenrichtung genau gegen die Spezifikation prüfen, nicht aus dem Gedächtnis annehmen.
- Fixture im MVR: UUID, Name, Matrix, GDTF-Spec, GDTF-Mode, FixtureID, UnitNumber, Addresses (Universe/Adresse), Position-Referenz.
- Test: Export in grandMA3-Onpc oder MA3 importieren und Ergebnis mit Screenshot dokumentieren.

### Pan/Tilt-Berechnung (90)
- Aus Position, Fokuspunkt und Fixture-Montage (hängend/stehend, Rotation) berechnen.
- Grenzen und Nullrichtung aus GDTF-Geometrie, nicht pauschal annehmen.

### Technik-Stack (Empfehlung, änderbar)
- Python, Desktop-GUI mit PySide6, 3D über OpenGL/Qt3D oder pyqtgraph.
- Kerngeometrie und Dateiformate als eigene Module ohne GUI-Abhängigkeit (testbar).
- Tests: pytest, besonders für Auto-Connect, Gewichtssumme, Patch-Konflikte und MVR-Struktur.

### Reihenfolge-Vorschlag
1. Szenenmodell und Speichern/Laden (Block A, ohne GUI testbar)
2. MVR-Export mit nur einem Fixture und einem Truss, früh gegen grandMA3 testen
3. 3D-Viewer, dann Traversen-Auto-Connect
4. Hängepositionen und Gewichte
5. Patch-Tabelle und Konflikterkennung
6. Restliche GUI

## Offene Fragen für Ben
- Zielplattform: Windows, macOS, beides?
- Soll v0.2 schon zeichnen können oder reicht Platzieren per Dialog/Eigenschaften-Panel?
- Wie viele Traversen-Typen von Global Truss braucht ihr real (F34, F44 …)?
