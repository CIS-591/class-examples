# Architecture

```mermaid
flowchart LR
  S[(lib/cast/data: 45 games, start board + changes per turn)] -->|decodeGame| G[lib/cast/game.ts]
  G --> P[Home page: game picker]
  G -->|game + stakes| W[Watch page]
  W -->|first Play| T[startLive: Server Action]
  T -->|real key, server only| TOK[Gemini: one-use token, persona + voice locked]
  TOK -->|token| LC[LiveCommentator in the browser]
  LC -->|first: pre-game| PRE[pregameUpdate: players + records]
  PRE --> D
  LC -.->|intro said: ready| PL[Player: 10 turns/s, slow motion at moments]
  PL -->|turn now| LC
  LC -->|line done| SUM[summarizeSince + stateAt: turns 0..now]
  SUM --> D[describeUpdate: energy tag + varied text]
  LC -->|after the final| POST[postgameUpdate: wrap-up]
  POST --> D
  D -->|one update| LIVE[Gemini Live: gemini-3.8-live, prebuilt voice]
  LIVE -->|audio + transcript| LC
  LC -->|24 kHz audio| AU[AudioContext player]
  LC -->|transcript| CAP[Captions]
  LIVE -.->|usage per line| LC
  LC -->|line report| RU[recordUsage: Server Action]
  RU --> LOG["[ai_calls] log"]
  RU --> TL[traceLine: student, Step 4]
  TL -.->|if the keys are set| LF[(Langfuse: trace per broadcast, generation per line)]
```

- The server loads the game and each player's record. The browser plays it: 10 turns a second, slow motion for a moment after something happens.
- First the commentator introduces the players. The board waits at turn 0 for this intro only.
- On the first Play, the server makes a one-use token. The browser opens a live session with it. The real key never leaves the server.
- Each time the commentator's answer has arrived, the app sums up what happened since the last update. It sends ONE update, just before the current line ends. So the commentator talks without stopping, and is never interrupted.
- Every summary reads only turns 0 to now, so nothing is spoiled.
- After the final, the commentator gives a short wrap-up and signs off.
- After each line, the Live API sends its usage. `recordUsage()` logs it with its cost and, after the reply, sends it to Langfuse. The page shows no cost: the watch page is for viewers. The cost is seen only in Langfuse and in the `[ai_calls]` log.

## Economics data flow

```mermaid
flowchart LR
  U[usageMetadata: tokens in and out, text and audio] --> Q[LiveCommentator: match to the oldest line on air]
  A[audio pieces: first-audio time, seconds] --> Q
  Q -->|LineReport| RU[recordUsage on the server]
  RU -->|liveTokens, liveCost, voice, persona name| TL[traceLine]
  TL -->|trace id = session id = broadcastId| LF[(Langfuse)]
  LF --> E[ECONOMICS.md: cost per line, game, viewer-hour, price, margin]
```

- Usage comes once per line, with Google's "turn complete". That is a few seconds after the audio, so the next line is often on air already. The commentator keeps a queue of lines on air and gives each usage to the oldest one.
- Latency is the time from the update to the first audio piece. Audio seconds come from the PCM bytes (24 kHz, 16-bit: 48,000 bytes a second).
- Prices are in `lib/ai/pricing.ts`. Thinking tokens are priced as output text: an estimate, because Google does not say more.
- Each line keeps its own number (`line`: 1 for the pre-game show, then 2, 3, ...), so the generations in Langfuse match the transcript in order.
- Langfuse is optional. Without the keys, `instrumentation.ts` starts nothing, `traceLine()` sends nothing and `recordUsage()` only logs.

## Frontend and backend

