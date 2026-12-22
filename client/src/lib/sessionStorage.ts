import type { GuestSessionResponse } from "@middleground/shared";

const STORAGE_KEY = "middleground.guest.session.v1";

export interface StoredClientSession extends GuestSessionResponse {
  roomName?: string;
  city?: string;
  category?: "cafe" | "restaurant";
}

export function saveClientSession(session: StoredClientSession): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota/privacy restrictions.
  }
}

export function loadClientSession(): StoredClientSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredClientSession;
    if (!parsed?.roomId || !parsed?.sessionToken || !parsed?.participantId) {
      return null;
    }
    if (typeof parsed.expiresAt === "number" && parsed.expiresAt <= Date.now()) {
      clearClientSession();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearClientSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage restrictions.
  }
}
