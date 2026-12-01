"use client";

import { Volume2Icon, VolumeXIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Captions } from "@/components/captions";
import { CostMeter, type MeterLine } from "@/components/cost-meter";
import { Button } from "@/components/ui/button";
import { describeUpdate } from "@/lib/cast/describe";
import {
  type LiveState,
  type LiveUpdate,
  postgameUpdate,
  pregameUpdate,
  stateAt,
  summarizeSince,
} from "@/lib/cast/events";
import type { CommentaryLine, Game } from "@/lib/cast/types";
import { liveCostUsd } from "@/lib/ai/pricing";
import { PcmPlayer } from "@/lib/live/audio";
import { ANSWER_TIMEOUT_MS, LEAD_MS, START_DELAY_MS } from "@/lib/live/config";
import { type LiveSession, openLiveSession } from "@/lib/live/session";
import { audioSeconds, type LineReport } from "@/lib/live/report";
import { startLive } from "@/lib/live/token";
import { recordUsage } from "@/lib/live/usage";

/** A line on air, waiting for its usage (it comes with "turn complete"). */
type OnAir = Pick<LineReport, "line" | "kind" | "energy" | "update"> & {
  sentAt: number;
  firstAudioAt: number | null;
  audioSeconds: number;
  transcript: string;
};

/** A performance.now() time as an ISO date. */
const iso = (ms: number) => new Date(performance.timeOrigin + ms).toISOString();

type Props = {
  game: Game;
  /** The player's current turn and play state. */
  turn: number;
  playing: boolean;
  /** Playback reached the last turn by itself: the final is still called. */
  ended: boolean;
  /** Goes up by one every time the viewer jumps to another turn. */
  seekKey: number;
  /** Called once when the pre-game show is over: the board may start. */
  onReady: () => void;
};

/** Where the show is: pre-game, the game, the post-game wrap, or done. */
type Stage = "intro" | "game" | "post" | "done";

/** Without a live voice, a text update this often. */
const FALLBACK_EVERY_MS = 4000;

type Status =
  | { kind: "ready" }
  | { kind: "connecting" }
  | { kind: "live" }
  | { kind: "done" }
  | { kind: "off"; reason: string };

/**
 * The live commentator: continuous play-by-play. Each time it finishes a
 * line, it gets ONE update about what happened since its last line (from
 * the turns so far only), written by describeUpdate(), with an energy tag.
 * It is never interrupted, and the board never waits for it.
 */
