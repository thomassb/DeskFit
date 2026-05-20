export type AlertType = "small" | "fullscreen";

export interface ScheduleTime {
  hour: number;
  minute: number;
  days: number[];
}

export interface Exercise {
  id: string;
  name: string;
  description: string;
  schedules: ScheduleTime[];
  enabled: boolean;
}

export type Outcome = "triggered" | "completed" | "dismissed" | "snoozed";

export interface ExerciseLog {
  id: string;
  exerciseId: string;
  timestamp: string;
  outcome: Outcome;
}

export interface ExerciseSummary {
  exerciseId: string;
  exerciseName: string;
  completed: number;
  dismissed: number;
  snoozed: number;
  triggered: number;
}

export interface AnalyticsResponse {
  totalWeek: number;
  completedWeek: number;
  completionRate: number;
  byExercise: ExerciseSummary[];
  recentLogs: ExerciseLog[];
}

export interface PauseState {
  untilUnix: number | null;
  indefinite: boolean;
}

export interface SettingsResponse {
  startOnStartup: boolean;
  pause: PauseState;
  globalAlertType: AlertType;
}

export type PauseMode = "OneHour" | "UntilTomorrow" | "Indefinitely" | "Resume";

export interface AlertPayload {
  exercise: Exercise;
  alertType: AlertType;
  triggeredAt: string;
}
