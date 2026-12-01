import Link from "next/link";

/** The bar along the top of every page. */
export function SiteHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-black">
          <span aria-hidden className="grid grid-cols-2 gap-0.5">
            <i className="size-2 rounded-[2px] bg-red-team" />
            <i className="size-2 rounded-[2px] bg-blue-team" />
            <i className="size-2 rounded-[2px] bg-blue-team" />
            <i className="size-2 rounded-[2px] bg-red-team/60" />
          </span>
          <span>
            <span className="text-red-team">Color Wars</span>{" "}
            <span className="text-blue-team">Cast</span>
          </span>
        </Link>
        <span className="ml-auto text-xs text-muted-foreground">
          CIS 591 class example
        </span>
      </div>
    </header>
  );
}
