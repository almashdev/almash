"use client";

import { useState, useEffect, useCallback } from "react";
import { format, startOfMonth, endOfMonth, subMonths } from "date-fns";

const BRANDS = [
  { key: "", label: "All Brands" },
  { key: "cleanguys", label: "Clean Guys" },
  { key: "almashauto", label: "Almash Auto" },
  { key: "adrunners", label: "Ad Runners" },
  { key: "buybackprogram", label: "BuyBack Program" },
  { key: "zillions", label: "Zillions" },
];

const RECORD_TYPES = [
  { key: "income", label: "Income", color: "text-green-400", bg: "bg-green-500/20" },
  { key: "expense", label: "Expense", color: "text-red-400", bg: "bg-red-500/20" },
  { key: "subscription", label: "Subscription", color: "text-yellow-400", bg: "bg-yellow-500/20" },
];

const INCOME_CATEGORIES = ["Service Revenue", "Product Sales", "Consulting", "Other Income"];
const EXPENSE_CATEGORIES = ["Marketing", "Software", "Labor", "Hosting", "Office", "Legal", "Travel", "Other"];

interface FinancialRecord {
  id: string;
  source: string | null;
  record_type: string;
  category: string | null;
  description: string;
  amount: number;
  currency: string;
  date: string;
  reference: string | null;
  notes: string | null;
  created_at: string;
}

const today = new Date();
const EMPTY_FORM = {
  source: "",
  record_type: "expense",
  category: "",
  description: "",
  amount: "",
  currency: "CAD",
  date: format(today, "yyyy-MM-dd"),
  reference: "",
  notes: "",
};

function typeInfo(type: string) {
  return RECORD_TYPES.find((t) => t.key === type) ?? RECORD_TYPES[1];
}

