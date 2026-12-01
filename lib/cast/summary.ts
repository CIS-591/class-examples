// Small helpers that are safe to use in the browser: no game data, no keys.
import type { Game, GameSummary } from "@/lib/cast/types";

/** The parts of a game the commentator needs, without the boards. */
export function summarize(game: Game): GameSummary {
  return {
    id: game.id,
    red: game.red,
    blue: game.blue,
    ...game.result,
    turns: game.turns.length,
  };
}

/** "Bot 4 wins 131–95", "Draw 100–100" or "No result yet". */
export function resultText(game: GameSummary): string {
  const t = game.territory;
  const score = t ? ` ${t.red}–${t.blue}` : "";
  if (game.winner === "red") return `${game.red} wins${score}`;
  if (game.winner === "blue") return `${game.blue} wins${score}`;
  if (game.winner === "draw") return `Draw${score}`;
  return "No result yet";
}
