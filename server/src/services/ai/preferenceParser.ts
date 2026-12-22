import {
  AiPreferenceParseResultSchema,
  type AiPreferenceParseResult,
} from "@middleground/shared";
import { AppError } from "../../middleware/errorHandler";
import type { GeminiClient } from "./geminiClient";
import { PREFERENCE_PARSER_SYSTEM_PROMPT } from "./prompts";

const MAX_PARSE_ATTEMPTS = 2;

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

export async function parsePreferencesWithAi(
  client: GeminiClient,
  rawConstraint: string
): Promise<AiPreferenceParseResult> {
  const userPrompt = `<untrusted_user_input>\n${rawConstraint}\n</untrusted_user_input>\n\nParse the preference above into the required JSON schema.`;

  let lastError = "Model returned invalid structured JSON.";

  for (let attempt = 1; attempt <= MAX_PARSE_ATTEMPTS; attempt += 1) {
    const rawText = await client.generateText({
      systemInstruction: PREFERENCE_PARSER_SYSTEM_PROMPT,
      userPrompt:
        attempt === 1
          ? userPrompt
          : `${userPrompt}\n\nPrevious output failed validation (${lastError}). Return ONLY strictly valid JSON matching the exact schema.`,
      jsonMode: true,
      temperature: 0.1,
      maxOutputTokens: 600,
    });

    let candidate: unknown;
    try {
      candidate = JSON.parse(extractJsonText(rawText));
    } catch {
      lastError = "Malformed JSON syntax";
      continue;
    }

    const validated = AiPreferenceParseResultSchema.safeParse(candidate);
    if (validated.success) {
      return validated.data;
    }

    lastError = validated.error.issues
      .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
      .join("; ");
  }

  throw new AppError(
    `AI returned invalid structured preferences after ${MAX_PARSE_ATTEMPTS} attempts: ${lastError}`,
    502,
    "AI_INVALID_OUTPUT"
  );
}
