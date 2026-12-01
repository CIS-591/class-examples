# Module 6 Spec: Color Wars Cast, the live AI commentator

## Scenario

The Color Wars tournament is over. The class's 45 games are bundled in the app, between 10 bots named Bot 1 to Bot 10. The players want to watch their games again. A silent replay of 1,160 turns is hard to follow: you do not know where to look or when something important happens.

Color Wars Cast adds a **live commentator** that talks the whole game through, like play-by-play on the radio. Each time it finishes a line, the app tells it what happened since its last line. It answers **out loud within about a second**, in a natural, emotional voice, and the page shows its words as **captions**. It knows only what has happened so far, so it cannot spoil the result.

A live voice is not free. Each viewer opens their own live session, and Google charges for every token in and out. Before you can sell the cast, you must know what it costs to serve. So you also send each line to **Langfuse** with its tokens, cost and time, and you use those numbers to write the cast's **unit economics** (Module 7: pricing, unit economics, cost-to-serve).

## User story

As a **player who watches a replay**, I want **a commentator to call the game live as it plays**, so that **I can follow the game without studying the board**.

As the **founder of Color Wars Cast**, I want **to see what each line, game and viewer-hour costs**, so that **I can set a price that makes money**.

## What you have to work with

| Where | What |
|---|---|
| `lib/cast/types.ts` | The shapes: `Game`, `Turn`, `Standing`, `CommentaryLine` |
| `lib/cast/game.ts` | `listGames()` and `loadGame(id)`. They read the class's 45 games, bundled in `lib/cast/data/`, on the server. The players are "Bot 1" to "Bot 10". Each bot's record comes from the official final standings. Do not change this file |
| `lib/cast/events.ts` | `summarizeSince(game, from, to, line)`: what happened since the last update (gains, lead changes, the biggest swing, a comeback, flipped squares, bombs) and its energy: `CALM`, `EXCITED` or `HUGE`. `stateAt(game, i)`: the score, the leader, the stakes and running stats now. `pregameUpdate()` and `postgameUpdate()`: the intro and the wrap-up. `ENERGY_TAGS`: the tag for each energy. All of it reads only turns 0 to now. Do not change this file |
| `lib/live/` | The live connection, finished for you. `token.ts`: `startLive()`, a Server Action that makes a short-lived token. `session.ts`: the browser's live session. `audio.ts`: plays the voice. `config.ts`: `VOICES` and the fixed rules for every commentator |
| `components/live-commentator.tsx` | The update loop: each time a line is done, it sends your next update. It plays the voice, shows the captions, and has the Mute button. Do not change this file |
| `components/player.tsx`, `components/board.tsx` | The replay player. Fast in quiet stretches, slow when something happens. Do not change them |
| `lib/cast/describe.ts` | **Starter file.** `describeUpdate()` returns `""` until you write it |
| `lib/cast/persona.ts` | **Starter file.** `COMMENTATOR_PERSONA` and `VOICE`, placeholders you replace |
| `lib/ai/pricing.ts` | `LIVE_PRICING`: Google's list prices for `gemini-3.8-live`, text and audio, in and out. `liveTokens()` and `liveCost()` split one line's usage and cost |
| `lib/live/usage.ts` | `recordUsage()`: a Server Action. The browser calls it after each line with the usage the Live API sent. It logs the line (`[ai_calls]`) and returns the cost. After the reply, it calls your `traceLine()` and sends (flushes) to Langfuse, so the browser never waits for Langfuse. Do not change this file |
| `lib/live/report.ts` | `TracedLine`: everything about one line that `traceLine()` gets |
| `lib/ai/langfuse.ts`, `instrumentation.ts` | The Langfuse setup, as in Module 5. `isLangfuseConfigured()` is false without the keys. `traceParent(id)` puts observations in the trace for that id. `instrumentation.ts` starts Langfuse when the server starts. Do not change these files |
| `lib/cast/trace.ts` | **Starter file.** `traceLine()` does nothing until you write it |
| `specs/module-6/economics-template.md` | **Template.** Copy it to `ECONOMICS.md` and fill it from your Langfuse numbers |

## Key ideas

