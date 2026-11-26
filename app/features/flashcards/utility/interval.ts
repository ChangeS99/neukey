const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const MONTH = 30 * DAY;

/** Short label for the time until `iso`, e.g. "1m", "14h", "5d", "2mo". Past times read as "1m". */
export function formatInterval(iso: string, now: number = Date.now()): string {
  const ms = Math.max(0, new Date(iso).getTime() - now);
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / MINUTE))}m`;
  if (ms < DAY) return `${Math.round(ms / HOUR)}h`;
  if (ms < MONTH) return `${Math.round(ms / DAY)}d`;
  return `${Math.round(ms / MONTH)}mo`;
}

/** Relative due text for badges, e.g. "Due now", "Due in 5d". */
export function formatDue(iso: string, now: number = Date.now()): string {
  if (new Date(iso).getTime() <= now) return "Due now";
  return `Due in ${formatInterval(iso, now)}`;
}
