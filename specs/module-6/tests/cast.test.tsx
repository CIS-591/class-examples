// Module 6: Color Wars Cast. Fast checks with a fake Gemini Live session, a
// fake token server, a fake audio player and a fake Langfuse, so they need
// no AI key, no Langfuse keys, no network and cost nothing. The live site is
// checked when grading (DEPLOY, AI-KEY).
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GamePicker } from "@/components/game-picker";
import { Player } from "@/components/player";
import { Watch } from "@/components/watch";
import { SQUARES } from "@/lib/cast/board";
import { describeUpdate } from "@/lib/cast/describe";
import { ENERGY_TAGS, type LiveUpdate, momentIndexes, postgameUpdate, pregameUpdate, stateAt, summarizeSince } from "@/lib/cast/events";
import { COMMENTATOR_PERSONA, VOICE } from "@/lib/cast/persona";
import type { Game } from "@/lib/cast/types";
import { liveCostUsd } from "@/lib/ai/pricing";
import { LIVE_RULES, VOICES } from "@/lib/live/config";
import type { LineReport } from "@/lib/live/report";
import type { LiveHandlers } from "@/lib/live/session";

// ---------------------------------------------------------------------------
// Fakes
// ---------------------------------------------------------------------------

// Google's SDK: the token server records the settings it locks into a token.
const tokenRequests: { config?: { liveConnectConstraints?: { model?: string; config?: Record<string, unknown> } } }[] = [];
vi.mock("@google/genai", async (original) => ({
  ...(await original<typeof import("@google/genai")>()),
  GoogleGenAI: class {
    authTokens = {
      create: async (request: (typeof tokenRequests)[number]) => {
        tokenRequests.push(request);
        return { name: "auth_tokens/fake" };
      },
    };
  },
}));

// The token Server Action: faked for the page tests; the real one is loaded
// with importActual in the persona test.
const fakeStartLive = vi.fn();
vi.mock("@/lib/live/token", () => ({
  startLive: () => fakeStartLive(),
}));
const realStartLive = async () =>
  (await vi.importActual<typeof import("@/lib/live/token")>("@/lib/live/token")).startLive;

// The usage Server Action: faked for the page tests; the real one is loaded
// with importActual in the Langfuse test.
vi.mock("@/lib/live/usage", () => ({
  recordUsage: async () => ({ costUsd: 0 }),
}));
const realRecordUsage = async () =>
  (await vi.importActual<typeof import("@/lib/live/usage")>("@/lib/live/usage")).recordUsage;

// Langfuse's SDK (@langfuse/tracing): records every observation, sends
// nothing. Each observation keeps its trace id (from parentSpanContext) and
// the trace attributes (sessionId, traceName, ...) of propagateAttributes().
type Body = Record<string, unknown> & { traceId?: string; trace?: Body };
const lf = { generations: [] as Body[] };
vi.mock("@langfuse/tracing", async () => {
  const { AsyncLocalStorage } = await import("node:async_hooks");
  const { createHash, randomUUID } = await import("node:crypto");
  const traceAttributes = new AsyncLocalStorage<Body>();
  type Opts = { asType?: string; startTime?: Date; parentSpanContext?: { traceId?: string } };
  const observation = (name: string, attributes: Body = {}, opts: Opts = {}) => {
    const body: Body = {
      name,
      type: opts.asType ?? "span",
      ...attributes,
      startTime: opts.startTime ?? new Date(),
      traceId: opts.parentSpanContext?.traceId ?? randomUUID().replaceAll("-", ""),
      trace: { ...traceAttributes.getStore() },
    };
    if (body.type === "generation") lf.generations.push(body);
    const self = {
      id: randomUUID(),
      traceId: body.traceId,
      update: (more: Body) => (Object.assign(body, more), self),
      end: (endTime?: Date) => void (body.endTime ??= endTime ?? new Date()),
      startObservation: (n: string, a?: Body, o?: Opts) =>
        observation(n, a, { ...o, parentSpanContext: { traceId: body.traceId } }),
    };
    return self;
  };
  return {
    startObservation: observation,
    startActiveObservation: (name: string, fn: (o: unknown) => unknown, opts?: Opts) =>
      fn(observation(name, {}, opts)),
    propagateAttributes: <T,>(params: Body, fn: () => T): T =>
      traceAttributes.run({ ...traceAttributes.getStore(), ...params }, fn),
    createTraceId: async (seed?: string) =>
      seed ? createHash("sha256").update(seed).digest("hex").slice(0, 32) : randomUUID().replaceAll("-", ""),
  };
});

