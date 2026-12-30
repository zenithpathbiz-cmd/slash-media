/** ISO date (YYYY-MM-DD) for n days ago. */
export function daysAgoDate(n: number): string {
  return new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
}

/** Today's date in India (YYYY-MM-DD). */
export function todayIST(): string {
  return new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
}

export const nowMs = () => Date.now();
