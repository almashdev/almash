"use client";

import { useState, useEffect } from "react";

interface Tool {
  id: string;
  name: string;
  url: string | null;
  category: string | null;
  description: string | null;
  is_paid: boolean;
  monthly_cost: number | null;
  notes: string | null;
  created_at: string;
}

const CATEGORIES = [
  "AI", "Hosting", "Design", "Email", "Database",
  "Storage", "Business", "Dev Tools", "Marketing", "Other",
];

const EMPTY_FORM = {
  name: "",
  url: "",
  category: "",
  description: "",
  is_paid: false,
  monthly_cost: "",
  notes: "",
};

export default function ToolsPage() {
  const [tools, setTools] = useState<Tool[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "paid" | "free">("all");
  const [selectedTool, setSelectedTool] = useState<Tool | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function fetchTools() {
    setLoading(true);
    const res = await fetch("/api/admin/tools");
    const data = await res.json();
    setTools(data.tools ?? []);
    setLoading(false);
  }

  useEffect(() => { fetchTools(); }, []);

  function openTool(tool: Tool) {
    setSelectedTool(tool);
    setIsNew(false);
    setForm({
      name: tool.name,
      url: tool.url ?? "",
      category: tool.category ?? "",
      description: tool.description ?? "",
      is_paid: tool.is_paid,
      monthly_cost: tool.monthly_cost != null ? String(tool.monthly_cost) : "",
      notes: tool.notes ?? "",
    });
    setSaveMsg("");
  }

  function openNew() {
    setSelectedTool(null);
    setIsNew(true);
    setForm(EMPTY_FORM);
    setSaveMsg("");
  }

  function closePanel() {
    setSelectedTool(null);
    setIsNew(false);
  }

  async function handleSave() {
    setSaving(true);
    setSaveMsg("");

    const payload = {
      name: form.name,
      url: form.url || null,
      category: form.category || null,
      description: form.description || null,
      is_paid: form.is_paid,
      monthly_cost: form.monthly_cost ? parseFloat(form.monthly_cost) : null,
      notes: form.notes || null,
    };

    if (isNew) {
      const res = await fetch("/api/admin/tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveMsg("Added");
        setIsNew(false);
        setSelectedTool(data.tool);
        await fetchTools();
      } else {
        setSaveMsg(data.error ?? "Error");
      }
    } else if (selectedTool) {
      const res = await fetch("/api/admin/tools", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selectedTool.id, ...payload }),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveMsg("Saved");
        setSelectedTool(data.tool);
        await fetchTools();
      } else {
        setSaveMsg(data.error ?? "Error");
      }
    }

    setSaving(false);
    setTimeout(() => setSaveMsg(""), 3000);
  }

  async function handleDelete() {
    if (!selectedTool || !confirm(`Delete "${selectedTool.name}"?`)) return;
    setDeleting(true);
    await fetch("/api/admin/tools", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selectedTool.id }),
    });
    closePanel();
    await fetchTools();
    setDeleting(false);
  }

  const filtered = tools.filter((t) => {
    if (filter === "paid") return t.is_paid;
    if (filter === "free") return !t.is_paid;
    return true;
  });

  const grouped: Record<string, Tool[]> = {};
  for (const t of filtered) {
    const cat = t.category ?? "Other";
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(t);
  }

  const paidTools = tools.filter((t) => t.is_paid);
  const totalCost = paidTools
    .filter((t) => t.monthly_cost != null)
    .reduce((sum, t) => sum + (t.monthly_cost ?? 0), 0);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">Tools</h1>
          <p className="text-zinc-400 text-sm">
            {tools.length} tool{tools.length !== 1 ? "s" : ""} · {paidTools.length} paid
            {totalCost > 0 && (
              <span className="text-zinc-500"> · ~${totalCost.toFixed(0)}/mo tracked</span>
            )}
          </p>
        </div>
        <button
          onClick={openNew}
          className="bg-white text-zinc-900 text-xs font-medium px-3 py-1.5 rounded-lg hover:bg-zinc-100 transition-colors"
        >
          + Add tool
        </button>
      </div>

      {/* Filter bar */}
      <div className="flex gap-2">
        {(["all", "paid", "free"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs capitalize transition-colors ${
              filter === f
                ? "bg-zinc-700 text-white"
                : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            {f === "all" ? `All (${tools.length})` : f === "paid" ? `Paid (${tools.filter((t) => t.is_paid).length})` : `Free (${tools.filter((t) => !t.is_paid).length})`}
          </button>
        ))}
      </div>

      <div className="flex gap-4">
        {/* Tool grid */}
        <div className="flex-1 space-y-4">
          {loading && (
            <p className="text-zinc-500 text-sm">Loading…</p>
          )}
          {!loading && filtered.length === 0 && (
            <p className="text-zinc-500 text-sm">No tools found.</p>
          )}
          {Object.entries(grouped)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([category, items]) => (
              <div key={category}>
                <p className="text-xs text-zinc-500 uppercase tracking-wider mb-2">{category}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {items.map((tool) => (
                    <button
                      key={tool.id}
                      onClick={() => openTool(tool)}
                      className={`bg-zinc-900 border rounded-xl p-4 text-left transition-colors hover:border-zinc-600 ${
                        selectedTool?.id === tool.id
                          ? "border-zinc-600 ring-1 ring-zinc-600"
                          : "border-zinc-800"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{tool.name}</p>
                          {tool.description && (
                            <p className="text-xs text-zinc-500 mt-0.5 truncate">{tool.description}</p>
                          )}
                        </div>
                        <span
                          className={`text-xs px-1.5 py-0.5 rounded-full shrink-0 ${
                            tool.is_paid
                              ? "bg-yellow-500/20 text-yellow-400"
                              : "bg-green-500/20 text-green-400"
                          }`}
                        >
                          {tool.is_paid ? "Paid" : "Free"}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 mt-2">
                        {tool.url && (
                          <a
                            href={tool.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-xs text-zinc-500 hover:text-zinc-300 underline transition-colors truncate"
                          >
                            Open ↗
                          </a>
                        )}
                        {tool.monthly_cost != null && (
                          <span className="text-xs text-zinc-500">
                            ${tool.monthly_cost}/mo
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
        </div>

        {/* Detail panel */}
        {(selectedTool || isNew) && (
          <div className="w-80 flex-shrink-0 bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
              <span className="text-sm font-medium text-white">
                {isNew ? "New Tool" : selectedTool?.name}
              </span>
              <div className="flex items-center gap-2">
                {saveMsg && (
                  <span
                    className={`text-xs ${
                      saveMsg === "Saved" || saveMsg === "Added"
                        ? "text-green-400"
                        : "text-red-400"
                    }`}
                  >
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
                <button
                  onClick={closePanel}
                  className="text-zinc-500 hover:text-white text-xs transition-colors"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <Field label="Name *">
                <input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Tool name"
                  className={inputCls}
                />
              </Field>
              <Field label="URL">
                <input
                  value={form.url}
                  onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
                  placeholder="https://..."
                  className={inputCls}
                />
              </Field>
              <Field label="Category">
                <select
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  className={inputCls}
                >
                  <option value="">— Select —</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Description">
                <input
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="What it does"
                  className={inputCls}
                />
              </Field>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_paid}
                  onChange={(e) => setForm((f) => ({ ...f, is_paid: e.target.checked }))}
                  className="w-4 h-4 rounded"
                />
                <span className="text-sm text-zinc-300">Paid subscription</span>
              </label>
              {form.is_paid && (
                <Field label="Monthly cost ($)">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.monthly_cost}
                    onChange={(e) => setForm((f) => ({ ...f, monthly_cost: e.target.value }))}
                    placeholder="0.00"
                    className={inputCls}
                  />
                </Field>
              )}
              <Field label="Notes">
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  rows={3}
                  placeholder="Any notes..."
                  className={`${inputCls} resize-none`}
                />
              </Field>
            </div>

            <div className="p-4 border-t border-zinc-800">
              <button
                onClick={handleSave}
                disabled={saving || !form.name}
                className="w-full bg-white text-zinc-900 text-sm font-medium py-2 rounded-lg hover:bg-zinc-100 disabled:opacity-50 transition-colors"
              >
                {saving ? "Saving…" : isNew ? "Add Tool" : "Save Changes"}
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
