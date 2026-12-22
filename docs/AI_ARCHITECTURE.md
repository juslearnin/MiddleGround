# MiddleGround AI Mediator Architecture (Batch 7)

## Core Principle

> **The deterministic fairness solver owns the mathematics. Gemini owns the interpretation and communication.**

Gemini is never used to compute fairness scores, travel times, averages, gaps, regret values, or venue rankings.

## SDK & Model Configuration

- **Official SDK**: `@google/genai` (server-side only in `@middleground/server`)
- **Environment variables** (backend only, never exposed via `NEXT_PUBLIC_*`):
  - `GEMINI_API_KEY`: API credential (optional — app remains fully usable without it)
  - `GEMINI_MODEL`: Default `gemini-2.5-flash`
  - `AI_REQUEST_TIMEOUT_MS`: Default `15000` (bounded timeout)
  - `AI_RATE_LIMIT_PER_MINUTE`: Default `15` per `(roomId, participantId)`

## Service Modules (`server/src/services/ai/`)

- `geminiClient.ts`: Wraps `GoogleGenAI`, enforces timeouts, maps provider/quota/safety errors, and returns `AI_UNAVAILABLE` (503) when unconfigured.
- `prompts.ts`: Trusted system instructions strictly separating system rules from `<untrusted_user_input>` and `<room_context_json>`.
- `contextBuilder.ts`: Builds minimal sanitized room context; **strips session tokens, hashes, and invite codes**.
- `conversationStore.ts`: Bounded in-memory per-room history (max 12 turns retained).
- `preferenceParser.ts`: Structured JSON parsing with Zod validation (`AiPreferenceParseResultSchema`), hard vs. soft distinction, ambiguity/clarification output, and bounded 2-attempt retry. Always returns `requiresConfirmation: true`.
- `vetoInterpreter.ts`: Advisory-only classification (`advisoryOnly: true`); never executes a veto or modifies solver weights.
- `mediatorService.ts`: Orchestrates status, preference parsing, veto interpretation, conversational chat (with `expectedRoomVersion` stale warning), and post-rerank explanations.
- `rateLimiter.ts`: Sliding-window per-session rate limiter (`429 AI_RATE_LIMITED`).

## Authenticated HTTP Endpoints

All AI routes are mounted inside `/api/rooms/:roomId/ai/*` behind `requireGuestAuth` (room-scoped bearer auth):

- `GET /api/rooms/:roomId/ai/status`
- `GET /api/rooms/:roomId/ai/history`
- `POST /api/rooms/:roomId/ai/parse-preferences`
- `POST /api/rooms/:roomId/ai/interpret-veto`
- `POST /api/rooms/:roomId/ai/chat`
- `POST /api/rooms/:roomId/ai/explain-change`

## Testing vs. Live Verification

- All automated tests in `server/tests/ai.test.ts` use mocked `GeminiGeneratorFn` injections so CI/local runs require **no live API key**.
- Live Gemini verification requires supplying a valid `GEMINI_API_KEY` in `server/.env` or root `.env`.
