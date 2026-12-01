// @vitest-environment node
// The economics plumbing: live prices, the cost meter's numbers, and
// recordUsage() without Langfuse keys. No network.
import { afterEach, describe, expect, it, vi } from "vitest";
import { meterNumbers, usd } from "@/components/cost-meter";
import { isLangfuseConfigured, langfuse } from "@/lib/ai/langfuse";
import { liveCost, liveTokens } from "@/lib/ai/pricing";
import { audioSeconds, personaName } from "@/lib/live/report";
import { recordUsage } from "@/lib/live/usage";

const usage = {
  promptTokenCount: 553,
  responseTokenCount: 151,
  thoughtsTokenCount: 82,
  promptTokensDetails: [
    { modality: "TEXT", tokenCount: 323 },
    { modality: "AUDIO", tokenCount: 205 },
  ],
  responseTokensDetails: [{ modality: "AUDIO", tokenCount: 151 }],
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("live economics", () => {
  it("splits a line's tokens by text and audio, and prices thinking as output text", () => {
    expect(liveTokens(usage)).toEqual({
      input: 553,
      output: 233,
      total: 786,
      input_text: 323,
      input_audio: 205,
      output_text: 0,
      output_audio: 151,
      thoughts: 82,
    });
    const cost = liveCost(usage);
    // 323 x 0.75 + 205 x 3 = 857.25; 82 x 4.5 + 151 x 12 = 2181 (per million)
    expect(cost.input).toBeCloseTo(0.00085725, 12);
    expect(cost.output).toBeCloseTo(0.002181, 12);
    expect(cost.total).toBeCloseTo(cost.input + cost.output, 12);
    expect(liveCost({}).total).toBe(0);
  });

  it("projects the cost per broadcast and per viewer-hour from the pace so far", () => {
    expect(meterNumbers([])).toMatchObject({ total: 0, perLine: null });
    const n = meterNumbers([
      { line: 1, costUsd: 0.004, sentAt: 0, endedAt: 7000 },
      { line: 2, costUsd: 0.006, sentAt: 7000, endedAt: 12_000 },
    ]);
    expect(n.total).toBeCloseTo(0.01, 9);
    expect(n.perLine).toBeCloseTo(0.005, 9);
    expect(n.perBroadcast).toBeCloseTo(0.1, 9); // $0.01 in 12 s, times 120 s
    expect(n.perHour).toBeCloseTo(3, 9);
    expect(usd(0.0033)).toBe("$0.0033");
    expect(usd(0.1)).toBe("$0.100");
    expect(usd(3)).toBe("$3.00");
    expect(usd(null)).toBe("–");
  });

  it("reads the persona's name and the audio length", () => {
    expect(personaName("You are Dash, a breathless caller.")).toBe("Dash");
    expect(personaName("You are Max Volume, a host.")).toBe("Max Volume");
    expect(personaName("TODO: write it")).toBe("Unnamed");
    expect(audioSeconds("A".repeat(64_000))).toBeCloseTo(1, 9);
  });

  it("recordUsage logs the line and returns its cost; without Langfuse keys it sends nothing", async () => {
    vi.stubEnv("LANGFUSE_PUBLIC_KEY", "");
    vi.stubEnv("LANGFUSE_SECRET_KEY", "");
    expect(isLangfuseConfigured()).toBe(false);
    expect(langfuse()).toBeNull();
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const fetch = vi.spyOn(globalThis, "fetch");
    const { costUsd } = await recordUsage({
      broadcastId: "b-1",
      gameId: "g1",
      line: 1,
      kind: "pregame",
      energy: "EXCITED",
      update: "[EXCITED, lift your voice] Ada vs Bo",
      transcript: "Welcome!",
      usage,
      sentAt: "2026-12-01T10:00:00.000Z",
      firstAudioAt: "2026-12-01T10:00:00.800Z",
      endedAt: "2026-12-01T10:00:07.000Z",
      latencyMs: 800,
      audioSeconds: 6,
    });
    expect(costUsd).toBeCloseTo(liveCost(usage).total, 12);
    expect(fetch).not.toHaveBeenCalled();
    const row = JSON.parse(String(info.mock.calls[0][1]));
    expect(row).toMatchObject({ feature: "live", latency_ms: 800 });
  });

  it("makes a Langfuse client only with both keys", () => {
    vi.stubEnv("LANGFUSE_PUBLIC_KEY", "pk-lf-test");
    vi.stubEnv("LANGFUSE_SECRET_KEY", "");
    expect(langfuse()).toBeNull();
    vi.stubEnv("LANGFUSE_SECRET_KEY", "sk-lf-test");
    expect(isLangfuseConfigured()).toBe(true);
    expect(langfuse()).not.toBeNull();
  });
});
