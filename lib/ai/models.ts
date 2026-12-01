// The course's approved models. Calls go straight to Google with a Google AI
// Studio key, which is free and needs no credit card.
export const MODELS = [
  {
    id: "google/gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite (fastest and cheapest; works with new keys)",
    googleId: "gemini-3.5-flash-lite",
  },
  {
    id: "google/gemini-2.5-flash",
    label: "Gemini 2.5 Flash (fast, shows its thinking)",
    // Google's own name for it, used when calling Google.
    googleId: "gemini-2.5-flash",
  },
  {
    id: "google/gemini-3-flash",
    label: "Gemini 3 Flash (newer, thinks out loud less often)",
    googleId: "gemini-3-flash-preview",
  },
] as const;

export type ModelId = (typeof MODELS)[number]["id"];

/**
 * The model used when a call doesn't name one. Google keys made
 * after mid-2026 can't call 2.5 Flash, and Flash-Lite is the cheapest model
 * they can call. Set AI_MODEL to pick another approved model.
 */
export const DEFAULT_MODEL: ModelId = "google/gemini-3.5-flash-lite";

/** AI_MODEL if it names an approved model, otherwise the default. */
export function defaultModel(): ModelId {
  const id = process.env.AI_MODEL;
  return MODELS.find((m) => m.id === id)?.id ?? DEFAULT_MODEL;
}

/**
 * The live model: it listens for text and talks back in a natural voice,
 * as audio, within about a second (the Gemini Live API). It is not in MODELS:
 * it is used only for the live commentator, so AI_MODEL can't pick it.
 */
export const LIVE_MODEL = {
  id: "google/gemini-3.8-live",
  label: "Gemini 3.8 Live (talks back in real time)",
  googleId: "gemini-3.8-live",
} as const;

export type LiveModelId = typeof LIVE_MODEL.id;
