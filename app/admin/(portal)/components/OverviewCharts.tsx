"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

const BRAND_COLORS: Record<string, string> = {
  cleanguys: "#3b82f6",
  almashauto: "#8b5cf6",
  adrunners: "#f59e0b",
  buybackprogram: "#10b981",
  zillions: "#f43f5e",
};

const STATUS_COLORS: Record<string, string> = {
  new: "#3b82f6",
  quoted: "#eab308",
  follow_up_1: "#f97316",
  follow_up_2: "#f97316",
  follow_up_3: "#ef4444",
  closed_won: "#22c55e",
  closed_lost: "#71717a",
};

const STATUS_LABELS: Record<string, string> = {
  new: "New",
  quoted: "Quoted",
  follow_up_1: "Follow-up 1",
  follow_up_2: "Follow-up 2",
  follow_up_3: "Follow-up 3",
  closed_won: "Won",
  closed_lost: "Lost",
};

interface Props {
  perBrand: Record<string, number>;
  perStatus: Record<string, number>;
}

const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: { value: number }[]; label?: string }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white shadow-lg">
        <p className="font-medium">{label}</p>
        <p className="text-zinc-300">{payload[0].value} contact{payload[0].value !== 1 ? "s" : ""}</p>
      </div>
    );
  }
  return null;
};

const BRAND_LABELS: Record<string, string> = {
  cleanguys: "Clean Guys",
  almashauto: "Almash Auto",
  adrunners: "Ad Runners",
  buybackprogram: "BuyBack",
  zillions: "Zillions",
};

export default function OverviewCharts({ perBrand, perStatus }: Props) {
  const brandData = Object.entries(BRAND_LABELS).map(([key, name]) => ({
    name,
    value: perBrand[key] ?? 0,
    color: BRAND_COLORS[key],
  }));

  const statusData = Object.entries(STATUS_LABELS)
    .map(([key, name]) => ({
      name,
      value: perStatus[key] ?? 0,
      color: STATUS_COLORS[key],
    }))
    .filter((d) => d.value > 0);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* Contacts by brand — bar chart */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
        <h2 className="text-sm font-medium text-zinc-300 mb-4">Contacts by Brand</h2>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={brandData} layout="vertical" margin={{ left: 8, right: 16, top: 0, bottom: 0 }}>
            <XAxis type="number" tick={{ fill: "#71717a", fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="name" tick={{ fill: "#a1a1aa", fontSize: 11 }} axisLine={false} tickLine={false} width={72} />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
            <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={20}>
              {brandData.map((entry, i) => (
                <Cell key={i} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Contacts by status — pie chart */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
        <h2 className="text-sm font-medium text-zinc-300 mb-4">Contacts by Status</h2>
        {statusData.length === 0 ? (
          <div className="flex items-center justify-center h-44 text-zinc-600 text-sm">No data yet</div>
        ) : (
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie
                data={statusData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={40}
                outerRadius={65}
                paddingAngle={2}
              >
                {statusData.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value: number, name: string) => [value, name]}
                contentStyle={{ background: "#27272a", border: "1px solid #3f3f46", borderRadius: 8, fontSize: 12, color: "#e4e4e7" }}
              />
              <Legend
                iconType="circle"
                iconSize={8}
                formatter={(value) => <span style={{ color: "#a1a1aa", fontSize: 11 }}>{value}</span>}
              />
            </PieChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