// The live session: records every update the page sends to the commentator.
let sent: string[] = [];
let live: LiveHandlers | null = null;
vi.mock("@/lib/live/session", () => ({
  openLiveSession: async (_start: unknown, handlers: LiveHandlers) => {
    live = handlers;
    return { send: (text: string) => sent.push(text), close: () => {} };
  },
}));

// The audio player: nothing to hear in a test.
const audio = { play: vi.fn(), stop: vi.fn(), setMuted: vi.fn() };
vi.mock("@/lib/live/audio", () => ({
  PcmPlayer: class {
    busy = false;
    remaining = 0;
    onDrained = () => {};
    unlock() {}
    play = audio.play;
    stop = audio.stop;
    setMuted = audio.setMuted;
    close() {}
  },
}));

beforeEach(() => {
  sent = [];
  live = null;
  tokenRequests.length = 0;
  lf.generations = [];
  audio.play.mockClear();
  audio.stop.mockClear();
  fakeStartLive.mockReset();
  fakeStartLive.mockResolvedValue({ ok: true, token: "auth_tokens/fake", model: "gemini-3.8-live", config: {}, expiresAt: "" });
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// Test data
// ---------------------------------------------------------------------------

/**
 * A made-up 400-turn game with a story: level until turn 100, then Ada (red)
 * surges ahead; quiet; then from turn 300 Bo (blue) storms back and leads.
 * The official result (999 to 888) appears nowhere before the last turn.
 */
function testGame(): Game {
  let red = 5;
  let blue = 5;
  const turns = Array.from({ length: 400 }, (_, turn) => {
    if (turn > 0) {
      red += turn >= 100 && turn < 120 ? 3 : 1;
      blue += turn >= 300 && turn < 330 ? 3 : 1;
    }
    return { turn, red, blue, board: "R".repeat(red % 600) + ".".repeat(SQUARES - (red % 600)) };
  });
  return {
    id: "g1",
    red: "Ada",
    blue: "Bo",
    result: { winner: "blue", reason: "territory", territory: { red: 888, blue: 999 } },
    turns,
    sample: false,
    stakes: { red: { rank: 1, points: 42, w: 14, d: 0, l: 1 }, blue: { rank: 3, points: 39, w: 13, d: 0, l: 2 } },
  };
}

const TAGS = Object.values(ENERGY_TAGS);
const slider = () => screen.getByRole("slider", { name: /turn/i }) as HTMLInputElement;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const pause = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));

// ---------------------------------------------------------------------------
// Starter (AC-M6.1 to AC-M6.4): finished for you
// ---------------------------------------------------------------------------

