import type { AnalyticsResponse } from "../types";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface AnalyticsScreenProps {
  analytics: AnalyticsResponse;
  refreshing: boolean;
  onRefresh: () => void;
}

export function AnalyticsScreen({ analytics, refreshing, onRefresh }: AnalyticsScreenProps) {
  // Prepare data for the exercise performance chart
  const exercisePerformanceData = analytics.byExercise.map((entry) => ({
    name: entry.exerciseName,
    completed: entry.completed,
    dismissed: entry.dismissed,
    snoozed: entry.snoozed,
    triggered: entry.triggered,
  }));

  // Prepare data for the recent activity chart (group logs by day)
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const activityData: { day: string; completed: number; dismissed: number; snoozed: number }[] = [0, 1, 2, 3, 4, 5, 6].map(
    (dayIndex) => ({
      day: days[dayIndex],
      completed: 0,
      dismissed: 0,
      snoozed: 0,
    }),
  );

  analytics.recentLogs.forEach((log) => {
    const date = new Date(log.timestamp);
    const dayIndex = date.getDay();
    switch (log.outcome) {
      case "completed":
        activityData[dayIndex].completed += 1;
        break;
      case "dismissed":
        activityData[dayIndex].dismissed += 1;
        break;
      case "snoozed":
        activityData[dayIndex].snoozed += 1;
        break;
    }
  });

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
          <p className="mt-1 text-3xl font-bold text-amber-500">{analytics.completionRate.toFixed(1)}%</p>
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

      <div className="grid gap-5 md:grid-cols-2">
        {/* Exercise Performance Chart */}
        <div className="rounded-2xl border border-orange-200 bg-stone-50 p-4 shadow-sm">
          <h3 className="text-lg font-semibold text-slate-900 mb-3">Exercise Performance</h3>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={exercisePerformanceData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="name" stroke="#6b7280" tick={{ fontSize: 12 }} />
                <YAxis stroke="#6b7280" tick={{ fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "white",
                    border: "1px solid #e5e7eb",
                    borderRadius: "8px",
                  }}
                  cursor={{ fill: "#f3f4f6" }}
                />
                <Bar dataKey="completed" name="Completed" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="dismissed" name="Dismissed" fill="#fbbf24" radius={[4, 4, 0, 0]} />
                <Bar dataKey="snoozed" name="Snoozed" fill="#6b7280" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Activity Chart */}
        <div className="rounded-2xl border border-orange-200 bg-stone-50 p-4 shadow-sm">
          <h3 className="text-lg font-semibold text-slate-900 mb-3">Recent Activity</h3>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activityData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="day" stroke="#6b7280" tick={{ fontSize: 12 }} />
                <YAxis stroke="#6b7280" tick={{ fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "white",
                    border: "1px solid #e5e7eb",
                    borderRadius: "8px",
                  }}
                  cursor={{ fill: "#f3f4f6" }}
                />
                <Bar dataKey="completed" name="Completed" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="dismissed" name="Dismissed" fill="#fbbf24" radius={[4, 4, 0, 0]} />
                <Bar dataKey="snoozed" name="Snoozed" fill="#6b7280" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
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