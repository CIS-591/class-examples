// @vitest-environment node
// The 45 bundled class games: no network, no real names.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  decodeGame,
  listGames,
  listStandings,
  loadGame,
  sampleGameData,
  standingsWithout,
} from "@/lib/cast/game";
import { resultText, summarize } from "@/lib/cast/summary";

const BOT = /^Bot ([1-9]|10)$/;

describe("listGames", () => {
  it("lists all 45 class games, between Bot 1 and Bot 10, each with a result", () => {
    const games = listGames();
    expect(games).toHaveLength(45);
    expect(new Set(games.map((g) => g.id)).size).toBe(45);
    for (const g of games) {
      expect(g.red).toMatch(BOT);
      expect(g.blue).toMatch(BOT);
      expect(g.red).not.toBe(g.blue);
      expect(["red", "blue", "draw"]).toContain(g.winner);
      expect(resultText(g)).toMatch(/wins|Draw/);
    }
    const bots = new Set(games.flatMap((g) => [g.red, g.blue]));
    expect(bots.size).toBe(10);
  });

  it("keeps no real names or player ids in the bundled data", () => {
    const dir = "lib/cast/data";
    const files = [
      `${dir}/games.json`,
      ...readdirSync(`${dir}/games`).map((f) => `${dir}/games/${f}`),
    ];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/claude:|"sid"|alias|display|group/i);
    }
  });
});

describe("loadGame", () => {
  it("rebuilds every turn of every game: each board's squares match its score", async () => {
    for (const { id, turns } of listGames()) {
      const game = await loadGame(id);
      expect(game.turns, id).toHaveLength(turns!);
      game.turns.forEach((t, i) => {
        expect(t.turn).toBe(i);
        expect(t.board).toHaveLength(1224);
        expect(t.board.split("R").length - 1, `${id} turn ${i}`).toBe(t.red);
        expect(t.board.split("B").length - 1, `${id} turn ${i}`).toBe(t.blue);
      });
      expect(game.sample).toBe(false);
    }
  });

  it("gives the first game for an unknown id", async () => {
    const game = await loadGame("../etc");
    expect(game.id).toBe(listGames()[0].id);
    expect(game.sample).toBe(true);
    expect(sampleGameData().turns).toHaveLength(game.turns.length);
  });

  it("gives each bot's record from the official final standings", async () => {
    const standings = listStandings();
    expect(standings.map((r) => r.rank)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(new Set(standings.map((r) => r.bot)).size).toBe(10);
    for (const r of standings) {
      expect(r.bot).toMatch(BOT);
      expect(r.w + r.d + r.l, "each bot plays the 9 others once").toBe(9);
      expect(r.points).toBe(r.w * 3 + r.d);
    }
    const game = await loadGame("r01-s01");
    const stakes = (bot: string) => {
      const { rank, points, w, d, l } = standings.find((r) => r.bot === bot)!;
      return { rank, points, w, d, l };
    };
    expect(game.stakes).toEqual({
      red: stakes(game.red),
      blue: stakes(game.blue),
    });
    expect(summarize(game).turns).toBe(game.turns.length);
  });

  it("can also work out each bot's record from the other 44 games", () => {
    const table = [...standingsWithout("r01-s01").values()];
    expect(table.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const games = table.reduce((n, r) => n + r.w + r.d + r.l, 0);
    expect(games).toBe(44 * 2);
  });
});

describe("decodeGame", () => {
  it("applies each turn's changed squares to the board before", () => {
    const start = ".".repeat(1224);
    const turns = decodeGame({
      id: "x",
      start,
      // turn 1: square 0 -> R, square 1223 (base 36 "xz") -> B; turn 2: none
      diffs: ["00Rxz" + "B", ""],
      red: [0, 1, 1],
      blue: [0, 1, 1],
    });
    expect(turns).toHaveLength(3);
    expect(turns[1].board[0]).toBe("R");
    expect(turns[1].board[1223]).toBe("B");
    expect(turns[2].board).toBe(turns[1].board);
    expect(() =>
      decodeGame({ id: "x", start: "...", diffs: [], red: [0], blue: [0] }),
    ).toThrow();
  });
});
