"use client";

import { useState, useEffect } from "react";

const BRAND_LABELS: Record<string, string> = {
  cleanguys: "Clean Guys",
  almashauto: "Almash Auto",
  adrunners: "Ad Runners",
  buybackprogram: "BuyBack Program",
  zillions: "Zillions",
};

const EMAIL_TYPES = [
  { key: "confirmation", label: "Confirmation", desc: "Sent immediately on form submit" },
  { key: "follow_up_12h", label: "Follow-up (12h)", desc: "Sent 12 hours after no response" },
  { key: "follow_up_1", label: "Follow-up 1", desc: "Day 3" },
  { key: "follow_up_2", label: "Follow-up 2", desc: "Day 7" },
  { key: "follow_up_3", label: "Follow-up 3", desc: "Day 14" },
  { key: "marketing", label: "Marketing", desc: "Bi-monthly brand marketing" },
  { key: "cross_brand", label: "Cross-brand", desc: "Cross-brand marketing rotation" },
  { key: "notify", label: "Notify", desc: "Transactional notifications" },
];

interface Template {
  id: string;
  source: string;
  email_type: string;
  subject: string;
  html_body: string;
  updated_at: string;
}

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSource, setSelectedSource] = useState("cleanguys");
  const [selectedType, setSelectedType] = useState("confirmation");
  const [editing, setEditing] = useState<{ subject: string; html_body: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    fetch("/api/admin/templates")
      .then((r) => r.json())
      .then((data) => { setTemplates(data.templates ?? []); setLoading(false); });
  }, []);

  const current = templates.find((t) => t.source === selectedSource && t.email_type === selectedType);

  function startEdit() {
    setEditing({
      subject: current?.subject ?? "",
      html_body: current?.html_body ?? "",
    });
    setSaveMsg("");
  }

  function cancelEdit() {
    setEditing(null);
    setSaveMsg("");
  }

  async function handleSave() {
    if (!editing) return;
    setSaving(true);
    setSaveMsg("");
    const res = await fetch("/api/admin/templates", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: selectedSource, email_type: selectedType, ...editing }),
    });
    if (res.ok) {
      const saved = await res.json();
      setTemplates((prev) => {
        const idx = prev.findIndex((t) => t.source === selectedSource && t.email_type === selectedType);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [...prev, saved];
      });
      setEditing(null);
      setSaveMsg("Saved");
      setTimeout(() => setSaveMsg(""), 2000);
    } else {
      setSaveMsg("Error saving");
    }
    setSaving(false);
  }

  const typeInfo = EMAIL_TYPES.find((t) => t.key === selectedType);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-white">Email Templates</h1>
        <p className="text-zinc-400 text-sm mt-0.5">Edit per-brand, per-type email templates. Variables: <code className="text-zinc-300 text-xs bg-zinc-800 px-1 py-0.5 rounded">{"{{name}}"}</code>, <code className="text-zinc-300 text-xs bg-zinc-800 px-1 py-0.5 rounded">{"{{brandName}}"}</code>, <code className="text-zinc-300 text-xs bg-zinc-800 px-1 py-0.5 rounded">{"{{inquiry_block}}"}</code></p>
      </div>

      <div className="flex flex-wrap gap-3">
        {/* Brand selector */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 w-44 shrink-0">
          <p className="text-xs text-zinc-500 uppercase tracking-wider mb-2">Brand</p>
          <div className="space-y-0.5">
            {Object.entries(BRAND_LABELS).map(([k, v]) => (
              <button
                key={k}
                onClick={() => { setSelectedSource(k); setEditing(null); }}
                className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${selectedSource === k ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white hover:bg-zinc-800/60"}`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        {/* Type selector */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 w-52 shrink-0">
          <p className="text-xs text-zinc-500 uppercase tracking-wider mb-2">Email Type</p>
          <div className="space-y-0.5">
            {EMAIL_TYPES.map((t) => {
              const has = templates.some((tp) => tp.source === selectedSource && tp.email_type === t.key);
              return (
                <button
                  key={t.key}
                  onClick={() => { setSelectedType(t.key); setEditing(null); }}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${selectedType === t.key ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white hover:bg-zinc-800/60"}`}
                >
                  <span className="flex items-center justify-between">
                    {t.label}
                    {has && <span className="w-1.5 h-1.5 rounded-full bg-green-500 shrink-0" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Editor */}
        <div className="flex-1 min-w-0 bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-white font-medium">{BRAND_LABELS[selectedSource]} — {typeInfo?.label}</h2>
              <p className="text-xs text-zinc-500 mt-0.5">{typeInfo?.desc}</p>
              {current && (
                <p className="text-xs text-zinc-600 mt-0.5">Last updated {new Date(current.updated_at).toLocaleDateString()}</p>
              )}
            </div>
            {!editing && (
              <button onClick={startEdit} className="shrink-0 bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm px-3 py-1.5 rounded-lg hover:bg-zinc-700 transition-colors">
                {current ? "Edit" : "Create"}
              </button>
            )}
          </div>

          {loading && <p className="text-zinc-500 text-sm">Loading templates…</p>}

          {!loading && !editing && (
            <div className="space-y-3">
              <div>
                <p className="text-xs text-zinc-500 mb-1">Subject</p>
                <p className="text-sm text-zinc-200 bg-zinc-800 px-3 py-2 rounded-lg">{current?.subject ?? <span className="italic text-zinc-500">No template yet</span>}</p>
              </div>
              {current && (
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <p className="text-xs text-zinc-500">HTML Body</p>
                    <button onClick={() => setPreview((p) => !p)} className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">
                      {preview ? "Show source" : "Preview"}
                    </button>
                  </div>
                  {preview ? (
                    <iframe
                      srcDoc={current.html_body}
                      className="w-full h-64 bg-white rounded-lg border border-zinc-700"
                      sandbox=""
                    />
                  ) : (
                    <pre className="text-xs text-zinc-400 bg-zinc-800 px-3 py-2 rounded-lg overflow-auto max-h-64 whitespace-pre-wrap">{current.html_body}</pre>
                  )}
                </div>
              )}
            </div>
          )}

          {editing && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Subject</label>
                <input
                  value={editing.subject}
                  onChange={(e) => setEditing((ed) => ed ? { ...ed, subject: e.target.value } : ed)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500 transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">HTML Body</label>
                <textarea
                  value={editing.html_body}
                  onChange={(e) => setEditing((ed) => ed ? { ...ed, html_body: e.target.value } : ed)}
                  rows={16}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200 font-mono focus:outline-none focus:border-zinc-500 transition-colors resize-y"
                />
              </div>
              <div className="flex items-center gap-3">
                <button onClick={handleSave} disabled={saving} className="bg-white text-zinc-900 text-sm font-medium px-4 py-2 rounded-lg hover:bg-zinc-100 disabled:opacity-50 transition-colors">
                  {saving ? "Saving…" : "Save Template"}
                </button>
                <button onClick={cancelEdit} className="text-sm text-zinc-400 hover:text-white transition-colors">Cancel</button>
                {saveMsg && <span className={`text-sm ${saveMsg === "Saved" ? "text-green-400" : "text-red-400"}`}>{saveMsg}</span>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
