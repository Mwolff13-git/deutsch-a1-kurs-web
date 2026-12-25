# Astra – Fortsetzung der modularen Lernschrittkarte (26.12.2026)

**Quellstand:** `befd9d50be081a91b2b43ee5c22b3c61c6cabd9b` (privater Kurskandidat). Keine Kursquelle geändert, keine neuen Übungen, keine Audios erzeugt, keine Veröffentlichung. Dieser Plan ist eine selektive Ergänzung der V3-Projektion und keine neue thematische Taxonomie.

## 1. Befund und Ziel

- Ursprüngliches Lernschrittnetz: 113 Zugänge, 108 kanonische Lernziele. V3 ergänzt 108 weitere Ziele (55 neue inhaltliche Familien, 27 Kanten). **V3 gesamt: 221 Zugänge, 216 Ziele**, davon fünf bestehende Aliaszugänge. Die 1.802 Kurseinträge sind bereits im Themen-/Suchsystem zugänglich; es wäre didaktisch falsch, alle ungefiltert als Pflichtschritte auszulegen.
- Engpässe: Grundlagen Hören **3**, Lesen **2**, Schreiben/Antworten **2**; Verstehen Hören **5**, Lesen **5**, Schreiben/Antworten **3**. Die großen Lücken sind noch nicht deckungsgleich mit einzelnen A1-Kursinhalten, z. B. Alphabet, Aufgabenanweisungen, elementare Verbformen, Artikel, Zahlen hören, einfache Formulare, Wohnungsanfrage, Kursanfrage. Stufe 3/4 Lesen dagegen bereits 25/21 Zugänge.
- In V3 sind alle 16 geprüften Prüfungsvorbereitungs-Finder-Einträge plus zwei Schreibformen abgedeckt. Stufe 5 bleibt bei 6× Hören, Lesen, Antwort; **keine echte Modellprüfung als Lernziel und keine künstlichen Wörter-/Grammatik-Knoten in Stufe 5 hinzufügen**.

## 2. Konkreter zusätzlicher Bestand (43 Lernziele)

`inventory.json` enthält pro Zeile exakte ID, existierende Route, Stufe, Spur, stabile Familie, vollständigen zweisprachigen Titel, Originalaufgabenart, tatsächliche Abschlussregel, Quellset und vorhandene Audio-Pfade samt Byteanzahl und SHA-256. `curated.tsv` ist die kompakte Menschenansicht. Kein neuer Resultatdatensatz: alle 43 Ziele haben ihre bestehenden Progress-IDs. Keine doppelte Progress-ID mit den 216 V3-Zielen; alle 43 im aktuellen V4-Katalog als `entry` vorhanden. Zwei Kandidaten wurden ausdrücklich verworfen, da der identische Hördialog bereits über eine bisherige Modulaufgabe im Lernnetz vertreten war.

| Stufe | Wörter | Grammatik | Hören | Lesen | Schreiben/Antworten | Summe neu | Summe Zugänge alt→neu |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1 Grundlagen |5|3|2|1|1|12|28→40|
| 2 Verstehen |2|5|3|2|2|14|50→64|
| 3 Anwenden |0|3|2|1|3|9|74→83|
| 4 Transfer |0|1|2|3|2|8|51→59|
| 5 Prüfungsvorbereitung |0|0|0|0|0|0|18→18|
| **Summe** |7|12|9|7|8|**43**|**221→264**|

**Ziel: 264 Zugänge / 259 kanonische Ziele; unveränderte fünf Aliaszugänge; 22 nichtleere Kompetenzgruppen.** 22 neue Familien und 14 wiederverwendete Familien aus den 55 V3-Familien. Gesamt 77 V3/V4-Erweiterungsfamilien, daneben bestehende Alt-Familien. Größere Gruppen bleiben über Familie→Einzelziel lesbar; kein ungeordnetes Raster.

Didaktische Reihenfolge:
- Grundlagen: V/W-Namen buchstabieren, Hören/Ankreuzen, ich/habe, er/ist, Wohnort-Frage, Haus-/Telefonnummer hören, Familienname im Formular, Name auf Anfrage nennen.
- Verstehen: Wohnung/Miete und Gesundheit, Akkusativartikel in einer Bestellung, Präsens von arbeiten, der/am + Datum, Woher, Datum, Tomatengewicht und Raum 16 hören, Wohnort vs. Herkunft, Aufgabentext und Nachfrage, eigene Daten schreiben.
- Anwenden: trennbare Verben und Fragewort „Was“, Waschmaschinenzeit und Betrag hören, Dienstplan interpretieren, Wohnungs-/Kursanfrage und Beschwerde schreiben.
- Transfer: abholen in einer Werkstattsituation, Aufzug und Recyclinghinweise hören, Recycling-Öffnungszeiten/Budget-Wohnungsangebote/Bus-Endstation lesen, Kleidergröße/Anprobe und Weg zur Apotheke schreiben.
- Bestehende Themen-, Prüfungs-, Fähigkeits- und Zugfolgen bleiben unverändert.

