import { formatSchedule } from "../constants";
import type { Exercise } from "../types";

interface ExerciseListProps {
  exercises: Exercise[];
  onEdit: (exercise: Exercise) => void;
  onToggleEnabled: (exercise: Exercise) => void;
  onDelete: (id: string) => void;
}

export function ExerciseList({ exercises, onEdit, onToggleEnabled, onDelete }: ExerciseListProps) {
  return (
    <div className="rounded-2xl border border-orange-200 bg-stone-50 p-5 shadow-sm">
      <h3 className="text-lg font-semibold text-slate-900">Configured Exercises</h3>
      <div className="mt-4 space-y-3">
        {exercises.map((exercise) => (
          <article
            className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4 lg:flex-row lg:items-start lg:justify-between"
            key={exercise.id}
          >
            <div>
              <h4 className="text-base font-semibold text-slate-900">{exercise.name}</h4>
              <p className="mt-1 text-sm text-slate-700">{exercise.description}</p>
              <p className="mt-2 text-xs font-medium text-slate-600">
                {exercise.enabled ? "Enabled" : "Disabled"}
              </p>
              <ul className="mt-2 space-y-1 text-xs text-slate-700">
                {exercise.schedules.map((schedule, idx) => (
                  <li key={idx}>{formatSchedule(schedule)}</li>
                ))}
              </ul>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => onToggleEnabled(exercise)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
              >
                {exercise.enabled ? "Disable" : "Enable"}
              </button>
              <button
                onClick={() => onEdit(exercise)}
                className="rounded-lg border border-orange-800 bg-orange-700 px-3 py-2 text-xs font-semibold text-white"
              >
                Edit
              </button>
              <button
                onClick={() => onDelete(exercise.id)}
                className="rounded-lg border border-slate-800 bg-slate-700 px-3 py-2 text-xs font-semibold text-white"
              >
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
