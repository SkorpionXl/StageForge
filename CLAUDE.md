# CLAUDE.md – FreeCAD Stage Workbench

## Worum es geht
FreeCAD-Addon zum Planen von Traversen (Global Truss F31–F34), Bühnenpodesten (generisch + Bütec) und Lampen (GDTF), mit **MVR-Export für grandMA3** und Stückliste.
Zielgruppe: Hobby-Nutzer und kleine Teams, die Vectorworks Spotlight nicht brauchen.

Die komplette Spezifikation steht in `docs/SPEC.md`. Bei Unklarheiten gilt die SPEC. Wenn etwas in der SPEC fehlt oder falsch ist: nachfragen, dann die SPEC anpassen.

## Zusammenarbeit mit Ben
- Ben ist Azubi Veranstaltungstechnik, kennt sich mit Licht/Rigging aus, lernt Programmieren dabei.
- Antworten auf **Deutsch**, kurz, direkt, in Stichpunkten.
- Klare Empfehlung statt Optionsliste. Am Ende immer konkrete nächste Schritte.
- Vor größeren Änderungen kurz den Plan nennen. Nach jeder Etappe erklären, was gemacht wurde und wie Ben es in FreeCAD testet.
- Kleine Commits mit klaren Nachrichten (englisch, Imperativ).

## Tech-Stack
- FreeCAD **1.1+**, Python wie in FreeCAD gebündelt
- Addon-Struktur „modern namespaced“:
  ```
  package.xml
  Resources/Icons/
  freecad/StageWB/__init__.py
  freecad/StageWB/init_gui.py      # Workbench-Klasse, nur leichte Imports!
  freecad/StageWB/commands/        # ein Modul pro Befehl
  freecad/StageWB/objects/         # FeaturePython: StageTruss, StagePlatform, StageFixture
  freecad/StageWB/geometry/        # Traversen-/Podest-Geometrie aus Katalogdaten
  freecad/StageWB/catalog/         # Laden + Validieren der JSONs aus data/
  freecad/StageWB/export/          # MVR- und CSV-Export
  freecad/StageWB/_vendor/         # pymvr/pygdtf, falls nicht auf der Allow-List
  freecad/StageWB/translations/
  data/                            # Kataloge, KEIN Code
  tests/                           # pytest, ohne GUI lauffähig
  spikes/                          # Wegwerf-Experimente
  ```
- `pymvr` (MIT) für MVR, `pygdtf` für GDTF. Beide erst über die FreeCAD-Allow-List versuchen, sonst nach `_vendor/` mit LICENSE und `_vendor/README.md` (Version, Quelle, Grund). Import immer über den eigenen Namespace.

## Harte Regeln
1. **Keine erfundenen Teiledaten.** Maße und Gewichte kommen nur aus `data/`. Fehlt ein Wert: `null` lassen und im Issue/Commit vermerken.
2. Teile mit `"verified": false` funktionieren, lösen aber beim Export einen Hinweis aus.
3. **Keine Statik, keine Lastberechnung.** Lastangaben der Hersteller dürfen in `data/` stehen und nur mit Quelle und Hinweis „vom Plugin nicht geprüft“ angezeigt werden (frühestens nach v0.1). Gewichte sind Richtwerte. Sicherheitshinweis steht im README, einmalig beim ersten Start der Workbench, im Export-Dialog und im Stücklisten-Kopf. Keine eigenen AGB – der Gewährleistungsausschluss der LGPL reicht; vor v1.0 rechtlich prüfen lassen.
4. Koordinaten intern in **mm, Z oben** (FreeCAD = MVR). Umrechnung für `.glb` nur an einer Stelle (`export/gltf.py`), nach Ergebnis von Spike S1.
5. Jedes Stage-Objekt bekommt beim Anlegen eine feste UUID und behält sie (für Re-Export in die MA).
6. `init_gui.py` importiert nur, was für die Workbench-Anmeldung nötig ist. Schwere Imports (pymvr, numpy) erst im Befehl.
7. Logik ohne FreeCAD-GUI testbar halten: Geometrie- und Exportfunktionen bekommen Daten rein, nicht `FreeCADGui`.
8. Englisch im Code und als Oberflächen-Basis. Alle sichtbaren Texte über `QT_TRANSLATE_NOOP`/`translate()`.

