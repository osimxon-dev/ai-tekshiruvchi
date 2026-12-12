/** Telegram qayta yuborgan update'larni (bir xil update_id) tashlab yuboradi. */
export interface UpdateDeduper {
  /** Birinchi marta ko'rilsa true. */
  firstSeen(updateId: number): boolean;
}

export function createUpdateDeduper(capacity = 2000): UpdateDeduper {
  const seen = new Set<number>();
  return {
    firstSeen(updateId) {
      if (seen.has(updateId)) return false;
      seen.add(updateId);
      if (seen.size > capacity) {
        const oldest = seen.values().next().value;
        if (oldest !== undefined) seen.delete(oldest);
      }
      return true;
    },
  };
}
