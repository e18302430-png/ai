/**
 * Test-only stand-in for the Supabase client: every query is recorded as { table, op, value, filters },
 * and the test decides each answer with `answer(q)`. Any builder method (eq, in, order, range…) chains.
 */
export type Q = { table: string; op: string; value?: unknown; filters: [string, ...unknown[]][]; range?: [number, number] };
export type Res = { data?: unknown; error?: { message: string } | null; count?: number | null };

export function fakeDb(answer: (q: Q) => Res | undefined = () => undefined) {
  const queries: Q[] = [];
  const rpcs: { fn: string; args: Record<string, unknown> }[] = [];
  let rpcAnswer: (fn: string, args: Record<string, unknown>) => Res | undefined = () => undefined;

  const builder = (q: Q): unknown => {
    const p: Record<string, unknown> = {};
    const self = new Proxy(p, {
      get(_t, k: string) {
        if (k === "then") {
          queries.push(q);
          const r = answer(q) ?? {};
          return (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve({ data: null, error: null, count: 0, ...r }).then(ok, bad);
        }
        if (k === "select" && q.op !== "select") return () => builder({ ...q, op: `${q.op}-select` });
        if (k === "range") return (a: number, b: number) => builder({ ...q, range: [a, b] });
        return (...args: unknown[]) => builder({ ...q, filters: [...q.filters, [k, ...args]] });
      },
    });
    return self;
  };

  const db = {
    from: (table: string) => ({
      select: (cols?: string, opts?: unknown) => builder({ table, op: "select", value: cols, filters: opts ? [["opts", opts]] : [] }),
      insert: (v: unknown) => builder({ table, op: "insert", value: v, filters: [] }),
      update: (v: unknown) => builder({ table, op: "update", value: v, filters: [] }),
      upsert: (v: unknown) => builder({ table, op: "upsert", value: v, filters: [] }),
      delete: () => builder({ table, op: "delete", filters: [] }),
    }),
    rpc: (fn: string, args: Record<string, unknown>) => {
      rpcs.push({ fn, args });
      const r = rpcAnswer(fn, args) ?? {};
      return Promise.resolve({ data: null, error: null, ...r });
    },
    storage: { from: () => ({ remove: async () => ({ data: null, error: null }), download: async () => ({ data: null, error: { message: "missing" } }), createSignedUrl: async () => ({ data: null, error: null }) }) },
    auth: { getUser: async () => ({ data: { user: null }, error: { message: "no" } }), admin: {} },
  };
  return {
    db,
    queries,
    rpcs,
    onRpc(f: typeof rpcAnswer) {
      rpcAnswer = f;
    },
    /** The value of the first filter `name` on a query, e.g. has(q, "eq", "status"). */
    has: (q: Q, name: string, ...args: unknown[]) => q.filters.some((f) => f[0] === name && args.every((a, i) => f[i + 1] === a)),
  };
}
