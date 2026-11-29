"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

const BRANDS = [
  { key: "", label: "All Brands" },
  { key: "cleanguys", label: "Clean Guys" },
  { key: "almashauto", label: "Almash Auto" },
  { key: "adrunners", label: "Ad Runners" },
  { key: "buybackprogram", label: "BuyBack Program" },
  { key: "zillions", label: "Zillions" },
];

const BRAND_LABELS: Record<string, string> = {
  cleanguys: "Clean Guys",
  almashauto: "Almash Auto",
  adrunners: "Ad Runners",
  buybackprogram: "BuyBack Program",
  zillions: "Zillions",
};

const STAGES = [
  { key: "inquired", label: "Inquired", color: "border-blue-500/40 bg-blue-500/5" },
  { key: "quoted", label: "Quoted", color: "border-yellow-500/40 bg-yellow-500/5" },
  { key: "sold", label: "Sold", color: "border-purple-500/40 bg-purple-500/5" },
  { key: "to_fulfill", label: "To Fulfill", color: "border-orange-500/40 bg-orange-500/5" },
  { key: "fulfilled", label: "Fulfilled", color: "border-green-500/40 bg-green-500/5" },
];

const STAGE_BADGE: Record<string, string> = {
  inquired: "bg-blue-500/20 text-blue-400",
  quoted: "bg-yellow-500/20 text-yellow-400",
  sold: "bg-purple-500/20 text-purple-400",
  to_fulfill: "bg-orange-500/20 text-orange-400",
  fulfilled: "bg-green-500/20 text-green-400",
};

interface FulfillmentContact {
  id: string;
  name: string | null;
  email: string;
  phone: string | null;
  source: string;
  status: string;
  inquiry: string | null;
  notes: string | null;
  fulfillment_stage: string;
  payment_amount: number | null;
  service_description: string | null;
  created_at: string;
}

