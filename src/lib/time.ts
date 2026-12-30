/** ISO date (YYYY-MM-DD) for n days ago. */
export function daysAgoDate(n: number): string {
  return new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
}
