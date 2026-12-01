// Module 6, Step 2: what the live commentator is told. Each time it finishes
// a line, the app sums up what happened since (lib/cast/events.ts) and sends
// your text to the commentator, who answers it out loud.
//
// TODO (Step 2): follow specs/module-6/spec.md section 1.
import type { LiveState, LiveUpdate } from "@/lib/cast/events";

/**
 * One short update about `update`, in plain English, starting with its
 * energy tag. Uses only `update` and `state` (what has happened so far).
 * Returns "" for now, so the commentator gets nothing.
 */
export function describeUpdate(update: LiveUpdate, state: LiveState): string {
  void update;
  void state;
  return "";
}
