# Zwei Qualitätsrunden · Deutsch A1

Produktionsbasis: `dd20dfec9d8281cf00ebde384223befe861d7510`, Release `44ed038da970f362fb0e14b0`. Prüfbasis: Workflow `85442c765f3008a1efc5646b975f15398c0af3c1`. Keine Live-Veröffentlichung in diesem Auftrag. Ablauf pro Runde: Terra → Astra (Beleg und Plan) → Sol → neuer Astra. In Runde 2 prüft Terra den abgenommenen Stand aus Runde 1; keine Doppelzählung. Menüs und visuelles Design gehören in beide Runden. Echte Prüfungsantworten/Lernstände, eigenständige Websites sowie Kartenstruktur bleiben unberührt.

## Runde 1 · 30 Terra-Quellbefunde zur Prüfung

Keiner der folgenden Punkte ist allein durch diese Liste am Gerät nachgewiesen. Gleichartige Symptome mit gemeinsamer Ursache nur einmal zählen. Bei bewusst gesetztem Verhalten ggf. klar kennzeichnen statt Regeln ungefragt ändern. Reproduzierbare Fehler vor Geschmacksfragen.

| ID | Bereich | Konkreter Befund und Beleg |
| --- | --- | --- |
| 01 | Hören | In gewöhnlichen Hörübungen entsperrt die vollständig gehörte langsame Aufnahme die Aufgaben nicht, ohne Hinweis. `app.js` übergibt `completeWithSlowClip:listenToWrite`, `audio.js` prüft die Berechtigung. Prüfungsregeln bleiben. |
| 02 | Fortschritt | „Bearbeitet“ zählt nur `correct/learned/reviewed`, nicht `attempted`. `course-dashboard-model.js` und `course-dashboard.js`. Bezeichnung statt Formel anpassen. |
| 03 | Wortschatz | Bei `themenwortschatz-m01` heißen Karten für „der Freund“/„die Freundin“ gleich, Suche nach „Freund“/„朋友“ findet sie nicht. Der Index enthält keinen Kartenwortlaut. Lernkartenwort als suchbare Anzeige, niemals Quizantwort übernehmen. |
| 04 | Direktlink | `#ueben/module-wege/existiert-nicht` öffnet die echte erste Aufgabe unter falscher URL. `app.js` normalisiert `findIndex=-1` zu 0. |
| 05 | Fortsetzen | Eine aktive Übungsfolge wird von einer später bewerteten freien Aufgabe verdrängt. Dashboard bevorzugt `overview.latest` vor dem aus `courseResumeTarget` kommenden Folgehinweis. |
| 06 | Modulsuche | Startseite → Hörverstehen → Suche → Ergebnis → Zurück verliert den Suchtext und die geöffnete Themengruppe; `renderCourseModule` hält beides nur im neu aufgebauten DOM. |
| 07 | Schreibentwurf | Ungesendeter Text geht bei Navigieren und Zurück ohne Hinweis verloren. `exercise.js` Formular und `app.js` bauen den Bildschirm neu auf. Nur vorübergehende Pflege oder Hinweis erwägen, keine neue dauerhafte Speicherung ohne Prüfung. |
| 08 | Fortschrittsumfang | Fähigkeiten-Übungen und Zugpilot (z.B. `grundlagen-wochentage`, `zug-zahlrollen`) haben Ergebnisse, die der allein auf Katalogzeilen beruhende Gesamtfortschritt und Fortsetzen nicht erfassen. Umfang ehrlich darstellen; Zähländerung nur mit stabiler Datenbasis. |
| 09 | Filterbezeichnung | Themenfilter „Lesen“ enthält pauschal jede Auswahlaufgabe, z.B. Satzergänzung `module-wege/wege-frame` gemeinsam mit `wege-read`. `learning-topic-navigation.js`. |
| 10 | Themenfilter | Im normalen Üben bleibt das Thema beim Zurück offen, aber der darin gewählte Filter „Hören“ fällt auf „Alle Übungen“ zurück. `learning-topic-navigation.js`, `module-directory.js`. |
| 11 | Chinesische Fragen | `a1-m03-l02/m03-l02-lh1` sagt auf Deutsch „Wann frühstückt die Person?“, Chinesisch nennt nur „Zeit“. `m01-l01-lh1` analog ohne „neu im Kurs“. Inhalt der Frage, nicht die Antwort, ergänzen. |
| 12 | Lernnetz/Ladefehler | Temporärer Fehler hinterlässt unvollständige Titel und Suchindex: `skill-network.js` cached abgelehntes Set und markiert Titelanfragen; `indexSkills` bleibt eingefroren. Einen erneuten Versuch ermöglichen. |
| 13 | Lernnetz/Suchergebnisse | Detaillierte Kurssuche zeigt höchstens 8 von N Treffern, aber keine Mehr-Anzeige. `skill-network.js` ruft `searchCourse(..., 8)` auf. |
| 14 | Lernnetz/Suchkategorien | Ein Kursinhalts-Treffer unterdrückt alle Fähigkeiten-Treffer derselben Anfrage. `skill-network.js` ruft `searchSkills` nur ohne Kurstreffer auf. Beide Ergebnisarten getrennt zeigen. |
| 15 | Lernnetz/Rückkehr | Verb als Mitte → Karte öffnen → Browser-Zurück verliert Zentrierung und Rücksprungfolge, da `verbId/reverseFrames` nicht gespeichert werden. `skill-network-course-zoom.js`. |
| 16 | Lernnetz/Übersetzung | `finder-24/a1-alltag-o02` hat `titleZh=站台变更广播`, aber kein `zh`. Tiefe Ansicht verwendet Themenname oder „项“ statt vorhandenem Titel. `skill-network-course-zoom(-model).js`. |
| 17 | Lernnetz/Verbenladen | Nach einmaliger Fehlanfrage des Verbindex bleibt „Im Netz zeigen“ eine stille Sackgasse, selbst nach Wiederverbindung. `skill-network.js` hält `directVerbReady`, `skill-network-course-zoom.js` speichert Baum ohne Verben. |
| 18 | Lernnetz/Zentrieren | In tiefer Karte setzt „Auswahl zentrieren“ vor allem Versatz zurück; Wurzel liegt standardmäßig bei x=24 % und y=29px, Treffer werden nicht horizontal zentriert. `skill-network-course-detail-map.js`. Geometrie beibehalten. |
| 19 | Verben/Direktlink | `?verb=fahren` oder `?ansicht=grammatik` → interner Wechsel → Neuladen springt zum ursprünglichen Link. URL bestimmt Start vor passendem Verlauf. `learning-ui.js`, `course-entry.js`. |
| 20 | Verben/Sprachschalter | Schalter verbirgt Beispiele, aber nicht Hauptbedeutung und einzelne Übersetzungen in Grammatik-Vertiefung. `v16-card.js`, `v20-grammar-view.js`, `learning-ui.js`. Bedienhinweise weiterhin zweisprachig. |
| 21 | Verben/Zusatzaufgaben | Falsche Dialog- oder Kontrastantwort gilt nach „Weiter“ als erledigt; nur aufgeschobene Aufgaben stehen zur Wiederholung bereit. `learning-ui.js`, `learning-model.js`. |
| 22 | Verben/Satzbau | Erweiterungsverben haben einen Beispielsatz; `legacy.js` greift mit `orderRound%3` auf nicht vorhandenen Satz zu. Bei erster Erweiterung kann Satzbau abbrechen. |
| 23 | Verben/Umfang | Vier alte Übungsmodi nutzen nur die 40 alten/erweiterten Verben, während im Kurs 152 angeboten werden. `learning-ui.js` erweitert Legacy vor `extendGoethe`. Abdeckung korrekt kennzeichnen oder belastbar erweitern. |
| 24 | Verben/Abschlusstest | Reiterwechsel und Browser-Zurück starten den gewöhnlichen Verb-Abschlusstest still neu. `legacy.open('test')` ruft immer `startTest` auf. Kein formales Kurs-Prüfungsmodul ändern. |
| 25 | Sicherung | Kurs-Backup enthält Ergebnisse, keine begonnene Übungsfolge/Position. Schon vorhandene Folgen bleiben erhalten; auf neuem Gerät fehlt die Folge. `learning-progress-v2.js`, `course-site-backup.js`. Ehrlich bezeichnen oder sichere Versionsmigration. |
| 26 | Texteingabe | Übliche Umschrift wird inkonsistent akzeptiert: `finder-30/a1-alltag-ad05` „zurück“, nicht „zurueck“, anderes Set akzeptiert beides; „öffnen“/„oeffnen“ analog. Nur kuratierte Alternativen. |
| 27 | Formularsprache | Normale Formularaufgabe `a1-m01-l03/m01-l03-write` hat Vorname/Nachname/Straße/Wohnort ohne chinesische Feldlabels. `exercise.js` zeigt `f.zh` nur, wenn vorhanden. Feldbezeichnungen nicht mit Beispielantworten verwechseln. |
| 28 | Menü/Graph | Auswahl-Leerzustand im Lernnetz zeigt „Lernschritt auswählen“ ohne Chinesisch, übrige Bedienung ist zweisprachig. `faehigkeiten-baum.html` und dynamischer Anfangszustand. |
| 29 | Design/Hinweise | Eingebettete Verben zeigen Haupt- und JavaScript-Hinweis ausschließlich chinesisch, anders als Kurs. `verben/index.html .notice/#jsWarning`. DE/ZH-Status konsistent und kompakt. |
| 30 | Design/Mobil | Untere Navigation setzt Chinesisch auf `0.66rem` (~10,6 px), unter der gewählten lesbaren Zielgröße. `course-theme.css`. An 320/390 px prüfen, ohne die vier Menüs zu verdrängen. |

