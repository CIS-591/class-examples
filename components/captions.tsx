"use client";

import type { CommentaryLine } from "@/lib/cast/types";

/** The lines playback has reached so far, in turn order. */
export function reachedLines(lines: CommentaryLine[], turn: number) {
  return lines
    .filter((line) => line.turn <= turn)
    .sort((a, b) => a.turn - b.turn);
}

/**
 * The commentary as text: the latest line, big, and a transcript of every
 * line so far. The live commentator's words appear as it says them. After a
 * jump back, lines from later turns are hidden, so nothing is spoiled.
 */
export function Captions({
  lines,
  turn,
  waiting = "Press play. The commentator talks as the game goes.",
}: {
  lines: CommentaryLine[];
  turn: number;
  /** Shown before the first line. */
  waiting?: string;
}) {
  const reached = reachedLines(lines, turn).filter((l) => l.line.trim());
  const current = reached.at(-1);

  return (
    <section aria-label="Commentary" className="flex flex-col gap-3">
      <div className="rounded-xl border bg-card p-4">
        <p className="mb-1 text-xs font-semibold tracking-widest text-amber uppercase">
          {current ? `Turn ${current.turn}` : "Commentary"}
        </p>
        <p
          data-testid="caption"
          aria-live="polite"
          className="min-h-14 text-lg leading-snug font-semibold text-balance"
        >
          {current ? current.line : waiting}
        </p>
      </div>
      <div className="rounded-xl border bg-card/60 p-4">
        <h2 className="mb-2 text-xs font-semibold tracking-widest text-muted-foreground uppercase">
          Transcript
        </h2>
        {reached.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing said yet.</p>
        ) : (
          <ol
            data-testid="transcript"
            className="flex max-h-64 flex-col gap-2 overflow-y-auto text-sm"
          >
            {reached.map((line, i) => (
              <li key={i} className="flex gap-3">
                <span className="w-16 shrink-0 text-muted-foreground tabular-nums">
                  Turn {line.turn}
                </span>
                <span>{line.line}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
