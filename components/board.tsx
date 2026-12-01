"use client";

import { useEffect, useRef } from "react";
import { BOARD_COLORS, COLS, decodeBoard, ROWS } from "@/lib/cast/board";

const CELL = 16; // drawing pixels per square, before scaling to fit the screen

/** Draws one board (a 1224-character string) on a canvas. */
export function Board({ board, label }: { board: string; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const squares = decodeBoard(board);
    const gap = 1;
    ctx.fillStyle = BOARD_COLORS.grid;
    ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);
    squares.forEach((square, i) => {
      const x = (i % COLS) * CELL;
      const y = Math.floor(i / COLS) * CELL;
      const size = CELL - gap;
      if (square === "bomb") {
        ctx.fillStyle = BOARD_COLORS.empty;
        ctx.fillRect(x, y, size, size);
        ctx.fillStyle = BOARD_COLORS.bomb;
        ctx.beginPath();
        ctx.arc(x + size / 2, y + size / 2, size * 0.32, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      ctx.fillStyle = BOARD_COLORS[square];
      ctx.fillRect(x, y, size, size);
    });
  }, [board]);

  return (
    <canvas
      ref={canvas}
      data-testid="board"
      role="img"
      aria-label={label}
      width={COLS * CELL}
      height={ROWS * CELL}
      className="aspect-[36/34] w-full rounded-lg border bg-[#0a0e16]"
    />
  );
}
