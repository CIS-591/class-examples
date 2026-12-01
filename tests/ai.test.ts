// @vitest-environment node
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  AiNotConfiguredError,
  callObject,
  callText,
  createLiveToken,
  isAiConfigured,
  logLiveTurn,
} from "@/lib/ai/call";
import { MODELS } from "@/lib/ai/models";
import { costUsd, liveCostUsd, PRICING } from "@/lib/ai/pricing";

// Google's token server: records each request and answers with a token.
const tokenRequests: unknown[] = [];
let tokenError: Error | null = null;
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    authTokens = {
      create: async (request: unknown) => {
        if (tokenError) throw tokenError;
        tokenRequests.push(request);
        return { name: "auth_tokens/abc" };
      },
    };
  },
}));

// Google hands back whatever mock model the test sets.
let model: MockLanguageModelV4;
vi.mock("@ai-sdk/google", () => ({
  createGoogleGenerativeAI: () => () => model,
}));

function replyWith(text: string, input = 1000, output = 200) {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text }],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: {
          total: input,
          noCache: input,
          cacheRead: undefined,
          cacheWrite: undefined,
        },
        outputTokens: { total: output, text: output, reasoning: undefined },
      },
      warnings: [],
    }),
  });
}

/** Captures the rows printed as "[ai_calls] {...}". */
function captureLog() {
  const info = vi.spyOn(console, "info").mockImplementation(() => {});
  return () =>
    info.mock.calls
      .filter(([tag]) => tag === "[ai_calls]")
      .map(([, row]) => JSON.parse(row as string));
}

beforeEach(() => {
  // An AI Studio key, from aistudio.google.com.
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "AIza-test-key");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("pricing", () => {
  it("has a price for every approved model", () => {
    for (const { id } of MODELS) expect(PRICING[id]).toBeDefined();
  });

  it("computes cost from tokens and price per million", () => {
    // Gemini 2.5 Flash: 1,000 x $0.3/M + 200 x $2.5/M = $0.0008
    expect(costUsd("google/gemini-2.5-flash", 1000, 200)).toBeCloseTo(
      0.0008,
      9,
    );
  });
});

describe("lib/ai/call.ts", () => {
  it("returns text and logs one row with tokens, cost and latency", async () => {
    const rows = captureLog();
    model = replyWith("Hello from the booth");
    const result = await callText(
      { module: 2, feature: "commentate", model: "google/gemini-2.5-flash" },
      { prompt: "Say hello" },
    );
    expect(result.text).toBe("Hello from the booth");
    const logged = rows();
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({
      module: 2,
      feature: "commentate",
      model: "google/gemini-2.5-flash",
      input_tokens: 1000,
      output_tokens: 200,
      ok: true,
    });
    expect(logged[0].cost_usd).toBeCloseTo(0.0008, 9);
    expect(logged[0].latency_ms).toBeGreaterThanOrEqual(0);
    expect(new Date(logged[0].created_at).toString()).not.toBe("Invalid Date");
  });

  it("returns a typed object for structured calls", async () => {
    captureLog();
    model = replyWith('{"category":"wake word","flag":false}');
    const result = await callObject(
      { module: 2, feature: "commentate" },
      {
        prompt: "Classify this review",
        schema: z.object({ category: z.string(), flag: z.boolean() }),
      },
    );
    expect(result.output).toEqual({ category: "wake word", flag: false });
  });

  it("uses Gemini 3.5 Flash-Lite when no model is given", async () => {
    const rows = captureLog();
    model = replyWith("ok");
    await callText({ module: 1, feature: "test" }, { prompt: "hi" });
    expect(rows()[0].model).toBe("google/gemini-3.5-flash-lite");
  });

  it("logs failed calls with ok: false and re-throws the error", async () => {
    const rows = captureLog();
    model = new MockLanguageModelV4({
      doGenerate: async () => {
        throw new Error("google down");
      },
    });
    await expect(
      callText({ module: 1, feature: "test" }, { prompt: "hi", maxRetries: 0 }),
    ).rejects.toThrow("google down");
    expect(rows()[0]).toMatchObject({
      ok: false,
      input_tokens: null,
      cost_usd: null,
    });
  });

  it("asks for the Google key when it isn't set", async () => {
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "");
    expect(isAiConfigured()).toBe(false);
    await expect(
      callText({ module: 1, feature: "test" }, { prompt: "hi" }),
    ).rejects.toBeInstanceOf(AiNotConfiguredError);
  });
});

describe("the live commentator's calls", () => {
  it("makes a one-use token locked to the live model and its settings, and logs it", async () => {
    const rows = captureLog();
    const config = { systemInstruction: "You are Dash." };
    const token = await createLiveToken(
      { module: 6, feature: "live-token" },
      config,
    );
    expect(token).toMatchObject({
      token: "auth_tokens/abc",
      model: "gemini-3.8-live",
    });
    expect(tokenRequests.at(-1)).toMatchObject({
      config: {
        uses: 1,
        liveConnectConstraints: { model: "gemini-3.8-live", config },
      },
    });
    expect(rows()[0]).toMatchObject({
      feature: "live-token",
      model: "google/gemini-3.8-live",
      ok: true,
    });
  });

  it("logs a failed token with ok: false, and asks for the key when it isn't set", async () => {
    const rows = captureLog();
    tokenError = new Error("429 Resource exhausted");
    await expect(
      createLiveToken({ module: 6, feature: "live-token" }, {}),
    ).rejects.toThrow("429");
    tokenError = null;
    expect(rows()[0]).toMatchObject({ ok: false });
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "");
    await expect(
      createLiveToken({ module: 6, feature: "live-token" }, {}),
    ).rejects.toBeInstanceOf(AiNotConfiguredError);
  });

  it("logs each live turn with its tokens and cost (audio costs more than text)", async () => {
    const rows = captureLog();
    const usage = {
      promptTokenCount: 600,
      responseTokenCount: 200,
      promptTokensDetails: [
        { modality: "TEXT", tokenCount: 400 },
        { modality: "AUDIO", tokenCount: 200 },
      ],
      responseTokensDetails: [{ modality: "AUDIO", tokenCount: 200 }],
    };
    // 400 x $0.75/M + 200 x $3/M + 200 x $12/M = $0.0033
    expect(liveCostUsd(usage)).toBeCloseTo(0.0033, 9);
    await logLiveTurn({ module: 6, feature: "live" }, usage, 900);
    expect(rows()[0]).toMatchObject({
      module: 6,
      feature: "live",
      input_tokens: 600,
      output_tokens: 200,
      latency_ms: 900,
      ok: true,
    });
    expect(rows()[0].cost_usd).toBeCloseTo(0.0033, 9);
  });
});
