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

const FULFILLMENT_STAGES = ["inquired", "quoted", "sold", "to_fulfill", "fulfilled"] as const;
const FULFILLMENT_LABELS: Record<string, string> = {
  inquired: "Inquired",
  quoted: "Quoted",
  sold: "Sold",
  to_fulfill: "To Fulfill",
  fulfilled: "Fulfilled",
};

const PERIODS = [
  { key: "today", label: "Today" },
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "quarter", label: "This quarter" },
];

function getDateRange(period: string): { from: Date; label: string } {
  const now = new Date();
  if (period === "today") {
    const from = new Date(now);
    from.setHours(0, 0, 0, 0);
    return { from, label: "today" };
  }
  if (period === "month") {
    return { from: new Date(now.getFullYear(), now.getMonth(), 1), label: "this month" };
  }
  if (period === "quarter") {
    const q = Math.floor(now.getMonth() / 3);
    return { from: new Date(now.getFullYear(), q * 3, 1), label: "this quarter" };
  }
  // default: week
  return { from: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), label: "this week" };
}

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string; period?: string }>;
}) {
  const { brand, period = "week" } = await searchParams;
  const db = getSupabaseAdmin();

  const { from: periodFrom, label: periodLabel } = getDateRange(period);
  const periodFromISO = periodFrom.toISOString();

  let contactsQuery = db.from("contacts").select("source, status, fulfillment_stage, payment_amount");
  if (brand) contactsQuery = contactsQuery.eq("source", brand);

  let emailsPeriodQuery = db
    .from("email_log")
    .select("id", { count: "exact", head: true })
    .gte("sent_at", periodFromISO);

  let recentQuery = db
    .from("contacts")
    .select("id, created_at, name, email, source, status")
    .order("created_at", { ascending: false })
    .limit(15);
  if (brand) recentQuery = recentQuery.eq("source", brand);

  // Goals (fetch top 6)
  let goalsQuery = db.from("goals").select("*").order("created_at", { ascending: false }).limit(6);
  if (brand) goalsQuery = goalsQuery.or(`source.eq.${brand},source.is.null`);

  // Scrape leads count
  let leadsCountQuery = db.from("scrape_leads").select("id, source, status");
  if (brand) leadsCountQuery = leadsCountQuery.eq("source", brand);

  const [contactsRes, emailsPeriodRes, recentRes, goalsRes, leadsRes] = await Promise.all([
    contactsQuery,
    emailsPeriodQuery,
    recentQuery,
    goalsQuery,
    leadsCountQuery,
  ]);

  const contacts = contactsRes.data ?? [];
  const recent = recentRes.data ?? [];
  const goals = goalsRes.data ?? [];
  const scrapeLeads = leadsRes.data ?? [];

  const perBrand: Record<string, number> = {};
  const perStatus: Record<string, number> = {};
  const perFulfillment: Record<string, number> = {};
  let totalRevenue = 0;

  for (const c of contacts) {
    perBrand[c.source] = (perBrand[c.source] ?? 0) + 1;
    perStatus[c.status] = (perStatus[c.status] ?? 0) + 1;
    perFulfillment[c.fulfillment_stage] = (perFulfillment[c.fulfillment_stage] ?? 0) + 1;
    if (c.payment_amount) totalRevenue += Number(c.payment_amount);
  }

  const activeLeadsCount = scrapeLeads.filter((l) => l.status === "new" || l.status === "contacted").length;

  // Calculate goal progress live from contacts data (simplified — same logic as API)
  const now = new Date();
  function goalProgress(goal: {
    goal_type: string;
    source: string | null;
    manual_current: number | null;
    period: string;
    start_date: string | null;
    end_date: string | null;
    target_value: number;
  }): number {
    if (goal.goal_type === "custom") return goal.manual_current ?? 0;

    // Use pre-fetched contacts data for leads/closed_won/revenue
    const src = goal.source;
    const filtered = src ? contacts.filter((c) => c.source === src) : contacts;

    if (goal.goal_type === "leads") return filtered.length;
    if (goal.goal_type === "closed_won") return filtered.filter((c) => c.status === "closed_won").length;
    if (goal.goal_type === "revenue") return filtered.reduce((s, c) => s + Number(c.payment_amount ?? 0), 0);
    if (goal.goal_type === "scrape_leads") {
      return src ? scrapeLeads.filter((l) => l.source === src).length : scrapeLeads.length;
    }
    // emails_sent and other types return 0 here (need separate query — shown as N/A)
    return 0;
  }

  const brandSuffix = brand ? `?brand=${brand}` : "";
  const periodSuffix = `period=${period}`;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-white">Overview</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            {brand ? BRAND_LABELS[brand] ?? brand : "All brands"}
          </p>
        </div>

        {/* Period selector */}
        <div className="flex gap-1 bg-zinc-900 border border-zinc-800 rounded-lg p-1">
          {PERIODS.map((p) => (
            <Link
              key={p.key}
              href={`/admin?${brand ? `brand=${brand}&` : ""}${`period=${p.key}`}`}
              className={`px-3 py-1 rounded text-xs transition-colors ${
                period === p.key
                  ? "bg-zinc-700 text-white"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              {p.label}
            </Link>
          ))}
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Total Contacts" value={contacts.length} />
        <StatCard label={`Emails (${periodLabel})`} value={emailsPeriodRes.count ?? 0} />
        <StatCard label="Active Leads" value={(perStatus["new"] ?? 0) + (perStatus["quoted"] ?? 0)} />
        <StatCard label="Total Revenue" value={`$${totalRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}`} />
      </div>

      {/* Goals section */}
      {goals.length > 0 && (
        <Section title="Goals" action={{ label: "View all", href: `/admin/goals${brandSuffix}` }}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {goals.map((goal) => {
              const current = goalProgress(goal);
              const pct = goal.target_value > 0 ? Math.min(100, Math.round((current / goal.target_value) * 100)) : 0;
              const barColor = pct >= 100 ? "bg-green-500" : pct >= 60 ? "bg-blue-500" : pct >= 30 ? "bg-yellow-500" : "bg-red-500";
              const isRevenue = goal.goal_type === "revenue";
              const fmt = (v: number) => isRevenue ? `$${v.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : v.toLocaleString(undefined, { maximumFractionDigits: 1 });
              return (
                <Link key={goal.id} href={`/admin/goals${brandSuffix}`} className="bg-zinc-800/50 rounded-lg p-3 hover:bg-zinc-800 transition-colors">
                  <div className="flex justify-between items-start mb-1">
                    <p className="text-xs text-zinc-300 font-medium leading-snug">{goal.title}</p>
                    <span className={`text-xs font-bold ml-2 shrink-0 ${pct >= 100 ? "text-green-400" : pct >= 60 ? "text-blue-400" : pct >= 30 ? "text-yellow-400" : "text-red-400"}`}>{pct}%</span>
                  </div>
                  <p className="text-xs text-zinc-500 mb-1.5">{fmt(current)} / {fmt(goal.target_value)}</p>
                  <div className="w-full bg-zinc-700 rounded-full h-1.5">
                    <div className={`${barColor} h-1.5 rounded-full transition-all`} style={{ width: `${pct}%` }} />
                  </div>
                </Link>
              );
            })}
          </div>
        </Section>
      )}

      {/* Per-brand + status breakdown */}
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
                <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_COLORS[key]}`}>{label}</span>
                <span className="text-sm text-white font-medium">{perStatus[key] ?? 0}</span>
              </div>
            ))}
          </div>
        </Section>
      </div>

      {/* Fulfillment pipeline */}
      <Section title="Fulfillment Pipeline" action={{ label: "Open Fulfillment", href: `/admin/fulfillment${brandSuffix}` }}>
        <div className="grid grid-cols-5 gap-2">
          {FULFILLMENT_STAGES.map((stage) => {
            const count = perFulfillment[stage] ?? 0;
            return (
              <div key={stage} className="text-center">
                <p className="text-xl font-bold text-white">{count}</p>
                <p className="text-xs text-zinc-500 mt-0.5">{FULFILLMENT_LABELS[stage]}</p>
              </div>
            );
          })}
        </div>
        {totalRevenue > 0 && (
          <p className="text-sm text-zinc-400 mt-3 pt-3 border-t border-zinc-800">
            Total tracked revenue:{" "}
            <span className="text-white font-medium">
              ${totalRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </span>
          </p>
        )}
      </Section>

      {/* Outbound leads summary */}
      {scrapeLeads.length > 0 && (
        <Section title="Outbound Leads" action={{ label: "Open Leads", href: `/admin/leads${brandSuffix}` }}>
          <div className="grid grid-cols-3 gap-4 text-center">
            <div>
              <p className="text-xl font-bold text-white">{scrapeLeads.length}</p>
              <p className="text-xs text-zinc-500 mt-0.5">Total</p>
            </div>
            <div>
              <p className="text-xl font-bold text-yellow-400">{activeLeadsCount}</p>
              <p className="text-xs text-zinc-500 mt-0.5">Active</p>
            </div>
            <div>
              <p className="text-xl font-bold text-green-400">
                {scrapeLeads.filter((l) => l.status === "converted").length}
              </p>
              <p className="text-xs text-zinc-500 mt-0.5">Converted</p>
            </div>
          </div>
        </Section>
      )}

      {/* Recent contacts */}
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

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
      <p className="text-zinc-400 text-xs uppercase tracking-wider mb-1">{label}</p>
      <p className="text-2xl font-bold text-white">{typeof value === "number" ? value.toLocaleString() : value}</p>
    </div>
  );
}

function Section({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action?: { label: string; href: string };
}) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-medium text-zinc-300">{title}</h2>
        {action && (
          <Link href={action.href} className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">
            {action.label} →
          </Link>
        )}
      </div>
      {children}
    </div>
  );
}
