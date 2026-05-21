import { useState } from "react";
import { resetAnalyticsHistory, setGlobalAlertType, setPauseMode, setStartOnStartup } from "../api";
import type { AlertType, PauseMode, SettingsResponse } from "../types";

interface SettingsScreenProps {
  settings: SettingsResponse;
  onSettingsUpdated: (next: SettingsResponse) => void;
}

export function SettingsScreen({ settings, onSettingsUpdated }: SettingsScreenProps) {
  const [resetting, setResetting] = useState(false);

  async function pause(mode: PauseMode) {
    const pause = await setPauseMode(mode);
    onSettingsUpdated({ ...settings, pause });
  }

  async function toggleStartup(enabled: boolean) {
    await setStartOnStartup(enabled);
    onSettingsUpdated({ ...settings, startOnStartup: enabled });
  }

  async function changeGlobalAlertType(alertType: AlertType) {
    await setGlobalAlertType(alertType);
    onSettingsUpdated({ ...settings, globalAlertType: alertType });
  }

  async function resetHistory() {
    const confirmed = window.confirm(
      "Reset all analytics/history logs? This cannot be undone.",
    );
    if (!confirmed) {
      return;
    }

    setResetting(true);
    try {
      await resetAnalyticsHistory();
    } finally {
      setResetting(false);
    }
  }

  return (
    <section className="space-y-5">
      <h2 className="text-2xl font-bold text-slate-900">Settings</h2>
      <div className="rounded-2xl border border-orange-200 bg-stone-50 p-5 shadow-sm">
        <div className="space-y-4">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={settings.startOnStartup}
              onChange={(e) => void toggleStartup(e.currentTarget.checked)}
              className="h-4 w-4"
            />
            Start DeskFit on System Startup
          </label>

          <label className="block text-sm font-medium text-slate-700">
            Global Alert Type
            <select
              value={settings.globalAlertType}
              onChange={(e) => void changeGlobalAlertType(e.currentTarget.value as AlertType)}
              className="mt-1 w-full max-w-xs rounded-lg border border-orange-200 bg-white px-3 py-2"
            >
              <option value="small">Small Toast Alert</option>
              <option value="fullscreen">Fullscreen Break Alert</option>
            </select>
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => void pause("OneHour")}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700"
            >
              Pause 1 Hour
            </button>
            <button
              onClick={() => void pause("UntilTomorrow")}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700"
            >
              Pause Until Tomorrow
            </button>
            <button
              onClick={() => void pause("Indefinitely")}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700"
            >
              Pause Indefinitely
            </button>
            <button
              onClick={() => void pause("Resume")}
              className="rounded-lg border border-orange-800 bg-orange-700 px-3 py-2 text-sm font-semibold text-white"
            >
              Resume
            </button>
          </div>

          <p className="text-sm text-slate-700">
            Current Pause: {settings.pause.indefinite
              ? "Indefinite"
              : settings.pause.untilUnix
                ? `Until ${new Date(settings.pause.untilUnix * 1000).toLocaleString()}`
                : "Not Paused"}
          </p>

          <div className="border-t border-slate-200 pt-4">
            <p className="mb-2 text-sm font-medium text-slate-700">Analytics / History</p>
            <button
              onClick={() => void resetHistory()}
              disabled={resetting}
              className="rounded-lg border border-red-700 bg-red-600 px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {resetting ? "Resetting..." : "Reset Analytics / History"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