**Reserve, nicht in den 30 enthalten:** systemisch fehlende chinesische Antwortoptionen ab Lerntag 6 (Quellaudit: 145 Aufgaben); geprüfte IPA-Einträge für „buchstabieren“ und „Haltestelle“ gegen phonetische Referenz; kontextlos redundante „Morgen“-Glossen; fehlende lösungsfreie Hinweise bei Textlücken. Nicht als Auffüllung verwenden.

## Status

- Runde 1: Astra hat 28 ursprüngliche Zeilen bestätigt. Der Verbindex-Retry (17) gehört zur Ladefehler-Familie 12 und wird mit eigener Regression ebenfalls behoben. Die kurz sichtbare Startvorlage (28) wird nicht als separater Nutzerfehler gezählt. **Stattdessen** setzt Sol 17a und 28a um. Die 30 bestätigten Punkte verteilen sich auf Kursnavigation, Übungen/Audio, Lernnetz, Verben sowie Einstellungen/Design. Astra hat den Quellcode geprüft, noch nicht am Gerät.
- **17a:** Audiotext bleibt „Audio läuft“, wenn ein anderer Clip startet oder die Seite in den Hintergrund geht. `audio.js` muss den laufenden Status zurücksetzen, ohne dadurch Antworten freizuschalten.
- **28a:** Leere/Whitespace-Texteingabe wird als Fehlversuch gespeichert. `exercise.js` soll bei normaler Übung erst eine nichtleere Antwort werten.
- Sol setzt die 30 Korrekturen in getrennten Test-Checkouts um. Fortschritts- und Sicherungsumfang werden klar benannt (keine Migration), die bestehende Hörfreigabe wird erklärt. Übungsentwürfe nur flüchtig, keine permanente Kopie von Antworten. Produktivseite und eigenständige Seiten unverändert.
- Runde 2: beginnt erst auf dem abgenommenen Ergebnis aus Runde 1.

