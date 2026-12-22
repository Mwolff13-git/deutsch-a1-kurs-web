# Qualitätsworkflow für die Deutsch-A1-Kurswebsite

**Ziel:** Fehler reproduzieren, uneinheitliche Bedienung vergleichen, kleine Korrekturen sauber absichern. Keine Änderung der Live-Seite im Prüfworkflow.

## Ablauf pro Runde

1. **Stand festhalten.** Prüfzweig vom aktuellen Kursstand abzweigen. Commit, Einstieg, erwartetes und wirklich beobachtetes Verhalten notieren. Nur synthetische Lerndaten verwenden.
2. **Automatisch suchen.** Inhalt und Audios, abgeleiteten Menüindex, veröffentlichbare Dateien, Unit-/Lernnetztests und mobile Browserwege prüfen. Fehler im Bericht von nicht ausführbaren Prüfungen und bloßen Gestaltungsvorschlägen unterscheiden.
3. **Gezielt reparieren.** Nur der erzeugte Menüindex und die kopierten Release-Dateien dürfen automatisch neu aufgebaut werden. Der Workflow hinterlegt einen Patch, speichert aber nichts im veröffentlichten Zweig. Andere Fehler bearbeitet Sol nach einem Astra-Plan in einem eigenen kleinen Commit, mit einem Regressionstest für den Fehler.
4. **Gleiche Wege erneut prüfen.** Start und Fortsetzen, Lernweg, freies Üben, Verben, Lernnetz und Einstellungen. Deutsch/Chinesisch und Tastaturbedienung vergleichen. Worttipp: Form → IPA → Chinesisch → Audio, fehlende Werte ohne Leerzeile; Außentipp und Escape. Bearbeitung und Treffsicherheit getrennt. Bei Übungen Rückmeldung vor Erklärung; laufende Prüfungen zeigen keine Lösungen. Import leer/fehlerhaft/gültig, nach Neuladen prüfen. Lernnetz-Geometrie und Lernstände nicht als Nebenwirkung ändern.
5. **Unabhängige Abnahme.** Astra prüft Änderung und Testbelege. Sol korrigiert konkrete Befunde, dann läuft dieselbe Runde erneut. Echte iPhone-/WeChat-Tests und Hörprüfung ausdrücklich von Chromium-Automation unterscheiden.
6. **Freigabe getrennt.** PR zeigt Fehler, Korrektur, Testergebnis und offene Grenzen. Erst nach Freigabe in den Produktionszweig übernehmen und denselben Kurslink kontrollieren.

## Starten

- Lokal nur auditieren: `node tools/kurs-qualitaet.mjs --browser` (Chromium/Chrome vorhanden, ggf. `EDGE_PATH`).
- Lokal sichere Ableitungen reparieren: `node tools/kurs-qualitaet.mjs --fix --browser` in sauberem Prüfzweig.
- GitHub: Ein Push auf `dot/kurs-qualitaet-*` startet „A1-Kurs Qualität und Korrekturen“. Pull Requests nach main führen denselben Ablauf aus, sobald die Workflow-Datei im jeweiligen Stand vorhanden ist. Der manuelle Start über die Oberfläche ist verfügbar, wenn die Workflow-Datei auf dem Standardzweig liegt. Kein Zeitplan und keine Ausführung auf der Live-Seite.
- In Actions: Zusammenfassung und Artefakt `kurs-qualitaetsbericht`. Ein vorhandener Korrektur-Patch ersetzt keine Abnahme. Der Selbsttest beschädigt ausschließlich erzeugte Dateien in einer temporären CI-Kopie; nach der Reparatur müssen sie identisch zum Ausgangsstand sein.
- Keine API-Schlüssel, kein bezahlter KI-Aufruf, keine automatischen Veröffentlichungen. Freie Textprüfung, Grafikvergleich und fachliche Übersetzungsprüfung sind bewusst separate, nachvollziehbare Arbeitsschritte.
