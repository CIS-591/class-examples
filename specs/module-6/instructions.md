# Module 6: Build Color Wars Cast, the live AI commentator

You played Color Wars. Now you watch it back. This module, you add a **live AI commentator** to a replay of the class's 45 Color Wars games.

The app already plays the games: about 2 minutes each, with slow motion when something happens. The commentator opens with a pre-game show, talks the whole game through and closes with a wrap-up, like play-by-play on the radio. Each time it finishes a line, the app sums up what happened since and sends it to a **Gemini Live** session. The commentator answers **out loud within about a second**, in a natural, emotional voice, and the page shows its words as **captions**. It knows only what has happened so far, so it cannot spoil the result.

You do four parts:

1. **The updates.** `describeUpdate()` turns each summary into a short plain-English update. It starts with an **energy tag**, like `[HUGE MOMENT, go wild]`, that tells the commentator how excited to be. It tells a story: the stakes, the swings, who is stalled. It changes its wording on each line.
2. **The commentator.** Add a commentator: give it a personality and a voice. You write the personality yourself.
3. **Langfuse.** A live voice costs money: each viewer opens their own live session, and Google charges for every token. You send each line to **Langfuse** with its tokens, cost and time. The watch page shows no cost: it is for viewers. You read the cost in Langfuse.
4. **The economics.** You fill `ECONOMICS.md` from your Langfuse numbers: what a line, a game and a viewer-hour cost, two voices or personas compared, a price and its gross margin, and one risk. Module 7 (pricing, unit economics, cost-to-serve) starts from these numbers.

Why both captions and voice? They are the same words, but they work differently. Captions let you read at your own pace and look back. Voice lets you keep your eyes on the board while the action happens. At the end, you tell us which one helped you more.

**Five prompts build it.** Paste each one into Claude Code and let it finish before you go on. Between them, you write the commentator's personality yourself, listen to the result in a browser and read your numbers in Langfuse.

The full requirements are in **`specs/module-6/spec.md`**. The prompts send your agent there, so you do not have to read it.