| Part | Runs on | File | What it does |
| --- | --- | --- | --- |
| Game list | Server | `lib/cast/game.ts` `listGames()` | Lists the 45 bundled games (Bot X vs Bot Y, the official result) and `listStandings()`, the official final standings. No network |
| Game load | Server | `lib/cast/game.ts` `loadGame(id)` | Reads one bundled game and rebuilds every turn's board with `decodeGame()`. Adds each bot's record (rank, W-D-L, points) from the official standings. An unknown id gets the first game |
| Live summaries | Browser | `lib/cast/events.ts` | `summarizeSince()`: gains, lead changes, the biggest swing, a comeback, flips, bombs and the energy since the last update, and `showScore`. `stateAt()`: the score, stakes and running stats (lead changes, longest lead, biggest swing, stalled side, momentum, % painted). `pregameUpdate()`, `postgameUpdate()`. `momentIndexes()`: where the player slows down. Reads only turns 0 to now |
| Updates | Browser | `lib/cast/describe.ts` | `describeUpdate()`: the energy tag and one varied plain-English update (student, Step 2) |
| Persona and voice | Server | `lib/cast/persona.ts` | `COMMENTATOR_PERSONA` and `VOICE` (student, Step 3) |
| Line usage | Server (Server Action) | `lib/live/usage.ts` | `recordUsage()`: logs each line's usage and returns its cost. After the reply (`after()`), it calls `traceLine()` and flushes Langfuse, so the browser never waits. Tracing errors only print a warning |
| Line report | Both | `lib/live/report.ts` | `LineReport` (from the browser) and `TracedLine` (plus model, voice, persona name, tokens, cost). `audioSeconds()`, `personaName()` |
| Langfuse trace | Server | `lib/cast/trace.ts` | `traceLine()`: one trace per broadcast (`traceParent()`, `propagateAttributes` with the session id), one `commentary-line` generation per line (`startObservation`) (student, Step 4) |
| Langfuse setup | Server | `lib/ai/langfuse.ts`, `instrumentation.ts` | Langfuse SDK v4+ over OpenTelemetry, as in Module 5. `instrumentation.ts` calls `startLangfuse()` (a `LangfuseSpanProcessor`) only with `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY`. `isLangfuseConfigured()`, `traceParent()`, `flushLangfuse()` |
| Prices | Both | `lib/ai/pricing.ts` | `LIVE_PRICING` for `gemini-3.8-live`. `liveTokens()` and `liveCost()` split a line's usage and cost by text and audio |
| Live token | Server (Server Action) | `lib/live/token.ts` | `startLive()`: a one-use token, locked to the model, persona and voice |
| Live settings | Both | `lib/live/config.ts` | `VOICES`, the fixed rules for every commentator (energy tags, pre-game, variety, no spoilers), `LEAD_MS`, `START_DELAY_MS` |
| Live session | Browser | `lib/live/session.ts` | Opens the Gemini Live session with the token. Sends updates. Hands back audio, transcript and "turn complete" |
| Audio | Browser | `lib/live/audio.ts` | Plays 24 kHz PCM pieces without gaps. Knows how much is left to play. Stop and mute at once |
| AI calls | Server | `lib/ai/call.ts` | Every model call. `createLiveToken` and `logLiveTurn` for the live commentator. Logs `[ai_calls]` lines with tokens, cost and time |
| Home page | Server | `app/page.tsx`, `components/game-picker.tsx` | Lists the games, links to `/watch/<id>` |
| Watch page | Server, then browser | `app/watch/[id]/page.tsx`, `components/replay.tsx` | Loads the game, then hands it to the browser |
| Player | Browser | `components/player.tsx`, `components/board.tsx` | Draws the board on a canvas. Play/pause, turn slider. 10 turns a second, 4 for 3 seconds after a moment ("Slow motion"), times 1x, 2x or 4x. Waits at turn 0 for the pre-game show |
| Watch | Browser | `components/watch.tsx` | Joins the player and the live commentator. Gives the player its slow-down moments. Starts the board when the intro is said |
| Live commentator | Browser | `components/live-commentator.tsx` | The update loop: the pre-game first, then one update each time a line is done, never interrupts. Stops on pause, jump and Mute. Calls the final and the wrap-up, then signs off. Matches each usage to its line and calls `recordUsage()` |
| Captions | Browser | `components/captions.tsx` | The latest line and a transcript, from what the commentator says |

## Decisions and risks

