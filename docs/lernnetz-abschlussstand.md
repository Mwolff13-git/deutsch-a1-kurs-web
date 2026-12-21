# Lernnetz-Ausbau: Abschlussstand und Freigabekriterien

Grundlage: Sites-Pilot V34 (`992127d`), Workchat-Übergabe `3352d0e`. Diese Prüffassung ist nicht live.

## Umsetzung

- Alle 16 Fähigkeiten haben eine eigene weitere Anwendungssituation. Zehn zweisprachige Schreib-Selbstchecks ergänzen die bisherigen sechs Situationen ohne Eingriff in die drei bestehenden Anker pro Folge.
- Die Gleiswechsel-Hörfassung ist eine eigene Aufgabe mit eigenem Lernnachweis. Die bisherige Lesevariante bleibt erreichbar. Die deutsche Durchsage ist vor Abgabe nur als Audio verfügbar. Nach Wiedergabe und nichtleerer Texteingabe erscheint der Selbstcheck mit optionalem Hörtext, ohne Benotung der freien Eingabe.
- Original-Google-Aufnahmen mit Stimme 27: 6,86 s normal, 10,53 s langsam. Einmaliger Batch mit zwei Aufnahmen; Dekodierung, Timing und Wortlaut lokal automatisch geprüft. Siehe `lernnetz-gleiswechsel-audio-qa.md`. Es gab keine menschliche Hörabnahme.
- Die Prüfungsreparatur bewahrt lesbare Antworten, den aktiven beziehungsweise pausierten Versuch und gültige Nachbereitungen. Sie entfernt nur ungültige Einträge und veraltete Antworttexte aus abgeschlossenen Versuchen. Ein zwischenzeitlich geänderter Prüfungsstand wird nicht durch eine alte Reparaturbestätigung überschrieben.

## Browser-Nachweise

Desktop-Chrome in der verwalteten Sites-Vorschau, mit ausschließlich synthetischen Prüfdaten:

| Prüffall | Beobachtung |
|---|---|
| Suche (320 px) | „Gleiswechsel“ liefert den Lernschritt und die separat gekennzeichnete Lesefassung. |
| Hörfassung | Vor Wiedergabe ist der Selbstcheck gesperrt und der Hörtext nicht sichtbar. Normal und langsam laufen unabhängig bis zum Ende. Ein eingegebener Text zeigt danach Selbstcheck und Hörtext. |
| Neue Abschlusssituation | Bücherei-Aufgabe bearbeitet; der Rückverweis öffnet „Zeit und Datum zuordnen“. Browser-Zurück führt zur Aufgabe und erhält den Selbstprüfstatus. |
| Reparatur | Aktiver künstlicher Versuch: Revision 7 → 8, lesbare Antwort bleibt, ungültige Antwort entfernt. Nachbereitung für Gruppe 1 erhalten, unbrauchbare Gruppe 2 entfernt, gespeicherter Platzhalter-Antworttext entfernt. |
| Prüfungszustand | Während des aktiven Versuchs ist das Lernnetz gesperrt. Nach Abbruch kann eine bereits gültige Nachbereitung wieder geöffnet werden. Pause hält über Neuladen. Fortsetzen führt zur ersten Aufgabe zurück. |
| Prüfungsaudio | Ein extern geladenes Audio aus Gruppe 1 lief bis zum Ende (6,72 s). |
| Kurssicherung | Die Vorschau übernimmt einen von zwei Einträgen (jüngerer vorhandener Stand gewinnt). Kurs-Reset lässt Verben-Daten unangetastet. Export-Schaltfläche meldet Start; der Download wurde nicht als Datei aus dem Vorschau-Rahmen übernommen. |
| Startmessung | Fünf Kaltpfade je Stand, identische lokale Vorschau und 390-px-Rahmen mit 375 px nutzbarer Breite. Median V34 1.127 ms, Kandidat 1.278 ms (+13,4 %). Beim Initialisieren je null Sammlungsdateien und null Audioabrufe. Kein Mobilfunk-Netzprofil. |

## Noch keine Freigabe

Physisches iPhone/Safari, Android/Chrome, WeChat und Screenreader sind getrennt abzunehmen. Die browserbasierte Schmalansicht ist kein Gerätetest. Die Messwerte aus der lokalen Vorschau ersetzen keine Messung mit mobilem Netzwerkprofil. Die unabhängige Vorprüfung lief mit Astra 6.2; die angeforderte Astra-6.3-Medium-Abnahme steht aus, da das Modell für den Dot keinen Lauf zugelassen hat. V34 bleibt live.

## Nachprüfung des finalen Speicherstands

Alle mutierenden Prüfungsvorgänge laufen über dieselbe serialisierende IndexedDB-Transaktion, auch in Browsern mit Web Locks. IndexedDB speichert dafür keine Prüfungsinhalte. Ohne verfügbare Koordination bleibt der Prüfungsstand unverändert. Die Chrome-Nachprüfung mit nativer IndexedDB wiederholte die Reparatur aktiver Testdaten (Revision 8, eine lesbare Antwort, Nachbereitung Gruppe 1), Pause, Netzsperre, Fortsetzen und isolierten Abbruch. 78 automatisierte Tests bestanden und das generierte Release wurde mit `--check` bestätigt. Die oben dokumentierte Startmessung wurde unmittelbar vor dieser Änderung der Prüfungs-Schreibsperre durchgeführt; sie ist kein Messwert für Mobilfunk.
