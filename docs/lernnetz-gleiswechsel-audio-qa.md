# Gleiswechsel: Audioabnahme (ohne menschlichen Hörtest)

Zwei Original-WAVs aus Google Gemini Batch, Stimme 27 (`de-de-concierge-4`), Modell `gemini-3.8-flash-tts`. Bounded Batch `batches/1o1n7bup87251443wfz9nx98olnl30y9pl0q`; GitHub Actions Nr. 50790651640, Erfolg. Genau zwei Requests in einem Auftrag. Kein Ersatzmodell, keine Einzelanfrage, keine Wiederholung.

Auftrag und Zieltext: „Der Zug nach Bonn um vierzehn Uhr vierzig fährt heute von Gleis vier. Die Abfahrtszeit bleibt gleich.“ Die beiden Clips tragen unveränderte C2PA-Chunks des Anbieters (vorhanden, Signatur nicht geprüft). Die Audio-Daten wurden vollständig dekodiert; zur zusätzlichen Prüfung wurden die Dateien ausschließlich lokal gelesen.

- Langsam: Deutsch-Vosk (Small DE 0.15) erkannte den vollständigen Zieltext im unveränderten Tempo.
- Normal: Im unveränderten Tempo erkannte dieselbe offene Worterkennung den vollständigen Zieltext als zweite Hypothese. Erste Hypothese weicht allein bei „Gleis“ (stattdessen „gleich“, Konfidenz 0,712) ab. Bei lokaler, nur für die Gegenprobe angewendeter Tempoanpassung auf 0,85 oder 1,10 war der Zieltext die erste Hypothese. Die geprüften Originale wurden dabei nicht verändert.
- Unabhängige phonetische Gegenprobe: In 20-ms-Hann-FFT-Fenstern am Schluss des fraglichen Worts (Normal 4,12–4,18 s, Fensterstarts) liegt der Schwerpunkt des Rauschens über 1,2 kHz bei ungefähr 8,3 kHz. Über 95 % seiner Energie liegen oberhalb 5,5 kHz. Das entspricht dem deutlich energiereicheren hochfrequenten /s/ von „Gleis“ in der Langsamfassung, nicht dem /ç/ von „gleich“ am Ende der Normalfassung (6,72–6,80 s, Schwerpunkt ca. 5 kHz, 14–37 % oberhalb 5,5 kHz). Im Zusammenhang mit den übereinstimmenden übrigen Wörtern bestätigt dies „Gleis vier“.
- Normal 6,86 s, langsam 10,53 s; beide 24.000 Hz Mono PCM16 und ohne übersteuerte Samples. Aktiver Zeitanteil 6,84 bzw. 10,50 s. Die Langsamfassung ist damit deutlich langsamer, nicht lediglich länger durch Stille.

Nachweis: `manifest.json`, `technical-qa.json` und `offline-asr.jsonl` beziehen sich ausschließlich auf diese Dateien. Kein menschlicher Hörtest durchgeführt.