| Idea | In this module |
|---|---|
| **Live API** | A Gemini model that keeps a connection open, listens for updates, and talks back as audio while it thinks. The first sound comes about 1 second after an update |
| **Update** | What happened since the commentator's last line: gains, lead changes, the biggest swing, a comeback, flips and bombs. Plain code finds it, not AI. With nothing new, use the running stats for a story |
| **Stakes** | Each bot's record in the official final standings: rank, wins-draws-losses, points. The pre-game show uses it |
| **Running stats** | Facts about the game so far: lead changes, the longest lead, the biggest swing, a side that is stalled, momentum, how much of the board is painted |
| **Energy tag** | A tag in square brackets at the start of each update, like `[HUGE MOMENT, go wild]`. It tells the commentator how loud and excited to be. It follows the tag but never says it |
| **No spoilers** | At turn t, the app knows only turns 0 to t. Your update must not say anything about later turns or the result |
| **Adaptive pace** | The board never waits for the commentator during play. It plays 10 turns a second at 1x, so a game lasts about 2 minutes. When something happens, it slows to 4 turns a second for 3 seconds and shows "Slow motion" |
| **Pre-game and wrap-up** | Before turn 0, the commentator introduces the players. The board waits for this intro only. After the final, it gives a short wrap-up |
| **Ephemeral token** | A one-use key that lasts 30 minutes. The server makes it with the real key. The browser uses it to talk to Gemini. The real key never leaves the server |
| **Persona** | The instructions that give the commentator a personality. It is locked into the token, with the voice |
| **Usage** | What the Live API sends after each line: tokens in and out, split into text and audio. Audio is 25 tokens a second and costs more than text |
| **Langfuse** | A tool that records each AI call (a **trace**) and adds up its tokens and cost. The course uses it for tracing and monitoring |
| **Trace, generation, session** | In Langfuse, a **trace** is one piece of work: here, one broadcast. A **generation** is one model call in it: here, one commentator line. A **session** groups traces. Here each broadcast gets its own session id |
| **Cost to serve** | What it costs you to give one viewer the product: here, the Live API tokens for their broadcast |
| **Viewer-hour** | One viewer, watching for one hour. Each viewer has their own live session, so cost grows with viewers |
| **Gross margin** | (Price - cost to serve) / price. For example, $1.00 price and $0.40 cost is a 60% margin |

## What to build

### 1. `describeUpdate()` (`lib/cast/describe.ts`)

```ts
export function describeUpdate(update: LiveUpdate, state: LiveState): string;
```

The app calls it each time the commentator finishes a line. Your text goes to the commentator as one update. The commentator does not read it word for word. It answers it in its own words. A game gets about 12 to 20 updates.

1. **Start with the energy tag:** `ENERGY_TAGS[update.energy]`, then a space. Use no other square brackets.
2. Return one short update in plain English. At most 60 words. No JSON, no `{ }`.
3. Always name **both players** (`state.red` and `state.blue`).
4. **Prefer changes to totals.** Give the score now (`state.score.red` and `state.score.blue`) only when `update.showScore` is true. That is about every third line, and on big moments.
5. Say what happened since the last update. Pick the best one or two facts:

| In `update` or `state` | Say |
|---|---|
| `kind: "pregame"` | Who plays red and who plays blue, and the stakes: each player's rank, record (`w-d-l`) and points from `state.stakes` |
| `kind: "start"` | The game is on |
| `comeback` | `comeback.side` was `comeback.behind` squares behind and now leads |
| `leadChanges` | Who took the lead (the last one leads now) |
| `swing` | `swing.side` moved the gap by `swing.amount` squares in a few turns. Give the number |
| `flipped`, `bombs` | Squares that changed color, and bombs that went off |
| `gained`, `gapThen` | Squares each side gained, and the gap then against the gap now |
| nothing new | A story from `state`: `stalled`, `momentum`, `longestLead`, `biggestSwing`, `leadChanges`, `painted`, the turns to go |
| `kind: "final"` | The game is over, and who won (`state.result`) |
| `kind: "postgame"` | A short wrap-up: the result, and one fact about how the game went |

6. **Vary the wording.** Do not use the same sentence shape on two lines in a row. `update.line` counts the lines, so you can use it to rotate the openings.
7. **No spoilers.** Use only `update` and `state`. Only `final` and `postgame` may say who wins. Do not use "wins", "won", "beats" or "final" for any other update.

Examples:

- `[EXCITED, lift your voice] Seed 3 Bot 4 (7-0-2, 21 points) takes red. Seed 6 Bot 1 (5-0-4, 15 points) takes blue.`
- `[HUGE MOMENT, go wild] Bot 1 rips 21 squares off the gap in a few turns. It was 6 the other way, now blue leads by 15!`
- `[CALM, low and tense] Bot 4 has not added a square in 60 turns. Blue has the momentum, 40 to 12 lately.`

### 2. Add a commentator: a personality and a voice (`lib/cast/persona.ts`)

