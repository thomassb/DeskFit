import { invoke } from "@tauri-apps/api/core";
import type {
  AlertPayload,
  AnalyticsResponse,
  Exercise,
  PauseMode,
  PauseState,
  SettingsResponse,
} from "./types";

export async function listExercises(): Promise<Exercise[]> {
  return invoke("list_exercises");
}

export async function upsertExercise(exercise: Exercise): Promise<Exercise> {
  return invoke("upsert_exercise", { exercise });
}

export async function deleteExercise(id: string): Promise<void> {
  return invoke("delete_exercise", { id });
}

export async function recordOutcome(
  exerciseId: string,
  outcome: "completed" | "dismissed" | "snoozed",
  snoozeMinutes?: number,
): Promise<void> {
  return invoke("record_outcome", {
    exerciseId,
    outcome,
    snoozeMinutes,
  });
}

export async function getCurrentAlert(label: string): Promise<AlertPayload | null> {
  return invoke("get_current_alert", { label });
}

export async function getAnalytics(): Promise<AnalyticsResponse> {
  return invoke("analytics");
}

export async function getSettings(): Promise<SettingsResponse> {
  return invoke("get_settings");
}

export async function setStartOnStartup(enabled: boolean): Promise<void> {
  return invoke("set_start_on_startup", { enabled });
}

export async function setGlobalAlertType(alertType: "small" | "fullscreen"): Promise<"small" | "fullscreen"> {
  return invoke("set_global_alert_type", { alertType });
}

export async function setPauseMode(mode: PauseMode): Promise<PauseState> {
  return invoke("set_pause_mode", { mode });
}

export async function resetAnalyticsHistory(): Promise<void> {
  return invoke("reset_analytics_history");
}

export async function playAlertSound(): Promise<void> {
  return invoke("play_alert_sound");
}
