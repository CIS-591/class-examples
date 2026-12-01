// What the live commentator gets told, AS THE REPLAY PLAYS. Everything here
// reads only turns 0..now (plus each player's record from before the game),
// like a caster watching the game for the first time. It never looks ahead,
// so the commentator cannot spoil the result. No AI here: plain rules.
import type { Game, Side, Standing } from "@/lib/cast/types";

/** How loud the commentator should be for an update. */
export type Energy = "CALM" | "EXCITED" | "HUGE";

/**
 * The tag at the start of every update. It tells the commentator its energy.
 * The commentator follows it but never says it out loud.
 */
export const ENERGY_TAGS: Record<Energy, string> = {
  CALM: "[CALM, low and tense]",
  EXCITED: "[EXCITED, lift your voice]",
  HUGE: "[HUGE MOMENT, go wild]",
};

/**
 * What the commentator may know at this turn, and nothing from the future.
 * Squares are counts of painted squares on the board.
 */
export type LiveState = {
  red: string;
  blue: string;
  turn: number;
  /** The game's last turn (its length is known before it starts). */
  lastTurn: number;
  score: { red: number; blue: number };
  leader: Side | null;
  /** How much red's lead changed over the last TREND_TURNS turns (negative: blue gained). */
  trend: number;
  /** Each player's tournament record before this game, when known. */
  stakes: { red: Standing | null; blue: Standing | null };
  /** Percent of the open board painted so far (0 to 100). */
  painted: number;
  /** How many times the lead has changed so far. */
  leadChanges: number;
  /** The longest time one side has led so far, in turns. */
  longestLead: { side: Side; turns: number } | null;
  /** The biggest swing so far: the gap moved this much within a few turns. */
  biggestSwing: { side: Side; amount: number; turn: number } | null;
  /** Squares each side gained over the last TREND_TURNS turns. */
  momentum: { red: number; blue: number };
  /** A side that has not gained a square for a while (STALL_TURNS or more). */
  stalled: { side: Side; turns: number } | null;
  /** Only on the last turn: the official result. */
  result?: Game["result"];
};

/** What happened between the commentator's last line and now. */
export type LiveUpdate = {
  /**
   * "pregame" before turn 0, "start" for the first update of the game,
   * "play" in the game, "final" on the last turn, "postgame" after it.
   */
  kind: "pregame" | "start" | "play" | "final" | "postgame";
  /** 1 for the first update the commentator gets, then 2, 3, … */
  line: number;
  /** True when this update should give the total score (not every line). */
  showScore: boolean;
  /** The turn of the last update (the same as `turn` for the start). */
  fromTurn: number;
  /** The turn now. */
  turn: number;
  energy: Energy;
  /** Squares each side gained since the last update (can be negative). */
  gained: { red: number; blue: number };
  /** The gap (red minus blue) at the last update. */
  gapThen: number;
  /** Each time a side took the lead since the last update, oldest first. */
  leadChanges: { turn: number; side: Side }[];
  /** The biggest move of the gap within a few turns, since the last update. */
  swing: { side: Side; amount: number } | null;
  /** A side that was far behind and now leads. */
  comeback: { side: Side; behind: number } | null;
  /** Squares that changed color (red to blue or blue to red) since the last update. */
  flipped: number;
  /** Bombs that went off since the last update. */
  bombs: number;
};

/** Lead changes before this turn are noise: both sides have a few squares. */
export const SETTLE_TURNS = 10;
/** A side takes the lead only when it is this many squares ahead. */
const LEAD_MARGIN = 3;
/** A swing: how much the gap moves within SWING_WINDOW turns. */
const SWING_WINDOW = 15;
const SWING_EXCITED = 10;
const SWING_HUGE = 20;
/** A comeback: the new leader was this far behind. */
const COMEBACK_DEFICIT = 15;
/** The trend and momentum look back this many turns. */
export const TREND_TURNS = 50;
/** A side that has not gained for this many turns is stalled. */
export const STALL_TURNS = 40;
/** Two moments for the player's slow-down are at least this far apart. */
const MOMENT_GAP = 40;
/** The total score goes in every this many lines (and at big moments). */
const SCORE_EVERY = 3;

