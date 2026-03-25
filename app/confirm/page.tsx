"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@supabase/supabase-js";

type Status = "loading" | "success" | "error";

function ConfirmContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    const token_hash = searchParams.get("token_hash");
    const type = searchParams.get("type") as "email" | "recovery" | "invite" | "email_change" | null;

    if (!token_hash || !type) {
      setStatus("error");
      return;
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    supabase.auth
      .verifyOtp({ token_hash, type })
      .then(({ error }) => {
        setStatus(error ? "error" : "success");
      });
  }, [searchParams]);

  return (
    <>
      {status === "loading" && (
        <div className="flex flex-col items-center gap-4">
          <div
            className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin"
            style={{ borderColor: "#cc0000", borderTopColor: "transparent" }}
          />
          <p style={{ color: "#ffffff99" }} className="text-sm">
            Verifying your email…
          </p>
        </div>
      )}

      {status === "success" && (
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

      {status === "error" && (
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

        <Suspense
          fallback={
            <div className="flex flex-col items-center gap-4">
              <div
                className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin"
                style={{ borderColor: "#cc0000", borderTopColor: "transparent" }}
              />
              <p style={{ color: "#ffffff99" }} className="text-sm">
                Verifying your email…
              </p>
            </div>
          }
        >
          <ConfirmContent />
        </Suspense>
      </div>
    </main>
  );
}
