import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LiveCommentator } from "@/components/live-commentator";
import type { LiveHandlers } from "@/lib/live/session";
import { fakeGame } from "./helpers/game";

// The student's describeUpdate, faked: "<kind> <energy> <fromTurn>-><turn>".
vi.mock("@/lib/cast/describe", () => ({
  describeUpdate: (u: {
    kind: string;
    energy: string;
    fromTurn: number;
    turn: number;
  }) => `${u.kind} ${u.energy} ${u.fromTurn}->${u.turn}`,
}));

// No pause between the pre-game show and the first game update in tests.
vi.mock("@/lib/live/config", async (original) => ({
  ...(await original<typeof import("@/lib/live/config")>()),
  START_DELAY_MS: 0,
}));

const startLive = vi.fn();
vi.mock("@/lib/live/token", () => ({
  startLive: () => startLive(),
}));

const recordUsage = vi.fn();
vi.mock("@/lib/live/usage", () => ({
  recordUsage: (report: unknown) => recordUsage(report),
}));

let sent: string[] = [];
let live: LiveHandlers;
vi.mock("@/lib/live/session", () => ({
  openLiveSession: async (_start: unknown, handlers: LiveHandlers) => {
    live = handlers;
    return { send: (text: string) => sent.push(text), close: () => {} };
  },
}));

const player = {
  busy: false,
  remaining: 0,
  play: vi.fn(),
  stop: vi.fn(),
  setMuted: vi.fn(),
};
vi.mock("@/lib/live/audio", () => ({
  PcmPlayer: class {
    constructor() {
      return Object.assign(player, { unlock() {}, close() {} });
    }
  },
}));

// Red pulls ahead at turn 10 and stops growing at turn 20.
const game = fakeGame(
  Array.from({ length: 400 }, (_, i) => [5 + Math.min(i, 20), 5]),
);

const onReady = vi.fn();

function setup() {
  const props = {
    game,
    turn: 0,
    playing: false,
    ended: false,
    seekKey: 0,
    onReady,
  };
  const view = render(<LiveCommentator {...props} />);
  const show = (p: Partial<typeof props>) =>
    view.rerender(<LiveCommentator {...props} {...p} />);
  return { show };
}

/** The current answer has fully arrived; let the next update go. */
const answered = () => act(() => live.onGenerationComplete!());
const tick = () => act(() => new Promise((r) => setTimeout(r, 5)));

beforeEach(() => {
  sent = [];
  player.remaining = 0;
  player.play.mockClear();
  player.stop.mockClear();
  player.setMuted.mockClear();
  onReady.mockClear();
  recordUsage.mockReset();
  recordUsage.mockResolvedValue({ costUsd: 0 });
  startLive.mockReset();
  startLive.mockResolvedValue({
    ok: true,
    token: "auth_tokens/fake",
    model: "gemini-3.8-live",
    config: {},
    expiresAt: "",
  });
});
afterEach(() => vi.useRealTimers());

