import Link from "next/link";
import { SetupRequired } from "@/components/setup-required";
import { isAiConfigured } from "@/lib/ai/call";
import { listGames, listStandings } from "@/lib/cast/game";
import { resultText } from "@/lib/cast/summary";

/** The final standings and all 45 class games, each a link to its replay. Runs on the server. */
export async function GamePicker() {
  const games = listGames();
  const standings = listStandings();
  return (
    <div className="flex flex-col gap-6">
      {!isAiConfigured() && (
        <SetupRequired service="ai" purpose="turn on the commentary" />
      )}
      {standings.length > 0 && (
        <section
          aria-label="Standings"
          className="rounded-xl border bg-card p-4"
        >
          <h2 className="mb-2 text-sm font-semibold">Final standings</h2>
          <table className="w-full text-sm" data-testid="standings">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1 font-normal">#</th>
                <th className="py-1 font-normal">Bot</th>
                <th className="py-1 text-right font-normal">W-D-L</th>
                <th className="py-1 text-right font-normal">Points</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {standings.map((s) => (
                <tr key={s.bot} className="border-t">
                  <td className="py-1">{s.rank}</td>
                  <td className="py-1">{s.bot}</td>
                  <td className="py-1 text-right">{`${s.w}-${s.d}-${s.l}`}</td>
                  <td className="py-1 text-right">{s.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <ul className="grid gap-3 sm:grid-cols-2" aria-label="Games">
        {games.map((game) => (
          <li key={game.id}>
            <Link
              href={`/watch/${game.id}`}
              className="flex flex-col gap-2 rounded-xl border bg-card p-4 transition-colors hover:border-ring"
            >
              <span className="flex items-center gap-2 font-semibold">
                <span className="text-red-team-soft">{game.red}</span>
                <span className="text-xs text-muted-foreground">vs</span>
                <span className="text-blue-team-soft">{game.blue}</span>
              </span>
              <span className="text-sm text-muted-foreground">
                {resultText(game)}
                {game.reason ? ` · ${game.reason}` : ""}
              </span>
              <span className="text-xs text-muted-foreground">
                Game {game.id}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
