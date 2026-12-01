# Color Wars Cast: economics

<!--
Copy this file to ECONOMICS.md in the root of your repo, then fill it.
Use your own numbers from Langfuse and the cost meter. Do not make up numbers.
Replace every ___ and every line in angle brackets < >.
Short sentences are fine. A TA grades it (ECONOMICS, 10 points).
-->

## 1. What one viewer costs

Where the numbers come from: Langfuse project `___`, session (broadcast) ids `___`.
Game: `___` (red `___` vs blue `___`). Voice: `___`. Persona: `___`.

| Number | Value | Where I found it |
| --- | --- | --- |
| Lines in the broadcast | ___ | Langfuse: generations in the trace |
| Cost per line (average) | $___ | Langfuse: trace cost / lines |
| Cost per game (one 2-minute broadcast) | $___ | Langfuse: the trace's total cost |
| Latency (update to first audio, average) | ___ ms | Langfuse: the generations' latency |
| Audio seconds per game | ___ s | Langfuse metadata `audioSeconds` |
| Cost per viewer-hour | $___ | Cost per game x (60 / game minutes), or the cost meter |

Which part costs the most: text in, audio in, text out (thinking) or audio out?
<one or two sentences, from the usage and cost details in Langfuse>

## 2. Two voices or two personas

I compared: <two voices, for example Puck and Charon, or two personas>, on the same game.

| | Option A: ___ | Option B: ___ |
| --- | --- | --- |
| Cost per game | $___ | $___ |
| Cost per line | $___ | $___ |
| Audio seconds per game | ___ | ___ |
| Latency (average) | ___ ms | ___ ms |
| Which sounded better, and why | ___ | ___ |

Which is cheaper? Which is better? Is the better one worth its cost?
<two or three sentences>

## 3. My price

Model (pick one): per viewer / sponsor read / subscription.

| | Value |
| --- | --- |
| Price | $___ per ___ |
| Cost to serve that unit | $___ |
| Gross margin = (price - cost) / price | ___% |

How I worked out the cost of one unit:
<for example: a subscriber watches 4 hours a month, so 4 x $___ per viewer-hour>

Why a customer would pay this price:
<one or two sentences>

## 4. One residual risk

<One thing that could still make these numbers wrong or lose money, and what you would do about it.>
