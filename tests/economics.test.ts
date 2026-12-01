// @vitest-environment node
// The economics plumbing: live prices, the persona's name, and
// recordUsage() without Langfuse keys. No network.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isLangfuseConfigured,
  langfuseBaseUrl,
  traceParent,
} from "@/lib/ai/langfuse";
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

  it("turns Langfuse on only with both keys, EU cloud by default", () => {
    vi.stubEnv("LANGFUSE_PUBLIC_KEY", "pk-lf-test");
    vi.stubEnv("LANGFUSE_SECRET_KEY", "");
    vi.stubEnv("LANGFUSE_BASE_URL", "");
    expect(isLangfuseConfigured()).toBe(false);
    expect(langfuseBaseUrl()).toBe("https://cloud.langfuse.com");
    vi.stubEnv("LANGFUSE_SECRET_KEY", "sk-lf-test");
    vi.stubEnv("LANGFUSE_BASE_URL", "https://us.cloud.langfuse.com");
    expect(isLangfuseConfigured()).toBe(true);
    expect(langfuseBaseUrl()).toBe("https://us.cloud.langfuse.com");
  });

  it("gives every line of one broadcast the same trace", async () => {
    const a = await traceParent("b-1");
    expect(a.traceId).toMatch(/^[0-9a-f]{32}$/);
    expect(a.spanId).toMatch(/^[0-9a-f]{16}$/);
    expect(await traceParent("b-1")).toEqual(a);
    expect((await traceParent("b-2")).traceId).not.toBe(a.traceId);
  });
});
