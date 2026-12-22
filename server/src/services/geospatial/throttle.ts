export type ProviderThrottle = <T>(task: () => Promise<T>) => Promise<T>;

/**
 * Serializes requests for a provider and enforces a minimum spacing interval
 * between request starts to respect public API usage policies.
 */
export function createProviderThrottle(minIntervalMs: number): ProviderThrottle {
  let lastRunAt = 0;
  let queue: Promise<void> = Promise.resolve();

  return async <T>(task: () => Promise<T>): Promise<T> => {
    const runTask = async (): Promise<T> => {
      if (minIntervalMs > 0) {
        const now = Date.now();
        const elapsed = now - lastRunAt;
        if (lastRunAt > 0 && elapsed < minIntervalMs) {
          await new Promise<void>((resolve) => {
            setTimeout(resolve, minIntervalMs - elapsed);
          });
        }
      }
      lastRunAt = Date.now();
      return task();
    };

    const resultPromise = queue.then(runTask, runTask);
    queue = resultPromise.then(
      () => undefined,
      () => undefined
    );
    return resultPromise;
  };
}
