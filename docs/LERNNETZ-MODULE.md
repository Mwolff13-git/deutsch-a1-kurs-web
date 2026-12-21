# Lernnetz: weitere sinnvolle Modulgrenzen

Die Startkarte ist bereits in `modules/study/course-resume.js` gekapselt. Sie nutzt die vorhandene Empfehlung und den Kurslernstand, ohne neue Speicherformate einzuführen.

1. **Suche:** Trefferquellen, Abbruch veralteter Anfragen und Tastatursteuerung aus `skill-network.js` in einen Suchcontroller ziehen; Karte nur über definierte Aktionen ansprechen. Vorher Tests für deutsche und chinesische Eingabe, verspätete Treffer und gesperrte Ziele.
2. **Zoomsteuerung:** Für Plus/Minus und Pinch dieselbe reine Entscheidung über Zielknoten und Zoomstufe verwenden. Die bestehende Pointer-Verarbeitung beibehalten. Tests: Zoom auf einen Querverweis, Rückweg, Abbruch, kein automatischer Wechsel zur Liste.
3. **Knotendetails:** Karte und Auswahl im Controller lassen, die zweisprachige Detailansicht samt Querverweisen separat rendern. Tests: schneller Knotenwechsel, verspätete Antworten und Prüfungssperre.

Drei getrennte Änderungen sind leichter zu prüfen. Kursdaten, Verben, Lernstand, Prüfungsschutz und der Release-Builder behalten zunächst ihre bestehenden Grenzen.
