"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

const BRAND_LABELS: Record<string, string> = {
  cleanguys: "Clean Guys",
  almashauto: "Almash Auto",
  adrunners: "Ad Runners",
  buybackprogram: "BuyBack Program",
  zillions: "Zillions",
};

const EMAIL_TYPES = [
  "confirmation", "follow_up_12h", "follow_up_1", "follow_up_2",
  "follow_up_3", "marketing", "cross_brand", "notify",
];

interface EmailRow {
  id: string;
  sent_at: string;
  email_type: string;
  subject: string | null;
  to_email: string;
  from_email: string;
  success: boolean;
  error: string | null;
  contact_id: string | null;
  contacts?: { name: string | null; source: string } | null;
}

function EmailsContent() {
  const [emails, setEmails] = useState<EmailRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  const searchParams = useSearchParams();

  const [filters, setFilters] = useState({
    source: searchParams.get("brand") ?? "",
    emailType: "",
    success: "",
    dateFrom: "",
    dateTo: "",
    sortBy: "sent_at",
    sortDir: "desc",
  });

  const fetchEmails = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (filters.source) params.set("source", filters.source);
    if (filters.emailType) params.set("emailType", filters.emailType);
    if (filters.success !== "") params.set("success", filters.success);
    if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) params.set("dateTo", filters.dateTo);
    params.set("sortBy", filters.sortBy);
    params.set("sortDir", filters.sortDir);
    params.set("page", String(page));

    const res = await fetch(`/api/admin/emails?${params}`);
    const data = await res.json();
    setEmails(data.emails ?? []);
    setTotal(data.total ?? 0);
    setLoading(false);
  }, [filters, page]);

  useEffect(() => { fetchEmails(); }, [fetchEmails]);

  const totalPages = Math.ceil(total / 50);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-white">Email Log</h1>
        <p className="text-zinc-400 text-sm">{total.toLocaleString()} emails</p>
      </div>

      {/* Filters */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex flex-wrap gap-3">
        <select
          value={filters.source}
          onChange={(e) => { setFilters((f) => ({ ...f, source: e.target.value })); setPage(1); }}
          className={selCls}
        >
          <option value="">All brands</option>
          {Object.entries(BRAND_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select
          value={filters.emailType}
          onChange={(e) => { setFilters((f) => ({ ...f, emailType: e.target.value })); setPage(1); }}
          className={selCls}
        >
          <option value="">All types</option>
          {EMAIL_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select
          value={filters.success}
          onChange={(e) => { setFilters((f) => ({ ...f, success: e.target.value })); setPage(1); }}
          className={selCls}
        >
          <option value="">All results</option>
          <option value="true">Success</option>
          <option value="false">Failed</option>
        </select>
        <input
          type="date"
          value={filters.dateFrom}
          onChange={(e) => { setFilters((f) => ({ ...f, dateFrom: e.target.value })); setPage(1); }}
          className={selCls}
        />
        <input
          type="date"
          value={filters.dateTo}
          onChange={(e) => { setFilters((f) => ({ ...f, dateTo: e.target.value })); setPage(1); }}
          className={selCls}
        />
      </div>

      {/* Table */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400 text-xs">
                <th className="px-4 py-3 text-left font-medium uppercase tracking-wider">Status</th>
                <th className="px-4 py-3 text-left font-medium uppercase tracking-wider">Sent At</th>
                <th className="px-4 py-3 text-left font-medium uppercase tracking-wider">To</th>
                <th className="px-4 py-3 text-left font-medium uppercase tracking-wider">From</th>
                <th className="px-4 py-3 text-left font-medium uppercase tracking-wider">Type</th>
                <th className="px-4 py-3 text-left font-medium uppercase tracking-wider">Subject</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={6} className="text-center text-zinc-500 py-8">Loading…</td></tr>
              )}
              {!loading && emails.length === 0 && (
                <tr><td colSpan={6} className="text-center text-zinc-500 py-8">No emails found</td></tr>
              )}
              {emails.map((e) => (
                <tr key={e.id} className="border-b border-zinc-800/50 hover:bg-zinc-800/30 transition-colors">
                  <td className="px-4 py-3">
                    <span className={`inline-block w-2 h-2 rounded-full ${e.success ? "bg-green-500" : "bg-red-500"}`} title={e.error ?? ""} />
                  </td>
                  <td className="px-4 py-3 text-zinc-400 text-xs whitespace-nowrap">
                    {new Date(e.sent_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    {e.contact_id ? (
                      <Link href={`/admin/contacts/${e.contact_id}`} className="text-zinc-200 hover:text-white transition-colors">
                        {e.to_email}
                      </Link>
                    ) : (
                      <span className="text-zinc-300">{e.to_email}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-zinc-400 text-xs">{e.from_email}</td>
                  <td className="px-4 py-3">
                    <span className="text-xs bg-zinc-800 px-2 py-0.5 rounded text-zinc-300">{e.email_type}</span>
                  </td>
                  <td className="px-4 py-3 text-zinc-300 max-w-xs truncate">{e.subject ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-zinc-800">
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="text-sm text-zinc-400 hover:text-white disabled:opacity-40 transition-colors">← Previous</button>
            <span className="text-xs text-zinc-500">Page {page} of {totalPages}</span>
            <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="text-sm text-zinc-400 hover:text-white disabled:opacity-40 transition-colors">Next →</button>
          </div>
        )}
      </div>
    </div>
  );
}

const selCls = "bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-zinc-500";

export default function EmailsPage() {
  return (
    <Suspense>
      <EmailsContent />
    </Suspense>
  );
}
