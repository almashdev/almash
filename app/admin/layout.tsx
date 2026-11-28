"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useState, Suspense } from "react";
import { ADMIN_TOP, topCurrent, withBrand } from "@/lib/admin-top";

const BRANDS = [
  { key: "cleanguys", label: "Clean Guys" },
  { key: "almashauto", label: "Almash Auto" },
  { key: "adrunners", label: "Ad Runners" },
  { key: "buybackprogram", label: "BuyBack Program" },
  { key: "zillions", label: "Zillions" },
];

const NAV = [
  { href: "/admin", label: "Overview", icon: "▦", exact: true },
  { href: "/admin/contacts", label: "Contacts", icon: "👥" },
  { href: "/admin/leads", label: "Leads", icon: "🎯" },
  { href: "/admin/fulfillment", label: "Fulfillment", icon: "📦" },
  { href: "/admin/goals", label: "Goals", icon: "🏆" },
  { href: "/admin/calendar", label: "Calendar", icon: "📅" },
  { href: "/admin/financial", label: "Financials", icon: "💰" },
  { href: "/admin/emails", label: "Email Log", icon: "✉️" },
  { href: "/admin/templates", label: "Templates", icon: "📝" },
  { href: "/admin/blogs", label: "Blogs", icon: "📰" },
  { href: "/admin/tools", label: "Tools", icon: "🔧" },
  { href: "/admin/dashboards", label: "Dashboards", icon: "↗" },
];

function SidebarContent({ onClose }: { onClose: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const brand = searchParams.get("brand") ?? "";

  function withBrand(href: string) {
    if (!brand) return href;
    return `${href}?brand=${brand}`;
  }

  function handleBrandClick(key: string) {
    const newBrand = brand === key ? "" : key;
    const params = new URLSearchParams();
    if (newBrand) params.set("brand", newBrand);
    const query = params.toString();
    router.push(`${pathname}${query ? "?" + query : ""}`);
    onClose();
  }

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <>
      {/* Logo */}
      <div className="px-5 py-5 border-b border-zinc-800">
        <p className="text-zinc-400 text-xs uppercase tracking-widest mb-0.5">Almash</p>
        <p className="text-white font-semibold">CRM Dashboard</p>
      </div>

      {/* Brand filter — above nav */}
      <div className="p-3 border-b border-zinc-800">
        <p className="text-zinc-600 text-xs uppercase tracking-wider px-2 mb-2">Brand</p>
        <div className="space-y-0.5">
          {BRANDS.map((b) => (
            <button
              key={b.key}
              onClick={() => handleBrandClick(b.key)}
              className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-colors text-left ${
                brand === b.key
                  ? "bg-zinc-700 text-white"
                  : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/60"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full inline-block flex-shrink-0 ${
                  brand === b.key ? "bg-white" : "bg-zinc-600"
                }`}
              />
              {b.label}
            </button>
          ))}
          {brand && (
            <button
              onClick={() => handleBrandClick(brand)}
              className="w-full text-left px-3 py-1 text-xs text-zinc-600 hover:text-zinc-400 transition-colors"
            >
              Show all
            </button>
          )}
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
        {NAV.map((item) => {
          const active = item.exact
            ? pathname === item.href
            : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={withBrand(item.href)}
              onClick={onClose}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                active
                  ? "bg-zinc-800 text-white"
                  : "text-zinc-400 hover:text-white hover:bg-zinc-800/60"
              }`}
            >
              <span className="text-base leading-none">{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Sign out */}
      <div className="p-3 border-t border-zinc-800">
        <button
          onClick={handleLogout}
          className="w-full text-left px-3 py-2 rounded-lg text-sm text-zinc-400 hover:text-white hover:bg-zinc-800/60 transition-colors"
        >
          Sign out
        </button>
      </div>
    </>
  );
}

function TopBar({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const brand = searchParams.get("brand") ?? "";
  const here = topCurrent(ADMIN_TOP, pathname);
  const cell =
    "flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1.5 text-[11px] leading-tight font-semibold whitespace-nowrap";

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <div className="md:hidden flex items-stretch gap-0.5 px-2 py-1.5 bg-zinc-900 border-b border-zinc-800 sticky top-0 z-10">
      <button onClick={onMenu} className={`${cell} text-zinc-400 hover:text-white`} aria-label="Open menu">
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
        <span>Menu</span>
      </button>
      {ADMIN_TOP.map((l) => (
        <Link
          key={l.href}
          href={withBrand(l.href, brand)}
          aria-current={here === l ? "page" : undefined}
          className={`${cell} ${here === l ? "bg-zinc-100 text-zinc-900" : "text-zinc-400 hover:text-white"}`}
        >
          <span className="text-base leading-none" aria-hidden="true">{l.icon}</span>
          <span>{l.label}</span>
        </Link>
      ))}
      <button onClick={handleLogout} className={`${cell} text-zinc-400 hover:text-white`}>
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 4H6.5A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20H9M15 8l4 4-4 4M19 12H9" />
        </svg>
        <span>Sign out</span>
      </button>
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const sidebar = (
    <aside className="w-56 bg-zinc-900 border-r border-zinc-800 flex flex-col h-full">
      <Suspense fallback={null}>
        <SidebarContent onClose={() => setSidebarOpen(false)} />
      </Suspense>
    </aside>
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-white flex">
      {/* Desktop sidebar */}
      <div className="hidden md:flex flex-col fixed inset-y-0 left-0 z-30 w-56">
        {sidebar}
      </div>

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/60 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Mobile sidebar */}
      <div
        className={`fixed inset-y-0 left-0 z-30 w-56 flex flex-col transition-transform duration-200 md:hidden ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {sidebar}
      </div>

      {/* Main content */}
      <div className="flex-1 md:ml-56 min-h-screen flex flex-col">
        {/* Mobile top bar */}
        <Suspense fallback={null}>
          <TopBar onMenu={() => setSidebarOpen(true)} />
        </Suspense>

        <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