**Write the persona yourself, not your agent.** Replace the placeholder with 3 to 5 sentences in plain English. Start with "You are" and a name, for example "You are Dash, ...". Langfuse shows this name with each line. Give the commentator a style. Say how its energy changes: on big moments and on calm ones. Tell it to stick to the facts it gets. The check needs at least 3 sentences of 3 or more words, and no "TODO".

Use a style, not a real person. Do not copy or name a real celebrity. Gemini has only its prebuilt voices, and imitating a real person is not allowed.

Set `VOICE` to one of `VOICES` in `lib/live/config.ts`, for example `"Puck"`, `"Charon"`, `"Fenrir"` or `"Orus"`. You can change it any time.

The app adds fixed rules after your persona: a pre-game intro and a wrap-up, two or three short sentences, a different opening on each line, nicknames and callbacks, no catchphrase twice in three lines, numbers not on every line, only the facts given, no guesses about the winner, follow the energy tag but never say it.

### 3. Each line in Langfuse (`lib/cast/trace.ts`)

```ts
export async function traceLine(line: TracedLine): Promise<void>;
```

After each commentator line, the browser calls `recordUsage()`. The server logs the line, then calls your `traceLine()` with everything about it. After your function, the app sends (flushes) to Langfuse. You do not flush.

Use the Langfuse SDK v4+ (`@langfuse/tracing`), the same as Module 5. It sends traces with OpenTelemetry. The old `langfuse` package (v3) does not work: Langfuse Cloud refuses its traces.

1. If `isLangfuseConfigured()` from `lib/ai/langfuse.ts` is false (no keys), return and send nothing.
2. **One trace per broadcast.** Get the trace with `await traceParent(line.broadcastId)` from `lib/ai/langfuse.ts`. It gives the same trace id for every line of a broadcast.
3. **The trace's session and name.** Wrap step 4 in `propagateAttributes({ sessionId: line.broadcastId, traceName: "broadcast" }, () => { ... })` from `@langfuse/tracing`.
4. **One generation per line.** Call `startObservation("commentary-line", { ... }, { asType: "generation", startTime: new Date(line.sentAt), parentSpanContext })` from `@langfuse/tracing`, with these fields. Then call `.end(new Date(line.endedAt))` on it:

| Field | Value |
|---|---|
| `model` | `line.model` |
| `input`, `output` | `line.update` (what the commentator was told) and `line.transcript` (what it said) |
| `completionStartTime` | `new Date(line.firstAudioAt)` when it is not `null`: the first audio. Langfuse shows the time from `startTime` to it as the latency |
| `usageDetails` | `line.tokens`: input, output and total tokens, and text and audio in and out |
| `costDetails` | `line.cost`: input, output and total, in US dollars |
| `metadata` | `{ gameId, line, energy, persona, voice }` from `line`. Add `latencyMs` and `audioSeconds` too |

5. Never let tracing stop the commentator. `recordUsage()` already catches errors, so a Langfuse problem only prints a warning.

Add tests that fake Langfuse: no network, no keys.

### 4. The economics (`ECONOMICS.md`, graded by a TA)

Copy `specs/module-6/economics-template.md` to `ECONOMICS.md` in the root of your repo. Fill it with **your own numbers from Langfuse**. The watch page shows no cost: it is for viewers. The TA checks that it has:

1. Your cost per line, per game (one broadcast) and per viewer-hour, with where each number came from.
2. A comparison of **two voices or two personas** on the same game: which is cheaper, which is better, and is the better one worth its cost?
3. A **price**: per viewer, a sponsor read, or a subscription. Show the gross margin at that price.
4. **One residual risk**: something that could still make the numbers wrong or the business lose money.

Use real numbers from your runs. Do not make up numbers.

## What the app does for you

```
Play -> startLive() makes a token (server) -> the browser opens a live session
     -> pregameUpdate() -> describeUpdate() -> intro (the board waits) -> board starts
line done -> summarizeSince(last update, now) -> describeUpdate() -> Gemini Live
          -> voice + captions -> line done -> ...
last turn -> final -> postgameUpdate() -> wrap-up -> "That's the game"
usage after each line -> recordUsage() (server) -> [ai_calls] log -> traceLine() -> Langfuse
```