describe("Starter: picker, live updates, player", () => {
  it("AC-M6.1 The home page shows the final standings and lists all 45 bundled games with both bots and the result, each linking to its replay; no game server is needed", async () => {
    const fetch = vi.fn(async () => { throw new Error("no network in this test"); });
    vi.stubGlobal("fetch", fetch);
    render(await GamePicker());
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(45);
    expect(links[0]).toHaveAttribute("href", "/watch/r01-s01");
    for (const link of links) {
      expect(link.getAttribute("href")).toMatch(/^\/watch\/[\w-]+$/);
      expect(link).toHaveTextContent(/Bot \d+.*vs.*Bot \d+/);
      expect(link).toHaveTextContent(/wins \d+–\d+|Draw/);
    }
    expect(fetch).not.toHaveBeenCalled();
    const table = screen.getByTestId("standings");
    expect(table.querySelectorAll("tbody tr")).toHaveLength(10);
    expect(table).toHaveTextContent(/Bot \d+/);
  });

  it("AC-M6.2 summarizeSince() sums up what happened since the last update (lead changes, swings, a comeback, gains, flips, bombs) with an energy, from the turns so far only; stateAt() adds running stats and the tournament records", () => {
    const game = testGame();
    expect(summarizeSince(game, 0, 0)).toMatchObject({ kind: "start", turn: 0, energy: "EXCITED" });
    expect(summarizeSince(game, 0, 99)).toMatchObject({ kind: "start", fromTurn: 0, turn: 99, leadChanges: [], swing: null });
    expect(summarizeSince(game, 50, 99, 4)).toMatchObject({ kind: "play", line: 4, energy: "CALM", gained: { red: 49, blue: 49 } });
    const surge = summarizeSince(game, 99, 125, 2);
    expect(surge).toMatchObject({ energy: "HUGE", swing: { side: "red" }, gapThen: 0, showScore: true });
    expect(surge.leadChanges.map((c) => c.side)).toEqual(["red"]);
    expect(summarizeSince(game, 130, 290, 5)).toMatchObject({ energy: "CALM", leadChanges: [], showScore: false });
    expect(summarizeSince(game, 130, 290, 6).showScore, "the score every 3 lines").toBe(true);
    expect(summarizeSince(game, 290, 340)).toMatchObject({ energy: "HUGE", comeback: { side: "blue" } });
    expect(summarizeSince(game, 390, 399)).toMatchObject({ kind: "final" });
    expect(pregameUpdate(game)).toMatchObject({ kind: "pregame", turn: 0 });
    expect(postgameUpdate(game, 9)).toMatchObject({ kind: "postgame", line: 9, showScore: true });

    const state = stateAt(game, 340);
    expect(state).toMatchObject({ leader: "blue", leadChanges: 2, stakes: { red: { rank: 1 } }, lastTurn: 399 });
    expect(state.biggestSwing).toMatchObject({ side: "red" });
    expect(state.longestLead).toMatchObject({ side: "red" });
    expect(state.momentum.blue).toBeGreaterThan(state.momentum.red);
    expect(state.painted).toBeGreaterThan(0);

    // Board events: flipped squares and bombs, from the boards so far.
    const boards = testGame();
    const open = (board: string) => board.split("");
    const b0 = open(boards.turns[10].board);
    b0[0] = "R"; b0[1] = "*"; b0[2] = "*";
    boards.turns[10].board = b0.join("");
    const b1 = open(boards.turns[20].board);
    b1[0] = "B"; b1[1] = "."; b1[2] = "*";
    boards.turns[20].board = b1.join("");
    expect(summarizeSince(boards, 10, 20)).toMatchObject({ flipped: 1, bombs: 1 });

    // No spoilers: a different future does not change anything so far.
    const twist = testGame();
    for (const t of twist.turns.slice(201)) Object.assign(t, { red: 5, blue: 900 });
    expect(summarizeSince(twist, 99, 200, 3)).toEqual(summarizeSince(game, 99, 200, 3));
    expect(stateAt(twist, 200)).toEqual(stateAt(game, 200));
    expect(stateAt(game, 200).result, "the result only on the last turn").toBeUndefined();
    expect(stateAt(game, 399).result).toMatchObject({ winner: "blue" });

    // The player's slow-motion points: at the surge and the comeback, not in quiet stretches.
    const moments = [...momentIndexes(game)];
    expect(moments.some((i) => i >= 100 && i < 125)).toBe(true);
    expect(moments.some((i) => i >= 300 && i < 335)).toBe(true);
    expect(moments.some((i) => i > 140 && i < 290)).toBe(false);
  });

  it("AC-M6.3 The player shows the board, both names and scores, play/pause, 1x 2x 4x and a turn slider; it plays 10 turns a second at 1x, goes into slow motion (4 a second) after a moment, and waits at turn 0 for the pre-game show", () => {
    vi.useFakeTimers();
    const { unmount } = render(<Player game={testGame()} />);
    expect(screen.getByTestId("board")).toBeInTheDocument();
    expect(screen.getByText("Ada")).toBeInTheDocument();
    expect(screen.getByText("Bo")).toBeInTheDocument();
    for (const speed of ["1x", "2x", "4x"]) expect(screen.getByRole("button", { name: speed })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /play/i }));
    act(() => vi.advanceTimersByTime(2000));
    expect(Number(slider().value)).toBeGreaterThanOrEqual(18);
    expect(Number(slider().value)).toBeLessThanOrEqual(22);
    fireEvent.click(screen.getByRole("button", { name: /pause/i }));
    fireEvent.change(slider(), { target: { value: "60" } });
    expect(screen.getByTestId("score-red")).toHaveTextContent("65");
    unmount();

    const { rerender, unmount: done } = render(<Player game={testGame()} moments={new Set([10])} ready={false} />);
    fireEvent.click(screen.getByRole("button", { name: /play/i }));
    act(() => vi.advanceTimersByTime(2000));
    expect(slider().value, "waits for the pre-game show").toBe("0");
    expect(screen.getByText(/pre-game show/i)).toBeInTheDocument();
    rerender(<Player game={testGame()} moments={new Set([10])} ready />);
    act(() => vi.advanceTimersByTime(1000));
    expect(slider().value, "it stops at the moment").toBe("10");
    expect(screen.getByText(/slow motion/i)).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(2500));
    expect(Number(slider().value), "slow motion").toBeLessThanOrEqual(21);
    act(() => vi.advanceTimersByTime(3000));
    expect(Number(slider().value), "then normal pace again").toBeGreaterThan(35);
    done();
  });

  it("AC-M6.4 Without an AI key, the watch page shows the setup card instead of the commentator, asks for no token, and the board still plays", async () => {
    render(<Watch game={testGame()} aiConfigured={false} />);
    expect(screen.getByText(/set up google ai/i)).toBeInTheDocument();
    expect(screen.getByTestId("board")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /play/i }));
    await waitFor(() => expect(Number(slider().value)).toBeGreaterThan(0));
    expect(fakeStartLive).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Step 2 (AC-M6.5, AC-M6.6): what the commentator is told
