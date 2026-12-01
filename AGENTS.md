# Color Wars Cast: rules for AI coding agents

This repo is a CIS 591 class example. It replays the class's 45 Color Wars games (Bot 1 to Bot 10), and an AI commentator calls the big moments.
Each module's spec, instructions and tests are in `specs/module-N/`.
Module 6 also measures what the commentator costs: each line goes to Langfuse with its tokens, cost and time, and the student writes the unit economics in `ECONOMICS.md`.
How the app fits together is in `docs/architecture.md`. Add a line there when you add a page, a component or an AI call.

## Who you are talking to

The person who directs you is a business student, not a programmer. Most of them never wrote code. They get a grade for how well they direct you and explain the result.

- **Explain in plain English.** Say what a change does and why it matters before you say how. Define a technical word the first time you use it: "a Server Action is a function that runs on the server when the page calls it".
- **Say what you will do, in one or two sentences**, before you do it. The student must approve or redirect you, and they cannot approve what they do not follow.
- **Do not assume they know the stack.** Server Actions, zod schemas and the AI SDK are new to them.
- **When something fails, say what broke and what you will try.** Paste the error too.
- **Never imply they should already know something.** Answer a basic question directly.
- They own the work. If they ask for something that costs points or breaks a check, say so and suggest the alternative.

## How to work

- **Plan before coding.** Show the plan and wait for approval before you change files.
- **Every change comes with tests.** Run `npm test` before you say a task is done, and report the result honestly.
- Keep `npm run lint` and `npm run typecheck` passing. `npm run check` shows which acceptance criteria for the current module pass.

## Code rules

- Use the components in `components/ui` (shadcn). Do not add other UI libraries. To add a shadcn component, run `npx shadcn@4.21.4 add <name>`.
- All AI model calls go through `lib/ai/call.ts` (`callText` / `callObject` / `callStream`, and `createLiveToken` / `logLiveTurn` for the live commentator), so each call is logged. Never call a provider SDK directly. The one exception is `lib/live/session.ts`: the browser talks to the Gemini Live API there, with a short-lived token.
- The Google key stays on the server. Only Server Actions (`"use server"`) and server components read it. Never send it to the browser. The browser gets only a one-use live token from `startLive()`.
- A page that needs the key shows `<SetupRequired />` when the key is missing. It never crashes.
- Use Langfuse for tracing and monitoring. Do not add other monitoring tools. The Langfuse keys are `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` and `LANGFUSE_BASE_URL` in `.env.local`. Use the Langfuse SDK v4+ (`startObservation` and `propagateAttributes` from `@langfuse/tracing`), never the old `langfuse` v3 package: Langfuse Cloud refuses its traces. `instrumentation.ts` starts Langfuse with `startLangfuse()` from `lib/ai/langfuse.ts`. Without the keys, `isLangfuseConfigured()` is false, nothing is sent, and the app must still work.
- Prices live in `lib/ai/pricing.ts`. Do not guess a price in other files.
- Do not change `lib/cast/game.ts`, `lib/cast/events.ts`, `lib/cast/data/`, `lib/live/`, `lib/ai/langfuse.ts`, `instrumentation.ts`, `lib/ai/pricing.ts`, `components/board.tsx`, `components/player.tsx` or `components/live-commentator.tsx` unless the spec tells you to.

## Never

- Never read, print or commit `.env` files (including `.env.local`). Refer to variables by name only.
- Never change files under `specs/*/tests`, or a module's `rubric.md`, `grading.mjs` or `checks/`. If a test looks wrong, say so instead.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
