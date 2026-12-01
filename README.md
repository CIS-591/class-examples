# Color Wars Cast

A CIS 591 class example. The app replays the class's 45 Color Wars games, between 10 bots named "Bot 1" to "Bot 10". A live AI commentator talks the whole game through, out loud and in captions. It opens with a pre-game show, tells the story of the game and closes with a wrap-up. It uses the Gemini Live API (model `gemini-3.8-live`) with a prebuilt voice the student picks, for example "Puck". It knows only the turns played so far, so it cannot spoil the result.
Each line can go to Langfuse with its tokens, cost and time. The watch page shows no cost: it is for viewers. Students use these numbers for the cast's unit economics (`ECONOMICS.md`).

**Start here:** [Module 6 instructions](specs/module-6/instructions.md).
[`docs/architecture.md`](docs/architecture.md) shows how the parts fit together.

The app builds and runs with **no environment variables**. Without a Google key, the replay plays and a "Set up Google AI" card replaces the commentary. Without the Langfuse keys, nothing goes to Langfuse and the rest works.

## Local setup

1. Install [Node 24](https://nodejs.org) (or run `nvm use`) and the [GitHub CLI](https://cli.github.com).
2. Clone the `module-6` branch, then run `npm run start-module` once. It makes your own public `color-wars-cast` repo.
3. Run `npm ci`.
4. Optional: put your Google key and Langfuse keys in a new `.env.local` file (see below).
5. Run `npm run dev` and open http://localhost:3000.

Or open the repo in **GitHub Codespaces**. It installs everything and starts the dev server.

## Environment variables

Put them in `.env.local` (never commit it) and in your Vercel project settings.

| Variable                                     | Used for                                                         | Where to find it                                                                            |
| -------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `GOOGLE_GENERATIVE_AI_API_KEY`               | The live commentator's token (`lib/ai/call.ts`)                  | [Google AI Studio](https://aistudio.google.com) > Get API key (free, no card)               |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` | Module 6: tracing each commentator line with its tokens and cost | [Langfuse Cloud](https://cloud.langfuse.com) > new project > Create API keys (free)         |
| `LANGFUSE_BASE_URL`                          | Module 6: your Langfuse region                                   | The `LANGFUSE_BASE_URL` Langfuse shows next to your keys, e.g. `https://cloud.langfuse.com` |
| `AI_MODEL`                                   | Optional. Another approved model from `lib/ai/models.ts`         | Default: `google/gemini-3.5-flash-lite`                                                     |

## The live commentator

- The server makes a one-use token with your key (`startLive()` in `lib/live/token.ts`). The token lasts 30 minutes. The real key never reaches the browser.
- The browser opens a Gemini Live session with the token. First it sends the pre-game update: the players and their tournament records. The board waits at turn 0 for this intro only.
- Each time the commentator finishes a line, the app sends one update: what happened since its last line, with an energy tag (`CALM`, `EXCITED` or `HUGE`). Quiet stretches get running stats: who is stalled, momentum, the longest lead.
- After the final, the commentator gives a short wrap-up.
- The next update goes just before the current line ends, so the lines join with almost no gap. The commentator is never interrupted.
- During play the board never waits. It plays 10 turns a second at 1x, so a game lasts about 2 minutes and gets about 12 to 20 lines. After a lead change or a fast swing, it slows to 4 turns a second for 3 seconds ("Slow motion").
- A free key allows only a few sessions and calls each minute. On a 429, the page says so. Wait a minute and reload.
- If the live session does not start, the page shows the updates as captions instead.
- To change the voice, edit `VOICE` in `lib/cast/persona.ts`. Use a style, not a real person: no celebrity voices or imitations.

## What it costs

- After each line, the Live API sends its usage: tokens in and out, text and audio. Prices are in `lib/ai/pricing.ts` (Google's list price for `gemini-3.8-live`).
- The watch page shows no cost. The cost is in Langfuse and in the `[ai_calls]` log.
- The browser sends each line's usage to `recordUsage()`, a Server Action. It logs an `[ai_calls]` line and returns the cost. After the reply (Next.js `after()`), it calls `traceLine()` (`lib/cast/trace.ts`, the student's Step 4) and flushes. That sends the line to Langfuse: one trace per broadcast, one `commentary-line` generation per line.
- Langfuse uses the SDK v4+ (`@langfuse/tracing`, `@langfuse/otel`), as in Module 5. It sends traces with OpenTelemetry. `instrumentation.ts` starts it only when the keys are set. The old `langfuse` v3 package does not work: Langfuse Cloud refuses its traces (HTTP 410).
- Each viewer opens their own live session, so the cost grows with viewers. A free Google key costs nothing. Langfuse shows what a paid key would cost.

## Commands

| Command                              | What it does                                               |
| ------------------------------------ | ---------------------------------------------------------- |
| `npm run dev`                        | Start the dev server                                       |
| `npm test`                           | Run the app's tests                                        |
| `npm run check`                      | Show which acceptance criteria for the current module pass |
| `npm run lint` / `npm run typecheck` | Check code style and types                                 |
| `npm run format`                     | Format the code with Prettier                              |
| `npm run start-module`               | One-time setup after you clone the module branch           |

## AI coding agents

`CLAUDE.md` and `AGENTS.md` hold the rules for Claude Code and Codex. `.mcp.json` gives Claude Code three MCP servers: shadcn, Next.js docs (`next-devtools`) and Vercel. Vercel needs you to authorize it with `/mcp` first.

## Game data

The 45 games are bundled in `lib/cast/data/`, so the app needs no game server. `games.json` lists each game, its official result and the official final standings (the home page shows them). Each `games/<id>.json` keeps the board at turn 0 and only the squares that change on each turn (about 850 KB for all 45). `decodeGame()` in `lib/cast/game.ts` rebuilds every board. Real names are not in the repo: the players are Bot 1 to Bot 10.
