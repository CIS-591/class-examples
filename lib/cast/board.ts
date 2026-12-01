// A board is a 1224-character string: 34 rows of 36 squares, row by row.
// Square (row, col), both counted from 1, is at index (row - 1) * 36 + (col - 1).
export const COLS = 36;
export const ROWS = 34;
export const SQUARES = COLS * ROWS;

export type Square = "empty" | "red" | "blue" | "wall" | "bomb";

const CELL: Record<string, Square> = {
  ".": "empty",
  R: "red",
  B: "blue",
  "#": "wall",
  "*": "bomb",
};

/** The squares of a board string, in order. Unknown characters are empty. */
export function decodeBoard(board: string): Square[] {
  const squares: Square[] = new Array(SQUARES);
  for (let i = 0; i < SQUARES; i++)
    squares[i] = CELL[board.charAt(i)] ?? "empty";
  return squares;
}

/** The colours the board is drawn in (the same as the tournament dashboard). */
export const BOARD_COLORS: Record<Square | "grid", string> = {
  red: "#ff3d4d",
  blue: "#3b82ff",
  empty: "#182030",
  wall: "#4a5670",
  bomb: "#ffb020",
  grid: "#0a0e16",
};
