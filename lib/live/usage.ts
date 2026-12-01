"use server";

// After each commentator line, the browser calls recordUsage() with the
// usage the Live API sent. The server logs it ([ai_calls]) and hands it to
// traceLine() for Langfuse. The Langfuse keys never leave the server.
// Tracing runs after the reply (Next.js after()), so the browser never waits
// for Langfuse.
import { after } from "next/server";
import { logLiveTurn } from "@/lib/ai/call";
import { flushLangfuse } from "@/lib/ai/langfuse";
import { LIVE_MODEL } from "@/lib/ai/models";
import { liveCost, liveTokens } from "@/lib/ai/pricing";
import { COMMENTATOR_PERSONA, VOICE } from "@/lib/cast/persona";
import { traceLine } from "@/lib/cast/trace";
import { voiceName } from "@/lib/live/config";
import {
  type LineReport,
  personaName,
  type TracedLine,
} from "@/lib/live/report";

/** Logs one line, sends it to Langfuse (if set up) and returns its cost. */
export async function recordUsage(
  report: LineReport,
): Promise<{ costUsd: number }> {
  const usage = report.usage ?? {};
  const cost = liveCost(usage);
  await logLiveTurn(
    { module: 6, feature: "live" },
    usage,
    report.latencyMs ?? 0,
  );
  const line: TracedLine = {
    ...report,
    usage,
    model: LIVE_MODEL.googleId,
    voice: voiceName(VOICE),
    persona: personaName(COMMENTATOR_PERSONA),
    tokens: liveTokens(usage),
    cost,
  };
  await afterReply(async () => {
    try {
      await traceLine(line);
      await flushLangfuse();
    } catch (error) {
      // Tracing must never stop the commentator.
      console.warn(
        "[langfuse] could not send the line:",
        error instanceof Error ? error.message : error,
      );
    }
  });
  return { costUsd: cost.total };
}

/**
 * Runs `task` after the reply is sent. Outside a request (tests, scripts),
 * after() is not available, so it runs now instead.
 */
async function afterReply(task: () => Promise<void>): Promise<void> {
  try {
    after(task);
  } catch {
    await task();
  }
}
