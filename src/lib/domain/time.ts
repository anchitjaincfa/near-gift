import {DomainError} from "./errors";
export interface ServiceWindowDecision {
  readonly open: boolean;
  readonly localWeekday: string;
  readonly localTime: string;
  readonly reason: "before_cutoff" | "after_cutoff" | "closed_day";
}
export function evaluateServiceWindow(
  now: Date, timeZone: string, cutoffLocalTime: string,
  closedWeekdays: readonly string[] = ["Sun"],
): ServiceWindowDecision {
  const match = /^(\d{2}):(\d{2})$/.exec(cutoffLocalTime);
  if (!match) throw new DomainError("entity_invariant_failed", "cutoffLocalTime must be HH:mm");
  const cutoffHour = Number(match[1]);
  const cutoffMinute = Number(match[2]);
  if (cutoffHour > 23 || cutoffMinute > 59 || !Number.isFinite(now.getTime())) {
    throw new DomainError("entity_invariant_failed", "invalid service-window input");
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, weekday: "short", hour: "2-digit", minute: "2-digit",
    second: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find(part => part.type === type)?.value ?? "";
  const weekday = get("weekday");
  const localTime = `${get("hour")}:${get("minute")}:${get("second")}`;
  if (closedWeekdays.includes(weekday)) return {open: false, localWeekday: weekday, localTime, reason: "closed_day"};
  const hour = Number(get("hour"));
  const minute = Number(get("minute"));
  const second = Number(get("second"));
  const open = hour * 3600 + minute * 60 + second <= cutoffHour * 3600 + cutoffMinute * 60;
  return {open, localWeekday: weekday, localTime, reason: open ? "before_cutoff" : "after_cutoff"};
}