"use client";

import { useCallback, useMemo, useState } from "react";
import { LiveCommentator } from "@/components/live-commentator";
import { Player, type PlayerState } from "@/components/player";
import { SetupRequired } from "@/components/setup-required";
import { momentIndexes } from "@/lib/cast/events";
import type { Game } from "@/lib/cast/types";

type Props = { game: Game; aiConfigured: boolean };

/**
 * The watch page's moving parts: the player on the left, the live
 * commentator on the right. After a short pre-game show, the board never
 * waits for the commentator. It plays at 10 turns a second, and goes into
 * slow motion when something happens.
 */
export function Watch({ game, aiConfigured }: Props) {
  const [state, setState] = useState<PlayerState>({
    turn: 0,
    playing: false,
    ended: false,
  });
  const [seekKey, setSeekKey] = useState(0);
  // False until the commentator's pre-game show is over.
  const [ready, setReady] = useState(!aiConfigured);
  const moments = useMemo(() => momentIndexes(game), [game]);

  const onSeek = useCallback(() => setSeekKey((k) => k + 1), []);
  const onReady = useCallback(() => setReady(true), []);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Player
        game={game}
        onChange={setState}
        onSeek={onSeek}
        moments={moments}
        ready={ready}
      />
      <div className="flex flex-col gap-3">
        {aiConfigured ? (
          <LiveCommentator
            game={game}
            turn={state.turn}
            playing={state.playing}
            ended={state.ended}
            seekKey={seekKey}
            onReady={onReady}
          />
        ) : (
          <SetupRequired service="ai" purpose="turn on the live commentator" />
        )}
      </div>
    </div>
  );
}