describe("LiveCommentator", () => {
  it("opens the session on the first Play, does the pre-game show, then starts the board", async () => {
    const { show } = setup();
    expect(startLive).not.toHaveBeenCalled();
    show({ playing: true });
    await waitFor(() => expect(sent).toEqual(["pregame EXCITED 0->0"]));
    expect(onReady, "the board waits for the intro").not.toHaveBeenCalled();
    await answered();
    await tick();
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(sent.at(-1)).toBe("start EXCITED 0->0");
  });

  it("then sends ONE update each time a line is done, about what happened since", async () => {
    const { show } = setup();
    show({ playing: true });
    await waitFor(() => expect(sent).toHaveLength(1));
    await answered();
    show({ playing: true, turn: 12 });
    await tick();
    expect(sent).toHaveLength(2);

    show({ playing: true, turn: 200 }); // red pulled away fast after turn 12
    await tick();
    expect(sent, "never sends while it talks").toHaveLength(2);
    await answered();
    await tick();
    expect(sent.at(-1)).toBe("play EXCITED 12->200");
    show({ playing: true, turn: 300 }); // nothing new: a calm status
    await answered();
    await tick();
    expect(sent.at(-1)).toBe("play CALM 200->300");
  });

  it("sends the next update just before the current line ends, so the lines join", async () => {
    const { show } = setup();
    show({ playing: true });
    await waitFor(() => expect(sent).toHaveLength(1));
    await answered();
    await tick();
    expect(sent).toHaveLength(2);
    vi.useFakeTimers();
    player.remaining = 3; // 3 seconds of the line still to play
    act(() => live.onGenerationComplete!());
    act(() => vi.advanceTimersByTime(1500));
    expect(sent).toHaveLength(2);
    act(() => vi.advanceTimersByTime(700)); // 0.9 s before the end
    expect(sent).toHaveLength(3);
  });

  it("ignores Google's late 'turn complete' for an answer that is already done", async () => {
    const { show } = setup();
    show({ playing: true });
    await waitFor(() => expect(sent).toHaveLength(1));
    await answered();
    await tick();
    expect(sent).toHaveLength(2);
    act(() => live.onTurnComplete()); // late, for the pre-game line
    await tick();
    expect(sent).toHaveLength(2);
    act(() => live.onTurnComplete()); // for the second line: goes on
    await tick();
    expect(sent).toHaveLength(3);
  });

  it("pause and Mute stop the voice and send nothing; a jump starts the next update from the new turn", async () => {
    const { show } = setup();
    show({ playing: true });
    await waitFor(() => expect(sent).toHaveLength(1));
    show({ playing: false });
    expect(player.stop).toHaveBeenCalled();
    act(() => live.onAudio("AAAA")); // the rest of the answer is dropped
    expect(player.play).not.toHaveBeenCalled();
    await answered();
    await tick();
    expect(sent, "nothing while paused").toHaveLength(1);

    show({ playing: false, turn: 300, seekKey: 1 });
    show({ playing: true, turn: 300, seekKey: 1 });
    await tick();
    expect(sent.at(-1)).toBe("play CALM 300->300");

    act(() => screen.getByRole("button", { name: "Mute" }).click());
    expect(player.setMuted).toHaveBeenLastCalledWith(true);
    await answered();
    show({ playing: true, turn: 350, seekKey: 1 });
    await tick();
    expect(sent, "nothing while muted").toHaveLength(2);
  });

  it("calls the final after the board stops by itself, then the wrap-up, then signs off", async () => {
    const { show } = setup();
    show({ playing: true });
    await waitFor(() => expect(sent).toHaveLength(1));
    await answered();
    await tick();
    show({ playing: false, ended: true, turn: 399 });
    await answered();
    await tick();
    expect(sent.at(-1)).toBe("final EXCITED 0->399");
    await answered();
    await tick();
    expect(sent.at(-1)).toBe("postgame EXCITED 399->399");
    await answered();
    await waitFor(() =>
      expect(screen.getByTestId("live-status")).toHaveTextContent(
        "That's the game",
      ),
    );
    expect(sent).toHaveLength(4);
  });

  it("starts the board and shows the updates as captions when the live commentator can't start", async () => {
    startLive.mockResolvedValue({ ok: false, error: "No Google AI key." });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { show } = setup();
    show({ playing: true });
    await screen.findByText("No Google AI key.");
    expect(onReady).toHaveBeenCalled();
    show({ playing: true, turn: 12 });
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.getByTestId("caption")).toHaveTextContent("EXCITED 0->12");
  });

  it("reports each line's usage to recordUsage, matched to the line it is for, and shows it on the cost meter", async () => {
    const { show } = setup();
    show({ playing: true });
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(screen.getByTestId("cost-total")).toHaveTextContent("$0.0000");
    // 0.1 seconds of 24 kHz 16-bit audio is 4,800 bytes: 6,400 base64 characters.
    act(() => {
      live.onAudio("A".repeat(6400));
      live.onText("Welcome!");
    });
    await answered();
    await tick();
    expect(sent).toHaveLength(2); // the next line went before line 1's usage
    const usage = {
      promptTokenCount: 600,
      responseTokenCount: 200,
      promptTokensDetails: [
        { modality: "TEXT", tokenCount: 400 },
        { modality: "AUDIO", tokenCount: 200 },
      ],
      responseTokensDetails: [{ modality: "AUDIO", tokenCount: 200 }],
    };
    act(() => live.onUsage!(usage));
    expect(recordUsage).toHaveBeenCalledTimes(1);
    const report = recordUsage.mock.calls[0][0];
    expect(report).toMatchObject({
      gameId: game.id,
      line: 1,
      kind: "pregame",
      energy: "EXCITED",
      update: "pregame EXCITED 0->0",
      transcript: "Welcome!",
      usage,
    });
    expect(report.broadcastId).toMatch(/^[\w-]{8,}$/);
    expect(report.audioSeconds).toBeCloseTo(0.1, 6);
    expect(report.latencyMs).toBeGreaterThanOrEqual(0);
    expect(report.firstAudioAt).toBeTruthy();
    // 400 x $0.75/M + 200 x $3/M + 200 x $12/M = $0.0033
    expect(screen.getByTestId("cost-total")).toHaveTextContent("$0.0033");
    expect(screen.getByTestId("cost-line")).toHaveTextContent("$0.0033");

    act(() => live.onUsage!(usage));
    expect(recordUsage.mock.calls[1][0]).toMatchObject({
      line: 2,
      kind: "start",
      latencyMs: null,
      broadcastId: report.broadcastId,
    });
    expect(screen.getByTestId("cost-total")).toHaveTextContent("$0.0066");
  });
});
