/**
 * Request coalescing (Ch.15): the same request from the same student while the first is still running
 * (a double tap, an app retry) waits for the first one — one model call, one charge, one answer.
 * Per instance: a different serverless instance can't see it (good enough for double taps on one connection).
 */
const inflight = new Map<string, Promise<unknown>>();

export async function coalesce<T>(key: string, run: () => Promise<T>): Promise<{ value: T; shared: boolean }> {
  const running = inflight.get(key) as Promise<T> | undefined;
  if (running) return { value: await running, shared: true };
  const p = run();
  inflight.set(key, p);
  try {
    return { value: await p, shared: false };
  } finally {
    if (inflight.get(key) === p) inflight.delete(key);
  }
}
export const _inflightSize = () => inflight.size;
