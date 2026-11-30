# CLAUDE.md – StageForge

## Worum es geht
Kostenloses Desktop-Programm (Windows, macOS, Linux) zum Planen von Traversen (Global Truss F31–F34), Bühnenpodesten (generisch + Bütec) und Lampen (GDTF), mit **MVR-Export für grandMA3** und Stückliste.
Zielgruppe: Hobby-Nutzer und kleine Teams, die Vectorworks Spotlight nicht brauchen.

Die komplette Spezifikation steht in `docs/SPEC.md`. Bei Unklarheiten gilt die SPEC. Wenn etwas in der SPEC fehlt oder falsch ist: nachfragen, dann die SPEC anpassen.
Bis 24.11.2026 war das Projekt ein FreeCAD-Addon. Das liegt eingefroren in `archive/freecad/` – nicht weiterentwickeln.

## Zusammenarbeit mit Ben
- Ben ist Azubi Veranstaltungstechnik, kennt sich mit Licht/Rigging aus, lernt Programmieren dabei.
- Antworten auf **Deutsch**, kurz, direkt, in Stichpunkten.
- Klare Empfehlung statt Optionsliste. Am Ende immer konkrete nächste Schritte.
- Vor größeren Änderungen kurz den Plan nennen. Nach jeder Etappe erklären, was gemacht wurde und wie Ben es in der App testet.
- Kleine Commits mit klaren Nachrichten (englisch, Imperativ).

## Tech-Stack
- **Electron 33 + TypeScript 5.6 + Three.js 0.170**, gebaut mit electron-vite 2
- Tests: Vitest · Lint: ESLint 9 + typescript-eslint · JSON-Schema: Ajv · ZIP: JSZip · Installer: electron-builder
- Node 22 + npm 9 (Ubuntu-Pakete)
- Struktur:
  ```
  app/
    src/core/          # reine Logik: Katalog, Geometrie, Anschlusspunkte, Einrasten, Undo,
                       # Projektdatei, MVR, Stückliste, i18n – KEIN DOM, kein Electron, kein Three.js
    src/core/schemas/  # JSON-Schemas der Kataloge
    src/main/          # Electron-Hauptprozess: Fenster, Datei-Dialoge, Kataloge laden + prüfen, Einstellungen
    src/preload/       # sichere Brücke zum Renderer (window.api)
    src/renderer/      # Oberfläche + Three.js-Ansicht, nur dünn; gltf.ts = einzige Achsen-Umrechnung
    test/              # Vitest für src/core
  data/                # Kataloge, KEIN Code
  docs/SPEC.md
  spikes/              # Wegwerf-Experimente (Python)
  archive/freecad/     # altes FreeCAD-Addon, eingefroren
  ```

## Harte Regeln
1. **Keine erfundenen Teiledaten.** Maße und Gewichte kommen nur aus `data/`. Fehlt ein Wert: `null` lassen und im Issue/Commit vermerken. Schematische Darstellung (z. B. Diagonalen) ist erlaubt, muss im Code als schematisch markiert sein.
2. Teile mit `"verified": false` funktionieren, lösen aber im Export-Dialog einen Hinweis aus und stehen in der Stückliste als „nicht geprüft“.
3. **Keine Statik, keine Lastberechnung.** Lastangaben der Hersteller dürfen in `data/` stehen und nur mit Quelle und Hinweis „vom Programm nicht geprüft“ angezeigt werden (frühestens nach v0.1). Gewichte sind Richtwerte. Sicherheitshinweis steht im README, einmalig beim ersten Start der App, im Export-Dialog und im Stücklisten-Kopf. Keine eigenen AGB – der Gewährleistungsausschluss der LGPL reicht; vor v1.0 rechtlich prüfen lassen.
4. Koordinaten intern in **mm, Z oben** – auch in der Three.js-Szene, genau wie MVR. Umrechnung für `.glb` nur an einer Stelle: `app/src/renderer/src/gltf.ts` (Variante A/B, bis Spike S1 entschieden ist).
5. Jedes Objekt bekommt beim Anlegen eine feste UUID und behält sie (für Re-Export in die MA). Kopien bekommen eine neue. UUIDs für Layer, Symdefs und Positionen im MVR werden stabil aus dem Namen abgeleitet.
6. **Logik getrennt von der Oberfläche:** Alles, was rechnet, liegt in `app/src/core/` – ohne DOM, Electron oder Three.js – und ist mit Vitest getestet. Renderer und Main rufen nur auf.
7. **Striktes TypeScript:** `strict`, kein `any`, kein `@ts-ignore`. **Warnungen sind Fehler:** `npm run check` (tsc + ESLint mit `--max-warnings 0` + Vitest) muss vor jedem Commit grün sein.
8. Englisch im Code. Alle sichtbaren Texte über `t()` aus `app/src/core/i18n.ts`, Deutsch und Englisch mit gleichen Schlüsseln.
9. Der Renderer hat keinen Node-Zugriff (`contextIsolation`, `sandbox`). Dateien nur über `window.api` aus dem Preload.
10. Kleine Etappen. Nach jeder Etappe: `npm run check` und `npm run smoke` grün, dann committen und Ben erklären, wie er es testet.

