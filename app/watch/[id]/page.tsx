import Link from "next/link";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { Replay } from "@/components/replay";

export default function WatchPage({ params }: PageProps<"/watch/[id]">) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-6">
        <Link
          href="/"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← All games
        </Link>
        <Suspense
          fallback={
            <p className="text-muted-foreground">Loading the replay…</p>
          }
        >
          <Replay params={params} />
        </Suspense>
      </main>
    </>
  );
}
