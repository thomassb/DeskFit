import type { ScheduleTime } from "./types";

export const weekdayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function formatTime(hour: number, minute: number): string {
  return `${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`;
}

export function formatSchedule(schedule: ScheduleTime): string {
  const days = schedule.days.map((d) => weekdayLabels[d]).join(", ");
  return `${formatTime(schedule.hour, schedule.minute)} (${days})`;
}

export function emptySchedule(): ScheduleTime {
  return {
    hour: 9,
    minute: 0,
    days: [1, 2, 3, 4, 5],
  };
}
