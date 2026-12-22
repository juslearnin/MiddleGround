import {
  AiVetoInterpretationSchema,
  type AiVetoInterpretation,
  type RoomSnapshot,
} from "@middleground/shared";
import { AppError } from "../../middleware/errorHandler";
import type { GeminiClient } from "./geminiClient";
import { VETO_INTERPRETER_SYSTEM_PROMPT } from "./prompts";

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

/**
 * Advisory veto-reason classifier. Never executes a veto or alters solver weights.
 */
export async function interpretVetoWithAi(
  client: GeminiClient,
  room: RoomSnapshot,
  input: { venueId: string; reason: string }
): Promise<AiVetoInterpretation> {
  const venue = room.venues.find((v) => v.id === input.venueId);
  const venueLabel = venue ? `${venue.name} (${venue.category})` : input.venueId;

  const userPrompt = [
    `Venue: ${venueLabel}`,
    `Venue ID: ${input.venueId}`,
    `<untrusted_user_input>`,
    input.reason,
    `</untrusted_user_input>`,
    `Classify and summarize this veto reason into the required JSON schema.`,
  ].join("\n");

  const rawText = await client.generateText({
    systemInstruction: VETO_INTERPRETER_SYSTEM_PROMPT,
    userPrompt,
    jsonMode: true,
    temperature: 0.1,
    maxOutputTokens: 350,
  });

  let candidate: unknown;
  try {
    candidate = JSON.parse(extractJsonText(rawText));
  } catch {
    throw new AppError("AI returned malformed JSON for veto interpretation.", 502, "AI_INVALID_OUTPUT");
  }

  const validated = AiVetoInterpretationSchema.safeParse(candidate);
  if (!validated.success) {
    throw new AppError(
      "AI returned an invalid veto interpretation payload.",
      502,
      "AI_INVALID_OUTPUT"
    );
  }

  return {
    ...validated.data,
    venueId: input.venueId,
    advisoryOnly: true,
  };
}
