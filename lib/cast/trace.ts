// Module 6, Step 4: send each commentator line to Langfuse, so you can see
// what the commentator costs. The app calls traceLine() on the server after
// every line, with its tokens, cost and timing in `line`, and sends (flushes)
// to Langfuse after it.
//
// Build it with the prompt in specs/module-6/instructions.md (Step 4).
// The rules are in specs/module-6/spec.md, section 3.
import type { TracedLine } from "@/lib/live/report";

export async function traceLine(line: TracedLine): Promise<void> {
  // TODO (Step 4): send `line` to Langfuse with startObservation() from
  // "@langfuse/tracing". Do nothing when isLangfuseConfigured() from
  // lib/ai/langfuse.ts is false (no keys).
  void line;
}
