import type { AnalyticsResponse } from "../types";

interface AnalyticsScreenProps {
  analytics: AnalyticsResponse;
  refreshing: boolean;
  onRefresh: () => void;
}

export function AnalyticsScreen({ analytics, refreshing, onRefresh }: AnalyticsScreenProps) {
  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-slate-900">History and Analytics</h2>
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <article className="rounded-xl border border-orange-300 bg-orange-50 p-4">
          <p className="text-sm font-medium text-amber-900">Weekly Completion Rate</p>
          <p className="mt-1 text-3xl font-bold text-amber-950">{analytics.completionRate.toFixed(1)}%</p>
        </article>
        <article className="rounded-xl border border-slate-300 bg-slate-50 p-4">
          <p className="text-sm font-medium text-slate-800">Completed This Week</p>
          <p className="mt-1 text-3xl font-bold text-slate-950">{analytics.completedWeek}</p>
        </article>
        <article className="rounded-xl border border-stone-300 bg-stone-50 p-4">
          <p className="text-sm font-medium text-stone-800">Total Logged This Week</p>
          <p className="mt-1 text-3xl font-bold text-stone-950">{analytics.totalWeek}</p>
        </article>
      </div>

      <div className="rounded-2xl border border-orange-200 bg-stone-50 p-4 shadow-sm">
        <h3 className="text-lg font-semibold text-slate-900">By Exercise</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-600">
                <th className="px-3 py-2">Exercise</th>
                <th className="px-3 py-2">Completed</th>
                <th className="px-3 py-2">Dismissed</th>
                <th className="px-3 py-2">Snoozed</th>
                <th className="px-3 py-2">Triggered</th>
              </tr>
            </thead>
            <tbody>
              {analytics.byExercise.map((entry) => (
                <tr key={entry.exerciseId} className="border-b border-slate-100">
                  <td className="px-3 py-2 text-slate-900">{entry.exerciseName}</td>
                  <td className="px-3 py-2">{entry.completed}</td>
                  <td className="px-3 py-2">{entry.dismissed}</td>
                  <td className="px-3 py-2">{entry.snoozed}</td>
                  <td className="px-3 py-2">{entry.triggered}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