- **First Play** opens the session and sends the pre-game update. The board shows "Pre-game show" and waits at turn 0. When the intro is said, the board starts.
- **Continuous play-by-play.** When the commentator's whole answer has arrived, the app sends ONE new update about what happened since. It goes about 0.9 seconds before the current line ends, so the lines join with almost no gap.
- **Never interrupted.** Nothing is sent while an answer is still coming.
- **The board never waits during play.** It plays 10 turns a second at 1x. A lead change or a fast swing slows it to 4 turns a second for 3 seconds. 1x, 2x and 4x multiply the pace.
- **The final** is sent on the last turn. Then the wrap-up goes, and the commentator signs off when it has been said.
- **Pause and jump** stop the voice at once. After a jump, the next update starts from the new turn.
- **Mute** sets the volume to 0, stops the voice, and sends nothing until you unmute.
- **No live voice** (no token, 429, a closed session): the page says why, and shows your updates as captions every few seconds instead.
- **No cost on the page.** The watch page is a broadcast for viewers, so it shows no cost. The cost of each line is in Langfuse and in the `[ai_calls]` log.
- **Each line's usage** goes to `recordUsage()` on the server. It logs an `[ai_calls]` line and calls your `traceLine()`.

## Acceptance criteria

Each ID matches a test in `specs/module-6/tests/`. Run `npm run check` to see which pass.

### Starter (already passing)
- **AC-M6.1** The home page shows the final standings and lists all 45 bundled games with both bots and the result. Each links to `/watch/<id>`. No game server is needed.
- **AC-M6.2** `summarizeSince()` sums up what happened since the last update, with an energy (`CALM`, `EXCITED`, `HUGE`), flips and bombs. `stateAt()` gives the stakes and running stats. It uses only turns 0 to now. The final comes only on the last turn.
- **AC-M6.3** The player shows the board, the names and scores, play/pause, 1x 2x 4x and a turn slider. It plays about 10 turns a second at 1x, waits at turn 0 until it is ready, and slows to 4 a second ("Slow motion") after a moment.
- **AC-M6.4** Without an AI key, the watch page shows the setup card, asks for no token, and the board still plays.

### Step 2: what the commentator is told
- **AC-M6.5** `describeUpdate()` writes one short plain-English update. It starts with the right energy tag, names both players, gives the swing, and gives the score when `showScore` is true. The pre-game gives both records. Two lines in a row start differently. Only the final and the wrap-up say who won.
- **AC-M6.6** On the watch page, Play opens the live commentator and sends the pre-game update first. The board waits for the intro only, then never again. The next update goes only when the line is done. The captions show what it says.

### Step 3: add a commentator
- **AC-M6.7** `COMMENTATOR_PERSONA` is written: no TODO, at least 3 sentences. `VOICE` is one of `VOICES`. Both are locked into the live token, with the fixed rules.

### Step 4: Langfuse
- **AC-M6.8** Each commentator line goes to Langfuse as a `"commentary-line"` generation. One trace per broadcast, with a session id. Each generation has the model, the tokens, the cost, the latency (`startTime` to `completionStartTime`) and the metadata `gameId`, `line`, `energy`, `persona` and `voice`. Without keys, nothing is sent.

### Checked when grading
- **DEPLOY** (10) The app is live on Vercel and the home page shows "Color Wars Cast".
- **AI-KEY** (10) The live home page does not show the "Set up Google AI" card. The key is set in the Vercel project, not only in `.env.local`.
- **ECONOMICS** (10, a TA) `ECONOMICS.md` is filled from your own numbers: cost per line, per game and per viewer-hour, two voices or personas compared, a price with its gross margin, and one residual risk.
- **REFLECTION** (5, a TA) One sentence: did the live voice or the captions help you follow the game more, and why.

## Non-goals

- No AI to sum up the game. `events.ts` stays plain code.
- No real-celebrity voices or imitations. Use a style.
- No microphone. The commentator only listens to text updates.
- No database, no login, no new pages.
- No payments or billing. You propose a price in `ECONOMICS.md`. You do not charge anyone.
- Use Langfuse for tracing. Do not add other monitoring tools.
- Do not change `lib/cast/game.ts`, `lib/cast/events.ts`, `lib/live/`, `lib/ai/langfuse.ts`, `lib/ai/pricing.ts`, the player, the live commentator component, or the tests in `specs/*/tests/`.

## How it is graded

`specs/module-6/rubric.md` has the full list.

| Part | Points | How |
|---|---|---|
| Starter (AC-M6.1 to AC-M6.4) | 20 | Tests. They pass before you start |
| Step 2: describeUpdate (AC-M6.5, AC-M6.6) | 25 | Tests, with a fake live session, so no key and no cost |
| Step 3: add a commentator (AC-M6.7) | 15 | Test, with a fake token server |
| Step 4: Langfuse (AC-M6.8) | 15 | Test, with a fake Langfuse, so no keys and no network |
| DEPLOY and AI-KEY | 20 | The grader loads your live site |
| ECONOMICS | 10 | A TA reads your `ECONOMICS.md` |
| REFLECTION | 5 | A TA reads your sentence |
