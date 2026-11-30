# Stage Planner – Gesamtliste aller Funktionen (nummeriert)

Referenz: Funktionsumfang von Vectorworks Spotlight (ohne eigene Ergänzungen). Ergänzt um die fehlenden Punkte aus der offiziellen Vectorworks-2026-Liste „Commands & Tools" und den Hilfeseiten.
Jede Funktion hat eine feste Nummer (1 bis 235). Das Scope-Dokument (`scope-v0.2.md`) verweist nur auf diese Nummern.

Legende: **[?]** = Existenz/Umfang in Spotlight unsicher, vor Umsetzung prüfen.

---

## Programm-Grundlagen
1. Projektdatei speichern/laden (eigenes Format)
2. Einheiten (mm Standard, m, ft) und Maßstab
3. Ebenen (Konstruktionsebenen mit Z-Höhe)
4. Klassen/Kategorien mit Sichtbarkeit und Farbe
5. Gesicherte Ansichten (Ebenen/Klassen/Kamera speichern)
6. Bibliotheks-/Ressourcenverwaltung (Symbole, Traversen, Scheinwerfer)
7. Eigenschaften-Panel für das gewählte Objekt
8. Snapping (Punkt, Kante, Raster, Winkel, Schnittpunkt)
9. Schnellsuche für Werkzeuge/Befehle
10. Arbeitsumgebungen (Workspaces) wechseln und anpassen
11. Smart Options (Kontextmenü am Mauszeiger)
12. Methodenzeile (werkzeugabhängige Optionen)
13. Attributpalette (Füllung, Stift, Linienstärke, Deckkraft, Schlagschatten, Klassenstile)
14. Infopalette mit Reitern Objekt, Daten (Records), Render (Textur, Mapping)
15. Lupe (temporärer Detail-Zoom)
16. Spotlight-Einstellungen (Spotlight Preferences: Standardparameter, Universumszuweisung, Lightwright-Setup)
17. Spotlight-Rendering-Optionen setzen

## 2D-Zeichnen und Bearbeiten
18. Linie, Polylinie, Rechteck, Kreis, Bogen, Polygon
19. Text, Beschriftung, Verweislinie
20. Bemaßung (Kette, Winkel, Radius, Durchmesser)
21. Verschieben, Rotieren, Spiegeln, Skalieren
22. Duplizieren und anordnen (Reihe, Raster, Pfad)
23. Trimmen, Verrunden, Parallele, Zusammenfügen
24. Hilfslinien und Hilfspunkte
25. Planköpfe/Titelblock
26. Freihandlinie, Ellipse, Regelmäßiges Vieleck, Spirale, Punkt
27. Revisionswolke
28. Bemaßung: Basislinie, Bogenlänge, Ordinate
29. Umformen (Reshape)
30. Zerschneiden, Flächen zusammenfügen, Schnittfläche löschen, Schnittmenge anlegen
31. In Polylinie/Polygon umwandeln
32. Duplizieren an Pfad

## 3D-Modellieren und Ansicht
33. 3D-Viewer (Orbit, Pan, Zoom, Standardansichten)
34. Extrusion, Quader, Zylinder, Kugel, Kegel
35. Drücken/Ziehen, Fase, Verrunden 3D
36. Boolesche Operationen (Vereinigen, Subtrahieren, Schnitt)
37. Arbeitsebene festlegen
38. 3D-Hilfspunkt (Locus)
39. Subdivision/NURBS-Modellierung
40. 3D-Schnitte und Ansichtsbereiche
41. Rotationskörper, Schichtenkörper, Pfadkörper, Verjüngungskörper, Halbkugel, Pyramide
42. Hohlkörper, Schneiden 3D, Extrahieren (Kanten/Flächen)
43. NURBS-Kurven, NURBS-Flächen, Kurvenverbindung (Loft), Kurvennetz
44. Subdivision-Werkzeuge (Flächen unterteilen, ziehen, falten, glätten, spiegeln)

## Import / Export Dateiformate
45. DXF/DWG Import und Export
46. PDF Import (Vektor) und Export
47. Bild als Hintergrund, über Referenzstrecke skalieren
48. Punktwolken (E57, LAS, PTS, XYZ)
49. IFC, RVT, SKP, 3DM, OBJ, C4D Import
50. Mehrere Pläne gleichzeitig publizieren (PDF, DXF, Bild)
51. GDTF-Datei importieren
52. Lichtgerätedaten importieren und exportieren (Import/Export Lighting Device Data)
53. GDTF-Share-Verbindung öffnen, GDTF-Dateien aktualisieren