### Runde 1 · erster integrierter Teststand

Alle fünf Sol-Pakete integriert: Kurs 02–06/08–10; Übungen und Daten 01/07/11/26/27/17a/28a; Lernnetz 12–16/18 einschließlich Verbindex-Retry; integrierte Verben 19–24/29; Einstellungen und mobile Navigation 25/30. Die Audio- und Prüfungsregeln wurden nicht still geändert. Beide bestehenden Sicherungsformate bleiben verwendbar.

Release-Kandidat `1112372c388c63a382c68bcf`: 18 Standardtests + 140 Lernnetz-/Regressionstests bestanden; 237 Themen, 1.802 Einträge und 1.281 Medien geprüft. Unabhängige Astra-Abnahme und Chrome-Prüfung des integrierten Stands laufen. Nicht öffentlich veröffentlicht.

### Runde 1 · unabhängige Abnahme und Nachbesserung

Astra fand, dass ein optional ausgefallener Verbindex normale Kartenbedienung blockierte. Sol trennte optionales erneutes Laden von normalen Zoomgesten und ergänzte für erforderliche Kursdaten einen sichtbaren Neuladeweg. Der neue Astra hat die Nachbesserung am integrierten Stand mit 7 gezielten Tests akzeptiert. Abschließend 18 Standardtests + 141 Lernnetz-/Regressionstests bestanden. Die breiten Chrome-Tests bei 320/390 px und der automatische Reparatur-Selbsttest liefen im ersten integrierten Stand erfolgreich (Actions 50873867946); derselbe Ablauf prüft den Nachbesserungsstand.

