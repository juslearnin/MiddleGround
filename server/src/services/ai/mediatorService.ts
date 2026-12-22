import crypto from "node:crypto";
import type {
  AiExplainChangeResponse,
  AiMediatorChatResponse,
  AiMediatorMessage,
  AiPreferenceParseResult,
  AiStatusResponse,
  AiVetoInterpretation,
  RoomSnapshot,
} from "@middleground/shared";
import { env } from "../../config/env";
import { buildMediatorRoomContext } from "./contextBuilder";
import { createConversationStore } from "./conversationStore";
import { createGeminiClient, type GeminiClient } from "./geminiClient";
import { parsePreferencesWithAi } from "./preferenceParser";
import { EXPLAIN_CHANGE_SYSTEM_PROMPT, MEDIATOR_CHAT_SYSTEM_PROMPT } from "./prompts";
import { createAiRateLimiter } from "./rateLimiter";
import { interpretVetoWithAi } from "./vetoInterpreter";

export interface MediatorServiceDeps {
  client?: GeminiClient;
  rateLimitPerMinute?: number;
  now?: () => number;
}

export function createMediatorService(deps: MediatorServiceDeps = {}) {
  const client = deps.client ?? createGeminiClient();
  const now = deps.now ?? (() => Date.now());
  const rateLimiter = createAiRateLimiter({
    maxRequestsPerMinute: deps.rateLimitPerMinute ?? env.aiRateLimitPerMinute,
    now,
  });
  const conversations = createConversationStore();

  function getStatus(): AiStatusResponse {
    return {
      configured: client.isConfigured,
      model: client.model,
      status: client.isConfigured ? "available" : "unavailable",
    };
  }

  async function parsePreferences(
    rateLimitKey: string,
    rawConstraint: string
  ): Promise<AiPreferenceParseResult> {
    rateLimiter.consume(rateLimitKey);
    return parsePreferencesWithAi(client, rawConstraint);
  }

  async function interpretVeto(
    rateLimitKey: string,
    room: RoomSnapshot,
    input: { venueId: string; reason: string }
  ): Promise<AiVetoInterpretation> {
    rateLimiter.consume(rateLimitKey);
    return interpretVetoWithAi(client, room, input);
  }

  async function chat(
    rateLimitKey: string,
    room: RoomSnapshot,
    input: { message: string; expectedRoomVersion?: number }
  ): Promise<AiMediatorChatResponse> {
    rateLimiter.consume(rateLimitKey);

    const staleContextWarning =
      input.expectedRoomVersion !== undefined && input.expectedRoomVersion !== room.version
        ? `Room updated from v${input.expectedRoomVersion} to v${room.version}; this answer uses the latest authoritative room state.`
        : null;

    const { contextJson, groundedSources } = buildMediatorRoomContext(room);
    const historyBlock = conversations.formatForPrompt(room.id);

    const userPrompt = [
      `<room_context_json>`,
      contextJson,
      `</room_context_json>`,
      ``,
      `Recent conversation:`,
      historyBlock,
      ``,
      `<untrusted_user_input>`,
      input.message,
      `</untrusted_user_input>`,
      ``,
      `Answer concisely using ONLY facts and numbers from <room_context_json>.`,
    ].join("\n");

    const text = await client.generateText({
      systemInstruction: MEDIATOR_CHAT_SYSTEM_PROMPT,
      userPrompt,
      temperature: 0.25,
      maxOutputTokens: 500,
    });

    const timestamp = now();
    conversations.append(room.id, {
      id: `msg-${crypto.randomBytes(6).toString("hex")}`,
      role: "user",
      content: input.message,
      roomVersion: room.version,
      createdAt: timestamp,
      groundedSources: [],
      suggestedActions: [],
    });

    const reply: AiMediatorMessage = {
      id: `msg-${crypto.randomBytes(6).toString("hex")}`,
      role: "assistant",
      content: text,
      roomVersion: room.version,
      createdAt: now(),
      groundedSources,
      suggestedActions: [],
    };
    conversations.append(room.id, reply);

    return {
      reply,
      roomVersion: room.version,
      staleContextWarning,
      model: client.model,
    };
  }

  async function explainChange(
    rateLimitKey: string,
    room: RoomSnapshot,
    input: { previousTopVenueId?: string | null; vetoedVenueId?: string | null }
  ): Promise<AiExplainChangeResponse> {
    rateLimiter.consume(rateLimitKey);

    const { contextJson, groundedSources } = buildMediatorRoomContext(room);
    const userPrompt = [
      `<room_context_json>`,
      contextJson,
      `</room_context_json>`,
      ``,
      `Previous leading venue ID: ${input.previousTopVenueId ?? "none"}`,
      `Recently vetoed venue ID: ${input.vetoedVenueId ?? "none"}`,
      `Explain what changed and how the current #1 recommendation compares using ONLY the provided numbers.`,
    ].join("\n");

    const explanation = await client.generateText({
      systemInstruction: EXPLAIN_CHANGE_SYSTEM_PROMPT,
      userPrompt,
      temperature: 0.2,
      maxOutputTokens: 400,
    });

    return {
      explanation,
      roomVersion: room.version,
      groundedSources,
      suggestedActions: [],
      model: client.model,
    };
  }

  return {
    getStatus,
    parsePreferences,
    interpretVeto,
    chat,
    explainChange,
    getConversationHistory: (roomId: string) => conversations.getHistory(roomId),
  };
}

export type MediatorService = ReturnType<typeof createMediatorService>;
export const mediatorService = createMediatorService();