## Location und Architektur
54. Wände (gerade, rund), Türen, Fenster, Stützen
55. Boden, Decke, Dach, Rampen
56. Hallenträger und Anschlagpunkte (mit max. Traglast)
57. Raum erstellen (Create Room) aus gezeichneter 2D-Form (Boden, Wände)
58. Wand zusammenfügen, Wandabschluss, Runde Wand
59. Geoimage (georeferenziertes Luftbild) und Geolocate
60. Architektur-Befehle: Pfeiler, Boden, Dachfläche, Dachstuhl, Wandvertiefung, Wandprojektion, 3D-Objekt zur Bodenplatte hinzufügen/abziehen, Außenwände bemaßen [?]
61. Maschinenbau-Befehle (z. B. Ketten-/Federrechner, Dreieckslösung) und GIS-Befehle: in der Commands-Liste aufgeführt, Zuordnung zu Spotlight unsicher [?]

## Bühnenbau und Szenografie
62. Bühnenpodest (rechteckig, parametrisch: Maße, Höhe, Beine, Verkleidung, Gewicht)
63. Podest rund/Polygon
64. Bühnentreppe (automatische Berechnung)
65. Bühnenrampe
66. Geländer/Handlauf
67. Vorhänge/Soft Goods (gerade, gebogen, Rundhorizont, Faltenwurf)
68. Kulissen/Rahmenwände (Flats)
69. Bestuhlung (Reihen, Blöcke, Gänge, Nummerierung)
70. Absperrgitter/Crowd Barrier
71. Zelte/Pavillons [?]
72. Fluchtwege und Kapazitätsflächen [?]
73. Personen-Silhouetten, Möbel, Requisiten (Symbolbibliothek)
74. Bühne automatisch erzeugen (Create Stage)
75. Bühnentreppe automatisch erzeugen (Create Stair)
76. Rednerpult erzeugen (Create Lectern)
77. Stage Plug (freie Bühnenform)
78. Rope and Stanchion (Absperrkordel mit Pfosten)
79. Aisle (Gänge in Sitzbereichen)
80. Zaun (Fence) und Geländer verbinden (Railing Join)
81. Sitzbereiche kombinieren, neu zeichnen und auf Fokuspunkt ausrichten
82. Bühnenlift (Stage Lift)
83. Pipe-and-Drape-Baugruppen, Scrims, Borders
84. Bildbasierte Requisiten (Image Props)

## Beleuchtung
85. Scheinwerfer platzieren (aus Bibliothek)
86. GDTF-Datei einem Scheinwerfer zuweisen (DMX-Modi, Footprint, Geometrie)
87. Multicell-Fixtures (LED-Bars, Sunstrips)
88. Zubehör (Torblenden, Farbrahmen, Top-Hat, Safety, Clamp)
89. Fokuspunkt (Ziel) anlegen
90. Scheinwerfer auf Fokuspunkt ausrichten (Pan/Tilt-Berechnung)
91. Lichtkegel 2D/3D (Beam- und Field-Winkel, Centerline)
92. Beleuchtungsstärke (Lux) und Kegeldurchmesser nach Distanz
93. Photometrie-Raster und Photometer
94. Farbfilter-Kataloge (Rosco, Lee, Apollo, Gam), RGB/CMY/Kelvin
95. Gobo-Projektion, Dimmer-%, Lit Fog
96. Beschriftungslegende am Symbol (Kanal, Dimmer, DMX, Farbe, Gobo, Watt)
97. Nummerierung (Gerätenummer, Kanal, Dimmer, Adresse) nach Reihenfolge/Richtung
98. Schematische Ansicht (entzerrte 2D-Ansicht aus 3D-Rig)
99. Suchen und Ändern (Massenbearbeitung von Parametern)
100. Gobo-Projektor, Lichtrohr
101. Scheinwerfer-Legende/Instrument Summary
102. Symbol in Lichtgerät umwandeln (Convert To Lighting Device)
103. Lichtgeräte ersetzen (Replace Lighting Devices), mit Standardsymbolen ersetzen
104. Lichtgeräte fokussieren (Focus Lighting Devices) und entlang eines Pfads fokussieren
105. Ganging (Geräte koppeln)
106. Ausrichten und Verteilen (Lighting)
107. Legende Lichtgeräten zuweisen, Label-Legende aus Lichtgerät erzeugen
108. Positionen automatisch nummerieren (Auto Number Positions)
109. Etiketten erstellen (Create Labels)
110. Paperwork erzeugen (Generate Paperwork): Instrument Schedule, Elektriker-Listen, Magic Sheets nach Farbe oder Fokusbereich
111. Lichtsymbol-Pflege (Lighting Symbol Maintenance), Light Info Record
112. Inventar- und Equipmentliste (Inventory and Equipment List)
113. Bericht erstellen (Create Report)
114. Equipment-Zusammenfassung/Key (Equipment Summary)
115. Farbcodierter verlinkter Text (Color-Coded Linked Text), Linked QR Code
116. Zubehör-Bearbeitungsmodus (Accessory Edit Mode) für Zubehör und Hardware
117. Gobo-Textur erzeugen (Create Gobo Texture)
118. Licht-Werkzeug (Light) für Renderworks-Lichtquellen

