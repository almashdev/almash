"use client";

import { useState, useEffect, useCallback } from "react";

const BRANDS = [
  { key: "cleanguys", label: "Clean Guys" },
  { key: "almashauto", label: "Almash Auto" },
  { key: "adrunners", label: "Ad Runners" },
  { key: "buybackprogram", label: "BuyBack Program" },
  { key: "zillions", label: "Zillions" },
];

const STATUSES = [
  { key: "new", label: "New", color: "bg-blue-500/20 text-blue-400" },
  { key: "contacted", label: "Contacted", color: "bg-yellow-500/20 text-yellow-400" },
  { key: "responded", label: "Responded", color: "bg-green-500/20 text-green-400" },
  { key: "qualified", label: "Qualified", color: "bg-purple-500/20 text-purple-400" },
  { key: "converted", label: "Converted", color: "bg-emerald-500/20 text-emerald-400" },
  { key: "disqualified", label: "Disqualified", color: "bg-zinc-500/20 text-zinc-400" },
];

const OUTREACH_METHODS = ["email", "whatsapp", "instagram", "facebook", "call", "dm", "other"];

interface Lead {
  id: string;
  source: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  website: string | null;
  location: string | null;
  notes: string | null;
  status: string;
  outreach_method: string | null;
  last_contacted_at: string | null;
  created_at: string;
}

const EMPTY_FORM = {
  source: "cleanguys",
  name: "",
  email: "",
  phone: "",
  company: "",
  website: "",
  location: "",
  notes: "",
  status: "new",
  outreach_method: "",
};

