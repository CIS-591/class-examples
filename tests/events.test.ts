// @vitest-environment node
import { describe, expect, it } from "vitest";
import { momentIndexes, stateAt, summarizeSince } from "@/lib/cast/events";
import { sampleGameData } from "@/lib/cast/game";
import { fakeGame } from "./helpers/game";

describe("live updates", () => {
  it("sums up the real sample game in a few updates, from the start to the final", () => {
    const game = sampleGameData();
    const last = game.turns.length - 1;
    expect(summarizeSince(game, 0, 0).kind).toBe("start");
    const early = summarizeSince(game, 0, 40);
    expect(early.leadChanges.length).toBeGreaterThan(0);
    expect(early.energy).not.toBe("CALM");
    expect(summarizeSince(game, 600, 900)).toMatchObject({
      kind: "play",
      energy: "CALM",
      leadChanges: [],
    });
    expect(summarizeSince(game, 1100, last)).toMatchObject({
      kind: "final",
      turn: 1159,
    });
  });

  it("ignores lead flips in the first turns, when both sides are tiny", () => {
    const game = fakeGame(
      Array.from({ length: 40 }, (_, i) =>
        i < 8 ? [5 + (i % 2) * 4, 5 + ((i + 1) % 2) * 4] : [50, 50],
      ),
    );
    expect(summarizeSince(game, 0, 39).leadChanges).toEqual([]);
  });

  it("calls a comeback, HUGE, when the side that was far behind takes the lead", () => {
    const scores: [number, number][] = [];
    for (let i = 0; i < 60; i++) scores.push([5 + i, 5]); // red pulls away
    for (let i = 0; i < 60; i++) scores.push([65, 5 + i * 2]); // blue storms back
    const update = summarizeSince(fakeGame(scores), 59, 118);
    expect(update.comeback).toMatchObject({ side: "blue" });
    expect(update.energy).toBe("HUGE");
  });

  it("with nothing new, gives a CALM status, and the result only on the last turn", () => {
    const game = fakeGame(
      Array.from({ length: 101 }, (_, i) => [5 + i, 5]),
      { winner: "red" },
    );
    expect(summarizeSince(game, 99, 99)).toMatchObject({
      kind: "play",
      energy: "CALM",
      leadChanges: [],
      swing: null,
    });
    expect(stateAt(game, 100)).toMatchObject({
      turn: 100,
      score: { red: 105, blue: 5 },
      leader: "red",
      trend: 50,
      result: { winner: "red" },
    });
    expect(stateAt(game, 99).result).toBeUndefined();
  });

  it("finds a few slow-down moments, spread out", () => {
    const moments = [...momentIndexes(sampleGameData())];
    expect(moments.length).toBeGreaterThan(0);
    for (let i = 1; i < moments.length; i++)
      expect(moments[i] - moments[i - 1]).toBeGreaterThanOrEqual(40);
  });
});
