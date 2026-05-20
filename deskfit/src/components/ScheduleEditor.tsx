import { weekdayLabels } from "../constants";
import type { ScheduleTime } from "../types";

interface ScheduleEditorProps {
  schedules: ScheduleTime[];
  onChange: (schedules: ScheduleTime[]) => void;
}

export function ScheduleEditor({ schedules, onChange }: ScheduleEditorProps) {
  return (
    <div className="space-y-3">
      {schedules.map((schedule, idx) => (
        <div key={idx} className="rounded-xl border border-slate-300 bg-slate-50 p-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-medium text-slate-700">
              Hour
              <input
                type="number"
                min={0}
                max={23}
                value={schedule.hour}
                onChange={(e) => {
                  const next = [...schedules];
                  next[idx] = { ...next[idx], hour: Number(e.currentTarget.value) };
                  onChange(next);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Minute
              <input
                type="number"
                min={0}
                max={59}
                value={schedule.minute}
                onChange={(e) => {
                  const next = [...schedules];
                  next[idx] = { ...next[idx], minute: Number(e.currentTarget.value) };
                  onChange(next);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-2">
            {weekdayLabels.map((label, day) => {
              const isActive = schedule.days.includes(day);
              return (
                <button
                  type="button"
                  key={label}
                  className={`rounded-md border px-2 py-1 text-xs font-medium ${
                    isActive
                      ? "border-amber-600 bg-amber-500 text-white"
                      : "border-slate-300 bg-white text-slate-700"
                  }`}
                  onClick={() => {
                    const next = [...schedules];
                    const daySet = new Set(next[idx].days);
                    if (daySet.has(day)) {
                      daySet.delete(day);
                    } else {
                      daySet.add(day);
                    }
                    next[idx] = { ...next[idx], days: [...daySet].sort((a, b) => a - b) };
                    onChange(next);
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
