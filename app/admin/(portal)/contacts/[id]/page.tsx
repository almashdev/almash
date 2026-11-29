"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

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
  updated_at: string;
  name: string | null;
  email: string;
  phone: string | null;
  source: string;
  status: string;
  inquiry: string | null;
  notes: string | null;
  form_data: Record<string, unknown> | null;
  quote_sent_at: string | null;
  last_followup_at: string | null;
  last_marketing_at: string | null;
  last_cross_brand_at: string | null;
}

interface EmailLog {
  id: string;
  sent_at: string;
  email_type: string;
  subject: string | null;
  to_email: string;
  from_email: string;
  success: boolean;
  error: string | null;
}

export default function ContactDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [contact, setContact] = useState<Contact | null>(null);
  const [emails, setEmails] = useState<EmailLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");

  // Editable fields
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    inquiry: "",
    status: "new",
    notes: "",
  });

  useEffect(() => {
    fetch(`/api/admin/contacts/${id}`)
      .then((r) => r.json())
      .then((data) => {
        setContact(data.contact);
        setEmails(data.emails ?? []);
        setForm({
          name: data.contact?.name ?? "",
          email: data.contact?.email ?? "",
          phone: data.contact?.phone ?? "",
          inquiry: data.contact?.inquiry ?? "",
          status: data.contact?.status ?? "new",
          notes: data.contact?.notes ?? "",
        });
        setLoading(false);
      });
  }, [id]);

  async function handleSave() {
    setSaving(true);
    setSaveMsg("");
    await fetch(`/api/admin/contacts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setSaving(false);
    setSaveMsg("Saved");
    setTimeout(() => setSaveMsg(""), 2000);
    // Refresh contact data
    const res = await fetch(`/api/admin/contacts/${id}`);
    const data = await res.json();
    setContact(data.contact);
  }

  if (loading) {
    return <div className="text-zinc-400 py-12 text-center">Loading…</div>;
  }

  if (!contact) {
    return <div className="text-zinc-400 py-12 text-center">Contact not found.</div>;
  }

  return (
    <div className="space-y-5 max-w-3xl">
      {/* Back */}
      <Link href="/admin/contacts" className="text-sm text-zinc-400 hover:text-white transition-colors">
        ← Back to Contacts
      </Link>

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-white">{contact.name ?? contact.email}</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            {BRAND_LABELS[contact.source]} · Added {new Date(contact.created_at).toLocaleDateString()}
          </p>
        </div>
        <span className={`text-xs px-2.5 py-1 rounded-full ${STATUS_COLORS[contact.status]}`}>
          {contact.status.replace(/_/g, " ")}
        </span>
      </div>

      {/* Edit form */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-medium text-zinc-300">Contact Details</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Name">
            <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className={inputCls} />
          </Field>
          <Field label="Email">
            <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className={inputCls} />
          </Field>
          <Field label="Phone">
            <input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className={inputCls} />
          </Field>
          <Field label="Status">
            <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))} className={inputCls}>
              {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Inquiry">
          <textarea value={form.inquiry} onChange={(e) => setForm((f) => ({ ...f, inquiry: e.target.value }))} rows={3} className={inputCls} />
        </Field>
        <Field label="Notes">
          <textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} rows={3} className={inputCls} placeholder="Internal notes…" />
        </Field>
        <div className="flex items-center gap-3">
          <button onClick={handleSave} disabled={saving} className="bg-white text-zinc-900 text-sm font-medium px-4 py-2 rounded-lg hover:bg-zinc-100 disabled:opacity-50 transition-colors">
            {saving ? "Saving…" : "Save Changes"}
          </button>
          {saveMsg && <span className="text-green-400 text-sm">{saveMsg}</span>}
        </div>
      </div>

      {/* Tracking dates */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
        <h2 className="text-sm font-medium text-zinc-300 mb-4">Tracking</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <TrackField label="Quote Sent" value={contact.quote_sent_at} />
          <TrackField label="Last Follow-up" value={contact.last_followup_at} />
          <TrackField label="Last Marketing" value={contact.last_marketing_at} />
          <TrackField label="Last Cross-brand" value={contact.last_cross_brand_at} />
        </div>
      </div>

      {/* Form data */}
      {contact.form_data && Object.keys(contact.form_data).length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
          <h2 className="text-sm font-medium text-zinc-300 mb-4">Form Data</h2>
          <div className="space-y-2">
            {Object.entries(contact.form_data).map(([key, val]) => (
              <div key={key} className="flex gap-3">
                <span className="text-xs text-zinc-500 w-36 shrink-0 pt-0.5">{key}</span>
                <span className="text-sm text-zinc-200 break-all">{String(val)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Email history */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
        <h2 className="text-sm font-medium text-zinc-300 mb-4">Email History ({emails.length})</h2>
        {emails.length === 0 ? (
          <p className="text-zinc-500 text-sm">No emails sent yet.</p>
        ) : (
          <div className="space-y-2">
            {emails.map((e) => (
              <div key={e.id} className="flex items-start gap-3 py-2.5 border-b border-zinc-800 last:border-0">
                <span className={`mt-0.5 w-2 h-2 rounded-full shrink-0 ${e.success ? "bg-green-500" : "bg-red-500"}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs bg-zinc-800 px-2 py-0.5 rounded text-zinc-300">{e.email_type}</span>
                    <span className="text-sm text-zinc-200 truncate">{e.subject}</span>
                  </div>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    {new Date(e.sent_at).toLocaleString()} · {e.from_email}
                  </p>
                  {e.error && <p className="text-xs text-red-400 mt-0.5">{e.error}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs text-zinc-400 mb-1">{label}</label>
      {children}
    </div>
  );
}

function TrackField({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <p className="text-xs text-zinc-500 mb-0.5">{label}</p>
      <p className="text-sm text-zinc-300">{value ? new Date(value).toLocaleDateString() : "—"}</p>
    </div>
  );
}

const inputCls = "w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500 transition-colors";
