export type FetchLike = typeof fetch;

export class ProviderRequestError extends Error {
  public readonly provider: string;
  public readonly statusCode: number | null;
  public readonly isTimeout: boolean;

  constructor(
    provider: string,
    message: string,
    options?: { statusCode?: number | null; isTimeout?: boolean }
  ) {
    super(`[${provider}] ${message}`);
    this.name = "ProviderRequestError";
    this.provider = provider;
    this.statusCode = options?.statusCode ?? null;
    this.isTimeout = options?.isTimeout ?? false;
    Object.setPrototypeOf(this, ProviderRequestError.prototype);
  }
}

export async function fetchJsonWithTimeout(
  provider: string,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  fetchImpl: FetchLike = fetch
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(url, {
      ...init,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new ProviderRequestError(
        provider,
        `Request failed with HTTP ${response.status}`,
        { statusCode: response.status }
      );
    }

    try {
      return (await response.json()) as unknown;
    } catch {
      throw new ProviderRequestError(provider, "Malformed JSON response from provider.");
    }
  } catch (err) {
    if (err instanceof ProviderRequestError) {
      throw err;
    }
    if (err instanceof Error && err.name === "AbortError") {
      throw new ProviderRequestError(provider, `Request timed out after ${timeoutMs}ms.`, {
        isTimeout: true,
      });
    }
    const message = err instanceof Error ? err.message : "Unknown network error";
    throw new ProviderRequestError(provider, message);
  } finally {
    clearTimeout(timer);
  }
}
