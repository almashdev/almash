"use client";

import { useState, useEffect, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";

const BRAND_LABELS: Record<string, string> = {
  cleanguys: "Clean Guys",
  almashauto: "Almash Auto",
  adrunners: "Ad Runners",
  buybackprogram: "BuyBack Program",
  zillions: "Zillions",
};

const STATUSES = [
  "new", "quoted", "follow_up_1", "follow_up_2", "follow_up_3", "closed_won", "closed_lost",
];

const STATUS_COLORS: Record<string, string> = {
  new: "bg-blue-500/20 text-blue-400",
  quoted: "bg-yellow-500/20 text-yellow-400",
  follow_up_1: "bg-orange-500/20 text-orange-400",
  follow_up_2: "bg-orange-500/20 text-orange-400",
  follow_up_3: "bg-red-500/20 text-red-400",
  closed_won: "bg-green-500/20 text-green-400",
  closed_lost: "bg-zinc-500/20 text-zinc-400",
};

interface Contact {
  id: string;
  created_at: string;
  name: string | null;
  email: string;
  phone: string | null;
  source: string;
  status: string;
  inquiry: string | null;
  notes: string | null;
}

function ContactsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  const [filters, setFilters] = useState({
    source: searchParams.get("source") ?? searchParams.get("brand") ?? "",
    status: searchParams.get("status") ?? "",
    search: "",
    dateFrom: "",
    dateTo: "",
    sortBy: "created_at",
    sortDir: "desc",
  });

  const [showAddModal, setShowAddModal] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchContacts = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (filters.source) params.set("source", filters.source);
    if (filters.status) params.set("status", filters.status);
    if (filters.search) params.set("search", filters.search);
    if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) params.set("dateTo", filters.dateTo);
    params.set("sortBy", filters.sortBy);
    params.set("sortDir", filters.sortDir);
    params.set("page", String(page));

    const res = await fetch(`/api/admin/contacts?${params}`);
    const data = await res.json();
    setContacts(data.contacts ?? []);
    setTotal(data.total ?? 0);
    setLoading(false);
  }, [filters, page]);

  useEffect(() => {
    fetchContacts();
  }, [fetchContacts]);

  async function updateStatus(id: string, status: string) {
    setUpdatingId(id);
    await fetch(`/api/admin/contacts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await fetchContacts();
    setUpdatingId(null);
  }

  function toggleSort(col: string) {
    setFilters((f) => ({
      ...f,
      sortBy: col,
      sortDir: f.sortBy === col && f.sortDir === "desc" ? "asc" : "desc",
    }));
    setPage(1);
  }

  const totalPages = Math.ceil(total / 50);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">Contacts</h1>
          <p className="text-zinc-400 text-sm">{total.toLocaleString()} total</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="bg-white text-zinc-900 text-sm font-medium px-4 py-2 rounded-lg hover:bg-zinc-100 transition-colors"
        >
          + Add Contact
        </button>
      </div>

      {/* Filters */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex flex-wrap gap-3">
        <input
          type="text"
          placeholder="Search name, email, phone…"
          value={filters.search}
          onChange={(e) => { setFilters((f) => ({ ...f, search: e.target.value })); setPage(1); }}
          className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 w-52"
        />
        <select
          value={filters.source}
          onChange={(e) => { setFilters((f) => ({ ...f, source: e.target.value })); setPage(1); }}
          className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-zinc-500"
        >
          <option value="">All brands</option>
          {Object.entries(BRAND_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select
          value={filters.status}
          onChange={(e) => { setFilters((f) => ({ ...f, status: e.target.value })); setPage(1); }}
          className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-zinc-500"
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
        </select>
        <input
          type="date"
          value={filters.dateFrom}
          onChange={(e) => { setFilters((f) => ({ ...f, dateFrom: e.target.value })); setPage(1); }}
          className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-zinc-500"
        />
        <input
          type="date"
          value={filters.dateTo}
          onChange={(e) => { setFilters((f) => ({ ...f, dateTo: e.target.value })); setPage(1); }}
          className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-zinc-500"
        />
        {(filters.source || filters.status || filters.search || filters.dateFrom || filters.dateTo) && (
          <button
            onClick={() => { setFilters((f) => ({ ...f, source: "", status: "", search: "", dateFrom: "", dateTo: "" })); setPage(1); }}
            className="text-xs text-zinc-400 hover:text-white transition-colors px-2"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400">
                <Th onClick={() => toggleSort("name")} sorted={filters.sortBy === "name"} dir={filters.sortDir}>Name</Th>
                <Th onClick={() => toggleSort("email")} sorted={filters.sortBy === "email"} dir={filters.sortDir}>Email</Th>
                <Th>Phone</Th>
                <Th onClick={() => toggleSort("source")} sorted={filters.sortBy === "source"} dir={filters.sortDir}>Brand</Th>
                <Th>Status</Th>
                <Th onClick={() => toggleSort("created_at")} sorted={filters.sortBy === "created_at"} dir={filters.sortDir}>Created</Th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={6} className="text-center text-zinc-500 py-8">Loading…</td></tr>
              )}
              {!loading && contacts.length === 0 && (
                <tr><td colSpan={6} className="text-center text-zinc-500 py-8">No contacts found</td></tr>
              )}
              {contacts.map((c) => (
                <tr key={c.id} className="border-b border-zinc-800/50 hover:bg-zinc-800/30 transition-colors">
                  <td className="px-4 py-3">
                    <Link href={`/admin/contacts/${c.id}`} className="text-white hover:text-zinc-200 transition-colors">
                      {c.name ?? <span className="text-zinc-500 italic">No name</span>}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-zinc-300">{c.email}</td>
                  <td className="px-4 py-3 text-zinc-400">{c.phone ?? "—"}</td>
                  <td className="px-4 py-3 text-zinc-300">{BRAND_LABELS[c.source] ?? c.source}</td>
                  <td className="px-4 py-3">
                    <select
                      value={c.status}
                      disabled={updatingId === c.id}
                      onChange={(e) => updateStatus(c.id, e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      className={`text-xs px-2 py-0.5 rounded-full border-0 focus:outline-none cursor-pointer ${STATUS_COLORS[c.status]} bg-transparent`}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s} className="bg-zinc-800 text-white">{s.replace(/_/g, " ")}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-zinc-400 text-xs whitespace-nowrap">
                    {new Date(c.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-zinc-800">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="text-sm text-zinc-400 hover:text-white disabled:opacity-40 transition-colors"
            >
              ← Previous
            </button>
            <span className="text-xs text-zinc-500">Page {page} of {totalPages}</span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="text-sm text-zinc-400 hover:text-white disabled:opacity-40 transition-colors"
            >
              Next →
            </button>
          </div>
        )}
      </div>

      {/* Add Contact Modal */}
      {showAddModal && (
        <AddContactModal
          onClose={() => setShowAddModal(false)}
          onSaved={() => { setShowAddModal(false); fetchContacts(); }}
        />
      )}
    </div>
  );
}

function Th({
  children,
  onClick,
  sorted,
  dir,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  sorted?: boolean;
  dir?: string;
}) {
  return (
    <th
      onClick={onClick}
      className={`px-4 py-3 text-left text-xs font-medium uppercase tracking-wider ${onClick ? "cursor-pointer hover:text-white select-none" : ""}`}
    >
      {children}
      {sorted && <span className="ml-1">{dir === "asc" ? "↑" : "↓"}</span>}
    </th>
  );
}

function AddContactModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: "", email: "", phone: "", inquiry: "", source: "cleanguys", status: "new", notes: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const res = await fetch("/api/admin/contacts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      onSaved();
    } else {
      const { error: msg } = await res.json();
      setError(msg ?? "Failed to save");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/60">
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-md max-h-screen overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-white font-semibold">Add Contact</h2>
          <button onClick={onClose} className="text-zinc-400 hover:text-white text-xl leading-none">×</button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3">
          <Field label="Name">
            <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className={inputCls} />
          </Field>
          <Field label="Email *">
            <input type="email" required value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className={inputCls} />
          </Field>
          <Field label="Phone">
            <input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className={inputCls} />
          </Field>
          <Field label="Brand *">
            <select value={form.source} onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))} className={inputCls}>
              {Object.entries(BRAND_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Status">
            <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))} className={inputCls}>
              {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
            </select>
          </Field>
          <Field label="Inquiry">
            <textarea value={form.inquiry} onChange={(e) => setForm((f) => ({ ...f, inquiry: e.target.value }))} rows={2} className={inputCls} />
          </Field>
          <Field label="Notes">
            <textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} rows={2} className={inputCls} />
          </Field>
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 rounded-lg text-sm border border-zinc-700 text-zinc-300 hover:text-white transition-colors">Cancel</button>
            <button type="submit" disabled={saving} className="flex-1 px-4 py-2 rounded-lg text-sm bg-white text-zinc-900 font-medium hover:bg-zinc-100 disabled:opacity-50 transition-colors">
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const inputCls = "w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500 transition-colors";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs text-zinc-400 mb-1">{label}</label>
      {children}
    </div>
  );
}

export default function ContactsPage() {
  return (
    <Suspense>
      <ContactsContent />
    </Suspense>
  );
}
