import { useEffect, useState } from "react";
import { deleteExercise, getAnalytics, getSettings, listExercises, upsertExercise } from "../api";
import type { AnalyticsResponse, Exercise, SettingsResponse } from "../types";
import { AnalyticsScreen } from "./AnalyticsScreen";
import { createEmptyExercise, ExercisesScreen } from "./ExercisesScreen";
import { SettingsScreen } from "./SettingsScreen";

type TabKey = "exercises" | "analytics" | "settings";

export function DashboardScreen() {
  const [tab, setTab] = useState<TabKey>("exercises");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [settings, setSettings] = useState<SettingsResponse | null>(null);
  const [formExercise, setFormExercise] = useState<Exercise>(createEmptyExercise());

  async function refreshAll() {
    const [exerciseData, analyticsData, settingsData] = await Promise.all([
      listExercises(),
      getAnalytics(),
      getSettings(),
    ]);
    setExercises(exerciseData);
    setAnalytics(analyticsData);
    setSettings(settingsData);
  }

  useEffect(() => {
    (async () => {
      try {
        await refreshAll();
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function saveExercise() {
    setSaving(true);
    try {
      await upsertExercise(formExercise);
      setFormExercise(createEmptyExercise());
      await refreshAll();
    } finally {
      setSaving(false);
    }
  }

  async function deleteAndRefresh(id: string) {
    await deleteExercise(id);
    await refreshAll();
  }

  async function toggleEnabled(exercise: Exercise) {
    await upsertExercise({ ...exercise, enabled: !exercise.enabled });
    await refreshAll();
  }

  function startEdit(exercise: Exercise) {
    setFormExercise({ ...exercise, schedules: [...exercise.schedules] });
  }

  if (loading || !analytics || !settings) {
    return <div className="grid min-h-screen place-items-center bg-stone-100 text-slate-700">Loading DeskFit...</div>;
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-stone-100 via-orange-50 to-amber-100 text-slate-900">
      <div className="grid min-h-screen lg:grid-cols-[240px_1fr]">
        <aside className="bg-slate-900 px-4 py-5 text-stone-100">
          <h1 className="text-2xl font-bold">DeskFit</h1>
          <nav className="mt-4 gap-2 flex">
            <button
              className={`rounded-lg border px-3 py-2 text-left text-sm font-semibold ${
                tab === "exercises"
                  ? "border-orange-100 bg-stone-100 text-slate-900"
                  : "border-slate-600 bg-transparent text-stone-200"
              }`}
              onClick={() => setTab("exercises")}
            >
              Exercises
            </button>
            <button
              className={`rounded-lg border px-3 py-2 text-left text-sm font-semibold ${
                tab === "analytics"
                  ? "border-orange-100 bg-stone-100 text-slate-900"
                  : "border-slate-600 bg-transparent text-stone-200"
              }`}
              onClick={() => setTab("analytics")}
            >
              History / Analytics
            </button>
            <button
              className={`rounded-lg border px-3 py-2 text-left text-sm font-semibold ${
                tab === "settings"
                  ? "border-orange-100 bg-stone-100 text-slate-900"
                  : "border-slate-600 bg-transparent text-stone-200"
              }`}
              onClick={() => setTab("settings")}
            >
              Settings
            </button>
          </nav>
        </aside>

        <section className="p-5">
          {tab === "exercises" && (
            <ExercisesScreen
              exercises={exercises}
              formExercise={formExercise}
              saving={saving}
              onFormExerciseChange={setFormExercise}
              onSave={() => void saveExercise()}
              onDelete={(id) => void deleteAndRefresh(id)}
              onEditStart={startEdit}
              onToggleEnabled={(exercise) => void toggleEnabled(exercise)}
              onCancelEdit={() => setFormExercise(createEmptyExercise())}
            />
          )}
          {tab === "analytics" && <AnalyticsScreen analytics={analytics} />}
          {tab === "settings" && (
            <SettingsScreen
              settings={settings}
              onSettingsUpdated={(next) => setSettings(next)}
            />
          )}
        </section>
      </div>
    </main>
  );
}
