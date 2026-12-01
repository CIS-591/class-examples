"use client";

import { PauseIcon, PlayIcon, RotateCcwIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Board } from "@/components/board";
import { Button } from "@/components/ui/button";
import type { Game } from "@/lib/cast/types";

/** How often the player moves on. */
export const TICK_MS = 50;
/**
 * Turns a second at 1x: quiet stretches, and slow motion after a moment.
 * A 1,160-turn game takes about 2 minutes at 1x.
 */
export const FAST_TPS = 10;
export const SLOW_TPS = 4;
/** How long the player stays in slow motion after a moment. */
export const SLOW_MS = 3000;
/** Multipliers for the pace above. */
export const SPEEDS = [1, 2, 4] as const;
type Speed = (typeof SPEEDS)[number];

export type PlayerState = {
  turn: number;
  playing: boolean;
  /** True when playback reached the last turn by itself. */
  ended: boolean;
};

type Props = {
  game: Game;
  /** Called whenever the shown turn or play/pause changes. */
  onChange?: (state: PlayerState) => void;
  /** Called when the viewer jumps to another turn (slider or restart). */
  onSeek?: (turn: number) => void;
  /**
   * Indexes where something happens (from momentIndexes()). The player
   * slows down there for a moment, so the viewer can see it.
   */
  moments?: ReadonlySet<number>;
  /**
   * False while the pre-game show is on: Play is pressed, but the board
   * waits at turn 0 until the commentator has introduced the players.
   */
  ready?: boolean;
};

const NO_MOMENTS: ReadonlySet<number> = new Set();

/**
 * Plays a game back: the board, play/pause, speed and a turn slider. Quiet
 * stretches play at 10 turns a second (1x). When something happens, it goes
 * into slow motion, 4 turns a second, for 3 seconds.
 */
export function Player({
  game,
  onChange,
  onSeek,
  moments = NO_MOMENTS,
  ready = true,
}: Props) {
  const { turns } = game;
  const last = turns.length - 1;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const [slow, setSlow] = useState(false);
  const position = useRef(0); // the exact place, between whole turns
  const slowUntil = useRef(0);
  const current = turns[index];

  const atEnd = index >= last;

  // Step forward while playing, at the pace of the moment.
  useEffect(() => {
    if (!playing || atEnd || !ready) return;
    const timer = setInterval(() => {
      const now = performance.now();
      const isSlow = now < slowUntil.current;
      const rate = (isSlow ? SLOW_TPS : FAST_TPS) * speed;
      const from = Math.floor(position.current);
      position.current = Math.min(
        position.current + (rate * TICK_MS) / 1000,
        last,
      );
      let to = Math.floor(position.current);
      // A moment on the way: stop there and slow down.
      for (let i = from + 1; i <= to; i++) {
        if (moments.has(i) && !isSlow) {
          to = i;
          position.current = i;
          slowUntil.current = now + SLOW_MS;
          break;
        }
      }
      setSlow(now < slowUntil.current);
      setIndex(to);
      if (to >= last) setPlaying(false); // stops by itself on the last turn
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [playing, atEnd, ready, speed, last, moments]);

  useEffect(() => {
    onChange?.({ turn: current.turn, playing, ended: atEnd && !playing });
  }, [current.turn, playing, atEnd, onChange]);

  function seek(next: number) {
    const i = Math.max(0, Math.min(last, next));
    position.current = i;
    slowUntil.current = 0;
    setSlow(false);
    setIndex(i);
    if (i >= last) setPlaying(false);
    onSeek?.(turns[i].turn);
  }

  function togglePlay() {
    if (playing) return setPlaying(false);
    if (atEnd) seek(0);
    setPlaying(true);
  }

  const total = current.red + current.blue || 1;
  const redShare = Math.round((current.red / total) * 100);

  return (
    <div className="flex flex-col gap-3" data-testid="player">
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-red-team-soft">
            {game.red}
          </p>
          <p
            className="text-3xl font-black tabular-nums text-red-team"
            data-testid="score-red"
          >
            {current.red}
          </p>
        </div>
        <p className="pb-1 text-xs text-muted-foreground uppercase">squares</p>
        <div className="min-w-0 text-right">
          <p className="truncate text-sm font-semibold text-blue-team-soft">
            {game.blue}
          </p>
          <p
            className="text-3xl font-black tabular-nums text-blue-team"
            data-testid="score-blue"
          >
            {current.blue}
          </p>
        </div>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-blue-team"
        role="meter"
        aria-label="Share of squares"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={redShare}
        aria-valuetext={`${game.red} ${current.red}, ${game.blue} ${current.blue}`}
      >
        <div
          className="h-full bg-red-team transition-[width] duration-200"
          style={{ width: `${redShare}%` }}
        />
      </div>

      <Board
        board={current.board}
        label={`Board at turn ${current.turn}: ${game.red} ${current.red}, ${game.blue} ${current.blue}`}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="icon-lg"
          onClick={togglePlay}
          aria-label={playing ? "Pause" : atEnd ? "Replay" : "Play"}
        >
          {playing ? <PauseIcon /> : atEnd ? <RotateCcwIcon /> : <PlayIcon />}
        </Button>
        <div className="flex gap-1" role="group" aria-label="Speed">
          {SPEEDS.map((s) => (
            <Button
              key={s}
              size="sm"
              variant={s === speed ? "default" : "outline"}
              aria-pressed={s === speed}
              onClick={() => setSpeed(s)}
            >
              {s}x
            </Button>
          ))}
        </div>
        {playing && !ready && (
          <span
            className="rounded-full bg-amber/15 px-2 py-0.5 text-xs font-semibold text-amber"
            data-testid="pregame"
          >
            Pre-game show
          </span>
        )}
        {playing && ready && slow && (
          <span
            className="rounded-full bg-amber/15 px-2 py-0.5 text-xs font-semibold text-amber"
            data-testid="slow"
          >
            Slow motion
          </span>
        )}
        <p className="ml-auto text-sm text-muted-foreground tabular-nums">
          Turn {current.turn} of {turns[last].turn}
        </p>
      </div>
      <input
        type="range"
        aria-label="Turn"
        min={0}
        max={last}
        value={index}
        onChange={(e) => seek(Number(e.target.value))}
        className="w-full accent-amber"
      />
    </div>
  );
}
