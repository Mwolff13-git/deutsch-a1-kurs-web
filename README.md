# Deutsch A1: Lernweg und Übungen

Eigenständige statische Webseite mit deutschen Inhalten und chinesischer Hilfe. Kein Konto, kein Mikrofon und keine Ausspracheanalyse. Fortschritt bleibt im Browser.

## Aufbau

- `index.html`: Lernweg und gezieltes Üben.
- `modules/study/`: Inhalte laden, Worttipps, Audio, Aufgaben, lokaler Lernstand.
- `inhalte/lernen/katalog.json`: Themenreihenfolge und Gruppierung.
- `inhalte/lernen/sets/`: Eine JSON-Datei je Thema. Bestehende IDs bei Korrekturen beibehalten.
- `medien/lernen/`: Freigegebene Medien. Dateinamen in den konsolidierten Einträgen referenzieren.

## Prüfen und bearbeiten

`npm test` prüft Aufgabentypen und Inhaltsgrenzen. `npm run check` prüft die gebaute Seite und ihre lokalen Medienverweise. `npm run test:browser` verwendet Chromium oder Edge über die eingebaute DevTools-Schnittstelle (`EDGE_PATH` bei abweichendem Installationsort).

Eine Vorlage liegt unter `inhalte/_vorlagen/set.json`. Eine neue Karte oder Übung wird in einer Themendatei ergänzt; danach den Zähler im Katalog anpassen. Nur neue Aufgabentypen brauchen JavaScript. Quellen für den Import bleiben getrennt: `tools/stage-study-content.mjs` übernimmt für einen öffentlichen Build nur explizit freigegebene Sets und aufgelöste lokale Medien. Android-Backups, Zugangsdaten und ungeklärte Originalquellen bleiben außerhalb dieses Repos.

## Kursmenü

Die gemeinsame Hauptnavigation liegt in `modules/study/course-navigation.js`, Gestaltung und Farben in `modules/study/course-theme.css`. Wenn sich Kursinhalte ändern, vor dem Lernnetz-Release `node tools/build-course-menu.mjs` ausführen. Das Menüregister wird aus den originalen Kursaufgaben erzeugt; es enthält keine Prüfungen, Antworten oder neuen Lernstände.
