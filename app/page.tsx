import { Suspense } from "react";
import { GamePicker } from "@/components/game-picker";
import { SiteHeader } from "@/components/site-header";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-black">Color Wars Cast</h1>
          <p className="max-w-2xl text-muted-foreground">
            Pick one of the tournament&apos;s top-4 games and watch the replay.
            A live AI commentator calls the game as it plays, out loud and in
            captions.
          </p>
        </div>
        <Suspense
          fallback={<p className="text-muted-foreground">Loading the games…</p>}
        >
          <GamePicker />
        </Suspense>
      </main>
    </>
  );
}
