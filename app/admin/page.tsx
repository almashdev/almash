import { getSupabaseAdmin } from "@/lib/supabase";
import Link from "next/link";

const BRAND_LABELS: Record<string, string> = {
  cleanguys: "Clean Guys",
  almashauto: "Almash Auto",
  adrunners: "Ad Runners",
  buybackprogram: "BuyBack Program",
  zillions: "Zillions",
};

const STATUS_LABELS: Record<string, string> = {
  new: "New",
  quoted: "Quoted",
  follow_up_1: "Follow-up 1",
  follow_up_2: "Follow-up 2",
  follow_up_3: "Follow-up 3",
  closed_won: "Closed Won",
  closed_lost: "Closed Lost",
};

const STATUS_COLORS: Record<string, string> = {
  new: "bg-blue-500/20 text-blue-400",
  quoted: "bg-yellow-500/20 text-yellow-400",
  follow_up_1: "bg-orange-500/20 text-orange-400",
  follow_up_2: "bg-orange-500/20 text-orange-400",
  follow_up_3: "bg-red-500/20 text-red-400",
  closed_won: "bg-green-500/20 text-green-400",
  closed_lost: "bg-zinc-500/20 text-zinc-400",
};

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string }>;
}) {
  const { brand } = await searchParams;
  const db = getSupabaseAdmin();

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  let contactsQuery = db.from("contacts").select("source, status");
  if (brand) contactsQuery = contactsQuery.eq("source", brand);

  let emailsTodayQuery = db
    .from("email_log")
    .select("id", { count: "exact", head: true })
    .gte("sent_at", today.toISOString());

  let emailsWeekQuery = db
    .from("email_log")
    .select("id", { count: "exact", head: true })
    .gte("sent_at", weekAgo.toISOString());

  let recentQuery = db
    .from("contacts")
    .select("id, created_at, name, email, source, status")
    .order("created_at", { ascending: false })
    .limit(20);
  if (brand) recentQuery = recentQuery.eq("source", brand);

  const [contactsRes, emailsTodayRes, emailsWeekRes, recentRes] = await Promise.all([
    contactsQuery,
    emailsTodayQuery,
    emailsWeekQuery,
    recentQuery,
  ]);

  const contacts = contactsRes.data ?? [];
  const recent = recentRes.data ?? [];

  const perBrand: Record<string, number> = {};
  const perStatus: Record<string, number> = {};
  for (const c of contacts) {
    perBrand[c.source] = (perBrand[c.source] ?? 0) + 1;
    perStatus[c.status] = (perStatus[c.status] ?? 0) + 1;
  }

  const brandSuffix = brand ? `?brand=${brand}` : "";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Overview</h1>
        <p className="text-zinc-400 text-sm mt-0.5">
          {brand ? `${BRAND_LABELS[brand] ?? brand}` : "All brands"}
        </p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Total Contacts" value={contacts.length} />
        <StatCard label="Emails Today" value={emailsTodayRes.count ?? 0} />
        <StatCard label="Emails This Week" value={emailsWeekRes.count ?? 0} />
        <StatCard label="Active Leads" value={(perStatus["new"] ?? 0) + (perStatus["quoted"] ?? 0)} />
      </div>

      {/* Per-brand breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Section title="Contacts by Brand">
          <div className="space-y-2">
            {Object.entries(BRAND_LABELS).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between">
                <Link
                  href={`/admin/contacts?source=${key}`}
                  className="text-sm text-zinc-300 hover:text-white transition-colors"
                >
                  {label}
                </Link>
                <span className="text-sm text-white font-medium">{perBrand[key] ?? 0}</span>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Contacts by Status">
          <div className="space-y-2">
            {Object.entries(STATUS_LABELS).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_COLORS[key]}`}>
                    {label}
                  </span>
                </div>
                <span className="text-sm text-white font-medium">{perStatus[key] ?? 0}</span>
              </div>
            ))}
          </div>
        </Section>
      </div>

      {/* Recent activity */}
      <Section title="Recent Contacts">
        <div className="space-y-0 divide-y divide-zinc-800">
          {recent.map((c) => (
            <Link
              key={c.id}
              href={`/admin/contacts/${c.id}${brandSuffix}`}
              className="flex items-center justify-between py-2.5 hover:bg-zinc-800/40 -mx-2 px-2 rounded transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm text-white truncate">{c.name ?? c.email}</p>
                <p className="text-xs text-zinc-500">
                  {BRAND_LABELS[c.source]} · {new Date(c.created_at).toLocaleDateString()}
                </p>
              </div>
              <span className={`text-xs px-2 py-0.5 rounded-full shrink-0 ml-2 ${STATUS_COLORS[c.status]}`}>
                {STATUS_LABELS[c.status]}
              </span>
            </Link>
          ))}
          {recent.length === 0 && (
            <p className="text-zinc-500 text-sm py-4 text-center">No contacts yet</p>
          )}
        </div>
      </Section>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
      <p className="text-zinc-400 text-xs uppercase tracking-wider mb-1">{label}</p>
      <p className="text-2xl font-bold text-white">{value.toLocaleString()}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
      <h2 className="text-sm font-medium text-zinc-300 mb-3">{title}</h2>
      {children}
    </div>
  );
}
