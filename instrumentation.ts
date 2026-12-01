// Runs once when the Next.js server starts: starts sending traces to Langfuse
// when its keys are in .env.local (Module 6, Step 4). Without the keys it
// does nothing.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startLangfuse } = await import("@/lib/ai/langfuse");
  startLangfuse();
}
