import { GoogleGenAI } from "@google/genai";
import { env } from "../../config/env";
import { AppError } from "../../middleware/errorHandler";

export interface GeminiGenerateRequest {
  systemInstruction: string;
  userPrompt: string;
  jsonMode?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
}

export interface GeminiClient {
  readonly model: string;
  readonly isConfigured: boolean;
  generateText(request: GeminiGenerateRequest): Promise<string>;
}

export type GeminiGeneratorFn = (request: GeminiGenerateRequest) => Promise<string>;

export interface CreateGeminiClientOptions {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  generator?: GeminiGeneratorFn;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new AppError(`Gemini request timed out after ${timeoutMs}ms.`, 504, "AI_TIMEOUT"));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function mapGeminiError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const message = err instanceof Error ? err.message : "AI provider request failed.";
  const lower = message.toLowerCase();

  if (lower.includes("api key") || lower.includes("401") || lower.includes("permission")) {
    return new AppError("Gemini API authentication failed.", 502, "AI_AUTH_ERROR");
  }
  if (lower.includes("quota") || lower.includes("429") || lower.includes("resource_exhausted")) {
    return new AppError("Gemini API quota exceeded. Please try again later.", 429, "AI_QUOTA_EXCEEDED");
  }
  if (lower.includes("safety") || lower.includes("blocked")) {
    return new AppError(
      "The AI request was blocked by safety filters. Please rephrase your input.",
      422,
      "AI_SAFETY_BLOCKED"
    );
  }
  return new AppError("AI provider is temporarily unavailable.", 502, "AI_PROVIDER_ERROR");
}

export function createGeminiClient(options: CreateGeminiClientOptions = {}): GeminiClient {
  const apiKey = options.apiKey ?? env.geminiApiKey;
  const model = options.model ?? env.geminiModel;
  const timeoutMs = options.timeoutMs ?? env.aiRequestTimeoutMs;
  const customGenerator = options.generator;

  const isConfigured = Boolean(customGenerator || (apiKey && apiKey.trim().length > 0));
  const sdkClient = !customGenerator && apiKey ? new GoogleGenAI({ apiKey }) : null;

  async function generateText(request: GeminiGenerateRequest): Promise<string> {
    if (!isConfigured) {
      throw new AppError(
        "Gemini AI is not configured on this server. Set GEMINI_API_KEY in the backend environment to enable the AI Mediator.",
        503,
        "AI_UNAVAILABLE"
      );
    }

    if (customGenerator) {
      return withTimeout(customGenerator(request), timeoutMs);
    }

    try {
      const response = await withTimeout(
        sdkClient!.models.generateContent({
          model,
          contents: request.userPrompt,
          config: {
            systemInstruction: request.systemInstruction,
            temperature: request.temperature ?? 0.2,
            maxOutputTokens: request.maxOutputTokens ?? 700,
            ...(request.jsonMode ? { responseMimeType: "application/json" } : {}),
          },
        }),
        timeoutMs
      );

      const text = response.text?.trim();
      if (!text) {
        throw new AppError("Gemini returned an empty response.", 502, "AI_EMPTY_RESPONSE");
      }
      return text;
    } catch (err) {
      throw mapGeminiError(err);
    }
  }

  return {
    model,
    isConfigured,
    generateText,
  };
}
