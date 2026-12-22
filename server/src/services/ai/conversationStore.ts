import type { AiMediatorMessage } from "@middleground/shared";

const MAX_TURNS_PER_ROOM = 12;

/**
 * Bounded per-room conversation history isolated by roomId.
 * Older turns are dropped once the window limit is reached.
 */
export function createConversationStore(maxTurns: number = MAX_TURNS_PER_ROOM) {
  const historyByRoom = new Map<string, AiMediatorMessage[]>();

  function getHistory(roomId: string): AiMediatorMessage[] {
    return [...(historyByRoom.get(roomId) ?? [])];
  }

  function append(roomId: string, message: AiMediatorMessage): void {
    const existing = historyByRoom.get(roomId) ?? [];
    const next = [...existing, message].slice(-maxTurns);
    historyByRoom.set(roomId, next);
  }

  function formatForPrompt(roomId: string): string {
    const history = historyByRoom.get(roomId) ?? [];
    if (history.length === 0) return "None";
    return history
      .slice(-6)
      .map((m) => `${m.role === "user" ? "Participant" : "Mediator"} (v${m.roomVersion}): ${m.content}`)
      .join("\n");
  }

  function clear(roomId: string): void {
    historyByRoom.delete(roomId);
  }

  return { getHistory, append, formatForPrompt, clear };
}