**Audio:** 17 Aufgaben haben direkte bestehende Tonzuordnung, darunter alle **9 Hörziele** mit normal+slow. 34 Dateien, 9.569.408 Bytes, alle physisch vorhanden; SHA-256 pro Datei gesichert. Geprüft: keine identischen Audio-Referenzen/Transkripte mit einem bereits dargestellten direkt referenzierten Ziel oder anderen neuen Auswahlzielen. Kein Audio neu erzeugen oder neu kopieren. Andere Aufgaben benötigen keine automatische Audioerzeugung. Exakte textgleiche Wiederholungen in anderen, nicht dargestellten Kurssets bleiben als bisherige alternative Übungszugänge erhalten, zählen hier nicht zusätzlich.

**Abschluss:** 27 `correct` (15 Auswahl + 9 Hören + 3 Texteingabe), 10 `learned` (Karten), 6 `reviewed` (offene Selbstkontrolle). Bei freien Sätzen/Formularen mit eigenen erfundenen Angaben niemals Musterlösung als einzig richtig behandeln. Offene Self-Kontrolle bleibt offen; QA X01 (gemischte objektive/selbstbewertete Ergebnisse) gehört zur separaten Korrekturrunde und muss beim späteren Zusammenschluss berücksichtigt werden.

## 3. Vernetzung, ohne erfundene Sperren

`relations.json` enthält **24** belegte inhaltliche Übeempfehlungen. Alle haben mindestens einen neuen Knoten, alle Endpunkte existieren, keine Dublette zu V3-Verbindungen oder untereinander. Sie verbinden bewusst verwandte Themen/Modalitäten: V/W, Namensbuchstabieren, Ankreuzen-Sprache, Adresse und Nummern, Datum, Bestellung, Wohnungsanfrage, Beschwerden, trennbare Verben, Geld/Gewicht, Raumnummer, Mobilität, Mülltrennung, Kleidergröße, Wegbeschreibung. Gründe sind zweisprachig; sie behaupten keine notwendige Abhängigkeit.

**Keine neuen Pfeile/Pflichtvoraussetzungen:** Kanten als `kind:'graph-relation',fullType:'recommendation'`, ungerichtet/gestrichelt und nur in der Lernschrittprojektion sichtbar. Die 185 bisherigen V3-Kanten werden nicht umgedeutet; 185+24=209 Kanten, 110 bisherige Sequenzkanten unverändert (vorbehaltlich separat freigegebener QA G05). Alte Kanten zu neuen Ziel-IDs bleiben im Themennetz wie zuvor. Kein Eintrag in `learningCapabilities`/kein `requiredCapability`: neue Lernziele sind direkt frei erreichbar. Ein späteres eigenes Fähigkeitsprogramm darf nur anhand einer separat geprüften Lehrfolge eingeführt werden.

## 4. Umsetzung für Sol – in isoliertem Kandidaten NACH QA-Korrekturen an gemeinsamen Graphdateien

