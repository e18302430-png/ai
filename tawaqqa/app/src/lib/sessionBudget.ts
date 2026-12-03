import type { TodayItem } from "./stats";

export function fitSession(tasks: TodayItem[], minutes: number) {
  const selected: TodayItem[] = [];
  const deferred: TodayItem[] = [];
  let remaining = Math.max(0, minutes);
  for (const task of tasks) {
    if (task.done) continue;
    if (task.task.minutes > remaining) {
      deferred.push(task);
    } else {
      selected.push(task);
      remaining -= task.task.minutes;
    }
  }
  return { selected, deferred };
}
