import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import OverviewCharts from "./components/OverviewCharts";

const BRAND_LABELS: Record<string, string> = {
  cleanguys: "Clean Guys",
  almashauto: "Almash Auto",
  adrunners: "Ad Runners",
  buybackprogram: "BuyBack Program",
  zillions: "Zillions",
};

const BRAND_COLORS: Record<string, string> = {
  cleanguys: "from-blue-600/20 to-blue-900/10 border-blue-800/40",
  almashauto: "from-purple-600/20 to-purple-900/10 border-purple-800/40",
  adrunners: "from-amber-600/20 to-amber-900/10 border-amber-800/40",
  buybackprogram: "from-emerald-600/20 to-emerald-900/10 border-emerald-800/40",
  zillions: "from-rose-600/20 to-rose-900/10 border-rose-800/40",
};

const BRAND_DOTS: Record<string, string> = {
  cleanguys: "bg-blue-500",
  almashauto: "bg-purple-500",
  adrunners: "bg-amber-500",
  buybackprogram: "bg-emerald-500",
  zillions: "bg-rose-500",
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
  new: "bg-blue-500/20 text-blue-400 border border-blue-800/40",
  quoted: "bg-yellow-500/20 text-yellow-400 border border-yellow-800/40",
  follow_up_1: "bg-orange-500/20 text-orange-400 border border-orange-800/40",
  follow_up_2: "bg-orange-500/20 text-orange-400 border border-orange-800/40",
  follow_up_3: "bg-red-500/20 text-red-400 border border-red-800/40",
  closed_won: "bg-green-500/20 text-green-400 border border-green-800/40",
  closed_lost: "bg-zinc-500/20 text-zinc-400 border border-zinc-800/40",
};

const FULFILLMENT_STAGES = ["inquired", "quoted", "sold", "to_fulfill", "fulfilled"] as const;
const FULFILLMENT_LABELS: Record<string, string> = {
  inquired: "Inquired",
  quoted: "Quoted",
  sold: "Sold",
  to_fulfill: "To Fulfill",
  fulfilled: "Fulfilled",
};

const FULFILLMENT_COLORS: Record<string, string> = {
  inquired: "text-zinc-400",
  quoted: "text-yellow-400",
  sold: "text-blue-400",
  to_fulfill: "text-orange-400",
  fulfilled: "text-green-400",
};