const gapAt = (game: Game, i: number) => game.turns[i].red - game.turns[i].blue;

/** How far the gap moved over the last SWING_WINDOW turns, at index i. */
const swingAt = (game: Game, i: number) =>
  gapAt(game, i) - gapAt(game, Math.max(0, i - SWING_WINDOW));

/**
 * The leader at each index 0..to. A side keeps the lead until the other side
 * is LEAD_MARGIN squares ahead. Reads only turns 0..to.
 */
function leaders(game: Game, to: number): (Side | null)[] {
  const out: (Side | null)[] = [];
  let leader: Side | null = null;
  for (let i = 0; i <= to; i++) {
    const g = gapAt(game, i);
    if (i >= SETTLE_TURNS) {
      if (g >= LEAD_MARGIN) leader = "red";
      else if (g <= -LEAD_MARGIN) leader = "blue";
    }
    out.push(leader);
  }
  return out;
}

const count = (board: string, ch: string) => board.split(ch).length - 1;

/** The state at index `i`: only turns 0..i are read. */
export function stateAt(game: Game, i: number): LiveState {
  const turns = game.turns;
  const t = turns[i];
  const lead = leaders(game, i);
  let leadChanges = 0;
  let longestLead: LiveState["longestLead"] = null;
  let biggestSwing: LiveState["biggestSwing"] = null;
  let run = 0;
  for (let k = 1; k <= i; k++) {
    if (lead[k] && lead[k] !== lead[k - 1]) {
      leadChanges++;
      run = 0;
    }
    if (lead[k]) {
      run++;
      if (!longestLead || run > longestLead.turns)
        longestLead = { side: lead[k]!, turns: run };
    }
    const move = swingAt(game, k);
    if (
      Math.abs(move) >= SWING_EXCITED &&
      Math.abs(move) > (biggestSwing?.amount ?? 0)
    )
      biggestSwing = {
        side: move > 0 ? "red" : "blue",
        amount: Math.abs(move),
        turn: turns[k].turn,
      };
  }
  const back = turns[Math.max(0, i - TREND_TURNS)];
  // Turns since a side last reached a new high: how long it has not grown.
  const quiet = (side: Side) => {
    let best = -1;
    let at = 0;
    for (let k = 0; k <= i; k++)
      if (turns[k][side] > best) {
        best = turns[k][side];
        at = k;
      }
    return i - at;
  };
  const slow: Side = lead[i]
    ? lead[i] === "red"
      ? "blue"
      : "red"
    : quiet("red") >= quiet("blue")
      ? "red"
      : "blue";
  const open = t.board.length - count(t.board, "#");
  return {
    red: game.red,
    blue: game.blue,
    turn: t.turn,
    lastTurn: turns[turns.length - 1].turn,
    score: { red: t.red, blue: t.blue },
    leader: lead[i],
    trend: gapAt(game, i) - (back.red - back.blue),
    stakes: game.stakes ?? { red: null, blue: null },
    painted: open > 0 ? Math.round(((t.red + t.blue) / open) * 100) : 0,
    leadChanges,
    longestLead,
    biggestSwing,
    momentum: { red: t.red - back.red, blue: t.blue - back.blue },
    stalled:
      i >= STALL_TURNS && quiet(slow) >= STALL_TURNS
        ? { side: slow, turns: quiet(slow) }
        : null,
    ...(i === turns.length - 1 ? { result: game.result } : {}),
  };
}

/** The total score goes in on these lines. */
function scoreLine(kind: LiveUpdate["kind"], energy: Energy, line: number) {
  return (
    kind === "start" ||
    kind === "final" ||
    kind === "postgame" ||
    energy === "HUGE" ||
    line % SCORE_EVERY === 0
  );
}

/**
 * What happened after index `from` up to index `to` (the turn now). Reads
 * only turns 0..to. `line` is how many updates the commentator has had,
 * counting this one. With from === to, it is a plain status update.
 */
