// What the browser reports after each commentator line, and what the server
// adds before it goes to the log and to Langfuse. Safe for the browser.
import type { LiveCost, LiveTokens, LiveUsageCounts } from "@/lib/ai/pricing";
import type { Energy, LiveUpdate } from "@/lib/cast/events";

/** One commentator line, as the browser saw it. */
export type LineReport = {
  /** One id per broadcast: a new one each time the live session opens. */
  broadcastId: string;
  gameId: string;
  /** 1 for the pre-game show, then 2, 3, ... */
  line: number;
  kind: LiveUpdate["kind"];
  energy: Energy;
  /** The update describeUpdate() wrote, and what the commentator said. */
  update: string;
  transcript: string;
  /** The usageMetadata the Live API sent for this line. */
  usage: LiveUsageCounts;
  /** When the update was sent, the first audio came, and the usage came. */
  sentAt: string;
  firstAudioAt: string | null;
  endedAt: string;
  /** Update sent to first audio, in milliseconds (null: no audio came). */
  latencyMs: number | null;
  /** Seconds of audio the commentator sent back. */
  audioSeconds: number;
};

/** One line, ready to trace: the report plus the model, voice, persona and cost. */
export type TracedLine = LineReport & {
  /** Google's model name, for example "gemini-3.8-live". */
  model: string;
  /** The voice the session used, one of VOICES. */
  voice: string;
  /** The persona's name, from "You are <Name>" (or "Unnamed"). */
  persona: string;
  /** Tokens by direction and modality, shaped for Langfuse usageDetails. */
  tokens: LiveTokens;
  /** US dollars, shaped for Langfuse costDetails. */
  cost: LiveCost;
};

/** 24 kHz, 16-bit, mono PCM: 48,000 bytes a second. */
const PCM_BYTES_PER_SECOND = 48_000;

/** How many seconds of audio a base64 PCM piece holds. */
export function audioSeconds(base64: string): number {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return ((base64.length * 3) / 4 - padding) / PCM_BYTES_PER_SECOND;
}

/** The commentator's name from "You are Dash, ...". */
export function personaName(persona: string): string {
  const match = /\bYou are ([A-Z][\w'-]*(?: [A-Z][\w'-]*)*)/.exec(persona);
  return match?.[1] ?? "Unnamed";
}