// ---------------------------------------------------------------------------

describe("Step 2: describeUpdate", () => {
  it("AC-M6.5 describeUpdate() writes short, varied updates: the energy tag first, both names, the score when showScore, the swing, the records before the game, and nothing about the future", () => {
    const game = testGame();
    const cases: [LiveUpdate, number][] = [
      [pregameUpdate(game), 0],
      [summarizeSince(game, 0, 0, 2), 0],
      [summarizeSince(game, 0, 99, 3), 99],
      [summarizeSince(game, 99, 125, 4), 125],
      [summarizeSince(game, 130, 290, 5), 290],
      [summarizeSince(game, 290, 340, 6), 340],
      [summarizeSince(game, 350, 350, 7), 350],
      [summarizeSince(game, 390, 399, 8), 399],
      [postgameUpdate(game, 9), 399],
    ];
    for (const [update, i] of cases) {
      const state = stateAt(game, i);
      const text = describeUpdate(update, state);
      const label = `${update.kind} line ${update.line}`;
      expect(text.startsWith(ENERGY_TAGS[update.energy] + " "), `${label}: starts with ${ENERGY_TAGS[update.energy]}`).toBe(true);
      expect(words(text), `${label}: at most 60 words`).toBeLessThanOrEqual(60);
      expect(text.replace(/^\[[^\]]*\]/, ""), `${label}: plain text, no other tags or JSON`).not.toMatch(/[{}[\]]/);
      expect(text, `${label}: names red`).toContain("Ada");
      expect(text, `${label}: names blue`).toContain("Bo");
      if (update.showScore) {
        expect(text, `${label}: the red score now`).toContain(String(state.score.red));
        expect(text, `${label}: the blue score now`).toContain(String(state.score.blue));
      }
      if (update.swing) expect(text, `${label}: the swing`).toContain(String(update.swing.amount));
      if (update.kind !== "final" && update.kind !== "postgame") {
        expect(text, `${label}: no official result`).not.toMatch(/\b999\b|\b888\b/);
        expect(text, `${label}: no result`).not.toMatch(/\bwins?\b|\bwon\b|\bfinal\b|\bbeats?\b/i);
      }
    }
    const pregame = describeUpdate(pregameUpdate(game), stateAt(game, 0));
    expect(pregame, "the records before the game").toContain("14-0-1");
    expect(pregame).toContain("13-0-2");
    const final = describeUpdate(summarizeSince(game, 390, 399, 8), stateAt(game, 399));
    expect(final, "the final names the winner").toMatch(/Bo/);
    expect(final, "the final says the game is over").toMatch(/\bwins?\b|\bwon\b|\bfinal\b|\bover\b|\bbeats?\b/i);

    // Varied: the same kind of stretch on two lines in a row starts differently.
    const opening = (text: string) => text.replace(/^\[[^\]]*\]\s*/, "").split(/\s+/).slice(0, 3).join(" ");
    for (const [from, to] of [[130, 200], [200, 260], [99, 125]]) {
      const a = describeUpdate(summarizeSince(game, from, to, 10), stateAt(game, to));
      const b = describeUpdate(summarizeSince(game, from, to, 11), stateAt(game, to));
      expect(opening(a), `turns ${from}-${to}: line 10 and 11 start differently`).not.toBe(opening(b));
    }
  });

  it("AC-M6.6 On the watch page, Play opens the live commentator with the pre-game show; the board waits for it, then plays without stopping; each next update goes only when a line is done; captions show what it says", async () => {
    render(<Watch game={testGame()} aiConfigured />);
    fireEvent.click(screen.getByRole("button", { name: /play/i }));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(fakeStartLive).toHaveBeenCalledTimes(1);
    expect(sent[0], "the pre-game show comes first").toBe(describeUpdate(pregameUpdate(testGame()), stateAt(testGame(), 0)));
    await pause(300);
    expect(slider().value, "the board waits for the pre-game show").toBe("0");
    act(() => {
      live!.onAudio("AAAA");
      live!.onText("Welcome to the arena, ");
      live!.onText("Ada against Bo!");
    });
    expect(audio.play).toHaveBeenCalledWith("AAAA");
    expect(screen.getByTestId("caption")).toHaveTextContent("Welcome to the arena, Ada against Bo!");

    // The intro is done: the board starts, and the first game update follows.
    act(() => live!.onGenerationComplete!());
    await waitFor(() => expect(Number(slider().value)).toBeGreaterThan(0));
    await waitFor(() => expect(sent).toHaveLength(2), { timeout: 4000 });
    expect(TAGS.some((tag) => sent[1].startsWith(tag)), "starts with an energy tag").toBe(true);
    expect(sent[1]).toContain("Ada");

    // Nothing else is sent while it talks, and the board keeps going.
    const before = Number(slider().value);
    await pause(400);
    expect(sent).toHaveLength(2);
    expect(Number(slider().value), "the board never waits").toBeGreaterThan(before);

    // The line is done: ONE new update about what happened since.
    act(() => live!.onGenerationComplete!());
    await waitFor(() => expect(sent).toHaveLength(3));

    // Pause stops the voice at once, and nothing new is sent while paused.
    fireEvent.click(screen.getByRole("button", { name: /pause/i }));
    expect(audio.stop).toHaveBeenCalled();
    act(() => live!.onGenerationComplete!());
    await pause(100);
    expect(sent).toHaveLength(3);
  }, 10_000);
});

