export interface Throttle {
  /** Ruxsat berilsa null, aks holda kutish kerak bo'lgan soniyalar. */
  hit(key: string): number | null;
}

/** Foydalanuvchi bo'yicha fixed-window limit (Gemini chaqiruvlari pullik). */
export function createThrottle(opts: { windowMs: number; max: number; now?: () => number; maxKeys?: number }): Throttle {
  const now = opts.now ?? Date.now;
  const maxKeys = opts.maxKeys ?? 10_000;
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return {
    hit(key) {
      const t = now();
      const b = buckets.get(key);
      if (!b || b.resetAt <= t) {
        if (buckets.size >= maxKeys) for (const [k, old] of buckets) if (old.resetAt <= t) buckets.delete(k);
        buckets.set(key, { count: 1, resetAt: t + opts.windowMs });
        return null;
      }
      b.count++;
      return b.count > opts.max ? Math.ceil((b.resetAt - t) / 1000) : null;
    },
  };
}
