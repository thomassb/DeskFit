import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentAlert, playAlertSound, recordOutcome } from "../api";
import type { AlertPayload } from "../types";

interface AlertScreenProps {
  mode: "small" | "fullscreen";
}

export function AlertScreen({ mode }: AlertScreenProps) {
  const label = mode === "fullscreen" ? "alert_fullscreen" : "alert_small";
  const [payload, setPayload] = useState<AlertPayload | null>(null);

  useEffect(() => {
    void getCurrentAlert(label).then((data) => {
      setPayload(data);
      if (data) {
        void playAlertSound();
      }
    });

    const unlisten = listen<AlertPayload>("deskfit://alert-fired", (event) => {
      const incoming = event.payload;
      if (!incoming) {
        return;
      }
      if (incoming.alertType === mode) {
        setPayload(incoming);
        void playAlertSound();
      }
    });

    return () => {
      void unlisten.then((f) => f());
    };
  }, [label, mode]);

  async function submitAction(action: "completed" | "dismissed" | "snoozed", snoozeMinutes?: number) {
    if (!payload) {
      return;
    }
    await recordOutcome(payload.exercise.id, action, snoozeMinutes);
  }

  return (
    <main
      className={`grid min-h-screen place-items-center ${
        mode === "fullscreen" ? "bg-slate-950/80" : "bg-slate-900/35"
      }`}
    >
      <section className="w-[min(95vw,680px)] rounded-[28px] border-2 border-orange-200 bg-stone-50 p-6 text-center shadow-2xl shadow-slate-950/20">
        <div className="mx-auto mb-4 inline-flex rounded-full border border-orange-300 bg-orange-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-orange-900">
          DeskFit Break
        </div>
        <h2 className="text-3xl font-bold text-slate-900">{payload?.exercise.name ?? "Exercise Reminder"}</h2>
        <p className="mt-2 text-base text-slate-600">
          {payload?.exercise.description ?? "Time to take a movement break."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => void submitAction("completed")}
            className="rounded-lg border border-emerald-800 bg-emerald-700 px-4 py-2 text-sm font-semibold text-white"
          >
            Completed
          </button>
          <button
            onClick={() => void submitAction("snoozed", 5)}
            className="rounded-lg border border-amber-700 bg-amber-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Snooze 5m
          </button>
          <button
            onClick={() => void submitAction("dismissed")}
            className="rounded-lg border border-slate-800 bg-slate-700 px-4 py-2 text-sm font-semibold text-white"
          >
            Dismissed
          </button>
        </div>
      </section>
    </main>
  );
}
