// A small made-up game for tests: `scores` gives [red, blue] per turn.
import { SQUARES } from "@/lib/cast/board";
import type { Game } from "@/lib/cast/types";

export function fakeGame(
  scores: [number, number][],
  result: Partial<Game["result"]> = {},
): Game {
  return {
    id: "test-game",
    red: "Ada",
    blue: "Bo",
    result: { winner: null, reason: null, territory: null, ...result },
    turns: scores.map(([red, blue], turn) => ({
      turn,
      red,
      blue,
      board:
        "R".repeat(red) + "B".repeat(blue) + ".".repeat(SQUARES - red - blue),
    })),
    sample: false,
  };
}

/** A game where both sides grow by one a turn, for `n` turns. */
export const evenGame = (n: number) =>
  fakeGame(Array.from({ length: n }, (_, i) => [5 + i, 5 + i]));