Prüfversion `0250d7595a4a7aa67fa9b95d`, mit dem bisher öffentlichen Release `44ed038da970f362fb0e14b0` als Rückfallstand. Kein Test auf physischem iPhone/WeChat behauptet. Die neue Terra-Suche arbeitet auf dieser abgenommenen Prüfversion.

## Runde 2 · 30 neue Terra-Befunde auf der korrigierten Version

Referenz: lokaler Stand `80d56bc0f3b34861cdf09531c663617e4c228df4`, Release `0250d7595a4a7aa67fa9b95d`. R1-Abnahme und finaler Chrome-Workflow (50874256494) bestanden. Die folgenden Befunde wurden nicht in R1 gezählt. Quellprüfung bzw. wie markiert Node-/DOM-Modell; keine physischen Gerätetests.

| ID | Bereich | Problem, Beispiel und sichere Grenze |
| --- | --- | --- |
| 01 | Modulnavigation | Wortschatz → Wege → `wege-word-4` → „Weiter“ verlässt die Kategorie zu `wege-frame`. Kontext zum Vor/Zurück und zur Rückkehr explizit weitergeben oder Wechsel erkennbar machen; direkte allgemeine Routen unverändert. `course-dashboard.js`, `app.js`. |
| 02 | Einstieg | Ein als einziger Lernstand gespeicherter Einstiegstest-Vorschlag (z.B. `zug-halb`) erscheint nicht auf Start. History-Gate ignoriert `entrySuggestion`. Node reproduziert. |
| 03 | Wiederholung | Eine richtige Aufgabe mit fälligem `dueAt` bleibt auf Fortschritt ohne Wiederholungsvorschlag; ausschließlich `attempted` wird ausgewählt. Node reproduziert; keine Änderung an Bewertung oder Intervallen. |
| 04 | Aufgabenverknüpfung | `kennenlernen-hear` zeigt zwei gleich beschriftete „Passende Fähigkeiten“-Abschnitte, „Namen und Nummern“ doppelt. Themen- und Exact-Matches vereinigen oder klar unterscheiden, ohne Links zu verlieren. |
| 05 | Lernweg-Suche | Top-Level Lernweg → nach „Familie“ suchen → Karte → Zurück löscht Suche; R1 betraf das getrennte Modulverzeichnis und innere Üben-Filter. `app.js` hält aktuell nur den Üben-Zustand. |
| 06 | Menüindex-Ausfall | Nach einmaligem Fehler beim Laden von `kursmenue.json` bleibt die aktuelle Ansicht ohne Button für erneuten Versuch, obwohl der Cache wieder laden könnte. Start/Fortschritt/Module; keine Schleifen. |
| 07 | Lernfolge abschließen | Bereits selbst geprüfter letzter Schritt `menschen-transfer` zeigt seinen Status, verbirgt aber erneut „Abschnitt abschließen“; Railpilot analog. Normales Fortsetzen und ausdrücklich erneutes Üben unterscheiden. |
| 08 | Lernnetz-Fokus | Verspäteter optionaler Verbindex ersetzt den fokussierten DOM-Knoten und setzt Listen-Scroll zurück. Terra reproduzierte Fokusverlust mit echten Daten im DOM-Modell. Erfolgreichen Nachladefall behandeln, getrennt vom ausgefallenen Index in R1. |
| 09 | Lernnetz-Tastatur | Fokus erreicht 320px-Deep-Map-Kinder außerhalb der sichtbaren Fläche, z.B. `organisation`, y≈392 bei SVG 336; beim Tabben wird nicht nachgeführt. Kein neues Layout nötig. |
| 10 | Lernnetz-Suche | `hören` liefert 0 Lernschritttreffer, `hoeren` 6; `spät`/ `spaet` variieren andersherum. Beide in Inhalt und Lernnetz konsistent als Suchalias behandeln (nicht lösungsseitig normalisieren). Node reproduziert. |
| 11 | Zufallsverben | 0/6 in gemischter Runde, danach 6/6 einzeln: Sterne aktualisieren, gemischte Auswahl gewichtet weiter 0/6. Aktuellen gültigen Erstantwort-Score nutzen ohne Wiederholungen doppelt zu werten. |
| 12 | Verben-Menü/Sprache | Ältere gewählte Übungen haben chinesische-only Aktionen und bereits deutsche Formulierungen ohne `lang=de` unter chinesischem Dokumentstandard. Als eine Legacy-Sprachkonsistenz korrigieren, R1-Hinweis nicht erneut zählen. |
| 13 | Verben/Lückentext | `Der Bus ___ um neun Uhr ab.`: alte UI erzeugt Ablenker wie „fährt ab“ aus ganzer Form und verrät durch doppeltes „ab“ praktisch die Lösung. Vorhandene kuratierte Optionen übernehmen, richtige Form gleich lassen. |
| 14 | Verben/Worttipp | „Wir steigen hier in den Bus **ein**“ und „Ich kaufe im Supermarkt **ein**“ zeigen die Übersetzung „一个“ (ein Stück). Expliziter Kontext: abgetrennte Vorsilbe von einsteigen/einkaufen, keine ungesicherte IPA. |
| 15 | Formularanweisung | `module-termine/termine-quarter` fordert „Wähle“/„选择“ für einen Wochentag, zeigt aber Texteingabe. Beide Anweisungen passend ändern, ohne Bewertungsänderung. |
| 16 | Selbstprüfung | Offenes Schreiben wird bereits als „Selbst geprüft“ gespeichert, bevor das Vergleichsbeispiel sichtbar wird. Beispiel ansehen und Vergleich anschließend bestätigen; objektive Aufgaben unverändert. |
| 17 | Wortantippen | `kennenlernen-word-1`: Wort oben nicht anklickbar, gleiches Wort unten als separates Tipp-Element. Bei exakt einem identischen Kartenwort Inline-Position sicher setzen; keine mehrdeutige Position raten. |
| 18 | IPA-Geltungsbereich | „die Stadt“ zeigt `ʃtat` nur für „Stadt“, „der Bruder“ analog. Vorhandene, verifizierbare Teil-IPA als „IPA des Nomens“ kenntlich machen; keine fehlende Artikel-Lautschrift erfinden. |
| 19 | Schreibziele | `finder-41/a1-d-w2-01/-02` fordert alle drei Punkte, zeigt die drei deutschen Kriterien erst nach Selbstprüfung; bestehender ZH-Hinweis erklärt sie bereits. Zulässige Anweisung sichtbar vor Eingabe, Beispiel danach. |
| 20 | Importmeldung | Zweiter Import derselben leeren/älteren Kursdaten meldet pauschal Erfolg, selbst bei 0 übernommenen Ergebnissen. Tatsächliche Anzahl getrennt von Verben zeigen; keine Änderung am Formular oder Importverfahren. |
| 21 | Doppelte Passage | Etwa `a1-m01-l03-review-write-1`: Prompt und Passage exakt gleich, beide werden gerendert. Einmal anzeigen, vorhandene unterschiedliche chinesische Passage/weitere Inhalte erhalten. |
| 22 | Verben-Menü/aktiv | Aktiver Unterpunkt ist nur über Farbe/Rahmen unterscheidbar. Neben `aria-current` sichtbares nicht farbabhängiges Merkmal, ohne neue Menüstruktur. |
| 23 | Einstellungen | Gemeinsame Einstellungen zeigen Kurs-/Prüfungsreset, Verb-Reset liegt versteckt auf einer anderen Seite. Klar beschrifteten Weg zum bestehenden Verb-only Reset anbieten, nicht die Löschwirkung bündeln. |
| 24 | Einstellungen/Warten | Import liest Datei und Kodizes ohne sichtbaren Status; Export ignoriert bei busy Klicks, sieht aber noch aktiv aus. Visuelles und zugängliches DE/ZH-Feedback und Buttons passend sperren, kein Datenwechsel. |
| 25 | Lernnetz-Menü/Tastatur | Ohne Sprunglink zur Suche muss man viele Graph-Controls tabben. Bilingualen Tastatur-Sprung hinzufügen, Funktion und Layout des Graphen unverändert. |
| 26 | Lernnetz-Menü/Symbole | Touch-Ansicht zeigt Zentrieren und Gesamtnetz nur als ähnliche Icons. Titel allein sind auf Touch nicht sichtbar; vorhandene Hilfe erklärt den Unterschied nicht. Klein und bilingual erläutern, 44px-Ziele erhalten. |
| 27 | Kursinhalt/Lesekarte | `a1-m12-l03-read` und `d24-m12-l03-read-quiz` nennen im Feedback „Ausweis“ statt der beantragten „Lesekarte“. Beide Kopien, ein Fehler. Antwort und Reihenfolge unverändert. |
| 28 | Kursinhalt/IPA | Zwei nachweisbare Inkonsistenzen mit vorhandener Aussprache im Korpus: „buchstabieren“ in `d02-redaktion-01-b`/ `d02-m01-l04-listen-wort1`; „die Haltestelle“ in `d11-m06-l02-listen-wort1`. Nur benannte Felder aus verifizierter Referenz angleichen. |
| 29 | Kursinhalt/Wortbedeutung | In `d19-redaktion-03-b` und `d30-redaktion-02-b` heißt „morgen“ hier 明天, nicht 早晨; bei exakter Uhrzeit bedeutet „um“ nicht 大约. Beide Tipp-Kontexte präzisieren. |
| 30 | Kursinhalt/Hausordnung | `finder-04/a1-alltag-h03`: Text verbietet Schuhe vor der Tür, richtige Option fordert aber ein bestimmtes Ziel „in die Wohnung“, das der Text nicht nennt. DE/ZH-Frage/Option so korrigieren, dass nur das Verbot geprüft wird; gleicher richtiger Index. |

