// The shapes the app passes around. One game is one match between a red and a
// blue player; each turn has the whole board plus each side's square count.

export type Side = "red" | "blue";

/** One turn of a game. `board` is 1224 characters: see lib/cast/board.ts. */
export type Turn = { turn: number; board: string; red: number; blue: number };

export type Result = {
  winner: Side | "draw" | null;
  reason: string | null;
  territory: { red: number; blue: number } | null;
};

/** A player's tournament record before this game: rank, points, W-D-L. */
export type Standing = {
  rank: number;
  points: number;
  w: number;
  d: number;
  l: number;
};

export type Game = {
  id: string;
  red: string;
  blue: string;
  result: Result;
  turns: Turn[];
  /** True when the id was not one of the 45 games, so this is the first game. */
  sample: boolean;
  /** Each bot's record in the other games (see standingsWithout), when known. */
  stakes?: { red: Standing | null; blue: Standing | null };
};

/** A game without its turns: what the game picker and the commentator need. */
export type GameSummary = Result & {
  id: string;
  red: string;
  blue: string;
  /** How many turns the game has, when known. */
  turns?: number;
};

/** One line of commentary, said at `turn`. */
export type CommentaryLine = { turn: number; line: string };