function statusInfo(status: string) {
  return STATUSES.find((s) => s.key === status) ?? STATUSES[0];
}

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selectedBrand, setSelectedBrand] = useState("cleanguys");
  const [filterStatus, setFilterStatus] = useState("");
  const [search, setSearch] = useState("");
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [showBulk, setShowBulk] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkMsg, setBulkMsg] = useState("");

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set("source", selectedBrand);
    if (filterStatus) params.set("status", filterStatus);
    if (search) params.set("search", search);
    const res = await fetch(`/api/admin/leads?${params}`);
    const data = await res.json();
    setLeads(data.leads ?? []);
    setTotal(data.total ?? 0);
    setLoading(false);
  }, [selectedBrand, filterStatus, search]);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);

  function openLead(lead: Lead) {
    setSelectedLead(lead);
    setIsNew(false);
    setForm({
      source: lead.source,
      name: lead.name ?? "",
      email: lead.email ?? "",
      phone: lead.phone ?? "",
      company: lead.company ?? "",
      website: lead.website ?? "",
      location: lead.location ?? "",
      notes: lead.notes ?? "",
      status: lead.status,
      outreach_method: lead.outreach_method ?? "",
    });
    setSaveMsg("");
    setShowBulk(false);
  }

  function openNew() {
    setSelectedLead(null);
    setIsNew(true);
    setForm({ ...EMPTY_FORM, source: selectedBrand });
    setSaveMsg("");
    setShowBulk(false);
  }

  function closePanel() {
    setSelectedLead(null);
    setIsNew(false);
    setShowBulk(false);
  }

  async function handleSave() {
    setSaving(true);
    setSaveMsg("");

    const payload = {
      source: form.source,
      name: form.name || null,
      email: form.email || null,
      phone: form.phone || null,
      company: form.company || null,
      website: form.website || null,
      location: form.location || null,
      notes: form.notes || null,
      status: form.status,
      outreach_method: form.outreach_method || null,
    };

    if (isNew) {
      const res = await fetch("/api/admin/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveMsg("Added");
        setIsNew(false);
        setSelectedLead(data.lead);
        await fetchLeads();
      } else {
        setSaveMsg(data.error ?? "Error");
      }
    } else if (selectedLead) {
      const res = await fetch("/api/admin/leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selectedLead.id, ...payload }),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveMsg("Saved");
        setSelectedLead(data.lead);
        await fetchLeads();
      } else {
        setSaveMsg(data.error ?? "Error");
      }
    }

    setSaving(false);
    setTimeout(() => setSaveMsg(""), 3000);
  }

  async function handleMarkContacted() {
    if (!selectedLead) return;
    const res = await fetch("/api/admin/leads", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: selectedLead.id,
        status: "contacted",
        last_contacted_at: new Date().toISOString(),
        outreach_method: form.outreach_method || selectedLead.outreach_method,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setSelectedLead(data.lead);
      setForm((f) => ({ ...f, status: "contacted" }));
      await fetchLeads();
    }
  }

  async function handleDelete() {
    if (!selectedLead || !confirm("Delete this lead?")) return;
    setDeleting(true);
    await fetch("/api/admin/leads", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selectedLead.id }),
    });
    closePanel();
    await fetchLeads();
    setDeleting(false);
  }

  // Bulk import: CSV lines or JSON
  async function handleBulkImport() {
    if (!bulkText.trim()) return;
    setBulkSaving(true);
    setBulkMsg("");

    let rows: Record<string, string>[] = [];

    // Try JSON first
    try {
      const parsed = JSON.parse(bulkText.trim());
      rows = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      // CSV: name,email,phone,company,website,location
      const lines = bulkText.trim().split("\n").filter(Boolean);
      const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
      rows = lines.slice(1).map((line) => {
        const values = line.split(",").map((v) => v.trim());
        const obj: Record<string, string> = {};
        headers.forEach((h, i) => { obj[h] = values[i] ?? ""; });
        return obj;
      });
    }

    const payload = rows.map((r) => ({ ...r, source: selectedBrand, status: "new" }));

    const res = await fetch("/api/admin/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok) {
      setBulkMsg(`Imported ${data.leads?.length ?? 0} leads`);
      setBulkText("");
      await fetchLeads();
      setTimeout(() => { setBulkMsg(""); setShowBulk(false); }, 2000);
    } else {
      setBulkMsg(data.error ?? "Error");
    }
    setBulkSaving(false);
  }

  const statusCounts = STATUSES.reduce((acc, s) => {
    acc[s.key] = leads.filter((l) => l.status === s.key).length;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">Leads</h1>
          <p className="text-zinc-400 text-sm">{total} lead{total !== 1 ? "s" : ""} for {BRANDS.find(b => b.key === selectedBrand)?.label}</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => { setShowBulk(true); setSelectedLead(null); setIsNew(false); }}
            className="bg-zinc-800 text-zinc-300 text-xs font-medium px-3 py-1.5 rounded-lg hover:bg-zinc-700 transition-colors border border-zinc-700"
          >
            Bulk import
          </button>
          <button
            onClick={openNew}
            className="bg-white text-zinc-900 text-xs font-medium px-3 py-1.5 rounded-lg hover:bg-zinc-100 transition-colors"
          >
            + Add lead
          </button>
        </div>
      </div>

      {/* Brand tabs */}
      <div className="flex gap-1 bg-zinc-900 border border-zinc-800 rounded-xl p-1 w-fit">
        {BRANDS.map((b) => (
          <button
            key={b.key}
            onClick={() => { setSelectedBrand(b.key); closePanel(); }}
            className={`px-3 py-1.5 rounded-lg text-xs transition-colors ${
              selectedBrand === b.key ? "bg-zinc-700 text-white" : "text-zinc-400 hover:text-white"
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>

      {/* Status filter row */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setFilterStatus("")}
          className={`px-3 py-1 rounded-lg text-xs transition-colors ${!filterStatus ? "bg-zinc-700 text-white" : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"}`}
        >
          All ({leads.length})
        </button>
        {STATUSES.map((s) => (
          <button
            key={s.key}
            onClick={() => setFilterStatus(filterStatus === s.key ? "" : s.key)}
            className={`px-3 py-1 rounded-lg text-xs transition-colors ${filterStatus === s.key ? "bg-zinc-700 text-white" : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"}`}
          >
            {s.label} ({statusCounts[s.key] ?? 0})
          </button>
        ))}
      </div>

      {/* Search */}
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search name, email, phone, company…"
        className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600 transition-colors"
      />

      <div className="flex gap-4">
        {/* Leads table */}
        <div className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          {loading && <p className="text-zinc-500 text-sm p-4">Loading…</p>}
          {!loading && leads.length === 0 && (
            <p className="text-zinc-500 text-sm p-8 text-center">No leads yet. Add manually or use bulk import.</p>
          )}
          {leads.length > 0 && (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-800 text-left">
                  <th className="px-4 py-2.5 text-xs text-zinc-500 font-medium">Name / Company</th>
                  <th className="px-4 py-2.5 text-xs text-zinc-500 font-medium hidden md:table-cell">Contact</th>
                  <th className="px-4 py-2.5 text-xs text-zinc-500 font-medium">Status</th>
                  <th className="px-4 py-2.5 text-xs text-zinc-500 font-medium hidden lg:table-cell">Added</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => {
                  const s = statusInfo(lead.status);
                  return (
                    <tr
                      key={lead.id}
                      onClick={() => openLead(lead)}
                      className={`border-b border-zinc-800/50 last:border-0 cursor-pointer transition-colors ${
                        selectedLead?.id === lead.id ? "bg-zinc-800" : "hover:bg-zinc-800/50"
                      }`}
                    >
                      <td className="px-4 py-3">
                        <p className="text-white truncate max-w-[180px]">{lead.name ?? lead.company ?? "—"}</p>
                        {lead.company && lead.name && (
                          <p className="text-xs text-zinc-500 truncate max-w-[180px]">{lead.company}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 hidden md:table-cell">
                        <p className="text-zinc-400 text-xs truncate max-w-[160px]">{lead.email ?? lead.phone ?? "—"}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2 py-0.5 rounded-full ${s.color}`}>{s.label}</span>
                      </td>
                      <td className="px-4 py-3 text-zinc-500 text-xs hidden lg:table-cell">
                        {new Date(lead.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Detail panel */}
        {(selectedLead || isNew || showBulk) && (
          <div className="w-80 flex-shrink-0 bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
              <span className="text-sm font-medium text-white">
                {showBulk ? "Bulk Import" : isNew ? "New Lead" : (selectedLead?.name ?? selectedLead?.company ?? "Lead")}
              </span>
              <div className="flex items-center gap-2">
                {saveMsg && (
                  <span className={`text-xs ${saveMsg === "Saved" || saveMsg === "Added" ? "text-green-400" : "text-red-400"}`}>{saveMsg}</span>
                )}
                {!isNew && !showBulk && (
                  <button onClick={handleDelete} disabled={deleting} className="text-xs text-zinc-500 hover:text-red-400 transition-colors disabled:opacity-50">Delete</button>
                )}
                <button onClick={closePanel} className="text-zinc-500 hover:text-white text-xs transition-colors">✕</button>
              </div>
            </div>

            {showBulk ? (
              <div className="flex-1 p-4 space-y-3 overflow-y-auto">
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Paste CSV (with header row: name,email,phone,company,website,location) or a JSON array of objects. All leads will be added to <strong className="text-white">{BRANDS.find(b => b.key === selectedBrand)?.label}</strong>.
                </p>
                <textarea
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  rows={12}
                  placeholder={"name,email,phone,company\nJohn Doe,john@example.com,555-1234,Acme Corp"}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-600 font-mono focus:outline-none focus:border-zinc-500 resize-none"
                />
                {bulkMsg && <p className="text-xs text-green-400">{bulkMsg}</p>}
                <button
                  onClick={handleBulkImport}
                  disabled={bulkSaving || !bulkText.trim()}
                  className="w-full bg-white text-zinc-900 text-sm font-medium py-2 rounded-lg hover:bg-zinc-100 disabled:opacity-50 transition-colors"
                >
                  {bulkSaving ? "Importing…" : "Import Leads"}
                </button>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {/* Outreach shortcuts */}
                  {!isNew && selectedLead && (
                    <div className="bg-zinc-800/50 rounded-lg p-3 space-y-2">
                      <p className="text-xs text-zinc-400 font-medium">Contact</p>
                      <div className="flex flex-wrap gap-2">
                        {selectedLead.email && (
                          <a
                            href={`mailto:${selectedLead.email}`}
                            className="text-xs bg-zinc-700 hover:bg-zinc-600 text-white px-2 py-1 rounded transition-colors"
                          >
                            Email ↗
                          </a>
                        )}
                        {selectedLead.phone && (
                          <a
                            href={`https://wa.me/${selectedLead.phone.replace(/\D/g, "")}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs bg-green-700/60 hover:bg-green-700 text-white px-2 py-1 rounded transition-colors"
                          >
                            WhatsApp ↗
                          </a>
                        )}
                        {selectedLead.phone && (
                          <a
                            href={`tel:${selectedLead.phone}`}
                            className="text-xs bg-zinc-700 hover:bg-zinc-600 text-white px-2 py-1 rounded transition-colors"
                          >
                            Call
                          </a>
                        )}
                        {selectedLead.website && (
                          <a
                            href={selectedLead.website.startsWith("http") ? selectedLead.website : `https://${selectedLead.website}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs bg-zinc-700 hover:bg-zinc-600 text-white px-2 py-1 rounded transition-colors"
                          >
                            Website ↗
                          </a>
                        )}
                      </div>
                      <button
                        onClick={handleMarkContacted}
                        className="w-full text-xs bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30 py-1 rounded transition-colors mt-1"
                      >
                        Mark as contacted
                      </button>
                      {selectedLead.last_contacted_at && (
                        <p className="text-xs text-zinc-600">
                          Last contacted: {new Date(selectedLead.last_contacted_at).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  )}

                  <Field label="Brand">
                    <select value={form.source} onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))} className={inputCls}>
                      {BRANDS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                    </select>
                  </Field>
                  <Field label="Name">
                    <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Full name" className={inputCls} />
                  </Field>
                  <Field label="Company">
                    <input value={form.company} onChange={(e) => setForm((f) => ({ ...f, company: e.target.value }))} placeholder="Company name" className={inputCls} />
                  </Field>
                  <Field label="Email">
                    <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="email@example.com" className={inputCls} />
                  </Field>
                  <Field label="Phone">
                    <input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+1 555 000 0000" className={inputCls} />
                  </Field>
                  <Field label="Website">
                    <input value={form.website} onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))} placeholder="https://..." className={inputCls} />
                  </Field>
                  <Field label="Location">
                    <input value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} placeholder="City, Province" className={inputCls} />
                  </Field>
                  <Field label="Status">
                    <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))} className={inputCls}>
                      {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                    </select>
                  </Field>
                  <Field label="Outreach method">
                    <select value={form.outreach_method} onChange={(e) => setForm((f) => ({ ...f, outreach_method: e.target.value }))} className={inputCls}>
                      <option value="">— Select —</option>
                      {OUTREACH_METHODS.map((m) => <option key={m} value={m}>{m.charAt(0).toUpperCase() + m.slice(1)}</option>)}
                    </select>
                  </Field>
                  <Field label="Notes">
                    <textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} rows={3} className={`${inputCls} resize-none`} placeholder="Any notes about this lead…" />
                  </Field>
                </div>

                <div className="p-4 border-t border-zinc-800">
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    className="w-full bg-white text-zinc-900 text-sm font-medium py-2 rounded-lg hover:bg-zinc-100 disabled:opacity-50 transition-colors"
                  >
                    {saving ? "Saving…" : isNew ? "Add Lead" : "Save Changes"}
                  </button>
                </div>
              </>
            )}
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