## DMX-Patch und Konsolen-Austausch
119. DMX-Patch-Tabelle (Universen, Adressen, Footprints)
120. Konflikterkennung (doppelte Adressen, Überlappung)
121. Automatisches Zuweisen freier Adressblöcke, Drag-and-Drop-Patch
122. **MVR-Export** (Geometrie, Fixtures, GDTF, Patch, Fokuspunkte)
123. MVR-Import
124. Lightwright-Datenaustausch
125. Live-DMX-Empfang (Art-Net, sACN, MA-Net3)
126. DMX-Aufnahme und Wiedergabe
127. PosiStageNet (Tracking)
128. MVR-xchange (MVR-Austausch über das Netzwerk, Protokoll neu in 2026)

## Rigging und Traversen
129. Traverse einfügen aus Herstellerbibliothek (Global Truss zuerst)
130. Gerade Traversenstücke in Standardlängen
131. Ecken, T-Stücke, Kreuzstücke (2- bis 6-Wege)
132. Auto-Connect (Einrasten an Verbindungsstellen)
133. Traversenkreis/Bogen aus Segmenten
134. Eigene parametrische Traverse (3-/4-Punkt, Leiter)
135. Traversen-Bibliotheken weiterer Hersteller (Prolyte, Eurotruss, Milos, Litec …)
136. Hängeposition (benannte Gruppe aus Traverse/Pipe mit Lastverknüpfung)
137. Last bewegt sich mit Hängeposition mit (Scheinwerfer, Lautsprecher, Screens)
138. Gesamtlänge und Gesamtgewicht je Hängeposition
139. Kettenzug (Position, Einbaulage, WLL, Eigengewicht, Kettenlänge)
140. Kettenzug-Einmessung/Nullpunkt und Bemaßung
141. Bridle (2-/3-Bein) mit Schenkellängen und Stückliste
142. Punkt- und Streckenlasten
143. Anschlagmittel (Schlingen, Stahlseile, Dead Hang)
144. Gewichtssummierung über das ganze Rig
145. Systemprüfung (lose Teile, fehlende Kettenzüge)
146. Statikberechnung (Biegemoment, Durchbiegung, Auflagerkräfte, Auslastung)
147. Farbcodierte Auslastung am 3D-Modell
148. Statikbericht als PDF
149. In Hängeposition umwandeln (Convert To Hanging Position)
150. In Traverse umwandeln, Traverse in Symbol umwandeln, Traverse ersetzen, Traversentyp ersetzen
151. Magnete (Magnet-Werkzeug), Magnete aktualisieren, Verbindung einfügen (Insert Connection)
152. Lighting Pipe (Rohr) und Lighting Pipe Ladder (Leiter)
153. Mother Grid
154. Seitenarm (Side Arm)
155. Strukturelement (Structural Member)
156. Rigging-Last (Rigging Load) und Lastverwaltung (Manage Loads)
157. Punktlasten und Streckenlast an Auswahl hinzufügen
158. Abhängung einfügen (Insert Drop)
159. House Rigging Point an Auswahl einfügen
160. Bridle-Teile verwalten, Bridle-Einstellungen
161. Bridle-Bericht und Bridle-Baugruppen-Diagramme
162. Hoist-Bericht erstellen
163. Braceworks-IDs zurücksetzen
164. Berechnung: alle Objekte, Auswahl, sichtbare Objekte, Lastkombinationen
165. Berechnungsübersicht, Ergebnisse löschen, Lastübersicht, Querschnittsauslastung, Einflusslinien skalieren
166. Berechnungsbericht erstellen
167. Braceworks-Struktur exportieren
168. Braceworks-Einstellungen (Preferences)

## Kabel und Strom
169. Stromverteiler/Dimmer-Racks platzieren
170. Leistungsaufnahme je Gerät, Phasenverteilung L1/L2/L3
171. Kabelpfade (Traversen, Drops, Bodenkanäle)
172. Kabel zeichnen (Strom, DMX, Netzwerk, Multicore)
173. Längenberechnung mit Durchhang, Reserve, Aufrunden auf Lagerlängen
174. Breakout-Kabel, Kabelketten
175. Kabel-Stückliste und Phasenlast-Tabelle
176. Kabelbereich (Cable Area)
177. Elektrische Komponente (Electrical Component)
178. Zeichnung prüfen (Check Drawing), Markierungen löschen, Auswahl verbinden (Connect Selected)
179. Stromschema erstellen (Create Power Schematic) mit Einstellungen
180. Power Patch (Position, ausgewählte Objekte)
181. Kabelbericht erstellen, Kabelteile verwalten, Kabel-Einstellungen
182. Kabelroute (Cable Route), Drop Point, Kabel bearbeiten (Edit Cabling), Arbeitsebene setzen

