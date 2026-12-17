type TimingState = {
  readonly requestId: string;
  readonly startedAt: number;
  readonly stages: Map<string, number>;
};

const timings = new WeakMap<Request, TimingState>();

/**
 * Tracks only aggregate server-side durations. Request bodies, tokens,
 * identifiers, SQL, and response data are deliberately never recorded.
 */
export function beginRequestTiming(request: Request): void {
  timings.set(request, {
    requestId: crypto.randomUUID(),
    startedAt: performance.now(),
    stages: new Map(),
  });
}

export async function timeRequestStage<T>(
  request: Request,
  name: string,
  operation: () => Promise<T>,
): Promise<T> {
  const startedAt = performance.now();
  try {
    return await operation();
  } finally {
    const timing = timings.get(request);
    if (timing) timing.stages.set(name, (timing.stages.get(name) ?? 0) + performance.now() - startedAt);
  }
}

/** Consumes timing state when a response is built so it cannot leak across requests. */
export function requestTimingHeaders(request: Request): Record<string, string> {
  const timing = timings.get(request);
  if (!timing) return {};

  timings.delete(request);
  const entries: Array<[string, number]> = [
    ["total", performance.now() - timing.startedAt],
    ...Array.from(timing.stages.entries()),
  ];
  return {
    "server-timing": entries
      .map(([name, duration]) => `${name};dur=${Math.max(0, duration).toFixed(1)}`)
      .join(", "),
    "x-sajilo-dental-request-id": timing.requestId,
  };
}