**Reserve, nicht gezählt:** `finder-18/a1-alltag-c01` Titel „Wann öffnet der Schalter?“ statt neutralen Öffnungszeiten; 145 Lernweg-Aufgaben mit fehlenden Übersetzungen einzelner Antwortoptionen (gesamter Bestand verlangt redaktionelle Prüfung; keine breite ungeprüfte Übersetzung); bei falschen Freitexten fehlen lösungsfreie Hinweise; Katalogliste zeigt für einige Kurseinträge vorhandene chinesische Titel nicht (R1 #16 nah verwandt).

### Runde 2 · Astra-Abgleich und Sol-Zuordnung

Astra hat 26 ursprüngliche R2-Zeilen und vier unabhängig belegte Ersatzbefunde bestätigt (insgesamt 30):

- **06a statt 06:** Im gewöhnlichen Verbtest ist die abgegebene Auswahl nach Sperren der Optionen visuell nicht mehr zu erkennen. `aria-pressed` erhält einen neutralen sichtbaren Zustand, keine Richtig/Falsch-Markierung vor Abschluss. Der behauptete Katalog-Neuladefehler 06 wird nicht gezählt, weil der Release-Loader bereits einen sichtbaren Erneut-Laden-Pfad hat.
- **23a statt 23:** Die obere Verben-Anzeige meldet die Katalogposition als Fortschritt (z.B. „zahlen“ zeigt auf frischem Profil sofort 152/152). Position auf der Karte erhalten, tatsächlichen Stand in den Balken.
- **25a statt 25:** Die mehrdeutige Graphsuche öffnet durch „Suchen“/Enter willkürlich den ersten Kurstreffer. Beispiel „Termin“ hat 141 Treffer. Suchliste zeigen; der eindeutige Treffer bleibt direkt nutzbar.
- **26a statt 26:** Im 1×-Lernnetz sind unsichtbare Kanten weiterhin antippbar. Unsichtbare Kante und Trefferfläche gemeinsam unterdrücken; sichtbare Kanten, Punkte und Geometrie unverändert.

Arbeitspakete: Kurs 01–05/07, Lernnetz 08–10/25a/26a, Verben 11–14/23a, Übungen und Inhalt 15–19/21/27–30, Design und Einstellungen 06a/20/22/24. Sofortiger Sprachwechsel in bereits geöffneten Grammatik-Vertiefungen wird zusätzlich als nicht erneut gezählter R1-Rest überprüft. Keine Veröffentlichung. Formale Prüfungen, Lernstandsformate und eigenständige Websites bleiben getrennt.