## Entwicklungsumgebung (Bens Rechner)
- Ubuntu 26.04 LTS, Node 22.22 + npm 9.2 aus apt
- Repo: `~/Dokumente/Projekte/StageForge`, GitHub-Remote `origin` = `SkorpionXl/StageForge` (öffentlich)
- Commits mit der GitHub-noreply-Adresse (ist im Repo als `user.email` gesetzt)
- Python-`.venv/` nur noch für `spikes/` und das Archiv
- FreeCAD 1.1.4 AppImage (`~/Programme/`) nur noch fürs Archiv

## Befehle (alle im Ordner `app/`)
- Abhängigkeiten: `npm install`
- App starten: `npm run dev`
- Alles prüfen: `npm run check`
- Nur Tests: `npm test` (mit echten GDTF-Dateien: `STAGEFORGE_GDTF_DIR=<Ordner> npm test`)
- Smoke-Test: `npm run smoke` (baut, startet unsichtbar, spielt einen Ablauf durch, schreibt `app/smoke-out/`)
- Linux-Installer: `npm run dist:linux` (AppImage in `app/dist/`)
- MVR-Spike: `.venv/bin/python spikes/mvr_axis_test.py` (im Repo-Root)

## Stand (30.11.2026)
- Fertig: SPEC, Datenkataloge (unverifiziert), Umstellung (FreeCAD → `archive/freecad/`), Grundgerüst der App, Etappe 4 (MVR-Export), Etappe 5 (Anschlusspunkte + Einrasten, auch senkrecht), Etappe 7 (Podeste generisch + Bütec), Etappe 8 (Lampen mit GDTF, Patch-Prüfung, Fixture-Export), Etappe 9 (Stückliste CSV)
- Geprüft: `npm run check` (98 Unit-Tests), `npm run smoke` (60 Prüfungen), `npm run dist:linux` baut ein AppImage
- GDTF-Leser zusätzlich gegen 19 echte GDTF-Dateien geprüft (Kanalzahlen = Mode-Namen): `STAGEFORGE_GDTF_DIR=<Ordner> npm test`
- Offen: S1 + Lampen-Import in der MA (Ben), S4 (Ecken-Geometrie), S5 (Bütec: Beinlänge → Oberkante; bis dahin Beine schematisch und nicht in der Stückliste), S6 (Gewichte)
- Noch nicht da: Kopieren/Einfügen (Kopien brauchen neue UUID), Fokuspunkte/Pan-Tilt, App-Icon, Windows/macOS-Installer ungetestet
- GitHub: `main` und `Beta` = aktueller Stand (`git push origin desktop:main desktop:Beta`); der lokale Zweig `backup-before-email-rewrite` enthält die private E-Mail und darf nie gepusht werden
- `docs/funktionen-gesamt.md` und `docs/scope-v0.2.md` sind Bens Sammlung (Spotlight-Funktionen, Scope-Ideen) – noch nicht mit der SPEC abgeglichen

## Etappen bis v0.1
1. ~~Gerüst~~ · 2. ~~Katalog-Loader~~ · 3. ~~Gerade Traverse~~ – als FreeCAD-Addon erledigt, archiviert
- ~~**B Grundgerüst** der App: Tooling, `src/core/`, Undo/Redo, alle Kataloge mit Schema-Prüfung, i18n, Sicherheitshinweis~~
4. ~~**MVR-Export** Traversen, Export-Dialog~~ – Ben importiert in grandMA3 onPC (Abnahme gegen Spike S1).
5. ~~Anschlusspunkte + Einrasten (auch senkrecht für Türme).~~
6. Ecken/T-Stücke/Kreuze/Bodenplatten (braucht S4).
7. ~~Podeste (generisch + Bütec).~~ Beinlängen für Bütec in der Stückliste brauchen S5.
8. ~~Lampen mit GDTF, Patch-Prüfung, Fixture-Export.~~ Abnahme: Ben importiert in grandMA3 onPC.
9. ~~Stückliste CSV.~~
10. Übersetzung vollständig, README, Abnahmetest aus SPEC Kapitel 8, Installer für Windows/macOS/Linux, App-Icon.

## Quellen
- MVR-Spec 1.6: https://github.com/mvrdevelopment/spec/blob/main/mvr-spec.md
- GDTF-Spec 1.2: https://github.com/mvrdevelopment/spec/blob/main/gdtf-spec.md
- grandMA3 MVR: https://help.malighting.com/grandMA3/2.5/HTML/patch_mvr.html
- Referenz-Implementierung MVR-Export: BlenderDMX (open-stage/blender-dmx)
- electron-vite: https://electron-vite.org · electron-builder: https://www.electron.build
- libMVRgdtf: geprüft am 25.11.2026, nicht genutzt (Eigenlizenz, kein glTF, Boost + Xerces)
