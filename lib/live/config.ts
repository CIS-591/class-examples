// The live commentator's settings. Safe for the browser: no keys here.
import { type LiveConnectConfig, Modality } from "@google/genai";

/** Gemini's prebuilt voices that suit a caster. Pick one in persona.ts. */
export const VOICES = [
  "Fenrir", // excitable
  "Puck", // upbeat
  "Charon", // informative
  "Kore", // firm
  "Aoede", // breezy
  "Leda", // youthful
  "Orus", // firm
  "Zephyr", // bright
] as const;

/** The voice used when VOICE in persona.ts is not one of VOICES. */
export const DEFAULT_VOICE = "Fenrir";

/**
 * The next update goes this long before the current line ends. The first
 * sound of an answer takes about this long, so the lines join with no gap.
 */
export const LEAD_MS = 900;

/** After the pre-game show, the first game update waits this long. */
export const START_DELAY_MS = 2500;

/** If an answer never finishes, go on after this long. */
export const ANSWER_TIMEOUT_MS = 15_000;

/** Rules for every commentator, added after the student's persona. */
export const LIVE_RULES = [
  "You commentate a replay of a Color Wars game LIVE, as it plays.",
  "Color Wars: two bots, red and blue, race to paint the most squares on a board. Bombs can go off and flip squares.",
  "First you get a pre-game update: introduce both players and the stakes. Then, each time you finish a line, you get a short update about what happened since your last line. At the end you get the final and a post-game update to wrap up.",
  "Answer each update with two or three short spoken sentences.",
  "Each update starts with a tag in square brackets, like [CALM, low and tense] or [HUGE MOMENT, go wild]. The tag tells your energy for that answer. Follow it, but never say the tag out loud.",
  "Sound like a real person, not a robot: vary how you start each line, use the players' names and nicknames you invent for them, refer back to earlier moments (for example, remember that swing at turn 130?), use short reactions and a little drama.",
  "Do not repeat a catchphrase within three lines. Do not read numbers in every line: say the score only when the update gives it or when it matters.",
  "Use only the facts in the updates. You do not know the future: never guess or say who wins until an update says the game is over.",
  "Do not read the update out loud word for word. Do not ask the listener questions. No emoji.",
].join(" ");

/** The voice a session uses: `voice` if it is one of VOICES, or the default. */
export function voiceName(voice: string): string {
  return (VOICES as readonly string[]).includes(voice) ? voice : DEFAULT_VOICE;
}

/** The live session's settings: voice, persona, and captions of what it says. */
export function liveConfig(persona: string, voice: string): LiveConnectConfig {
  return {
    responseModalities: [Modality.AUDIO],
    speechConfig: {
      voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceName(voice) } },
    },
    systemInstruction: `${persona}\n\n${LIVE_RULES}`,
    outputAudioTranscription: {},
  };
}
