import type {
  AiExplainChangeRequest,
  AiExplainChangeResponse,
  AiMediatorChatRequest,
  AiMediatorChatResponse,
  AiMediatorMessage,
  AiPreferenceParseRequest,
  AiPreferenceParseResult,
  AiStatusResponse,
  AiVetoInterpretRequest,
  AiVetoInterpretation,
  CreateRoomRequest,
  FairnessSolveRequest,
  FairnessSolveResponse,
  GeocodeResponse,
  JoinRoomRequest,
  RoomAuthResponse,
  RoomDiscoverAndSolveRequest,
  RoomSnapshot,
  UpdatePreferencesRequest,
  VetoVenueRequest,
} from "@middleground/shared";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/+$/, "");

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiClientError(
      "Unable to reach the MiddleGround backend API. Make sure the server is running.",
      0,
      "NETWORK_ERROR"
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const rawText = await response.text();
  let data: ({ error?: { code?: string; message?: string } } & T) | null = null;

  if (rawText.trim().length > 0) {
    try {
      data = JSON.parse(rawText) as { error?: { code?: string; message?: string } } & T;
    } catch {
      if (response.ok) {
        throw new ApiClientError(
          "Received a malformed JSON response from the server.",
          response.status,
          "MALFORMED_RESPONSE"
        );
      }
      data = null;
    }
  }

  if (!response.ok) {
    const errObj = data && typeof data === "object" && "error" in data ? data.error : undefined;
    throw new ApiClientError(
      errObj?.message || `Request failed with status ${response.status}`,
      response.status,
      errObj?.code || "API_ERROR"
    );
  }

  return data as T;
}

export const api = {
  health: () => requestJson<{ status: "ok"; service: string; timestamp: number }>("/api/health"),

  geocode: (query: string, cityBias = "Bengaluru") =>
    requestJson<GeocodeResponse>("/api/geospatial/geocode", {
      method: "POST",
      body: JSON.stringify({ query, cityBias }),
    }),

  solveFairness: (payload: FairnessSolveRequest) =>
    requestJson<FairnessSolveResponse>("/api/fairness/solve", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createRoom: (payload: CreateRoomRequest) =>
    requestJson<RoomAuthResponse>("/api/rooms", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  joinRoom: (payload: JoinRoomRequest) =>
    requestJson<RoomAuthResponse>("/api/rooms/join", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getRoom: (roomId: string, token: string) =>
    requestJson<RoomSnapshot>(`/api/rooms/${encodeURIComponent(roomId)}`, { method: "GET" }, token),

  updatePreferences: (roomId: string, payload: UpdatePreferencesRequest, token: string) =>
    requestJson<RoomSnapshot>(
      `/api/rooms/${encodeURIComponent(roomId)}/preferences`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
      token
    ),

  vetoVenue: (roomId: string, payload: VetoVenueRequest, token: string) =>
    requestJson<{ room: RoomSnapshot; added: boolean; message: string }>(
      `/api/rooms/${encodeURIComponent(roomId)}/veto`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      token
    ),

  discoverAndSolve: (roomId: string, payload: RoomDiscoverAndSolveRequest, token: string) =>
    requestJson<RoomSnapshot>(
      `/api/rooms/${encodeURIComponent(roomId)}/discover-and-solve`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      token
    ),

  aiStatus: (roomId: string, token: string) =>
    requestJson<AiStatusResponse>(
      `/api/rooms/${encodeURIComponent(roomId)}/ai/status`,
      { method: "GET" },
      token
    ),

  aiHistory: (roomId: string, token: string) =>
    requestJson<{ roomId: string; messages: AiMediatorMessage[] }>(
      `/api/rooms/${encodeURIComponent(roomId)}/ai/history`,
      { method: "GET" },
      token
    ),

  aiParsePreferences: (roomId: string, payload: AiPreferenceParseRequest, token: string) =>
    requestJson<AiPreferenceParseResult>(
      `/api/rooms/${encodeURIComponent(roomId)}/ai/parse-preferences`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      token
    ),

  aiInterpretVeto: (roomId: string, payload: AiVetoInterpretRequest, token: string) =>
    requestJson<AiVetoInterpretation>(
      `/api/rooms/${encodeURIComponent(roomId)}/ai/interpret-veto`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      token
    ),

  aiChat: (roomId: string, payload: AiMediatorChatRequest, token: string) =>
    requestJson<AiMediatorChatResponse>(
      `/api/rooms/${encodeURIComponent(roomId)}/ai/chat`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      token
    ),

  aiExplainChange: (roomId: string, payload: AiExplainChangeRequest, token: string) =>
    requestJson<AiExplainChangeResponse>(
      `/api/rooms/${encodeURIComponent(roomId)}/ai/explain-change`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      token
    ),
};