## Video und Audio
183. Videoleinwand (Seitenverhältnis, Rahmen, Standfüße)
184. Projektor mit Wurfweite, Lens-Shift, Helligkeit
185. LED-Wand aus Cabinets (Auflösung, Gewicht, Strom; 2026: neues LED-Video-Wall-Werkzeug)
186. Gebogene LED-Wand
187. Edge-Blending-Berechnung
188. NDI-Videoquellen im 3D-Modell [?]
189. Lautsprecher mit Abstrahlwinkel
190. Line-Array (Splay, Gewicht, Schwerpunkt)
191. Abdeckungsdarstellung Publikum
192. Fernseher (Television)
193. Videokamera (Video Camera)
194. Screen erzeugen (Create Screen, Event-Befehl)
195. Videoquelle wählen (Select Video Input / Select Video Source)

## Visualisierung und Rendering
196. Schnelle Echtzeit-Vorschau mit Schatten und Texturen
197. Kameras (Brennweite, Sensor, Tiefenschärfe)
198. Kamerafahrten und Video-Export
199. Fotorealistisches Rendering (GI, Reflexionen, Nebel, HDRI)
200. Eingebaute Echtzeit-Previz mit Live-Lichtsteuerung [?]
201. Export zu externer Previz (Vision, Capture, WYSIWYG)
202. AR/VR, 360°-Panorama, Web-Viewer
203. Showcase: Palette, Start/Stopp, Einstellungen, Render-Stil
204. DMX-Aufnahmen verwalten (Manage DMX Recordings)
205. Szenen verwalten und animieren (Manage Scenes, Animate Scenes)
206. Redshift by Maxon als Render-Engine
207. Künstlerische Renderstile (Skizze, Aquarell), Verdeckte Kanten
208. Attribut-Mapping-Werkzeug für Texturen
209. Alle schematischen Ansichten aktualisieren (Update All Schematic Views)

## Daten, Tabellen, Auswertung
210. Eigene Datenfelder (Records) an Objekten
211. Regelbasierte Datenzuweisung (Data Manager)
212. Datenstempel (Objektwerte als Beschriftung, live)
213. Datenvisualisierung (Einfärben nach Wert, Legende)
214. Tabellen/Stücklisten mit Formeln, Filter, Summen
215. Live-Verknüpfung Tabelle ↔ Objekt

## Plan-Ausgabe und Zusammenarbeit
216. Layoutblätter (Druckseiten, maßstabsunabhängig)
217. Ansichtsbereiche (Grundriss, Seite, Iso, Detail)
218. PDF-Export des Plans
219. Mehrbenutzer-Arbeit an einer Projektdatei
220. Systemplanung Signalfluss/Racks (ConnectCAD-Ersatz)
221. Standardansichten erzeugen (Create Views, Event-Befehl)
222. Dateizustand prüfen (File Health Checker, neu 2026)

## ConnectCAD (Zusatzmodul, laut Commands-Liste)
223. Schematik-Werkzeuge: Device, Distribution Amplifier, Connector Panel, Term Panel, Socket, Socket Loop, Adapter, Terminator, External, Jackfield, Linked Jackfield
224. Verbindungswerkzeuge: Connect, Reshape, HopOver, ReRoute Circuits, Legend
225. Layout-Werkzeuge: Equipment Item, Equipment Rack 3D, Rack Frame, Rack Ruler, Layout Room, Adapter Slot, Panel Connector, Make Rack Equipment Worksheet
226. Geräte und Ansichten erzeugen: Create Equipment, Equipment Detail View, Rack Elevation, Panel View
227. Kabelnummerierung: Number Cables, Clear Cable Numbers, Renumber ConnectCAD Objects, Spotlight Numbering
228. Panels kombinieren und teilen (Combine/Split Panels)
229. Prüfen: Check Drawing, ConnectCAD Status, Clear Markup, Connect Selected
230. Kabellängen berechnen, Kabelrouten analysieren
231. Berichte: Circuit Report (alle/aktuelle Ebene), Device Report, Device Connections Report, Parts Report, Cable Pull Report, Create Report
232. Cabling Sheet, Riser Sheet, Labels erstellen
233. Vergleichen: Kabelliste gegen Zeichnung, Bericht in Liste umwandeln
234. Geteilte Berichte: teilen, aktualisieren, Status anzeigen, löschen
235. Aktualisieren aus Tabelle: Geräte aus Worksheet erzeugen, Verbindungen aus Liste herstellen