function FulfillmentContent() {
  const searchParams = useSearchParams();
  const [brandFilter, setBrandFilter] = useState(searchParams.get("brand") ?? "");
  const [contacts, setContacts] = useState<FulfillmentContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedContact, setSelectedContact] = useState<FulfillmentContact | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");

  const [editForm, setEditForm] = useState({
    fulfillment_stage: "",
    payment_amount: "",
    service_description: "",
    notes: "",
  });

  const fetchContacts = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (brandFilter) params.set("source", brandFilter);
    const res = await fetch(`/api/admin/fulfillment?${params}`);
    const data = await res.json();
    setContacts(data.contacts ?? []);
    setLoading(false);
  }, [brandFilter]);

  useEffect(() => { fetchContacts(); }, [fetchContacts]);

  function openContact(c: FulfillmentContact) {
    setSelectedContact(c);
    setEditForm({
      fulfillment_stage: c.fulfillment_stage,
      payment_amount: c.payment_amount != null ? String(c.payment_amount) : "",
      service_description: c.service_description ?? "",
      notes: c.notes ?? "",
    });
    setSaveMsg("");
  }

  async function handleSave() {
    if (!selectedContact) return;
    setSaving(true);
    const res = await fetch("/api/admin/fulfillment", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: selectedContact.id,
        fulfillment_stage: editForm.fulfillment_stage,
        payment_amount: editForm.payment_amount ? parseFloat(editForm.payment_amount) : null,
        service_description: editForm.service_description || null,
        notes: editForm.notes || null,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setSaveMsg("Saved");
      const updated = data.contact;
      setContacts((prev) => prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)));
      setSelectedContact((prev) => prev ? { ...prev, ...updated } : null);
    } else {
      setSaveMsg(data.error ?? "Error");
    }
    setSaving(false);
    setTimeout(() => setSaveMsg(""), 3000);
  }

  const byStage = (stage: string) => contacts.filter((c) => c.fulfillment_stage === stage);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Fulfillment</h1>
          <p className="text-zinc-400 text-sm">{contacts.length} contacts</p>
        </div>

        {/* Brand filter */}
        <div className="flex gap-1.5 flex-wrap">
          {BRANDS.map((b) => (
            <button
              key={b.key}
              onClick={() => setBrandFilter(b.key)}
              className={`px-3 py-1.5 rounded-lg text-xs transition-colors ${
                brandFilter === b.key
                  ? "bg-zinc-700 text-white"
                  : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-zinc-500 text-sm py-8 text-center">Loading…</p>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {STAGES.map((stage) => {
            const cards = byStage(stage.key);
            return (
              <div
                key={stage.key}
                className={`flex-shrink-0 w-64 border rounded-xl flex flex-col ${stage.color}`}
              >
                <div className="px-3 py-2.5 border-b border-zinc-800/50 flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-300 uppercase tracking-wider">
                    {stage.label}
                  </span>
                  <span className="text-xs text-zinc-500 bg-zinc-800/60 rounded-full px-2 py-0.5">
                    {cards.length}
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-2 max-h-[calc(100vh-16rem)]">
                  {cards.length === 0 && (
                    <p className="text-zinc-600 text-xs text-center py-4">Empty</p>
                  )}
                  {cards.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => openContact(c)}
                      className="w-full text-left bg-zinc-900/80 border border-zinc-800 rounded-lg p-3 hover:bg-zinc-800/80 transition-colors"
                    >
                      <p className="text-sm text-white font-medium truncate">
                        {c.name ?? c.email}
                      </p>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        {BRAND_LABELS[c.source] ?? c.source}
                      </p>
                      {c.service_description && (
                        <p className="text-xs text-zinc-400 mt-1 truncate">{c.service_description}</p>
                      )}
                      {c.payment_amount != null && (
                        <p className="text-xs text-green-400 mt-1 font-medium">
                          ${Number(c.payment_amount).toFixed(2)}
                        </p>
                      )}
                      {c.notes && (
                        <p className="text-xs text-zinc-500 mt-1 truncate italic">{c.notes}</p>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail panel */}
      {selectedContact && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/50">
          <div className="w-full max-w-md h-full bg-zinc-900 border-l border-zinc-800 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
              <div>
                <p className="text-white font-medium">{selectedContact.name ?? selectedContact.email}</p>
                <p className="text-xs text-zinc-500">
                  {BRAND_LABELS[selectedContact.source]} · {selectedContact.email}
                </p>
              </div>
              <button
                onClick={() => setSelectedContact(null)}
                className="text-zinc-400 hover:text-white text-xl leading-none"
              >
                ×
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Contact info */}
              <div className="bg-zinc-800/50 rounded-lg p-3 space-y-1">
                {selectedContact.phone && (
                  <p className="text-xs text-zinc-400">
                    <span className="text-zinc-500">Phone: </span>{selectedContact.phone}
                  </p>
                )}
                {selectedContact.inquiry && (
                  <p className="text-xs text-zinc-400">
                    <span className="text-zinc-500">Inquiry: </span>{selectedContact.inquiry}
                  </p>
                )}
                <p className="text-xs text-zinc-500">
                  Added {new Date(selectedContact.created_at).toLocaleDateString()}
                </p>
                <Link
                  href={`/admin/contacts/${selectedContact.id}`}
                  className="text-xs text-zinc-400 hover:text-white underline transition-colors"
                >
                  View full contact →
                </Link>
              </div>

              {/* Fulfillment stage */}
              <Field label="Stage">
                <select
                  value={editForm.fulfillment_stage}
                  onChange={(e) => setEditForm((f) => ({ ...f, fulfillment_stage: e.target.value }))}
                  className={inputCls}
                >
                  {STAGES.map((s) => (
                    <option key={s.key} value={s.key}>{s.label}</option>
                  ))}
                </select>
              </Field>

              <Field label="Service / What they ordered">
                <input
                  value={editForm.service_description}
                  onChange={(e) => setEditForm((f) => ({ ...f, service_description: e.target.value }))}
                  placeholder="e.g. Window cleaning + gutters"
                  className={inputCls}
                />
              </Field>

              <Field label="Payment amount ($)">
                <input
                  type="number"
                  step="0.01"
                  value={editForm.payment_amount}
                  onChange={(e) => setEditForm((f) => ({ ...f, payment_amount: e.target.value }))}
                  placeholder="0.00"
                  className={inputCls}
                />
              </Field>

              <Field label="Notes">
                <textarea
                  value={editForm.notes}
                  onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                  rows={4}
                  placeholder="Any notes about this job…"
                  className={`${inputCls} resize-none`}
                />
              </Field>

              {/* Current stage badge */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-500">Current stage:</span>
                <span className={`text-xs px-2 py-0.5 rounded-full ${STAGE_BADGE[selectedContact.fulfillment_stage] ?? "bg-zinc-700 text-zinc-300"}`}>
                  {STAGES.find((s) => s.key === selectedContact.fulfillment_stage)?.label ?? selectedContact.fulfillment_stage}
                </span>
              </div>
            </div>

            <div className="px-5 py-4 border-t border-zinc-800 flex items-center justify-between">
              {saveMsg && (
                <span className={`text-xs ${saveMsg === "Saved" ? "text-green-400" : "text-red-400"}`}>
                  {saveMsg}
                </span>
              )}
              <div className="flex gap-2 ml-auto">
                <button
                  onClick={() => setSelectedContact(null)}
                  className="px-4 py-2 text-sm border border-zinc-700 text-zinc-300 rounded-lg hover:text-white transition-colors"
                >
                  Close
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="px-4 py-2 text-sm bg-white text-zinc-900 font-medium rounded-lg hover:bg-zinc-100 disabled:opacity-50 transition-colors"
                >
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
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

export default function FulfillmentPage() {
  return (
    <Suspense>
      <FulfillmentContent />
    </Suspense>
  );
}
