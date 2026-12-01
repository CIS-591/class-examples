"use server";

// The server side of the live commentator. The browser calls these Server
// Actions; the Google key never leaves the server.
import { createLiveToken, isAiConfigured } from "@/lib/ai/call";
import { COMMENTATOR_PERSONA, VOICE } from "@/lib/cast/persona";
import { liveConfig } from "@/lib/live/config";

export type LiveStart =
  | {
      ok: true;
      token: string;
      model: string;
      config: ReturnType<typeof liveConfig>;
      expiresAt: string;
    }
  | { ok: false; error: string };

/**
 * A short-lived token for one live session, locked to the persona and the
 * voice in lib/cast/persona.ts.
 */
export async function startLive(): Promise<LiveStart> {
  if (!isAiConfigured()) return { ok: false, error: "No Google AI key." };
  const config = liveConfig(COMMENTATOR_PERSONA, VOICE);
  try {
    const token = await createLiveToken(
      { module: 6, feature: "live-token" },
      config,
    );
    return { ok: true, config, ...token };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      error: /429|quota|exhausted/i.test(message)
        ? "Google says too many requests (429). Wait a minute and reload."
        : "Google did not give a live token. Check the key and reload.",
    };
  }
}