| | |
|---|---|
| **You'll build** | The updates the live commentator gets, its persona and its voice, a Langfuse trace for each line, and `ECONOMICS.md` |
| **Your repo** | `color-wars-cast` (public, on your GitHub account) |
| **Points** | 75 from tests (20 of them pass before you start), 20 for the live site and its Google key, 10 for `ECONOMICS.md`, 5 for your one-sentence answer |
| **Submit** | Your repo link, your Vercel link, a screenshot of `npm run check`, a screenshot of one trace in Langfuse, and one sentence (see [What to submit](#what-to-submit)) |

---

## Before you start

- `node --version` starts with v24, and `gh auth status` says you are logged in.
- You have your **Google AI Studio API key** from Module 2 ([aistudio.google.com](https://aistudio.google.com) > Get API key). It is free and needs no credit card. If you lost it, make a new one there.
- You have a free **Langfuse Cloud** account from Module 5 ([cloud.langfuse.com](https://cloud.langfuse.com)). Make a new project for this module, for example `color-wars-cast`, and create API keys in it. You need three values: `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` and `LANGFUSE_BASE_URL`. Langfuse shows all three next to your keys.
- Use Chrome, Edge or Firefox with sound on. You do **not** need a microphone.

## Step 1: Set up

Open Claude Code in the folder where you keep your projects and paste this:

```
Set up Module 6 of my CIS 591 project. Do these in order, and stop and tell me
if a step fails:
1. git clone --branch module-6 https://github.com/vaibav03/color-wars-cast.git color-wars-cast
2. Go into the color-wars-cast folder
3. npm run start-module   (makes color-wars-cast on my own GitHub, public)
4. npm ci
5. npm run check — show me the output. It should say 4 of 8.
```

Those 4 are the starter's criteria: the game list, the live updates, the player and the setup card. The 4 that fail are what you build next. `DEPLOY`, `AI-KEY`, `ECONOMICS` and `REFLECTION` show as "checked later".

Then make a new `.env.local` file with your keys, one per line. Never commit this file.

```
GOOGLE_GENERATIVE_AI_API_KEY=your-google-key
LANGFUSE_PUBLIC_KEY=pk-lf-...
LANGFUSE_SECRET_KEY=sk-lf-...
LANGFUSE_BASE_URL=https://cloud.langfuse.com
```

Use the `LANGFUSE_BASE_URL` Langfuse shows next to your keys. It depends on your region, for example `https://us.cloud.langfuse.com`.

**Restart Claude Code inside the new `color-wars-cast` folder** before the next step, so it picks up the project's rules.

## Step 2: The updates

Paste this:

```
Build Step 2 of Module 6: describeUpdate() in lib/cast/describe.ts, following
specs/module-6/spec.md section 1 exactly. Show me your plan first, in plain
English.

describeUpdate(update, state) returns one short update in plain English for
the live commentator. Start it with ENERGY_TAGS[update.energy] from
lib/cast/events.ts. At most 60 words, no JSON. Always name both players
(state.red and state.blue). Give the score (state.score) only when
update.showScore is true, and prefer changes to totals. Say what happened
since the last update, as in the table in the spec: the pre-game with both
records and the stakes, the start, a comeback, lead changes, the swing with
its number, flips and bombs, or a story from the running stats when nothing
is new, the final and the wrap-up. Vary the wording: two lines in a row must
not start the same way (use update.line to rotate). No spoilers: use only
update and state, and only the "final" and "postgame" updates may say who
won.

Do not change lib/cast/events.ts, lib/live/, the player or
components/live-commentator.tsx. Add tests in tests/. Then run npm run check,
npm test, npm run lint, npm run typecheck and npm run format, fix anything
that fails without touching specs/*/tests, and tell me the count. It should
be 6 of 8. Commit and push to origin.
```

Then try it:

1. Run `npm run dev` and open http://localhost:3000. Pick a game, turn your sound on and press play.
2. The board shows "Pre-game show" and waits at turn 0. The commentator introduces both players about 2 seconds after you press play. Then the board starts.
3. The game lasts about 2 minutes at 1x. The commentator keeps talking, line after line, about 12 to 20 lines, until the final and a short wrap-up.
4. The board does not wait during play. It slows down ("Slow motion") for 3 seconds when something happens.
5. Try Mute, pause and a jump with the slider. Each one stops the voice at once.
6. The terminal shows an `[ai_calls]` line for the token (`"feature":"live-token"`) and one for each line the commentator says (`"feature":"live"`), with its cost and time.

## Step 3: Add a commentator

Give it a personality and a voice.

**Write the persona yourself.** Open `lib/cast/persona.ts`. Replace the placeholder with 3 to 5 sentences. Start with "You are" and a name, for example "You are Dash, ...". Langfuse shows this name with each line. Say how your commentator talks, and how their energy changes with the tag: on `HUGE` moments and on `CALM` ones. Big, emotional personas sound best.

Use a style, not a real person. Do not copy or name a real celebrity. Gemini has only its prebuilt voices, and imitating a real person is not allowed.

Then paste this:

```
Check my commentator persona in lib/cast/persona.ts against
specs/module-6/spec.md section 2. Tell me if it misses anything, but do not
rewrite it for me. Then help me pick a VOICE in the same file that suits my
persona: one of VOICES in lib/live/config.ts, for example "Puck". Then run
npm run check (it should say 7 of 8), npm test, npm run lint and
npm run typecheck. Commit and push to origin.
```

Reload the page and play a game. Listen to how your persona and the energy tags change the voice.

**Want another voice?** Change `VOICE` in `lib/cast/persona.ts` to another name from `VOICES` in `lib/live/config.ts`, for example `"Puck"`, `"Charon"`, `"Fenrir"`, `"Orus"` or `"Kore"`. Reload the page.

## Step 4: Each line in Langfuse

Check that your three Langfuse values are in `.env.local` (see Step 1). Restart `npm run dev` after you add them. Then paste this:

```
Build Step 4 of Module 6: traceLine() in lib/cast/trace.ts, following
specs/module-6/spec.md section 3 exactly. Show me your plan first, in plain
English, and explain what a Langfuse trace, generation and session are.

traceLine(line) gets one commentator line with its tokens, cost and timing.
Use the Langfuse SDK in @langfuse/tracing (OpenTelemetry), not the old
"langfuse" package. If isLangfuseConfigured() from lib/ai/langfuse.ts is
false (no keys), send nothing. Make one trace per broadcast: get
parentSpanContext with await traceParent(line.broadcastId) from
lib/ai/langfuse.ts, and wrap the line in propagateAttributes with sessionId
line.broadcastId and traceName "broadcast". In it, call startObservation
named "commentary-line" with asType "generation", startTime line.sentAt and
that parentSpanContext, with model line.model, input line.update, output
line.transcript, completionStartTime line.firstAudioAt (when it is not
null), usageDetails line.tokens, costDetails line.cost, and metadata gameId,
line, energy, persona, voice, latencyMs and audioSeconds. End it at
line.endedAt. Do not flush: the app does it after the reply.

Do not change lib/live/, lib/ai/langfuse.ts, instrumentation.ts,
lib/ai/pricing.ts or components/. Add tests in tests/ that fake Langfuse, so they need no keys and
no network. Then run npm run check, npm test, npm run lint, npm run typecheck
and npm run format, fix anything that fails without touching specs/*/tests,
and tell me the count. It should be 8 of 8. Commit and push to origin.
```

Then try it:

1. Run `npm run dev`, open a game and watch it to the end with sound on.
2. Open your Langfuse project > **Tracing**. You see one trace named `broadcast` for the game. Open it. Each line is a `commentary-line` generation with its tokens, cost and latency.
3. Open **Sessions**. Each broadcast is one session.
4. Check the trace's total cost. The `[ai_calls]` lines in the terminal use the same prices, so their sum should be close.

## Step 5: The economics

You need numbers for two voices or two personas. Watch the **same game** twice. Change `VOICE` (or your persona) between the two runs, and reload the page. Each run is a new trace in Langfuse.

Then paste this:

```
Help me write ECONOMICS.md for Module 6, following specs/module-6/spec.md
section 4. Copy specs/module-6/economics-template.md to ECONOMICS.md in the
repo root. Ask me for my numbers from Langfuse one table at a time: cost per
line, cost per game, latency and audio seconds for each of my two runs. Do
the arithmetic for me (cost per viewer-hour, gross margin) and show it. Do
not make up any number: if a number is missing, ask me. Ask me which run
sounded better and which price model I want (per viewer, a sponsor read or a
subscription), then help me choose a price. Help me name one residual risk.
Keep my words short and plain. Commit and push to origin.
```

Read the result. It is your work: change anything that does not sound like you. The TA grades it.

## Step 6: Deploy and reflect

Type `/mcp` in Claude Code and authorize **Vercel**. Paste this:

```
Deploy this project to Vercel with the Vercel MCP tools. Set
GOOGLE_GENERATIVE_AI_API_KEY, LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY and
LANGFUSE_BASE_URL in the Vercel project from my .env.local without printing
them, redeploy so they take effect, and give me the production URL.
```

Open the URL. The home page must not show the "Set up Google AI" card. Watch one game to the end with sound on, then write your sentence.

## What to submit

In Canvas:

1. Your GitHub repo link (`https://github.com/YOUR-USERNAME/color-wars-cast`)
2. Your Vercel link
3. A screenshot of `npm run check` that shows **8 of 8** criteria passed
4. A screenshot of one `broadcast` trace in Langfuse, with its `commentary-line` generations
5. One sentence: **the live voice or the captions, which helped you follow the game more, and why?**

`ECONOMICS.md` and everything else are graded from your repo and your live site. Make sure your last commit is pushed and Vercel redeployed.

## How it is graded

| Part | Points | How |
|---|---|---|
| Starter (AC-M6.1 to AC-M6.4) | 20 | Tests. They pass before you start |
| Step 2: the updates (AC-M6.5, AC-M6.6) | 25 | Tests, with a fake live session, so no key and no cost |
| Step 3: add a commentator (AC-M6.7) | 15 | Test, with a fake token server |
| Step 4: Langfuse (AC-M6.8) | 15 | Test, with a fake Langfuse, so no keys and no network |
| DEPLOY: live on Vercel | 10 | The grader loads your site and looks for "Color Wars Cast" |
| AI-KEY: the live site has a Google key | 10 | The grader checks the home page does not show the setup card |
| ECONOMICS: your `ECONOMICS.md` | 10 | A TA reads it |
| REFLECTION: your sentence | 5 | A TA reads it |

Your last commit before the deadline is graded. Tests run with your instructor's copy, so a change to them in your repo does not change your grade.

## Rules

- **Do not edit** `specs/*/tests`, `specs/*/rubric.md`, `lib/cast/game.ts`, `lib/cast/events.ts`, `lib/cast/data/`, `lib/live/`, `lib/ai/langfuse.ts`, `lib/ai/pricing.ts`, `components/board.tsx`, `components/player.tsx`, or `components/live-commentator.tsx`.
- **Never commit `.env.local` or paste keys into code.**
- **Write the persona yourself.** Your agent may check it, not write it.
- **Use your own numbers** in `ECONOMICS.md`. Your agent may do the arithmetic, not invent the numbers.

## Troubleshooting

| Problem | Fix |
|---|---|
| The page says "Set up Google AI to turn on the live commentator" | Add `GOOGLE_GENERATIVE_AI_API_KEY` to `.env.local` and restart `npm run dev`. On Vercel, add it in Project Settings > Environment Variables and redeploy |
| No sound | Turn your computer's sound on and check Mute is off. Browsers play sound only after you click on the page, so press Play with the mouse. Then reload and try again. You do not need a microphone |
| The page says "Google says too many requests (429)" | A free key allows only a few live sessions and calls each minute. Wait a minute and reload. Do not open many tabs at once |
| "The live commentator stopped" in the middle of a game | The session ended: the token lasts 30 minutes, or Google closed it. Reload the page to start a new session |
| The commentator is silent, but captions show plain updates | The live session did not start, so the app shows your updates as text. The message above the captions says why |
| The commentator reads the tag out loud ("huge moment, go wild") | The tag must be the first thing, in square brackets, exactly as `ENERGY_TAGS` gives it. Use no other square brackets |
| The voice sounds flat | Make the persona bigger: say how loud it gets on `HUGE` and how quiet on `CALM`. Check that your updates start with the right tag |
| The board stays at turn 0 with "Pre-game show" | The board waits for the intro. If the intro never comes, the session did not start: the message above the captions says why, and the board starts anyway |
| The commentator sounds robotic or repeats itself | Vary your updates: rotate the openings with `update.line`, give the score only when `showScore` is true, and use the running stats (`stalled`, `momentum`, `longestLead`) in quiet stretches. Make the persona bigger |
| I want a celebrity's voice | Not allowed. Gemini has only its prebuilt voices, and imitating a real person is off-limits. Describe a style instead |
| The commentator talks about a moment late | It speaks about what happened since its last line, so it can be a few seconds behind. Big moments slow the board down ("Slow motion") to help |
| The voice is cut off | Pause, a jump and Mute stop the voice on purpose. If it happens without them, check that Mute is off and that the browser allows sound on this page |
| The commentator says who wins too early | Your update said too much. Only the `final` and `postgame` updates may say who won. AC-M6.5 checks this |
| AC-M6.5 fails | An update does not start with `ENERGY_TAGS[update.energy]`, misses a player's name, the swing number, or the score when `showScore` is true. Or the pre-game misses a record (like `14-0-1`), two lines in a row start the same way, it is longer than 60 words, or it says "wins", "won", "beats" or "final" before the last turn |
| AC-M6.6 fails | `describeUpdate()` returns an empty update, so nothing is sent to the commentator and the board starts without the pre-game show |
| AC-M6.7 fails | The persona still has "TODO", has fewer than 3 sentences, or `VOICE` is not one of `VOICES` |
| AC-M6.8 fails | `traceLine()` sends no generation (`startObservation` with `asType: "generation"`), the name is not `"commentary-line"`, or the lines of one broadcast are in different traces (use `parentSpanContext: await traceParent(line.broadcastId)`). Or there is no `sessionId` (set it with `propagateAttributes`), or `usageDetails`, `costDetails`, the times or the metadata are missing |
| No traces in Langfuse | Check the keys: all three are in `.env.local`, with no spaces or quotes, and you restarted `npm run dev`. Check the region: `LANGFUSE_BASE_URL` must be the one Langfuse shows next to your keys (EU `https://cloud.langfuse.com`, US `https://us.cloud.langfuse.com`). Check that you look at the same project the keys came from. Traces can take up to a minute to show. The terminal shows `[langfuse]` if a send failed |
| Langfuse says `LANGFUSE_V3_API_REMOVED` (HTTP 410) | Your code uses the old `langfuse` package (v3). Langfuse Cloud no longer takes its traces. Use `startObservation` from `@langfuse/tracing`, as in spec section 3, and remove the `langfuse` package |
| No traces from the Vercel site | Add the three Langfuse variables in Vercel > Project Settings > Environment Variables and redeploy |
| A line's cost is $0 in Langfuse or the log | The Live API has not sent usage yet. Usage comes with the end of each line, a few seconds after the voice, so the newest line shows up a bit later. If it stays $0, the session sent no usage metadata: check the `[ai_calls]` lines in the terminal. With `null` tokens, no usage came. Reload and play again |
| The cost in Langfuse is $0 or missing | `costDetails` must be `line.cost`. Langfuse does not know this model's price, so it uses the cost you send |
| My cost is different from a classmate's | Input audio grows during a session, because the model hears its own past lines again. Longer games, more lines and a chattier persona cost more. That is a finding: write it in `ECONOMICS.md` |
| The replay says "That game was not found" | The link has a wrong game id, so the app plays the first game. Go back to the home page and pick a game |
| `npm run check` says "could not run" | A compile error. `npm run typecheck` shows it |
| `npm run build` stops with a Next.js security notice | Run it again. It continues. The course pins this version, so do not upgrade it |

When something breaks, give your agent the command you ran and the full error message. After 20 minutes with no progress, post in the course forum or come to office hours.