const PERIODS = [
  { key: "today", label: "Today" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "quarter", label: "Quarter" },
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
  return { from: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), label: "this week" };
}

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string; period?: string }>;
}) {
  const { brand, period = "week" } = await searchParams;
  // The signed-in Admin's own client: RLS checks the Admin role again.
  const db = await createClient();

  const { from: periodFrom } = getDateRange(period);
  const periodFromISO = periodFrom.toISOString();

  let contactsQuery = db.from("contacts").select("source, status, fulfillment_stage, payment_amount, created_at");
  if (brand) contactsQuery = contactsQuery.eq("source", brand);

  const emailsPeriodQuery = db
    .from("email_log")
    .select("id", { count: "exact", head: true })
    .gte("sent_at", periodFromISO);

  let recentQuery = db
    .from("contacts")
    .select("id, created_at, name, email, source, status")
    .order("created_at", { ascending: false })
    .limit(12);
  if (brand) recentQuery = recentQuery.eq("source", brand);

  let goalsQuery = db.from("goals").select("*").order("created_at", { ascending: false }).limit(6);
  if (brand) goalsQuery = goalsQuery.or(`source.eq.${brand},source.is.null`);

  let leadsQuery = db.from("scrape_leads").select("id, source, status");
  if (brand) leadsQuery = leadsQuery.eq("source", brand);

  // Upcoming calendar events (next 7 days)
  const calendarQuery = db
    .from("calendar_events")
    .select("id, title, event_type, start_at, source")
    .gte("start_at", new Date().toISOString())
    .lte("start_at", new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString())
    .order("start_at", { ascending: true })
    .limit(5);

  const [contactsRes, emailsPeriodRes, recentRes, goalsRes, leadsRes, calendarRes] = await Promise.all([
    contactsQuery,
    emailsPeriodQuery,
    recentQuery,
    goalsQuery,
    leadsQuery,
    calendarQuery,
  ]);

  const contacts = contactsRes.data ?? [];
  const recent = recentRes.data ?? [];
  const goals = goalsRes.data ?? [];
  const scrapeLeads = leadsRes.data ?? [];
  const upcomingEvents = calendarRes.data ?? [];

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

  function goalProgress(goal: {
    goal_type: string;
    source: string | null;
    manual_current: number | null;
    target_value: number;
  }): number {
    if (goal.goal_type === "custom") return goal.manual_current ?? 0;
    const src = goal.source;
    const filtered = src ? contacts.filter((c) => c.source === src) : contacts;
    if (goal.goal_type === "leads") return filtered.length;
    if (goal.goal_type === "closed_won") return filtered.filter((c) => c.status === "closed_won").length;
    if (goal.goal_type === "revenue") return filtered.reduce((s, c) => s + Number(c.payment_amount ?? 0), 0);
    if (goal.goal_type === "scrape_leads") return src ? scrapeLeads.filter((l) => l.source === src).length : scrapeLeads.length;
    return 0;
  }

  const EVENT_TYPE_COLORS: Record<string, string> = {
    meeting: "bg-blue-500",
    booking: "bg-purple-500",
    inquiry: "bg-yellow-500",
    fulfillment_deadline: "bg-red-500",
    reminder: "bg-orange-500",
    other: "bg-zinc-500",
  };

  const brandSuffix = brand ? `?brand=${brand}` : "";

  return (
    <div className="space-y-5">
      {/* Header + period picker */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-white">Overview</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            {brand ? BRAND_LABELS[brand] ?? brand : "All brands"}
          </p>
        </div>
        <div className="flex gap-1 bg-zinc-900 border border-zinc-800 rounded-lg p-1 shrink-0">
          {PERIODS.map((p) => (
            <Link
              key={p.key}
              href={`/admin?${brand ? `brand=${brand}&` : ""}period=${p.key}`}
              className={`px-3 py-1 rounded text-xs transition-colors ${
                period === p.key ? "bg-zinc-700 text-white" : "text-zinc-400 hover:text-white"
              }`}
            >
              {p.label}
            </Link>
          ))}
        </div>
      </div>

      {/* Colored stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-gradient-to-br from-blue-600/25 to-blue-900/10 border border-blue-800/40 rounded-xl p-4">
          <p className="text-blue-300 text-xs uppercase tracking-wider mb-1">Total Contacts</p>
          <p className="text-3xl font-bold text-white">{contacts.length}</p>
        </div>
        <div className="bg-gradient-to-br from-violet-600/25 to-violet-900/10 border border-violet-800/40 rounded-xl p-4">
          <p className="text-violet-300 text-xs uppercase tracking-wider mb-1">Emails Sent</p>
          <p className="text-3xl font-bold text-white">{(emailsPeriodRes.count ?? 0).toLocaleString()}</p>
        </div>
        <div className="bg-gradient-to-br from-amber-600/25 to-amber-900/10 border border-amber-800/40 rounded-xl p-4">
          <p className="text-amber-300 text-xs uppercase tracking-wider mb-1">Active Leads</p>
          <p className="text-3xl font-bold text-white">{(perStatus["new"] ?? 0) + (perStatus["quoted"] ?? 0)}</p>
        </div>
        <div className="bg-gradient-to-br from-emerald-600/25 to-emerald-900/10 border border-emerald-800/40 rounded-xl p-4">
          <p className="text-emerald-300 text-xs uppercase tracking-wider mb-1">Total Revenue</p>
          <p className="text-3xl font-bold text-white">
            ${totalRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </p>
        </div>
      </div>

      {/* Charts row */}
      <OverviewCharts perBrand={perBrand} perStatus={perStatus} />

      {/* Goals */}
      {goals.length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-medium text-zinc-300">Goals</h2>
            <Link href={`/admin/goals${brandSuffix}`} className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">View all →</Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {goals.map((goal) => {
              const current = goalProgress(goal);
              const pct = goal.target_value > 0 ? Math.min(100, Math.round((current / goal.target_value) * 100)) : 0;
              const barColor = pct >= 100 ? "bg-green-500" : pct >= 60 ? "bg-blue-500" : pct >= 30 ? "bg-amber-500" : "bg-red-500";
              const textColor = pct >= 100 ? "text-green-400" : pct >= 60 ? "text-blue-400" : pct >= 30 ? "text-amber-400" : "text-red-400";
              const isRevenue = goal.goal_type === "revenue";
              const fmt = (v: number) =>
                isRevenue
                  ? `$${v.toLocaleString(undefined, { maximumFractionDigits: 0 })}`
                  : v.toLocaleString(undefined, { maximumFractionDigits: 1 });
              return (
                <Link key={goal.id} href={`/admin/goals${brandSuffix}`} className="bg-zinc-800/60 hover:bg-zinc-800 rounded-xl p-3 transition-colors block">
                  <div className="flex justify-between items-start mb-1.5">
                    <p className="text-xs text-zinc-200 font-medium leading-snug pr-2">{goal.title}</p>
                    <span className={`text-sm font-bold shrink-0 ${textColor}`}>{pct}%</span>
                  </div>
                  <p className="text-xs text-zinc-500 mb-2">{fmt(current)} / {fmt(goal.target_value)}</p>
                  <div className="w-full bg-zinc-700 rounded-full h-1.5">
                    <div className={`${barColor} h-1.5 rounded-full transition-all`} style={{ width: `${pct}%` }} />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Three column row: Fulfillment + Outbound Leads + Upcoming Events */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Fulfillment pipeline */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-medium text-zinc-300">Fulfillment</h2>
            <Link href={`/admin/fulfillment${brandSuffix}`} className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">Open →</Link>
          </div>
          <div className="space-y-2">
            {FULFILLMENT_STAGES.map((stage) => {
              const count = perFulfillment[stage] ?? 0;
              const max = Math.max(...FULFILLMENT_STAGES.map((s) => perFulfillment[s] ?? 0), 1);
              const w = Math.round((count / max) * 100);
              return (
                <div key={stage} className="flex items-center gap-2">
                  <span className="text-xs text-zinc-500 w-20 shrink-0">{FULFILLMENT_LABELS[stage]}</span>
                  <div className="flex-1 bg-zinc-800 rounded-full h-1.5">
                    <div className={`h-1.5 rounded-full ${count > 0 ? "bg-zinc-500" : ""}`} style={{ width: `${w}%` }} />
                  </div>
                  <span className={`text-sm font-medium w-6 text-right ${FULFILLMENT_COLORS[stage]}`}>{count}</span>
                </div>
              );
            })}
          </div>
          {totalRevenue > 0 && (
            <p className="text-xs text-zinc-500 mt-3 pt-3 border-t border-zinc-800">
              Revenue: <span className="text-emerald-400 font-medium">${totalRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
            </p>
          )}
        </div>

        {/* Outbound leads */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-medium text-zinc-300">Outbound Leads</h2>
            <Link href={`/admin/leads${brandSuffix}`} className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">Open →</Link>
          </div>
          {scrapeLeads.length === 0 ? (
            <p className="text-zinc-600 text-xs mt-4">No scraped leads yet</p>
          ) : (
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-xs text-zinc-400">Total</span>
                <span className="text-lg font-bold text-white">{scrapeLeads.length}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-xs text-zinc-400">Active</span>
                <span className="text-lg font-bold text-yellow-400">{activeLeadsCount}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-xs text-zinc-400">Converted</span>
                <span className="text-lg font-bold text-green-400">{scrapeLeads.filter((l) => l.status === "converted").length}</span>
              </div>
            </div>
          )}
        </div>

        {/* Upcoming events */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-medium text-zinc-300">Upcoming (7 days)</h2>
            <Link href="/admin/calendar" className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">Open →</Link>
          </div>
          {upcomingEvents.length === 0 ? (
            <p className="text-zinc-600 text-xs mt-4">No upcoming events</p>
          ) : (
            <div className="space-y-2">
              {upcomingEvents.map((e) => (
                <div key={e.id} className="flex items-start gap-2">
                  <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${EVENT_TYPE_COLORS[e.event_type] ?? "bg-zinc-500"}`} />
                  <div className="min-w-0">
                    <p className="text-xs text-white truncate">{e.title}</p>
                    <p className="text-xs text-zinc-500">
                      {new Date(e.start_at).toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Brand quick nav */}
      {!brand && (
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          {Object.entries(BRAND_LABELS).map(([key, label]) => (
            <Link
              key={key}
              href={`/admin/contacts?source=${key}`}
              className={`bg-gradient-to-br ${BRAND_COLORS[key]} rounded-xl p-3 hover:opacity-90 transition-opacity`}
            >
              <div className="flex items-center gap-2 mb-1">
                <span className={`w-2 h-2 rounded-full ${BRAND_DOTS[key]}`} />
                <p className="text-xs font-medium text-white">{label}</p>
              </div>
              <p className="text-2xl font-bold text-white">{perBrand[key] ?? 0}</p>
              <p className="text-xs text-zinc-400 mt-0.5">contacts</p>
            </Link>
          ))}
        </div>
      )}

      {/* Recent contacts */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-medium text-zinc-300">Recent Contacts</h2>
          <Link href={`/admin/contacts${brandSuffix}`} className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">View all →</Link>
        </div>
        <div className="divide-y divide-zinc-800">
          {recent.map((c) => (
            <Link
              key={c.id}
              href={`/admin/contacts/${c.id}${brandSuffix}`}
              className="flex items-center justify-between py-2.5 hover:bg-zinc-800/40 -mx-2 px-2 rounded transition-colors"
            >
              <div className="min-w-0 flex items-center gap-2.5">
                <span className={`w-2 h-2 rounded-full shrink-0 ${BRAND_DOTS[c.source] ?? "bg-zinc-500"}`} />
                <div className="min-w-0">
                  <p className="text-sm text-white truncate">{c.name ?? c.email}</p>
                  <p className="text-xs text-zinc-500">
                    {BRAND_LABELS[c.source]} · {new Date(c.created_at).toLocaleDateString()}
                  </p>
                </div>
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
      </div>
    </div>
  );
}
