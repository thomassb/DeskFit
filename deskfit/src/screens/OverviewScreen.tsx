import { useEffect, useMemo, useState } from "react";
import type { Exercise, ScheduleTime } from "../types";

interface OverviewScreenProps {
  exercises: Exercise[];
}

interface ExerciseDueItem {
  id: string;
  name: string;
  enabled: boolean;
  nextDue: Date | null;
  countdown: string;
}

function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function formatCountdown(msUntil: number): string {
  const totalSeconds = Math.max(0, Math.floor(msUntil / 1000));
  if (totalSeconds < 60) {
    return "less than a minute";
  }

  const totalMinutes = Math.floor(totalSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes}m`;
  }
  if (minutes === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${minutes}m`;
}

function nextDueFromSchedules(schedules: ScheduleTime[], now: Date): Date | null {
  let earliest: Date | null = null;
  const currentDay = now.getDay();

  for (const schedule of schedules) {
    for (let dayOffset = 0; dayOffset <= 7; dayOffset += 1) {
      const targetWeekday = (currentDay + dayOffset) % 7;
      if (!schedule.days.includes(targetWeekday)) {
        continue;
      }

      const candidate = new Date(now);
      candidate.setSeconds(0, 0);
      candidate.setDate(now.getDate() + dayOffset);
      candidate.setHours(schedule.hour, schedule.minute, 0, 0);

      if (candidate.getTime() < now.getTime()) {
        continue;
      }

      if (!earliest || candidate.getTime() < earliest.getTime()) {
        earliest = candidate;
      }
    }
  }

  return earliest;
}

export function OverviewScreen({ exercises }: OverviewScreenProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const dueItems = useMemo<ExerciseDueItem[]>(() => {
    return exercises
      .map((exercise) => {
        const nextDue = exercise.enabled ? nextDueFromSchedules(exercise.schedules, now) : null;
        return {
          id: exercise.id,
          name: exercise.name,
          enabled: exercise.enabled,
          nextDue,
          countdown: nextDue ? formatCountdown(nextDue.getTime() - now.getTime()) : "Not scheduled",
        };
      })
      .sort((a, b) => {
        if (!a.nextDue && !b.nextDue) return a.name.localeCompare(b.name);
        if (!a.nextDue) return 1;
        if (!b.nextDue) return -1;
        return a.nextDue.getTime() - b.nextDue.getTime();
      });
  }, [exercises, now]);

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Dashboard</h2>
        <p className="mt-1 text-sm text-slate-600">Your next scheduled exercise reminders.</p>
      </div>

      <div className="grid gap-3">
        {dueItems.length === 0 && (
          <article className="rounded-xl border border-slate-300 bg-white p-4 text-slate-700 shadow-sm">
            No exercises yet. Add one in the Exercises tab.
          </article>
        )}

        {dueItems.map((item) => (
          <article
            key={item.id}
            className={`rounded-xl border p-4 shadow-sm ${
              item.enabled
                ? "border-orange-200 bg-white"
                : "border-slate-200 bg-slate-100/70"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-semibold text-slate-900">{item.name || "Unnamed exercise"}</h3>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  item.enabled
                    ? "bg-orange-100 text-orange-900"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {item.enabled ? `In ${item.countdown}` : "Disabled"}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              {item.nextDue ? `Next due: ${formatDateTime(item.nextDue)}` : "No upcoming schedule"}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