1. Die beiden geprüften JSON-Quellen in `tools/inventories/step-expansion-v4-reviewed.json` und `step-expansion-v4-relations-reviewed.json` übernehmen. Keine Änderung an den bestehenden V3-Inventarzeilen, Familien-IDs und V3-Regeln. Vor Erzeugung exakte `get(targetId)`, Route, `progressId`, source entry und Typ verify; SHA-256 normal/slow und Dateien prüfen. Bei unerwarteter Änderung des Quelltextes oder Medienbelegs nach QA: betroffene Zeile erneut inhaltlich prüfen, nicht automatisch übernehmen oder anonym auslassen.
2. Generator als separate append-only Sidecar-Ausgabe, z. B. `tools/build-step-expansion-v4.mjs` → `modules/study/network-step-expansion-v4-data.js`. Nur Anzeige-Metadaten und Progress-Regeln generieren; nicht den ausführlichen Audit-Katalog mit Audio-Pfaden/Übungsinhalten in den Runtime-Graph packen. Pinned Quellstand V3 und Referenz-Commit behalten; für neueren Kandidaten exakte Quellnachweise aktualisieren. `--check` reproduzierbar. Familienkeys, Reihenfolge der V3-Knoten und bestehende Familien unverändert, neue Mitglieder hinten innerhalb derselben Familie in stabiler Reihenfolge. Die 22 neuen `xt-*`-Familien sind in Stufe/Spur eindeutig.
3. Bestehendes `prepareStepExpansion` für V3 plus V4 optional erweitert auf gemeinsamer validierter Datenbasis. V3 allein für alte Vergleichs-/Tests explizit konstruierbar, bisherige `netz-schritte=v3`-Route führt nach Freigabe zum fortgesetzten privaten Stand; **keinen dritten UI-Umschalter oder neue Lernschritt-URL zwingend machen**. Bestehende A/B-Auswahl, Rückkehrmarker, Zoompuffer, Kastenzoom und Feldnavigation unverändert. Ungültige V4-Daten müssen fail-closed V3 liefern, niemals eine halb gefüllte Projektion. Keine Änderung am Prüfungs-Schutz, am kanonischen Speicher, an Fortschrittsimport/-export und Originalaufgabenrouten. Verwende `expandedStepCompletionRules` auch für neue kanonische Ziele; prüfen, dass weder V3 noch bisherige Regeln überschrieben werden.
4. Separat von der V3-Relationenprüfung die neuen `recommendation`-Kanten verifizieren (beliebige Stufenrichtung zulässig, aber keine Pfeilrichtung und keine Pflichtfolge). `isReviewedCrossType` kennt `recommendation` bereits; `isTrackSequence` muss für alle 24 false sein. Keine bestehende globale V3-Kantenvalidierung abschwächen, kein `optional`-Sonderfall missbrauchen, insbesondere QA G05 keine Stufenrichtung mit Pflichtfolge vermischen.
5. Darstellung weiterhin 5 horizontale Stufen, 5 Spuren, Kompetenzknoten→Familien→Aufgaben, direkten Zugang bei Suchtreffer und Pinch-Zoom. Beschriftungen in DE/ZH oben am Knoten, Familienvorschau lokal im aktiven Kasten, keine Umlagerung der benachbarten Stufen. Wo dieselbe Familie bereits existiert, neue Ziele in ihr anzeigen. Keine generischen Chinese Titel `学习内容` in neuen Knoten; vollständige DE/ZH-Labels in Suchtreffer und Ast als Liste. Alle 24 Empfehlungen nur nach passender Detailfokussierung vollständig, in Übersicht bündeln oder dimmen; keine zusätzliche Linienflut.
6. Arbeitsstand nach erfolgreichem NC-Test abschließend neu bauen (`build-lernnetz-release.mjs --pages-root` und `--check`), öffentliches Runtime-Vorgänger-Bundle behalten. Statusdatei und Prüfnachweis aktualisieren, privater Teststand, **nicht veröffentlichen**.

## 5. Abnahme (Astra unabhängig von Sol)

- Katalog/Generator: exakt 43 neue IDs, 259 kanonische Ziele, 264 dargestellte Zugänge, 5 Aliase, 22 Kompetenzgruppen, 22 neue stabile Familien; alte 216 Präfixziele, Routen/Regeln, Themennetz und Zugpilot unverändert. 24 neue Kanten, 0 neue Sequenzpfeile; bei QA G05 Änderung alte Kanten gegen den neuen akzeptierten QA-Stand statt veralteter Zählzahl prüfen.
- Keine `isExamSet`, keine geschützte/aktive Prüfung oder Exam-Resultate; aktive Prüfung und fehlende Katalogdatei liefern nach vorhandener Regel keine neuen Knoten. Alle 43 Source-IDs in Suche und Themen-/Lernschritt-Einstieg, DE/ZH-Titel, deep link und Rückkehr testen; V4 ungültig/fehlend echten V3-Fallback.
- Lernstand: synthetisch `correct`/`reviewed`/`learned`, jeweils falscher Ergebniswert und fällige Wiederholung; 5 Aliasziele nur einmal. Vorhandener Lernstand/Backup-Import erhält exakt gleiche Daten; alleinige korrekte Bearbeitung eines neuen Lernziels markiert genau diesen Knoten; kein Freischalten alter Sequenzen. Kantenfarbe grau bei einem neuen Ziel, gelb wenn begonnen, grün erst bei beiden gelernt; gestrichelte Empfehlungen niemals Pfeil.
- Browser: mindestens 320/390/768/desktop; aktivierte A- und B-Gesten, schwacher lokaler Pinch in Stufe 1/2, Vorschaupunkte (QA G04), kräftiger Pinch, Auszoom-Puffer A, rein optisches B, Tastatur & Touch, Suchtreffer und Branch-Liste, Back/Reset, Über-/Unterstufen weiterhin bedienbar. Neue Beispiele: „Hausnummer hören“, „Telefonnummer des Büros hören“, „Wohnung A/B/C“, „Welcher Aufzug funktioniert“, „Weg zur Apotheke“. Bei 320 müssen alle neuen Familien via Graph und Liste erreichbar bleiben. Keine physische Geräteprüfung vortäuschen.
- Audio: alle 34 Referenzdateien existierend und SHA/Bytes exakt; vier repräsentative normal/slow Dialoge wirklich über vorhandenen Audio-Pfad starten/abbrechen; bei Medienfehler kein falscher Lernerfolg und bei Reload Zweitversuch; hörbare Qualitätsfreigabe nur durch tatsächliches Anhören.
- Zahl neuer Fehler in dieser Erweiterung: keine behauptet; alle 43 Aufgaben separat anhand Prompt, Kontext, Antwortdaten und Medien geprüft. Keine Synthese, keine Bearbeitung der 50 separaten QA-Befunde, keine öffentliche Freigabe.
