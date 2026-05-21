import { useEffect, useState } from "react";
import { deleteExercise, getAnalytics, getSettings, listExercises, upsertExercise } from "../api";
import type { AnalyticsResponse, Exercise, SettingsResponse } from "../types";
import { AnalyticsScreen } from "./AnalyticsScreen";
import { createEmptyExercise, ExercisesScreen } from "./ExercisesScreen";
import { OverviewScreen } from "./OverviewScreen";
import { SettingsScreen } from "./SettingsScreen";

type TabKey = "dashboard" | "exercises" | "analytics" | "settings";

export function DashboardScreen() {
  const [tab, setTab] = useState<TabKey>("dashboard");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [analyticsRefreshing, setAnalyticsRefreshing] = useState(false);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [settings, setSettings] = useState<SettingsResponse | null>(null);
  const [formExercise, setFormExercise] = useState<Exercise>(createEmptyExercise());

  async function refreshAnalyticsOnly() {
    setAnalyticsRefreshing(true);
    try {
      const analyticsData = await getAnalytics();
      setAnalytics(analyticsData);
    } finally {
      setAnalyticsRefreshing(false);
    }
  }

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

  useEffect(() => {
    if (tab !== "analytics") {
      return;
    }
    void refreshAnalyticsOnly();
  }, [tab]);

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
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col">
        <header className="h-16 shrink-0 border-b border-slate-200/70 bg-slate-900 px-4 text-stone-100">
          <div className="flex h-full items-center justify-between gap-4">
            <h1 className="text-2xl font-bold leading-none">DeskFit</h1>
            <nav className="flex items-center gap-2">
              <button
                className={`rounded-lg border px-3 py-2 text-sm font-semibold leading-none ${
                  tab === "dashboard"
                    ? "border-orange-100 bg-stone-100 text-slate-900"
                    : "border-slate-600 bg-transparent text-stone-200"
                }`}
                onClick={() => setTab("dashboard")}
              >
                Dashboard
              </button>
                          <button
                className={`rounded-lg border px-3 py-2 text-sm font-semibold leading-none ${
                tab === "analytics"
                  ? "border-orange-100 bg-stone-100 text-slate-900"
                  : "border-slate-600 bg-transparent text-stone-200"
              }`}
              onClick={() => setTab("analytics")}
            >
              History / Analytics
            </button>
            <button
                className={`rounded-lg border px-3 py-2 text-sm font-semibold leading-none ${
                tab === "exercises"
                  ? "border-orange-100 bg-stone-100 text-slate-900"
                  : "border-slate-600 bg-transparent text-stone-200"
              }`}
              onClick={() => setTab("exercises")}
            >
              Exercises
            </button>
            <button
                className={`rounded-lg border px-3 py-2 text-sm font-semibold leading-none ${
                tab === "settings"
                  ? "border-orange-100 bg-stone-100 text-slate-900"
                  : "border-slate-600 bg-transparent text-stone-200"
              }`}
              onClick={() => setTab("settings")}
            >
              Settings
            </button>

          </nav>
          </div>
        </header>

        <section className="flex-1 overflow-y-auto p-5">
          {tab === "dashboard" && <OverviewScreen exercises={exercises} />}
          {tab === "analytics" && (
            <AnalyticsScreen
              analytics={analytics}
              refreshing={analyticsRefreshing}
              onRefresh={() => void refreshAnalyticsOnly()}
            />
          )}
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
