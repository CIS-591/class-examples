// The browser side of the live connection. It opens one Gemini Live session
// with a short-lived token from startLive(), sends text updates, and hands
// back audio, captions and "turn complete" signals.
import { GoogleGenAI, type LiveServerMessage } from "@google/genai";
import type { LiveUsage } from "@/lib/ai/call";
import type { LiveStart } from "@/lib/live/token";

export type LiveHandlers = {
  /** A piece of 24 kHz, 16-bit PCM audio, in base64. */
  onAudio: (base64: string) => void;
  /** More words of what the commentator says (the captions). */
  onText: (text: string) => void;
  /**
   * All the audio of the answer has arrived (it may still be playing). This
   * comes a few seconds before onTurnComplete.
   */
  onGenerationComplete?: () => void;
  /** The commentator's turn is over (Google's own timing, a bit late). */
  onTurnComplete: () => void;
  onUsage?: (usage: LiveUsage) => void;
  /** The session ended or failed. */
  onClose: (reason: string) => void;
};

export type LiveSession = {
  /** Sends one text update. The commentator answers it out loud. */
  send: (text: string) => void;
  close: () => void;
};

export async function openLiveSession(
  start: Extract<LiveStart, { ok: true }>,
  handlers: LiveHandlers,
): Promise<LiveSession> {
  const ai = new GoogleGenAI({
    apiKey: start.token,
    httpOptions: { apiVersion: "v1alpha" },
  });
  const session = await ai.live.connect({
    model: start.model,
    config: start.config,
    callbacks: {
      onmessage: (message: LiveServerMessage) => {
        const content = message.serverContent;
        for (const part of content?.modelTurn?.parts ?? []) {
          if (part.inlineData?.data) handlers.onAudio(part.inlineData.data);
        }
        if (content?.outputTranscription?.text)
          handlers.onText(content.outputTranscription.text);
        if (content?.generationComplete) handlers.onGenerationComplete?.();
        if (content?.turnComplete) handlers.onTurnComplete();
        if (message.usageMetadata)
          handlers.onUsage?.(message.usageMetadata as LiveUsage);
      },
      onerror: (event) =>
        handlers.onClose(event.message || "The live connection failed."),
      onclose: (event) =>
        handlers.onClose(event.reason || "The live session ended."),
    },
  });
  return {
    send: (text) =>
      session.sendClientContent({
        turns: [{ role: "user", parts: [{ text }] }],
        turnComplete: true,
      }),
    close: () => session.close(),
  };
}