| Topic | Decision | Risk and what the app does |
| --- | --- | --- |
| Model | `gemini-3.8-live` with a prebuilt voice the student picks. Text in, audio out, with a transcript | The native-audio model was slower in tests, so we stay on 3.8 Live. The first audio comes about 0.8 to 0.9 seconds after an update |
| Play-by-play | One update each time an answer has fully arrived, sent 0.9 seconds before the line ends | Lines join with almost no gap (0 to 0.15 seconds in a real test). The commentator talks about what happened since its last line, so it can be a few seconds behind the board |
| No hold | During play the board never waits for the commentator. It waits only for the pre-game intro | An earlier version held the board for each line. It felt stop-and-go. Now the voice never stops the game, and the game never cuts the voice |
| Slower pace | 10 turns a second, 4 for 3 seconds after a lead change or a fast swing, times 1x, 2x or 4x | At 60 turns a second a game took about 25 seconds and got only 4 lines. Now a game takes about 2 minutes at 1x and gets about 12 to 20 lines. The slow-down points come from the score so far only |
| Story facts | Updates carry the stakes (rank, W-D-L, points), changes since the last line, flips, bombs and running stats. The score goes in only every third line and at big moments | Reading the score every line sounded robotic. Most games go quiet after the opening, so running stats (stalled side, momentum, longest lead) fill those stretches |
| Variety | The rules ask for a new opening each line, nicknames, callbacks and no catchphrase twice in three lines. The solution rotates its sentence shapes with `update.line` | The model may still repeat itself on a long game. A bigger persona helps |
| Pre-game and wrap-up | An intro before turn 0 (the board waits for it) and a wrap-up after the final | The intro adds about 5 to 10 seconds before the board moves |
| Persona | The student writes it, starting "You are <Name>". The name goes to Langfuse with each line | No real-celebrity voices or imitations. Gemini has only prebuilt voices, and imitating a real person is off-limits |
| Energy tags | Each update starts with `[CALM, …]`, `[EXCITED, …]` or `[HUGE MOMENT, …]`. The rules say: follow the tag, never say it | Plain updates gave a flat voice. With the tags and a big persona, the voice gets loud on big moments and quiet in calm ones. A badly placed tag may be read out loud |
| Security | The server makes a one-use token (v1alpha auth tokens). It must open a session within 2 minutes and lasts 30 minutes. The model, persona and voice are locked into it | Ephemeral tokens are marked experimental by Google. After 30 minutes the session ends. The page says so: reload |
| No spoilers | Every summary reads only turns 0 to now. The result is in the state only on the last turn | A careless `describeUpdate()` could still leak. The tests check every update before the final and the wrap-up |
| Pause, jump, Mute | Stop the audio at once and drop the rest of the answer. After a jump, the next update starts from the new turn | The model may still finish its answer on the server. The app ignores it |
| Session limits | One session per page view. It lasts at most 30 minutes (token) | A long session may be closed by Google. The page says so: reload |
| Rate limits | One token per page view | A free key allows only a few sessions and calls each minute. On a 429, the page says so. Wait a minute and reload |
| Fallback | If the session does not start, the updates show as captions every 4 seconds, with no voice | No voice until a reload |
| Cost | Each line's usage is logged with its cost (`[ai_calls]`, feature `live`), and traced in Langfuse. Not shown on the page | Free on a free key. Each viewer has their own session, so cost grows with viewers. Input audio grows during a session, because the model hears its own past answers again. A projection from 2 minutes can be too low for an hour |
| Tracing | Langfuse only, as in Module 5. One trace per broadcast (its id is also the session id), one `commentary-line` generation per line, with our own cost | Langfuse does not know this model's price, so we send `costDetails`. Without keys nothing is sent. A send that fails only prints `[langfuse]` |
| Line matching | Usage comes with "turn complete", after the next update may have gone. A queue gives each usage to the oldest line on air | If Google skips a usage, later lines shift by one. The total cost stays right |

## Game data

- The 45 class games are bundled in `lib/cast/data/`. The app needs no game server.
- `games.json`: each game's id, bots, winner, reason, final squares and length, and the official final standings (rank, W-D-L, points). The home page and the pre-game show use them.
- `games/<id>.json`: the board at turn 0, then `diffs[t]`: the squares that change from turn t to t + 1. Each change is 3 characters: the square's index in base 36 (2 characters) and its new character. Plus each side's square count per turn.
- All 45 games take about 850 KB. A test rebuilds every board and checks its square counts.
- Privacy: the repo is public, so it has no real names or player ids. The players are Bot 1 to Bot 10.

## Board format

A board is a 1224-character string: 34 rows of 36 squares, row by row. Square (row, col) is at index `(row - 1) * 36 + (col - 1)`. `.` is empty, `R` red, `B` blue, `#` a wall, `*` a bomb.
