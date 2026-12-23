# Source and integration

Standalone clock: Mwolff13-git/deutsch-a1-web, exact commit 68b1ea94b10efa9f79dd9395e8a56c3f0a35d63b. The two web applications remain independent. Course release imports clock source under the native course page /uhr/, never as an iframe.

The original lesson registrations, 14 lesson files, media manifest, 3,674-clip index, clock expressions, pointer and listening model were copied via GitHub and blob-hash verified. The incoming free-clock index blob is f263daf82fdcf8a966f70daa558f95f2575d06ef. The 4,442 expression rows resolve to all 3,674 exact existing MP3 paths. Clock UI/audio adapters and entry HTML/CSS have been changed only to provide native course integration, strict public-sibling audio paths, exam protection and independent integrated course progress.

Existing speech is not copied or synthesized. The lesson audio uses exact paths in the copied manifest and free clock audio uses the original exact normalized text index on the standalone site's public media path. The linked website must remain online for playback. No microphone, accounts or new Google requests are required.

The central backup is format version 2 (clock state included). Old v1 combined, course-only, and verb-only backups still import; none of them changes the clock state. The standalone site's LocalStorage key remains untouched.