// ---------------------------------------------------------------------------
// Step 3 (AC-M6.7): the persona and the voice
// ---------------------------------------------------------------------------

describe("Step 3: persona and voice", () => {
  it("AC-M6.7 COMMENTATOR_PERSONA is written (no TODO, at least 3 sentences), VOICE is a Gemini voice, and both are locked into the live token", async () => {
    expect(COMMENTATOR_PERSONA).not.toMatch(/TODO/i);
    const sentences = COMMENTATOR_PERSONA.split(/[.!?]+(?:\s|$)/).filter((s) => words(s) >= 3);
    expect(sentences.length, "at least 3 sentences").toBeGreaterThanOrEqual(3);
    expect(VOICES as readonly string[], "VOICE is one of VOICES").toContain(VOICE);
    expect(LIVE_RULES, "the commentator never says the tag").toMatch(/never say the tag/i);
    expect(LIVE_RULES, "and sounds human").toMatch(/vary how you start/i);

    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "AIza-test-key");
    const startLive = await realStartLive();
    const start = await startLive();
    expect(start).toMatchObject({ ok: true, token: "auth_tokens/fake" });
    const locked = tokenRequests[0]?.config?.liveConnectConstraints?.config;
    expect(String(locked?.systemInstruction)).toContain(COMMENTATOR_PERSONA.slice(0, 40));
    expect(JSON.stringify(locked?.speechConfig)).toContain(`"voiceName":"${VOICE}"`);
  });
});

