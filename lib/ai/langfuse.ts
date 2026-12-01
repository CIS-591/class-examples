import { Langfuse } from "langfuse";

// Langfuse: tracing for the live commentator's economics. Each commentator
// line can go to Langfuse with its tokens, cost and time (Module 6, Step 4).
// It is optional: without the keys, langfuse() returns null and nothing is
// sent. The keys stay on the server.

/** True when LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY are set. */
export function isLangfuseConfigured(): boolean {
  return Boolean(
    process.env.LANGFUSE_PUBLIC_KEY?.trim() &&
    process.env.LANGFUSE_SECRET_KEY?.trim(),
  );
}

/** Your Langfuse region. The default is the EU cloud. */
export function langfuseBaseUrl(): string {
  return process.env.LANGFUSE_BASE_URL?.trim() || "https://cloud.langfuse.com";
}

let client: { key: string; langfuse: Langfuse } | null = null;

/**
 * The Langfuse client, or null without the keys. Example:
 *   const lf = langfuse();
 *   if (lf) lf.trace({ id, sessionId, name }).generation({ ... });
 * The app flushes (sends) after each line, so you do not have to.
 */
export function langfuse(): Langfuse | null {
  if (!isLangfuseConfigured()) return null;
  const publicKey = process.env.LANGFUSE_PUBLIC_KEY!.trim();
  const secretKey = process.env.LANGFUSE_SECRET_KEY!.trim();
  const baseUrl = langfuseBaseUrl();
  const key = `${publicKey}|${baseUrl}`;
  if (client?.key !== key) {
    client = {
      key,
      langfuse: new Langfuse({ publicKey, secretKey, baseUrl }),
    };
  }
  return client.langfuse;
}

/** Sends what is waiting. Serverless functions can stop right after a reply. */
export async function flushLangfuse(): Promise<void> {
  await client?.langfuse.flushAsync();
}
