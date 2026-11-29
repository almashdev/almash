"use client";

import { useState, useEffect } from "react";

const BRANDS = [
  { key: "", label: "All Brands" },
  { key: "cleanguys", label: "Clean Guys" },
  { key: "almashauto", label: "Almash Auto" },
  { key: "adrunners", label: "Ad Runners" },
  { key: "buybackprogram", label: "BuyBack Program" },
  { key: "zillions", label: "Zillions" },
];

const GOAL_TYPES = [
  { key: "leads", label: "Leads (new contacts)", unit: "contacts" },
  { key: "closed_won", label: "Closed Won", unit: "deals" },
  { key: "revenue", label: "Revenue ($)", unit: "$" },
  { key: "emails_sent", label: "Emails Sent", unit: "emails" },
  { key: "scrape_leads", label: "Scraped Leads", unit: "leads" },
  { key: "custom", label: "Custom (manual)", unit: "" },
];

const PERIODS = [
  { key: "daily", label: "Daily" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
  { key: "quarterly", label: "Quarterly" },
  { key: "yearly", label: "Yearly" },
  { key: "custom", label: "Custom dates" },
];

interface Goal {
  id: string;
  source: string | null;
  goal_type: string;
  title: string;
  target_value: number;
  current_value: number;
  manual_current: number | null;
  period: string;
  start_date: string | null;
  end_date: string | null;
  notes: string | null;
  created_at: string;
}

const EMPTY_FORM = {
  source: "",
  goal_type: "leads",
  title: "",
  target_value: "",
  manual_current: "",
  period: "monthly",
  start_date: "",
  end_date: "",
  notes: "",
};

function pct(current: number, target: number) {
  if (!target) return 0;
  return Math.min(100, Math.round((current / target) * 100));
}

function fmtValue(val: number, type: string) {
  if (type === "revenue") return `$${val.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  return val.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

function ProgressBar({ pct: p }: { pct: number }) {
  const color = p >= 100 ? "bg-green-500" : p >= 60 ? "bg-blue-500" : p >= 30 ? "bg-yellow-500" : "bg-red-500";
  return (
    <div className="w-full bg-zinc-800 rounded-full h-2 mt-2">
      <div
        className={`${color} h-2 rounded-full transition-all`}
        style={{ width: `${p}%` }}
      />
    </div>
  );
}

export default function GoalsPage() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterSource, setFilterSource] = useState("");
  const [selectedGoal, setSelectedGoal] = useState<Goal | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function fetchGoals(source?: string) {
    setLoading(true);
    const params = source ? `?source=${source}` : "";
    const res = await fetch(`/api/admin/goals${params}`);
    const data = await res.json();
    setGoals(data.goals ?? []);
    setLoading(false);
  }

  useEffect(() => { fetchGoals(filterSource || undefined); }, [filterSource]);

  function openGoal(goal: Goal) {
    setSelectedGoal(goal);
    setIsNew(false);
    setForm({
      source: goal.source ?? "",
      goal_type: goal.goal_type,
      title: goal.title,
      target_value: String(goal.target_value),
      manual_current: goal.manual_current != null ? String(goal.manual_current) : "",
      period: goal.period,
      start_date: goal.start_date ?? "",
      end_date: goal.end_date ?? "",
      notes: goal.notes ?? "",
    });
    setSaveMsg("");
  }

  function openNew() {
    setSelectedGoal(null);
    setIsNew(true);
    setForm(EMPTY_FORM);
    setSaveMsg("");
  }

  function closePanel() {
    setSelectedGoal(null);
    setIsNew(false);
  }

  async function handleSave() {
    setSaving(true);
    setSaveMsg("");

    const payload = {
      source: form.source || null,
      goal_type: form.goal_type,
      title: form.title,
      target_value: parseFloat(form.target_value),
      manual_current: form.manual_current ? parseFloat(form.manual_current) : null,
      period: form.period,
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      notes: form.notes || null,
    };

    if (isNew) {
      const res = await fetch("/api/admin/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveMsg("Created");
        setIsNew(false);
        setSelectedGoal(data.goal);
        await fetchGoals(filterSource || undefined);
      } else {
        setSaveMsg(data.error ?? "Error");
      }
    } else if (selectedGoal) {
      const res = await fetch("/api/admin/goals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selectedGoal.id, ...payload }),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveMsg("Saved");
        setSelectedGoal(data.goal);
        await fetchGoals(filterSource || undefined);
      } else {
        setSaveMsg(data.error ?? "Error");
      }
    }

    setSaving(false);
    setTimeout(() => setSaveMsg(""), 3000);
  }

  async function handleDelete() {
    if (!selectedGoal || !confirm(`Delete "${selectedGoal.title}"?`)) return;
    setDeleting(true);
    await fetch("/api/admin/goals", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selectedGoal.id }),
    });
    closePanel();
    await fetchGoals(filterSource || undefined);
    setDeleting(false);
  }

  const displayGoals = filterSource
    ? goals.filter((g) => g.source === filterSource || g.source === null)
    : goals;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">Goals</h1>
          <p className="text-zinc-400 text-sm">{displayGoals.length} goal{displayGoals.length !== 1 ? "s" : ""} tracked</p>
        </div>
        <button
          onClick={openNew}
          className="bg-white text-zinc-900 text-xs font-medium px-3 py-1.5 rounded-lg hover:bg-zinc-100 transition-colors"
        >
          + New goal
        </button>
      </div>

      {/* Brand filter */}
      <div className="flex flex-wrap gap-2">
        {BRANDS.map((b) => (
          <button
            key={b.key}
            onClick={() => setFilterSource(b.key)}
            className={`px-3 py-1.5 rounded-lg text-xs transition-colors ${
              filterSource === b.key
                ? "bg-zinc-700 text-white"
                : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>

      <div className="flex gap-4">
        {/* Goal cards */}
        <div className="flex-1">
          {loading && <p className="text-zinc-500 text-sm">Loading…</p>}
          {!loading && displayGoals.length === 0 && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center">
              <p className="text-zinc-500 text-sm">No goals yet. Create one to start tracking progress.</p>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {displayGoals.map((goal) => {
              const p = pct(goal.current_value, goal.target_value);
              const typeInfo = GOAL_TYPES.find((t) => t.key === goal.goal_type);
              const brandLabel = BRANDS.find((b) => b.key === (goal.source ?? ""))?.label ?? "All Brands";
              return (
                <button
                  key={goal.id}
                  onClick={() => openGoal(goal)}
                  className={`bg-zinc-900 border rounded-xl p-4 text-left transition-colors hover:border-zinc-600 ${
                    selectedGoal?.id === goal.id ? "border-zinc-600 ring-1 ring-zinc-600" : "border-zinc-800"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <p className="text-sm font-medium text-white leading-snug">{goal.title}</p>
                    <span className={`text-xs font-bold shrink-0 ${p >= 100 ? "text-green-400" : p >= 60 ? "text-blue-400" : p >= 30 ? "text-yellow-400" : "text-red-400"}`}>
                      {p}%
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 mb-1">
                    {fmtValue(goal.current_value, goal.goal_type)} / {fmtValue(goal.target_value, goal.goal_type)} {typeInfo?.unit} · {PERIODS.find(p => p.key === goal.period)?.label}
                  </p>
                  <p className="text-xs text-zinc-600">{typeInfo?.label} · {brandLabel}</p>
                  <ProgressBar pct={p} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Detail / create panel */}
        {(selectedGoal || isNew) && (
          <div className="w-80 flex-shrink-0 bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
              <span className="text-sm font-medium text-white">
                {isNew ? "New Goal" : selectedGoal?.title}
              </span>
              <div className="flex items-center gap-2">
                {saveMsg && (
                  <span className={`text-xs ${saveMsg === "Saved" || saveMsg === "Created" ? "text-green-400" : "text-red-400"}`}>
                    {saveMsg}
                  </span>
                )}
                {!isNew && (
                  <button
                    onClick={handleDelete}
                    disabled={deleting}
                    className="text-xs text-zinc-500 hover:text-red-400 transition-colors disabled:opacity-50"
                  >
                    Delete
                  </button>
                )}
                <button onClick={closePanel} className="text-zinc-500 hover:text-white text-xs transition-colors">✕</button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <Field label="Title *">
                <input
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. 50 new leads this month"
                  className={inputCls}
                />
              </Field>
              <Field label="Goal Type">
                <select
                  value={form.goal_type}
                  onChange={(e) => setForm((f) => ({ ...f, goal_type: e.target.value }))}
                  className={inputCls}
                >
                  {GOAL_TYPES.map((t) => (
                    <option key={t.key} value={t.key}>{t.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Brand">
                <select
                  value={form.source}
                  onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
                  className={inputCls}
                >
                  {BRANDS.map((b) => (
                    <option key={b.key} value={b.key}>{b.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Target">
                <input
                  type="number"
                  value={form.target_value}
                  onChange={(e) => setForm((f) => ({ ...f, target_value: e.target.value }))}
                  placeholder="e.g. 50"
                  className={inputCls}
                />
              </Field>
              {form.goal_type === "custom" && (
                <Field label="Current value (manual)">
                  <input
                    type="number"
                    value={form.manual_current}
                    onChange={(e) => setForm((f) => ({ ...f, manual_current: e.target.value }))}
                    placeholder="0"
                    className={inputCls}
                  />
                </Field>
              )}
              <Field label="Period">
                <select
                  value={form.period}
                  onChange={(e) => setForm((f) => ({ ...f, period: e.target.value }))}
                  className={inputCls}
                >
                  {PERIODS.map((p) => (
                    <option key={p.key} value={p.key}>{p.label}</option>
                  ))}
                </select>
              </Field>
              {form.period === "custom" && (
                <>
                  <Field label="Start date">
                    <input
                      type="date"
                      value={form.start_date}
                      onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="End date">
                    <input
                      type="date"
                      value={form.end_date}
                      onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
                      className={inputCls}
                    />
                  </Field>
                </>
              )}
              <Field label="Notes">
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  rows={2}
                  className={`${inputCls} resize-none`}
                />
              </Field>

              {/* Live progress preview when editing */}
              {selectedGoal && (
                <div className="bg-zinc-800/50 rounded-lg p-3">
                  <div className="flex justify-between text-xs text-zinc-400 mb-1">
                    <span>Current progress</span>
                    <span className="font-medium text-white">{pct(selectedGoal.current_value, selectedGoal.target_value)}%</span>
                  </div>
                  <ProgressBar pct={pct(selectedGoal.current_value, selectedGoal.target_value)} />
                  <p className="text-xs text-zinc-500 mt-1.5">
                    {fmtValue(selectedGoal.current_value, selectedGoal.goal_type)} of {fmtValue(selectedGoal.target_value, selectedGoal.goal_type)} {GOAL_TYPES.find(t => t.key === selectedGoal.goal_type)?.unit}
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-zinc-800">
              <button
                onClick={handleSave}
                disabled={saving || !form.title || !form.target_value}
                className="w-full bg-white text-zinc-900 text-sm font-medium py-2 rounded-lg hover:bg-zinc-100 disabled:opacity-50 transition-colors"
              >
                {saving ? "Saving…" : isNew ? "Create Goal" : "Save Changes"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const inputCls =
  "w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs text-zinc-400 mb-1">{label}</label>
      {children}
    </div>
  );
}
