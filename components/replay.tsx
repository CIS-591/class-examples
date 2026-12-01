import { Watch } from "@/components/watch";
import { isAiConfigured } from "@/lib/ai/call";
import { loadGame } from "@/lib/cast/game";
import { resultText, summarize } from "@/lib/cast/summary";

/** Loads the game on the server and hands it to the page. */
export async function Replay({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const game = await loadGame(id);
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-black">
          <span className="text-red-team-soft">{game.red}</span>{" "}
          <span className="text-base font-normal text-muted-foreground">
            vs
          </span>{" "}
          <span className="text-blue-team-soft">{game.blue}</span>
        </h1>
        <p className="text-sm text-muted-foreground">
          {resultText(summarize(game))} · {game.turns.length} turns
          {game.sample &&
            " · That game was not found, so this is the first game."}
        </p>
      </div>
      <Watch game={game} aiConfigured={isAiConfigured()} />
    </>
  );
}
