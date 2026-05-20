import { useMemo } from "react";
import { emptySchedule } from "../constants";
import { ExerciseForm } from "../components/ExerciseForm";
import { ExerciseList } from "../components/ExerciseList";
import type { Exercise } from "../types";

interface ExercisesScreenProps {
  exercises: Exercise[];
  formExercise: Exercise;
  saving: boolean;
  onFormExerciseChange: (exercise: Exercise) => void;
  onSave: () => void;
  onDelete: (id: string) => void;
  onEditStart: (exercise: Exercise) => void;
  onToggleEnabled: (exercise: Exercise) => void;
  onCancelEdit: () => void;
}

export function createEmptyExercise(): Exercise {
  return {
    id: "",
    name: "",
    description: "",
    schedules: [emptySchedule()],
    enabled: true,
  };
}

export function ExercisesScreen({
  exercises,
  formExercise,
  saving,
  onFormExerciseChange,
  onSave,
  onDelete,
  onEditStart,
  onToggleEnabled,
  onCancelEdit,
}: ExercisesScreenProps) {
  const isEditing = useMemo(() => formExercise.id.trim().length > 0, [formExercise.id]);

  return (
    <section className="space-y-5">
      <h2 className="text-2xl font-bold text-slate-900">Exercises</h2>
      <div className="grid gap-5 xl:grid-cols-[420px_1fr]">
        <ExerciseList
          exercises={exercises}
          onEdit={onEditStart}
          onToggleEnabled={onToggleEnabled}
          onDelete={onDelete}
        />
        <ExerciseForm
          exercise={formExercise}
          saving={saving}
          isEditing={isEditing}
          onChange={onFormExerciseChange}
          onSubmit={onSave}
          onCancelEdit={onCancelEdit}
        />

      </div>
    </section>
  );
}
