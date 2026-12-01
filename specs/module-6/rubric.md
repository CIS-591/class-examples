# Module 6: rubric

| Criterion | Points | Graded by | Description |
|---|---|---|---|
| AC-M6.1 | 5 | auto | The home page shows the final standings and the 45 bundled games, each linked to its replay (starter) |
| AC-M6.2 | 5 | auto | summarizeSince() and stateAt() give what happened since the last update, the stakes and running stats, from the turns so far only (starter) |
| AC-M6.3 | 5 | auto | The player plays 10 turns a second, waits for the pre-game show, and plays slow motion after a moment, with speeds and a turn slider (starter) |
| AC-M6.4 | 5 | auto | Without a key, the watch page shows the setup card and still plays (starter) |
| AC-M6.5 | 15 | auto | describeUpdate() writes a short, varied update with the energy tag, both names, the swing, the score when asked, the records before the game, and no spoilers |
| AC-M6.6 | 10 | auto | The watch page sends the pre-game first, then describeUpdate's text each time a line is done, holds the board only for the intro, and shows the captions |
| AC-M6.7 | 15 | auto | The persona is written (3 or more sentences), VOICE is a Gemini voice, and both are locked into the live token |
| AC-M6.8 | 15 | auto | Each commentator line goes to Langfuse as a "commentary-line" generation in one trace per broadcast (with a session id), with the model, tokens, cost, latency and metadata; nothing is sent without keys |
| DEPLOY | 10 | auto | The live Vercel site shows Color Wars Cast |
| AI-KEY | 10 | auto | The live site has a Google AI key: no setup card |
| ECONOMICS | 10 | manual | ECONOMICS.md, filled from your own Langfuse numbers: cost per line, per game and per viewer-hour, two voices or personas compared, a price with its gross margin, and one residual risk |
| REFLECTION | 5 | manual | One sentence: did the live voice or the captions help you follow the game more, and why |
