// @vitest-environment node
import { describe, expect, it } from "vitest";
import { COLS, decodeBoard, ROWS, SQUARES } from "@/lib/cast/board";

describe("decodeBoard", () => {
  it("reads a 36 x 34 board row by row", () => {
    expect(SQUARES).toBe(COLS * ROWS);
    const board = "R.B#*" + ".".repeat(SQUARES - 5);
    const squares = decodeBoard(board);
    expect(squares).toHaveLength(1224);
    expect(squares.slice(0, 5)).toEqual([
      "red",
      "empty",
      "blue",
      "wall",
      "bomb",
    ]);
  });

  it("treats unknown characters and a short string as empty", () => {
    const squares = decodeBoard("?R");
    expect(squares[0]).toBe("empty");
    expect(squares[1]).toBe("red");
    expect(squares[1223]).toBe("empty");
  });
});