export function LiveCommentator({
  game,
  turn,
  playing,
  ended,
  seekKey,
  onReady,
}: Props) {
  const [status, setStatus] = useState<Status>({ kind: "ready" });
  const [lines, setLines] = useState<CommentaryLine[]>([]);
  const [muted, setMuted] = useState(false);
  const [costs, setCosts] = useState<MeterLine[]>([]);

  // Everything the live callbacks need, kept outside React's render cycle.
  const live = useRef({
    session: null as LiveSession | null,
    player: null as PcmPlayer | null,
    from: 0, // the index of the last update sent
    busy: false, // an answer is on its way or still playing
    modelDone: false, // the whole answer has arrived
    turnSeen: false, // Google's own "turn complete" came for this answer
    late: 0, // answers we finished before Google's "turn complete" came
    discard: false, // drop the rest of this answer (after pause, jump, mute)
    stage: "intro" as Stage, // what the next update is
    sentStage: "intro" as Stage, // what the update on air now was
    line: 0, // updates sent so far
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
    sentAt: 0,
    index: 0,
    running: false, // playing, or ended by itself
    muted: false,
    off: false,
    started: false,
    finish: () => {}, // the latest finish(), for timers set before it exists
    broadcastId: "", // one id per live session, for Langfuse
    onAir: [] as OnAir[], // lines sent, oldest first, until their usage comes
  });

  const index = Math.max(
    0,
    game.turns.findIndex((t) => t.turn === turn),
  );

  /** The next update and the state it is about, for the stage we are in. */
  const nextUpdate = useCallback((): [LiveUpdate, LiveState] => {
    const l = live.current;
    const last = game.turns.length - 1;
    if (l.stage === "intro") return [pregameUpdate(game), stateAt(game, 0)];
    if (l.stage === "post")
      return [postgameUpdate(game, l.line + 1), stateAt(game, last)];
    return [
      summarizeSince(game, l.from, l.index, l.line + 1),
      stateAt(game, l.index),
    ];
  }, [game]);

  /** The pre-game show is over (or skipped): the board may start. */
  const introOver = useCallback(() => {
    const l = live.current;
    if (l.stage !== "intro") return;
    l.stage = "game";
    onReady();
  }, [onReady]);

  /** Sends ONE update about what happened since the last one. */
  const sendNext = useCallback(() => {
    const l = live.current;
    if (!l.session || l.busy || l.muted || !l.running || l.stage === "done")
      return;
    const [update, state] = nextUpdate();
    const text = describeUpdate(update, state).trim();
    if (!text) return introOver();
    l.busy = true;
    l.modelDone = false;
    l.turnSeen = false;
    l.discard = false;
    l.line++;
    l.sentStage = l.stage;
    if (l.stage === "game") l.from = l.index;
    if (update.kind === "final") l.stage = "post";
    l.sentAt = performance.now();
    l.onAir.push({
      line: l.line,
      kind: update.kind,
      energy: update.energy,
      update: text,
      sentAt: l.sentAt,
      firstAudioAt: null,
      audioSeconds: 0,
      transcript: "",
    });
    clearTimeout(l.timer);
    l.timer = setTimeout(() => live.current.finish(), ANSWER_TIMEOUT_MS);
    setLines((old) => [...old, { turn: update.turn, line: "" }]);
    l.session.send(text);
  }, [nextUpdate, introOver]);

  /** The answer is done: the next update may go. */
  const finish = useCallback(() => {
    const l = live.current;
    if (!l.busy) return;
    clearTimeout(l.timer);
    if (!l.turnSeen) l.late++; // its "turn complete" is still to come
    l.busy = false;
    if (l.sentStage === "intro") {
      // The players are introduced: start the board, then the first update.
      introOver();
      l.timer = setTimeout(sendNext, START_DELAY_MS);
      return;
    }
    if (l.sentStage === "post" && !l.discard) {
      // The wrap-up has been said: wait for it to play out, then sign off.
      l.stage = "done";
      const wait = (l.player?.remaining ?? 0) * 1000;
      l.timer = setTimeout(() => setStatus({ kind: "done" }), wait);
      return;
    }
    sendNext();
  }, [sendNext, introOver]);
  useEffect(() => {
    live.current.finish = finish;
  }, [finish]);

  /** The whole answer arrived: send the next update just before it ends. */
  const answerArrived = useCallback(() => {
    const l = live.current;
    if (!l.busy || l.modelDone) return;
    l.modelDone = true;
    clearTimeout(l.timer);
    const wait = l.discard
      ? 0
      : Math.max(0, (l.player?.remaining ?? 0) * 1000 - LEAD_MS);
    l.timer = setTimeout(finish, wait);
  }, [finish]);

  /** Pause, jump or mute: silence now and drop the rest of the answer. */
  const interrupt = useCallback(() => {
    const l = live.current;
    l.player?.stop();
    if (!l.busy) return;
    l.discard = true;
    if (l.modelDone) {
      // It was only waiting for the audio, which is now stopped.
      clearTimeout(l.timer);
      l.timer = setTimeout(() => live.current.finish(), 0);
    }
  }, []);

  /** A line's usage came: log it, trace it, and add it to the cost meter. */
  const usageCame = useCallback(
    (usage: LineReport["usage"]) => {
      const l = live.current;
      const sent = l.onAir.shift();
      if (!sent) return;
      const now = performance.now();
      const { sentAt, firstAudioAt, ...line } = sent;
      setCosts((old) => [
        ...old,
        { line: sent.line, costUsd: liveCostUsd(usage), sentAt, endedAt: now },
      ]);
      void recordUsage({
        ...line,
        broadcastId: l.broadcastId,
        gameId: game.id,
        usage,
        sentAt: iso(sentAt),
        firstAudioAt: firstAudioAt === null ? null : iso(firstAudioAt),
        endedAt: iso(now),
        latencyMs:
          firstAudioAt === null ? null : Math.round(firstAudioAt - sentAt),
      }).catch(() => {});
    },
    [game.id],
  );

  /** Opens the live session (on the first Play). */
  const connect = useCallback(async () => {
    const l = live.current;
    if (l.started) return;
    l.started = true;
    l.broadcastId = crypto.randomUUID();
    setStatus({ kind: "connecting" });
    const start = await startLive();
    if (!start.ok) {
      l.off = true;
      setStatus({ kind: "off", reason: start.error });
      introOver();
      return;
    }
    try {
      l.session = await openLiveSession(start, {
        onAudio: (base64) => {
          // The newest line on air gets the audio: it is billed even if muted.
          const sent = l.onAir.at(-1);
          if (sent) {
            sent.firstAudioAt ??= performance.now();
            sent.audioSeconds += audioSeconds(base64);
          }
          if (!l.discard && !l.muted) l.player?.play(base64);
        },
        onText: (text) => {
          const sent = l.onAir.at(-1);
          if (sent) sent.transcript += text;
          if (l.discard) return;
          setLines((old) =>
            old.length === 0
              ? old
              : [
                  ...old.slice(0, -1),
                  { ...old.at(-1)!, line: old.at(-1)!.line + text },
                ],
          );
        },
        onGenerationComplete: answerArrived,
        onTurnComplete: () => {
          if (l.late > 0) return void l.late--; // for an answer already done
          l.turnSeen = true;
          answerArrived();
        },
        onUsage: usageCame,
        onClose: (reason) => {
          l.session = null;
          l.busy = false;
          l.off = true;
          clearTimeout(l.timer);
          setStatus({
            kind: "off",
            reason: `The live commentator stopped: ${reason}`,
          });
          introOver();
        },
      });
      setStatus({ kind: "live" });
      sendNext(); // the pre-game show
    } catch (error) {
      l.off = true;
      setStatus({
        kind: "off",
        reason:
          error instanceof Error
            ? `Could not connect: ${error.message}`
            : "Could not connect to the live commentator.",
      });
      introOver();
    }
  }, [answerArrived, sendNext, introOver, usageCame]);

  // Keep the latest props where the live callbacks can read them.
  useEffect(() => {
    const l = live.current;
    l.index = index;
    l.running = playing || ended;
    l.muted = muted;
  }, [index, playing, ended, muted]);

  // The audio player, and cleanup when the page closes.
  useEffect(() => {
    const l = live.current;
    l.player = new PcmPlayer();
    return () => {
      clearTimeout(l.timer);
      l.session?.close();
      l.player?.close();
      l.session = null;
    };
  }, []);

  // Pause (not the natural end) and jump: stop talking now.
  useEffect(() => {
    if (!playing && !ended) interrupt();
  }, [playing, ended, interrupt]);
  useEffect(() => {
    if (seekKey === 0) return;
    const l = live.current;
    interrupt();
    l.from = l.index; // the next update starts from the new turn
    if (l.stage !== "intro") l.stage = "game";
  }, [seekKey, interrupt]);

  // Mute: volume to 0, stop now, send nothing until unmuted.
  useEffect(() => {
    live.current.player?.setMuted(muted);
    if (muted) interrupt();
  }, [muted, interrupt]);

  // The first Play opens the session. After that, Play, unmute and the
  // natural end start the next update if the commentator is free.
  useEffect(() => {
    if (!playing && !ended) return;
    if (status.kind === "ready") {
      live.current.player?.unlock();
      const timer = setTimeout(() => void connect(), 0);
      return () => clearTimeout(timer);
    }
    if (status.kind !== "live" || muted) return;
    const timer = setTimeout(sendNext, 0);
    return () => clearTimeout(timer);
  }, [playing, ended, muted, status.kind, connect, sendNext]);

  // No live voice: show the updates as plain captions instead, every few
  // seconds while playing.
  useEffect(() => {
    if (status.kind !== "off" || !playing) return;
    const timer = setInterval(() => {
      const l = live.current;
      const text = describeUpdate(
        summarizeSince(game, l.from, l.index, ++l.line),
        stateAt(game, l.index),
      ).trim();
      if (text)
        setLines((old) => [
          ...old,
          { turn: game.turns[l.index].turn, line: text },
        ]);
      l.from = l.index;
    }, FALLBACK_EVERY_MS);
    return () => clearInterval(timer);
  }, [status.kind, playing, game]);

  const note =
    status.kind === "connecting"
      ? "Connecting to the live commentator…"
      : status.kind === "live"
        ? "Live commentator on air"
        : status.kind === "done"
          ? "That's the game. Thanks for watching!"
          : status.kind === "off"
            ? status.reason
            : "The commentator joins when you press play.";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground" data-testid="live-status">
          {note}
        </p>
        <Button
          variant="outline"
          size="sm"
          aria-pressed={muted}
          onClick={() => setMuted((m) => !m)}
        >
          {muted ? <VolumeXIcon /> : <Volume2Icon />}
          {muted ? "Unmute" : "Mute"}
        </Button>
      </div>
      <Captions lines={lines} turn={turn} />
      <CostMeter lines={costs} />
    </div>
  );
}