// ---------------------------------------------------------------------------
// Step 4 (AC-M6.8): each line in Langfuse
// ---------------------------------------------------------------------------

/** A line as the browser reports it after the Live API sends its usage. */
function lineReport(broadcastId: string, line: number): LineReport {
  return {
    broadcastId,
    gameId: "g1",
    line,
    kind: line === 1 ? "pregame" : "play",
    energy: line === 1 ? "EXCITED" : "HUGE",
    update: `[HUGE MOMENT, go wild] Ada and Bo, line ${line}.`,
    transcript: "What a swing!",
    usage: {
      promptTokenCount: 500 + line,
      responseTokenCount: 150,
      thoughtsTokenCount: 40,
      promptTokensDetails: [
        { modality: "TEXT", tokenCount: 300 + line },
        { modality: "AUDIO", tokenCount: 200 },
      ],
      responseTokensDetails: [{ modality: "AUDIO", tokenCount: 150 }],
    },
    sentAt: "2026-12-01T10:00:00.000Z",
    firstAudioAt: "2026-12-01T10:00:00.850Z",
    endedAt: "2026-12-01T10:00:06.000Z",
    latencyMs: 850,
    audioSeconds: 6,
  };
}

const time = (value: unknown) => new Date(value as string | Date).getTime();

describe("Step 4: Langfuse", () => {
  it("AC-M6.8 Each commentator line goes to Langfuse as a \"commentary-line\" generation, one trace per broadcast with a session id, with the model, tokens, cost, latency and metadata (gameId, line, energy, persona, voice); without keys nothing is sent", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const recordUsage = await realRecordUsage();

    // No keys: the line is still logged and costed, but nothing goes to Langfuse.
    vi.stubEnv("LANGFUSE_PUBLIC_KEY", "");
    vi.stubEnv("LANGFUSE_SECRET_KEY", "");
    const quiet = await recordUsage(lineReport("b-0", 1));
    expect(quiet.costUsd).toBeCloseTo(liveCostUsd(lineReport("b-0", 1).usage), 9);
    expect(lf.generations, "nothing without keys").toHaveLength(0);

    vi.stubEnv("LANGFUSE_PUBLIC_KEY", "pk-lf-test");
    vi.stubEnv("LANGFUSE_SECRET_KEY", "sk-lf-test");
    vi.stubEnv("LANGFUSE_BASE_URL", "https://us.cloud.langfuse.com");
    for (const [id, line] of [["b-1", 1], ["b-1", 2], ["b-2", 1]] as const)
      await recordUsage(lineReport(id, line));

    const gens = lf.generations;
    expect(gens, "one generation per line").toHaveLength(3);
    for (const g of gens) {
      expect(g.name).toBe("commentary-line");
      expect(String(g.model)).toContain("gemini-3.8-live");
    }
    expect(gens[0].traceId, "lines of one broadcast share a trace").toBeTruthy();
    expect(gens[1].traceId).toBe(gens[0].traceId);
    expect(gens[2].traceId, "a new broadcast is a new trace").not.toBe(gens[0].traceId);
    expect(gens[0].trace?.sessionId, "the trace has a session id").toBeTruthy();
    expect(gens[2].trace?.sessionId).toBeTruthy();

    const second = lineReport("b-1", 2);
    const g = gens[1] as Body & {
      usageDetails?: Record<string, number>;
      costDetails?: Record<string, number>;
      metadata?: Record<string, unknown>;
    };
    expect(g.usageDetails?.input, "input tokens").toBe(second.usage.promptTokenCount);
    expect(g.usageDetails?.output, "output tokens (with thinking)").toBe(190);
    expect(g.costDetails?.total, "the line's cost in dollars").toBeCloseTo(liveCostUsd(second.usage), 9);
    const latency =
      g.completionStartTime && g.startTime
        ? time(g.completionStartTime) - time(g.startTime)
        : g.metadata?.latencyMs;
    expect(latency, "latency: update sent to first audio").toBe(850);
    expect(g.metadata).toMatchObject({
      gameId: "g1",
      line: 2,
      energy: "HUGE",
      persona: expect.any(String),
      voice: expect.any(String),
    });
    expect(VOICES as readonly string[]).toContain(g.metadata?.voice);
  });
});
