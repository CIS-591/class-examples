// Langfuse: tracing for the live commentator's economics. Each commentator
// line can go to Langfuse with its tokens, cost and time (Module 6, Step 4).
// It is optional: without the keys, nothing is sent and the app works.
//
// The same setup as Module 5 (cis591-class-examples): the Langfuse SDK sends
// traces with OpenTelemetry. instrumentation.ts calls startLangfuse() once
// when the server starts. traceLine() (lib/cast/trace.ts) makes observations
// with startObservation() from "@langfuse/tracing". recordUsage() sends
// them with flushLangfuse() after the reply, so the browser does not wait.
// The keys stay on the server.
import { LangfuseSpanProcessor } from "@langfuse/otel";
import { createTraceId, type StartObservationOptions } from "@langfuse/tracing";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";

/** True when LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY are set. */
export function isLangfuseConfigured(): boolean {
  return Boolean(
    process.env.LANGFUSE_PUBLIC_KEY?.trim() &&
    process.env.LANGFUSE_SECRET_KEY?.trim(),
  );
}

/** Your Langfuse region. The default is the EU cloud. */
export function langfuseBaseUrl(): string {
  return process.env.LANGFUSE_BASE_URL?.trim() || "https://cloud.langfuse.com";
}

// One processor per server process. Next.js can load this file more than
// once (instrumentation and each route), so it is kept on globalThis.
const store = globalThis as typeof globalThis & {
  __langfuseProcessor?: LangfuseSpanProcessor;
};

/** Starts sending traces to Langfuse, once per process. Does nothing without keys. */
export function startLangfuse(): void {
  if (store.__langfuseProcessor || !isLangfuseConfigured()) return;
  const processor = new LangfuseSpanProcessor({
    publicKey: process.env.LANGFUSE_PUBLIC_KEY!.trim(),
    secretKey: process.env.LANGFUSE_SECRET_KEY!.trim(),
    baseUrl: langfuseBaseUrl(),
  });
  new NodeTracerProvider({ spanProcessors: [processor] }).register();
  store.__langfuseProcessor = processor;
}

/** Sends what is waiting. Serverless functions can stop right after a reply. */
export async function flushLangfuse(): Promise<void> {
  await store.__langfuseProcessor?.forceFlush();
}

/**
 * The parent for observations that belong to the trace with this id. Every
 * call with the same id gives the same trace, so one broadcast is one trace
 * even when its lines come in different requests. Example:
 *   startObservation("commentary-line", { ... }, {
 *     asType: "generation",
 *     parentSpanContext: await traceParent(line.broadcastId),
 *   });
 */
export async function traceParent(
  id: string,
): Promise<NonNullable<StartObservationOptions["parentSpanContext"]>> {
  return {
    traceId: await createTraceId(id),
    spanId: (await createTraceId(`${id}/root`)).slice(0, 16),
    traceFlags: 1, // sampled: send it
  };
}
