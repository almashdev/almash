"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

function ConfirmContent() {
  const searchParams = useSearchParams();
  const confirmed = searchParams.get("confirmed") === "true";
  const error = searchParams.get("error") === "true";

  return (
    <>
      {confirmed && (
        <div className="flex flex-col items-center gap-4">
          <div
            className="flex items-center justify-center w-14 h-14 rounded-full"
            style={{ background: "#cc000022" }}
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#cc0000"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-lg font-semibold" style={{ color: "#ffffff" }}>
              Email confirmed
            </p>
            <p className="text-sm leading-relaxed" style={{ color: "#ffffff99" }}>
              Your email is confirmed. You can close this tab and return to the app you signed up from.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="flex flex-col items-center gap-4">
          <div
            className="flex items-center justify-center w-14 h-14 rounded-full"
            style={{ background: "#cc000022" }}
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#cc0000"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-lg font-semibold" style={{ color: "#ffffff" }}>
              Link expired
            </p>
            <p className="text-sm leading-relaxed" style={{ color: "#ffffff99" }}>
              This confirmation link has expired or already been used. Please return to the app and request a new one.
            </p>
          </div>
        </div>
      )}
    </>
  );
}

export default function ConfirmPage() {
  return (
    <main
      style={{ background: "#0a0a0a", minHeight: "100vh" }}
      className="flex flex-col items-center justify-center px-6"
    >
      <div className="flex flex-col items-center gap-10 w-full max-w-sm text-center">
        <span
          className="text-4xl"
          style={{
            fontFamily: "var(--font-pacifico), Pacifico, cursive",
            color: "#cc0000",
          }}
        >
          Almash
        </span>

        <Suspense fallback={null}>
          <ConfirmContent />
        </Suspense>
      </div>
    </main>
  );
}