## Entwicklungsumgebung (Bens Rechner)
- System: Ubuntu 26.04 LTS, System-Python 3.14
- FreeCAD **1.1.4 als AppImage**: `~/Programme/FreeCAD_1.1.4-Linux-x86_64-py311.AppImage` (nicht im PATH)
- FreeCAD bringt eigenes **Python 3.11** mit → Code muss mit 3.11 laufen (keine 3.12+-Syntax).
- User-Daten: `~/.local/share/FreeCAD/v1-1/`
- Mod-Ordner: `~/.local/share/FreeCAD/v1-1/Mod/`, Addon ist als `Mod/StageWB` verlinkt
- Repo: `~/Dokumente/Projekte/FreeCAD_StageForge`
- venv für pytest/Spikes: `.venv/` mit System-Python 3.14, Pakete aus `requirements-dev.txt`

## Befehle
- venv anlegen: `python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt`
- Tests: `.venv/bin/pytest tests/`
- FreeCAD ohne GUI: `~/Programme/FreeCAD_1.1.4-Linux-x86_64-py311.AppImage freecadcmd <script.py>`
  (AppRun startet jedes Programm aus `usr/bin/` des AppImage, wenn es als 1. Argument kommt)
- Addon lokal installieren: `mkdir -p ~/.local/share/FreeCAD/v1-1/Mod && ln -s "$PWD" ~/.local/share/FreeCAD/v1-1/Mod/StageWB`
- MVR-Spike: `.venv/bin/python spikes/mvr_axis_test.py`

## Stand (23.11.2026)
- Fertig: SPEC, Datenkataloge (unverifiziert), MVR-Spike (läuft, schreibt gültige MVR 1.6), Etappe 1 (Gerüst, Workbench lädt in 1.1.4), Etappe 2 (Katalog-Loader `catalog/`, JSON-Schemas in `catalog/schemas/`, Schema-Prüfung nur in pytest, da FreeCAD kein `jsonschema` mitbringt), Etappe 3 (gerade Traverse `StageTruss` + Task-Panel, Sicherheitshinweis beim ersten Start; FreeCAD-Tests in `tests/freecad/` laufen über pytest)
- Offen: Spikes S1–S6 aus `docs/SPEC.md` Kapitel 9

## Reihenfolge der ersten Etappen
1. **Gerüst**: `package.xml`, `init_gui.py`, leere Workbench „Stage“ mit Icon. Ben testet: Workbench erscheint in FreeCAD.
2. **Katalog-Loader** + JSON-Schema-Validierung + Tests für alle Dateien in `data/`.
3. **Gerade Traverse** als `StageTruss` aus Profil + Länge (F31/F32/F33/F34). Task-Panel zum Einfügen.
4. **MVR-Export** nur für Traversen. Ben importiert in grandMA3 onPC (Abnahme gegen Spike S1).
5. Anschlusspunkte + Einrasten.
6. Ecken/T-Stücke/Kreuze/Bodenplatten (braucht S4).
7. Podeste (generisch, dann Bütec).
8. Lampen mit GDTF, Patch-Prüfung, Fixture-Export.
9. Stückliste CSV.
10. Übersetzung DE, README, Abnahmetest aus SPEC Kapitel 8.

## Quellen
- MVR-Spec 1.6: https://github.com/mvrdevelopment/spec/blob/main/mvr-spec.md
- pymvr: https://pypi.org/project/pymvr/
- FreeCAD Addon Academy: https://freecad.github.io/Addon-Academy/
- Python-Abhängigkeiten in Addons: https://freecad.github.io/Addon-Academy/Topics/Dependencies/Allow-List
- grandMA3 MVR: https://help.malighting.com/grandMA3/2.5/HTML/patch_mvr.html
- Referenz-Implementierung MVR-Export: BlenderDMX (open-stage/blender-dmx)
