# Lernnetz-Ausbau: nicht freigegebener Arbeitsstand

## Fortsetzung: Zwischenstand

Prüfungsversuche, Rückwege und 14 Themenzugänge, Wiederholung und versionsgebundene Dateien wurden ergänzt. Die unabhängige Prüfung bestätigte Korrekturen an Antwortspeicherung und Sperrverhalten anhand simulierter Aufgaben; eine vollständige echte Browser- und Mobilabnahme steht aus. Die bestätigte Reparatur beschädigter Prüfungsdaten löscht alle Prüfungsversuche, auch einen möglicherweise noch lesbaren laufenden Versuch.

Offen bleiben insbesondere die geprüfte Gleis-Höraufnahme in zwei Tempi, alternative Situationen für zehn Übungsfolgen, Wiedergabeprüfung der externen Prüfungsaufnahmen, reale Browser- und Geräteabnahme sowie der Leistungs- und Livevergleich. Die folgende Bestandsaufnahme beschreibt den früheren Zwischenstand; soweit sie erledigte Punkte nennt, gilt dieser Abschnitt als Aktualisierung. Keine Gesamtfreigabe.

Basis: veröffentlichte Site v34, Quellcommit `992127dcff564044d381b6d0146fccfbb32c9322`. Dieser Stand ist ein Zwischenstand und erfüllt den Gesamtplan noch nicht. Keine Veröffentlichung vor vollständiger Abnahme.

Umgesetzt wurden insbesondere Bestandsaudit und Register, 16 Fähigkeiten und ihre Anker, sechs Transferaufgaben (Gleiswechsel nur als Lesevariante), Kurs-Lernstand mit Wiederholungslogik und Kurssicherung sowie eine konservative Sperre für prüfungsbezogene Netzverweise.

## Bekannte Freigabehindernisse

- Der Pilot hat keinen überprüfbaren Prüfungsversuch mit laufendem, pausiertem oder abgeschlossenem Zustand. Echte Prüfungsabschirmung über Tabs, Suche, Direktlinks und Nachbereitung ist nicht fertig; die fünf prüfungsbezogenen Paare bleiben vorsorglich gesperrt. Die bisherigen Prüfungsübungen bieten weiterhin normale Hilfen und Feedback.
- Das versionierte Laden und eine konsistente Versionsprüfung für Module und Inhaltsdateien fehlen. Geänderte Module werden teilweise unter alten URLs angefordert.
- Die Gleis-Hörvariante benötigt geprüfte Aufnahmen im richtigen Wortlaut in normalem und langsamem Tempo und einen eigenen Übungsnachweis.
- Direkter Rückweg von Aufgaben zur aktiven Übungsfolge und Fortsetzung innerhalb der Aufgaben sind noch nicht vollständig umgesetzt. Der bestehende Weiterlernen-Einstieg verwendet noch nicht die vollständige neue Empfehlungslogik. Ein einzelner gespeicherter Fortsetzungspunkt wird beim Start einer anderen Folge ersetzt.
- Historische Lernstände und Reset müssen bei gleichzeitigem Schreiben aus alten Tabs weiter gegen Datenverlust abgesichert werden. Das Ereignisprotokoll benötigt eine sichere Begrenzung oder Verdichtung.
- Die 14 Modulzuordnungen und Rückverweise sind als Daten verfügbar, aber noch nicht vollständig in allen vorgesehenen Oberflächen angebunden. Die Abnahmematrix, insbesondere mobile Geräte, Bedienhilfen, Ladezeitvergleich, Fehlerfälle, Import/Export im Browser und Liveprüfung, steht aus.

Eine unabhängige Astra-6.3-Prüfung fand diese Punkte und empfahl keine Freigabe. Nach der Prüfung wurden die falschen „Andere Situation“-Links behoben sowie Kurssicherung und eine gemeinsame Lernstandsanzeige ergänzt. Diese Nacharbeiten benötigen weitere unabhängige Integrationstests. Beispielhaft wurde in einer Browser-Vorschau die Fähigkeitenliste und die Folge „Bestellen und Zutaten klären“ geöffnet; der komplette Übungsablauf ist dort nicht abgenommen.
