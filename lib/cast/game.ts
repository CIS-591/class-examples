// Loads the class's 45 Color Wars games, bundled in lib/cast/data, on the
// server: the official results and the official final standings. No
// tournament server is needed. The players are named "Bot 1" to "Bot 10":
// the repo is public, so it keeps no real names.
//
// Each game is stored small: the board at turn 0, then only the squares that
// change on each turn. decodeGame() rebuilds every turn's full board.
import index from "@/lib/cast/data/games.json";
import firstGame from "@/lib/cast/data/games/r01-s01.json";
import { SQUARES } from "@/lib/cast/board";
import type {
  Game,
  GameSummary,
  Result,
  Standing,
  Turn,
} from "@/lib/cast/types";

/** One bundled game, as stored in lib/cast/data/games/<id>.json. */
export type PackedGame = {
  id: string;
  /** The board at turn 0: 1224 characters (see lib/cast/board.ts). */
  start: string;
  /**
   * diffs[t] holds the squares that change from turn t to turn t + 1, as
   * 3-character groups: the square's index in base 36 (2 characters), then
   * its new character.
   */
  diffs: string[];
  /** Each side's square count on each turn. */
  red: number[];
  blue: number[];
};

type IndexGame = GameSummary & { turns: number };
/** A row of the official final standings, by bot. */
type IndexStanding = Standing & { bot: string };
const DATA = index as { games: IndexGame[]; standings?: IndexStanding[] };
const GAMES = DATA.games;

/** The game the app plays when an id is not one of the 45. */
export const DEFAULT_GAME_ID = GAMES[0].id;

/** Rebuilds every turn of a packed game. Throws if the data is broken. */
export function decodeGame(packed: PackedGame): Turn[] {
  if (packed.start.length !== SQUARES) throw new Error("bad start board");
  const board = packed.start.split("");
  const turns: Turn[] = [
    { turn: 0, board: packed.start, red: packed.red[0], blue: packed.blue[0] },
  ];
  packed.diffs.forEach((diff, t) => {
    for (let k = 0; k < diff.length; k += 3) {
      const square = parseInt(diff.slice(k, k + 2), 36);
      if (!(square >= 0 && square < SQUARES)) throw new Error("bad square");
      board[square] = diff[k + 2];
    }
    turns.push({
      turn: t + 1,
      board: board.join(""),
      red: packed.red[t + 1],
      blue: packed.blue[t + 1],
    });
  });
  return turns;
}

/** All 45 games, in match order: both bots, the result and the length. */
export function listGames(): GameSummary[] {
  return GAMES.map((g) => ({ ...g }));
}

/** The official final standings, best first, by bot. Empty if not bundled. */
export function listStandings(): (Standing & { bot: string })[] {
  return [...(DATA.standings ?? [])].sort((a, b) => a.rank - b.rank);
}

/** Points for a win, a draw and a loss. */
const POINTS = { w: 3, d: 1, l: 0 };

/**
 * Each bot's record in the OTHER 44 games, ranked by points, then wins. The
 * game itself is left out, so the pre-game show cannot spoil its result.
 */
export function standingsWithout(gameId: string): Map<string, Standing> {
  const rows = new Map<string, Omit<Standing, "rank">>();
  const row = (bot: string) => {
    if (!rows.has(bot)) rows.set(bot, { points: 0, w: 0, d: 0, l: 0 });
    return rows.get(bot)!;
  };
  for (const g of GAMES) {
    const red = row(g.red);
    const blue = row(g.blue);
    if (g.id === gameId) continue;
    const add = (r: Omit<Standing, "rank">, k: "w" | "d" | "l") => {
      r[k]++;
      r.points += POINTS[k];
    };
    if (g.winner === "red") {
      add(red, "w");
      add(blue, "l");
    } else if (g.winner === "blue") {
      add(blue, "w");
      add(red, "l");
    } else if (g.winner === "draw") {
      add(red, "d");
      add(blue, "d");
    }
  }
  const ranked = [...rows.entries()].sort(
    ([, a], [, b]) => b.points - a.points || b.w - a.w,
  );
  return new Map(
    ranked.map(([bot, r], i) => [bot, { rank: i + 1, ...r }] as const),
  );
}

/**
 * The stakes for the pre-game show: the official final standings when they
 * are bundled, or else each bot's record in the other 44 games.
 */
export function stakesFor(gameId: string): Map<string, Standing> {
  if (!DATA.standings?.length) return standingsWithout(gameId);
  return new Map(
    DATA.standings.map(({ bot, rank, points, w, d, l }) => [
      bot,
      { rank, points, w, d, l },
    ]),
  );
}

/** A Game from its summary and its packed turns. */
function toGame(summary: IndexGame, packed: PackedGame, sample: boolean): Game {
  const table = stakesFor(summary.id);
  const result: Result = {
    winner: summary.winner,
    reason: summary.reason,
    territory: summary.territory,
  };
  return {
    id: summary.id,
    red: summary.red,
    blue: summary.blue,
    result,
    turns: decodeGame(packed),
    sample,
    stakes: {
      red: table.get(summary.red) ?? null,
      blue: table.get(summary.blue) ?? null,
    },
  };
}

/** The first game, at once. For tests and scripts. */
export function sampleGameData(): Game {
  return toGame(GAMES[0], firstGame as PackedGame, false);
}

/** One game with every turn. An unknown id gets the first game. */
export async function loadGame(id: string): Promise<Game> {
  const summary = GAMES.find((g) => g.id === id);
  if (!summary) return { ...sampleGameData(), sample: true };
  const packed = (await import(`@/lib/cast/data/games/${summary.id}.json`))
    .default as PackedGame;
  return toGame(summary, packed, false);
}
