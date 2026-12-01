import type { ModelId } from "@/lib/ai/models";

// US dollars per million tokens: Google's list prices as of 2026-10.
// Billing may differ slightly; these are for cost estimates.
export const PRICING: Record<ModelId, { input: number; output: number }> = {
  // As of 2026-11 (https://ai.google.dev/gemini-api/docs/pricing).
  "google/gemini-3.5-flash-lite": { input: 0.3, output: 2.5 },
  "google/gemini-2.5-flash": { input: 0.3, output: 2.5 },
  "google/gemini-3-flash": { input: 0.5, output: 3 },
};

export function costUsd(
  model: ModelId,
  inputTokens: number,
  outputTokens: number,
): number {
  const price = PRICING[model];
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}

// Gemini 3.8 Live (`gemini-3.8-live`), US dollars per million tokens, paid
// tier, checked 2026-12-01 at https://ai.google.dev/gemini-api/docs/pricing
// ("Gemini 3.8 Live"). Free on a free key.
// Input: $0.75 text, $3.00 audio. Output (thinking included): $4.50 text,
// $12.00 audio. Audio is 25 tokens a second.
// Estimate: the page does not say how thinking tokens are split, so we price
// them as output text. The model hears its own past audio again as input on
// every turn, so input audio grows during a session.
export const LIVE_PRICING = {
  inputText: 0.75,
  inputAudio: 3,
  outputText: 4.5,
  outputAudio: 12,
};

type ModalityCount = { modality?: string; tokenCount?: number };

/** The usage fields the Live API sends back after each turn. */
export type LiveUsageCounts = {
  promptTokenCount?: number;
  responseTokenCount?: number;
  thoughtsTokenCount?: number;
  promptTokensDetails?: ModalityCount[];
  responseTokensDetails?: ModalityCount[];
};

/** One live turn's tokens, by direction and modality (keys Langfuse can show). */
export type LiveTokens = {
  input: number;
  output: number;
  total: number;
  input_text: number;
  input_audio: number;
  output_text: number;
  output_audio: number;
  thoughts: number;
};

/** One live turn's cost in US dollars. */
export type LiveCost = { input: number; output: number; total: number };

const count = (list: ModalityCount[] | undefined, audio: boolean) =>
  (list ?? [])
    .filter((d) => (d.modality === "AUDIO") === audio)
    .reduce((total, d) => total + (d.tokenCount ?? 0), 0);

/** Splits a live turn's usage into text and audio tokens, in and out. */
export function liveTokens(usage: LiveUsageCounts): LiveTokens {
  const input_text = count(usage.promptTokensDetails, false);
  const input_audio = count(usage.promptTokensDetails, true);
  const output_text = count(usage.responseTokensDetails, false);
  const output_audio = count(usage.responseTokensDetails, true);
  const thoughts = usage.thoughtsTokenCount ?? 0;
  const input = usage.promptTokenCount ?? input_text + input_audio;
  const output =
    (usage.responseTokenCount ?? output_text + output_audio) + thoughts;
  return {
    input,
    output,
    total: input + output,
    input_text,
    input_audio,
    output_text,
    output_audio,
    thoughts,
  };
}

/** The cost of one live turn, split into input and output. */
export function liveCost(usage: LiveUsageCounts): LiveCost {
  const t = liveTokens(usage);
  const p = LIVE_PRICING;
  const input =
    (t.input_text * p.inputText + t.input_audio * p.inputAudio) / 1e6;
  const output =
    ((t.output_text + t.thoughts) * p.outputText +
      t.output_audio * p.outputAudio) /
    1e6;
  return { input, output, total: input + output };
}

/** The cost of one live turn, from the usage the Live API sends back. */
export function liveCostUsd(usage: LiveUsageCounts): number {
  return liveCost(usage).total;
}
