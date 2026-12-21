# Lernnetz · Bestandsabgleich mit Pilot v34

Der verifizierte Pilot v34 und der Ausgangsstand des Quellprojekts gehören zum Commit `992127dcff564044d381b6d0146fccfbb32c9322`. Die Baseline enthält 235 Sammlungen mit 1.785 Einträgen, 14 Themenmodule und sieben Prüfungssammlungen. Im Netz liegen sechs Hubs, 110 Lernschritte und ein separater Zugpiloteinstieg. Der Sprachkartenindex enthält 152 Verben und zwölf Grammatikziele. [Pilot v34](https://deutsch-a1-pilot-test.archeddrift256.chatgpt.site/faehigkeiten-baum.html?v=34)

## Abgleich ausführen

```sh
node scripts/lernnetz-audit.mjs --summary
node --test tests/lernnetz-audit.test.mjs
```

Ohne `--summary` enthält der JSON-Bericht alle Ziel-IDs mit Route und Quelle, die Beziehungen aus den einzelnen Datenquellen, alle Registerzeilen sowie Überschneidungen und Befunde. `--dist <Verzeichnis>` erlaubt die Prüfung eines anderen Snapshots. `--against <Verzeichnis>` listet je Ziel oder Verbindung die Herkunft, den Stand vor und nach der Änderung und die erforderliche Entscheidung. Der Quellstand v34 lässt sich direkt aus Git reproduzieren.

```sh
snapshot_dir=$(mktemp -d)
git archive 992127dcff564044d381b6d0146fccfbb32c9322 dist | tar -x -C "$snapshot_dir"
node scripts/lernnetz-audit.mjs --against "$snapshot_dir/dist" --summary
```

Der Prüfschritt endet bei ungültigen Ziel-IDs, Abweichungen der freigegebenen Registerpaare oder wieder eingeführten Ausschlüssen mit einem Fehler. Katalog-IDs werden mit dem vorhandenen Sammlungsvalidator und der Route des Kursmoduls abgeglichen. Eine Quelländerung innerhalb eines gültigen Datenbestands erscheint im Snapshot-Vergleich mit ihrem konkreten Ursprung und erhält eine Prüfanweisung. Der Bericht führt IDs, Typen, Routen und redaktionelle Verbindungsgründe.

## Register und Quellen

Das [versionierte Register](../scripts/lernnetz-audit-v34.csv) entspricht bytegenau der beigefügten CSV. Das Register ordnet 19 ältere Kurspaare und 31 Terra/Astra-Einträge zu. Die zweite Runde umfasst elf Verbverweise, zwölf Grammatikverweise und acht Aufgabenpaare. Darunter liegen fünf Reserveeinträge. Die fünf Prüfungsmarkierungen gehören zu Kurs-08, Kurs-15, Kurs-16, Kurs-17 und Kurs-19.

| Quelle | Bestand im Pilot v34 | Entscheidung |
| --- | --- | --- |
| `createNetwork()` | 6 Zugehörigkeiten zu Hubs, 111 Mitgliedschaften, 105 Folgekanten, 49 freie grafische Lernbeziehungen | Typ und Endpunkte erhalten. |
| `crossLinks` | 10 redaktionelle Querverweise | Begründungen und Herkunft erhalten. Zwei Paare kommen zusätzlich in den 49 grafischen Lernbeziehungen vor. Die Fokusansicht hat bereits Vorrang für den redaktionellen Grund. |
| `directVerbAssignment` | 152 Zuordnungen an 53 Lernschritten | Feste Zuordnung erhalten. |
| `originalVerbRecommendations` | 56 freiwillige Sprachverweise | Freiwillige Verweise erhalten. Zwölf Paare besitzen zugleich eine feste Zuordnung. Der jeweils unterschiedliche Bezug bleibt nachvollziehbar. |
| `originalEntryLinks`, `reviewedSkills`, `reviewedEntries` | 50 freigegebene Registerpaare | Endpunkte, Deutsch und Chinesisch, Freigabekontext und Priorität abgleichen. |

Die beiden grafischen Überschneidungen sind `zug-gleiswechsel-hoeren → unterwegs-transfer` und `einkaufen-stueck-und-gewicht → einkaufen-transfer-marktbestellung`. Im Feld `overlaps` des Berichts stehen die 14 Endpunktpaare mit allen Quellen und der jeweiligen Entscheidung.

| Ausschluss | Quelle | Ziel |
| --- | --- | --- |
| V9 | `zug-gleiswechsel-hoeren` | `verb:abfahren` |
| T9 | `a1-m11-l03/m11-l03-read` | `a1-m11-l02/m11-l02-write` |

Für beide Ausschlüsse existieren die Endpunkte. Der Audit prüft beide Richtungen gegen die Rohdaten und die zusammengeführten Aufgaben- und Sprachverweise aus v34. Der Guard `assertExcludedPairs(register, links)` nimmt normalisierte Kanten mit `from`, `to` und `origin` für denselben Check in einem neuen Netzmodell entgegen. Eine Prüfungsmarkierung im Datenbestand ersetzt keine Freigabe in der Oberfläche. v34 erlaubt den Aufruf des markierten Katalogzweigs über `entryBranch()` mit Hinweistext. Die zentrale Freigabe ist Teil des Prüfungsausbaus.

## Routen und Lernstand in v34

| Einstieg | Identität und Route | Browser-Speicher |
| --- | --- | --- |
| Katalogaufgabe | `Sammlung/Eintrag`, dann `#lernweg/<Sammlung>/<Eintrag>` oder `#ueben/<Sammlung>/<Eintrag>` gemäß `area` im Katalog. | `localStorage` unter `deutsch-a1-web.study.v1`, Schlüssel `Sammlung/Eintrag`. |
| Lernschritt | Schritt-ID unter `#lernweg/faehigkeiten/<Bereich>/<Schritt>`. Ein Katalog- oder Audio-Ursprung erscheint als `source` oder `audioSource` im Audit. | `localStorage` unter `a1-kurs-lernnetz-status-v1`, Schlüssel Schritt-ID. |
| Zugpilot | `zug-<Schritt>` im Netz, `#lernweg/pilot-zug/<Schritt>` im Kurs. Der Übersichtslink `#lernweg/pilot-zug` wird auch für `unterwegs-zugpilot` verwendet. | Derselbe Netzspeicher. Ein Selbstcheck bei der Pilot-Schreibübung kann zusätzlich den Marker `unterwegs-zugpilot` setzen. |
| Verb oder Grammatik | `verb:<ID>` oder `grammar:<ID>`, Kartenroute `./verben/?verb=<ID>` oder `./verben/?grammatik=<ID>`. | Die Netzstatusmarker werden anhand der Übungsresultate gesetzt. |
| Netzausschnitt | Ausgewählte ID, Bereich, Querverweise, Ansicht und gegebenenfalls Verb-Fokus. | `sessionStorage` unter `a1-kurs-lernnetz-ansicht-v1`. |

Die alten Netzmarker `correct`, `learned`, `attempted` und `reviewed` bleiben als Referenz für die Migration dokumentiert. Der Bestandsabgleich prüft die Datenquellen und Routen strukturell. Der Browserdurchlauf für Prüfungsfreigabe, Navigation und Wiederholung gehört zur Integrationsabnahme.
