import { emptySchedule } from "../constants";
import type { Exercise } from "../types";
import { ScheduleEditor } from "./ScheduleEditor";

interface ExerciseFormProps {
  exercise: Exercise;
  saving: boolean;
  isEditing: boolean;
  onChange: (next: Exercise) => void;
  onSubmit: () => void;
  onCancelEdit: () => void;
}

export function ExerciseForm({
  exercise,
  saving,
  isEditing,
  onChange,
  onSubmit,
  onCancelEdit,
}: ExerciseFormProps) {
  return (
    <form
      className="rounded-2xl border border-orange-200 bg-stone-50 p-5 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <h3 className="text-lg font-semibold text-slate-900">
        {isEditing ? "Edit Exercise" : "Add Exercise"}
      </h3>

      <div className="mt-4 space-y-3">
        <label className="block text-sm font-medium text-slate-700">
          Exercise Name
          <input
            value={exercise.name}
            onChange={(e) => onChange({ ...exercise, name: e.currentTarget.value })}
            placeholder="Wrist Stretch"
            required
            className="mt-1 w-full rounded-lg border border-orange-200 bg-white px-3 py-2"
          />
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Description
          <textarea
            value={exercise.description}
            onChange={(e) => onChange({ ...exercise, description: e.currentTarget.value })}
            placeholder="Hold each wrist stretch for 30 seconds"
            rows={3}
            className="mt-1 w-full rounded-lg border border-orange-200 bg-white px-3 py-2"
          />
        </label>

        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={exercise.enabled}
            onChange={(e) => onChange({ ...exercise, enabled: e.currentTarget.checked })}
            className="h-4 w-4"
          />
          Exercise enabled
        </label>
      </div>

      <div className="mt-4">
        <ScheduleEditor
          schedules={exercise.schedules}
          onChange={(schedules) => onChange({ ...exercise, schedules })}
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onChange({ ...exercise, schedules: [...exercise.schedules, emptySchedule()] })}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700"
        >
          Add Schedule
        </button>
        {isEditing && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700"
          >
            Cancel Edit
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg border border-orange-800 bg-orange-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {saving ? "Saving..." : isEditing ? "Update Exercise" : "Save Exercise"}
        </button>
      </div>
    </form>
  );
}