export function summarizeSince(
  game: Game,
  from: number,
  to: number,
  line = 1,
): LiveUpdate {
  const last = game.turns.length - 1;
  from = Math.min(from, to);
  const lead = leaders(game, to);
  const leadChanges: LiveUpdate["leadChanges"] = [];
  let comeback: LiveUpdate["comeback"] = null;
  let swing: LiveUpdate["swing"] = null;

  // How far behind the trailing side has been under the current leader.
  let behind = 0;
  for (let i = 1; i <= to; i++) {
    if (lead[i] && lead[i] !== lead[i - 1]) {
      if (i > from) {
        leadChanges.push({ turn: game.turns[i].turn, side: lead[i]! });
        if (lead[i - 1] && behind >= COMEBACK_DEFICIT)
          comeback = { side: lead[i]!, behind };
      }
      behind = 0;
    }
    if (lead[i]) behind = Math.max(behind, Math.abs(gapAt(game, i)));
    if (i > from) {
      const move = swingAt(game, i);
      if (!swing || Math.abs(move) > swing.amount)
        swing = { side: move >= 0 ? "red" : "blue", amount: Math.abs(move) };
    }
  }
  if (swing && swing.amount < SWING_EXCITED) swing = null;

  const a = game.turns[from];
  const t = game.turns[to];
  let flipped = 0;
  for (let k = 0; k < t.board.length; k++) {
    const was = a.board[k];
    const now = t.board[k];
    if ((was === "R" && now === "B") || (was === "B" && now === "R")) flipped++;
  }

  const kind = to === last && to > 0 ? "final" : from === 0 ? "start" : "play";
  const close = Math.abs(gapAt(game, to)) <= (t.red + t.blue) * 0.05;
  const energy: Energy =
    comeback ||
    (swing?.amount ?? 0) >= SWING_HUGE ||
    (kind === "final" && close)
      ? "HUGE"
      : kind !== "play" || leadChanges.length > 0 || swing
        ? "EXCITED"
        : "CALM";

  return {
    kind,
    line,
    showScore: scoreLine(kind, energy, line),
    fromTurn: a.turn,
    turn: t.turn,
    energy,
    gained: { red: t.red - a.red, blue: t.blue - a.blue },
    gapThen: a.red - a.blue,
    leadChanges,
    swing,
    comeback,
    flipped,
    bombs: Math.max(0, count(a.board, "*") - count(t.board, "*")),
  };
}

/** A quiet update at index `i`, with nothing new: the base for the extras. */
function still(game: Game, i: number, line: number): LiveUpdate {
  const t = game.turns[i];
  return {
    kind: "play",
    line,
    showScore: false,
    fromTurn: t.turn,
    turn: t.turn,
    energy: "EXCITED",
    gained: { red: 0, blue: 0 },
    gapThen: t.red - t.blue,
    leadChanges: [],
    swing: null,
    comeback: null,
    flipped: 0,
    bombs: 0,
  };
}

/**
 * The pre-game show, before turn 0: who plays, their records and the stakes.
 * Use it with stateAt(game, 0). No result in it.
 */
export function pregameUpdate(game: Game): LiveUpdate {
  return { ...still(game, 0, 1), kind: "pregame" };
}

/** The wrap-up after the final. Use it with stateAt(game, last index). */
export function postgameUpdate(game: Game, line: number): LiveUpdate {
  return {
    ...still(game, game.turns.length - 1, line),
    kind: "postgame",
    showScore: true,
  };
}

/**
 * The indexes where something happens: a side takes the lead, or the gap
 * moves fast. The player slows down there, so the viewer can see it. Each
 * one is found from turns 0..that index only.
 */
export function momentIndexes(game: Game): Set<number> {
  const last = game.turns.length - 1;
  if (last < 0) return new Set();
  const lead = leaders(game, last);
  const found = new Set<number>();
  let previous = -MOMENT_GAP;
  for (let i = 1; i <= last; i++) {
    const leadChange = lead[i] !== null && lead[i] !== lead[i - 1];
    const fast = Math.abs(swingAt(game, i)) >= SWING_EXCITED;
    if ((leadChange || fast) && i - previous >= MOMENT_GAP) {
      found.add(i);
      previous = i;
    }
  }
  return found;
}