export default function FinancialPage() {
  const [records, setRecords] = useState<FinancialRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterSource, setFilterSource] = useState("");
  const [filterType, setFilterType] = useState("");
  const [monthOffset, setMonthOffset] = useState(0); // 0 = current month
  const [selectedRecord, setSelectedRecord] = useState<FinancialRecord | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");

  const viewMonth = subMonths(today, monthOffset);
  const fromDate = format(startOfMonth(viewMonth), "yyyy-MM-dd");
  const toDate = format(endOfMonth(viewMonth), "yyyy-MM-dd");

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ from: fromDate, to: toDate });
    if (filterSource) params.set("source", filterSource);
    if (filterType) params.set("type", filterType);
    const res = await fetch(`/api/admin/financial?${params}`);
    const data = await res.json();
    setRecords(data.records ?? []);
    setLoading(false);
  }, [fromDate, toDate, filterSource, filterType]);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  const income = records.filter((r) => r.record_type === "income").reduce((s, r) => s + Number(r.amount), 0);
  const expenses = records.filter((r) => r.record_type === "expense").reduce((s, r) => s + Number(r.amount), 0);
  const subscriptions = records.filter((r) => r.record_type === "subscription").reduce((s, r) => s + Number(r.amount), 0);
  const net = income - expenses - subscriptions;

  function fmt(n: number) {
    return `$${Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function openRecord(record: FinancialRecord) {
    setSelectedRecord(record);
    setIsNew(false);
    setForm({
      source: record.source ?? "",
      record_type: record.record_type,
      category: record.category ?? "",
      description: record.description,
      amount: String(record.amount),
      currency: record.currency,
      date: record.date,
      reference: record.reference ?? "",
      notes: record.notes ?? "",
    });
    setSaveMsg("");
  }

  function openNew() {
    setSelectedRecord(null);
    setIsNew(true);
    setForm({ ...EMPTY_FORM, source: filterSource });
    setSaveMsg("");
  }

  function closePanel() {
    setSelectedRecord(null);
    setIsNew(false);
  }

  async function handleSave() {
    setSaving(true);
    setSaveMsg("");
    const payload = {
      source: form.source || null,
      record_type: form.record_type,
      category: form.category || null,
      description: form.description,
      amount: parseFloat(form.amount),
      currency: form.currency,
      date: form.date,
      reference: form.reference || null,
      notes: form.notes || null,
    };

    if (isNew) {
      const res = await fetch("/api/admin/financial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveMsg("Added");
        setIsNew(false);
        setSelectedRecord(data.record);
        await fetchRecords();
      } else {
        setSaveMsg(data.error ?? "Error");
      }
    } else if (selectedRecord) {
      const res = await fetch("/api/admin/financial", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selectedRecord.id, ...payload }),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveMsg("Saved");
        setSelectedRecord(data.record);
        await fetchRecords();
      } else {
        setSaveMsg(data.error ?? "Error");
      }
    }
    setSaving(false);
    setTimeout(() => setSaveMsg(""), 3000);
  }

  async function handleDelete() {
    if (!selectedRecord || !confirm("Delete this record?")) return;
    await fetch("/api/admin/financial", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selectedRecord.id }),
    });
    closePanel();
    await fetchRecords();
  }

  const categories = form.record_type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">Financials</h1>
          <p className="text-zinc-400 text-sm">{format(viewMonth, "MMMM yyyy")}</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setMonthOffset((m) => m + 1)} className="text-zinc-400 hover:text-white px-2 py-1 text-xs transition-colors">← Prev</button>
          {monthOffset > 0 && <button onClick={() => setMonthOffset(0)} className="text-zinc-400 hover:text-white px-2 py-1 text-xs transition-colors">Today</button>}
          <button onClick={() => setMonthOffset((m) => Math.max(0, m - 1))} className={`text-zinc-400 hover:text-white px-2 py-1 text-xs transition-colors ${monthOffset === 0 ? "opacity-30 pointer-events-none" : ""}`}>Next →</button>
          <button onClick={openNew} className="bg-white text-zinc-900 text-xs font-medium px-3 py-1.5 rounded-lg hover:bg-zinc-100 transition-colors ml-2">
            + Add record
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
          <p className="text-xs text-zinc-400 uppercase tracking-wider mb-1">Income</p>
          <p className="text-2xl font-bold text-green-400">{fmt(income)}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
          <p className="text-xs text-zinc-400 uppercase tracking-wider mb-1">Expenses</p>
          <p className="text-2xl font-bold text-red-400">{fmt(expenses)}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
          <p className="text-xs text-zinc-400 uppercase tracking-wider mb-1">Subscriptions</p>
          <p className="text-2xl font-bold text-yellow-400">{fmt(subscriptions)}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
          <p className="text-xs text-zinc-400 uppercase tracking-wider mb-1">Net P&L</p>
          <p className={`text-2xl font-bold ${net >= 0 ? "text-green-400" : "text-red-400"}`}>
            {net < 0 ? "-" : ""}{fmt(net)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {BRANDS.map((b) => (
          <button
            key={b.key}
            onClick={() => setFilterSource(b.key)}
            className={`px-3 py-1.5 rounded-lg text-xs transition-colors ${filterSource === b.key ? "bg-zinc-700 text-white" : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"}`}
          >
            {b.label}
          </button>
        ))}
        <div className="w-px bg-zinc-800 mx-1" />
        <button onClick={() => setFilterType("")} className={`px-3 py-1.5 rounded-lg text-xs transition-colors ${!filterType ? "bg-zinc-700 text-white" : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"}`}>All types</button>
        {RECORD_TYPES.map((t) => (
          <button
            key={t.key}
            onClick={() => setFilterType(filterType === t.key ? "" : t.key)}
            className={`px-3 py-1.5 rounded-lg text-xs transition-colors ${filterType === t.key ? "bg-zinc-700 text-white" : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex gap-4">
        {/* Records table */}
        <div className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          {loading && <p className="text-zinc-500 text-sm p-4">Loading…</p>}
          {!loading && records.length === 0 && (
            <p className="text-zinc-500 text-sm p-8 text-center">No records for this period.</p>
          )}
          {records.length > 0 && (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-800 text-left">
                  <th className="px-4 py-2.5 text-xs text-zinc-500 font-medium">Date</th>
                  <th className="px-4 py-2.5 text-xs text-zinc-500 font-medium">Description</th>
                  <th className="px-4 py-2.5 text-xs text-zinc-500 font-medium hidden md:table-cell">Category</th>
                  <th className="px-4 py-2.5 text-xs text-zinc-500 font-medium hidden md:table-cell">Brand</th>
                  <th className="px-4 py-2.5 text-xs text-zinc-500 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => {
                  const t = typeInfo(r.record_type);
                  return (
                    <tr
                      key={r.id}
                      onClick={() => openRecord(r)}
                      className={`border-b border-zinc-800/50 last:border-0 cursor-pointer transition-colors ${selectedRecord?.id === r.id ? "bg-zinc-800" : "hover:bg-zinc-800/50"}`}
                    >
                      <td className="px-4 py-3 text-zinc-400 text-xs whitespace-nowrap">{format(new Date(r.date), "MMM d")}</td>
                      <td className="px-4 py-3">
                        <p className="text-white truncate max-w-[200px]">{r.description}</p>
                        <span className={`text-xs px-1.5 py-0.5 rounded-full ${t.bg} ${t.color}`}>{t.label}</span>
                      </td>
                      <td className="px-4 py-3 text-zinc-500 text-xs hidden md:table-cell">{r.category ?? "—"}</td>
                      <td className="px-4 py-3 text-zinc-500 text-xs hidden md:table-cell">{BRANDS.find(b => b.key === (r.source ?? ""))?.label ?? "General"}</td>
                      <td className={`px-4 py-3 text-sm font-medium text-right ${t.color}`}>
                        {r.record_type === "income" ? "+" : "-"}{fmt(Number(r.amount))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Detail panel */}
        {(selectedRecord || isNew) && (
          <div className="w-80 flex-shrink-0 bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
              <span className="text-sm font-medium text-white">{isNew ? "New Record" : selectedRecord?.description}</span>
              <div className="flex items-center gap-2">
                {saveMsg && <span className={`text-xs ${saveMsg === "Saved" || saveMsg === "Added" ? "text-green-400" : "text-red-400"}`}>{saveMsg}</span>}
                {!isNew && <button onClick={handleDelete} className="text-xs text-zinc-500 hover:text-red-400 transition-colors">Delete</button>}
                <button onClick={closePanel} className="text-zinc-500 hover:text-white text-xs transition-colors">✕</button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <Field label="Type">
                <div className="flex gap-2">
                  {RECORD_TYPES.map((t) => (
                    <button
                      key={t.key}
                      onClick={() => setForm((f) => ({ ...f, record_type: t.key, category: "" }))}
                      className={`flex-1 text-xs py-1.5 rounded-lg transition-colors border ${form.record_type === t.key ? `${t.bg} ${t.color} border-transparent` : "border-zinc-700 text-zinc-400 hover:text-white"}`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Description *">
                <input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="What is this for?" className={inputCls} />
              </Field>
              <Field label="Amount (CAD) *">
                <input type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} placeholder="0.00" className={inputCls} />
              </Field>
              <Field label="Date *">
                <input type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} className={inputCls} />
              </Field>
              <Field label="Category">
                <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} className={inputCls}>
                  <option value="">— Select —</option>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
              <Field label="Brand">
                <select value={form.source} onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))} className={inputCls}>
                  {BRANDS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                </select>
              </Field>
              <Field label="Reference # (optional)">
                <input value={form.reference} onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))} placeholder="Invoice #, receipt #…" className={inputCls} />
              </Field>
              <Field label="Notes">
                <textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} rows={2} className={`${inputCls} resize-none`} />
              </Field>
            </div>

            <div className="p-4 border-t border-zinc-800">
              <button
                onClick={handleSave}
                disabled={saving || !form.description || !form.amount || !form.date}
                className="w-full bg-white text-zinc-900 text-sm font-medium py-2 rounded-lg hover:bg-zinc-100 disabled:opacity-50 transition-colors"
              >
                {saving ? "Saving…" : isNew ? "Add Record" : "Save Changes"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const inputCls = "w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs text-zinc-400 mb-1">{label}</label>
      {children}
    </div>
  );
}
