"use client";

import { useState } from "react";

const DASHBOARDS = [
  { key: "cleanguys", name: "Clean Guys", url: "https://cleanguys.ca", adminUrl: "https://cleanguys.ca/admin", description: "Exterior property services" },
  { key: "zillions", name: "Zillions", url: "https://zillions.ca", adminUrl: "https://zillions.ca/admin", description: "Custom merchandise" },
  { key: "almashauto", name: "Almash Auto", url: "https://almashauto.ca", adminUrl: null, description: "Private Mercedes rental fleet" },
  { key: "adrunners", name: "Ad Runners", url: "https://adrunners.ca", adminUrl: null, description: "Door hanger printing & distribution" },
  { key: "buybackprogram", name: "BuyBack Program", url: "https://buybackprogram.ca", adminUrl: null, description: "Buy & sell used phones" },
  { key: "ejar", name: "EJAR", url: "https://ejar.ca", adminUrl: null, description: "Peer-to-peer rental marketplace" },
  { key: "tokenrocket", name: "TokenRocket", url: "https://tokenrocket.ca", adminUrl: null, description: "Web3 marketing" },
  { key: "piggybank", name: "PiggyBank", url: "https://piggybank.cards", adminUrl: null, description: "Crypto-to-real-world spending" },
];

export default function DashboardsPage() {
  const [preview, setPreview] = useState<{ name: string; url: string } | null>(null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Dashboards</h1>
        <p className="text-zinc-400 text-sm mt-0.5">Quick links to each brand's site and admin</p>
      </div>

      {/* Inline site preview */}
      {preview && (
        <div className="bg-zinc-900 border border-zinc-700 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-800">
            <p className="text-sm text-white font-medium">{preview.name}</p>
            <div className="flex items-center gap-3">
              <a
                href={preview.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-zinc-400 hover:text-white transition-colors"
              >
                Open in tab ↗
              </a>
              <button
                onClick={() => setPreview(null)}
                className="text-zinc-500 hover:text-white text-xs transition-colors"
              >
                ✕ Close
              </button>
            </div>
          </div>
          <iframe
            src={`/api/proxy?url=${encodeURIComponent(preview.url)}`}
            className="w-full"
            style={{ height: "70vh" }}
            title={preview.name}
          />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {DASHBOARDS.map((d) => (
          <div
            key={d.key}
            className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex flex-col gap-3"
          >
            <div>
              <p className="text-white font-medium">{d.name}</p>
              <p className="text-zinc-500 text-xs mt-0.5">{d.description}</p>
            </div>
            <div className="flex gap-2 mt-auto flex-wrap">
              <button
                onClick={() =>
                  setPreview(
                    preview?.key === d.key ? null : { ...d, key: d.key }
                  )
                }
                className="flex-1 text-center text-xs px-3 py-2 rounded-lg bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white transition-colors"
              >
                {preview?.key === d.key ? "Close preview" : "Preview"}
              </button>
              <a
                href={d.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 text-center text-xs px-3 py-2 rounded-lg border border-zinc-700 text-zinc-300 hover:text-white hover:border-zinc-600 transition-colors"
              >
                Website ↗
              </a>
              {d.adminUrl ? (
                <a
                  href={d.adminUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 text-center text-xs px-3 py-2 rounded-lg bg-zinc-800 text-white hover:bg-zinc-700 transition-colors"
                >
                  Admin ↗
                </a>
              ) : (
                <span className="flex-1 text-center text-xs px-3 py-2 rounded-lg bg-zinc-800/40 text-zinc-600 cursor-default">
                  No admin
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
