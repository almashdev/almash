import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function ConfirmPage({
  searchParams,
}: {
  searchParams: { confirmed?: string; error?: string };
}) {
  const success = searchParams.confirmed === "true";
  const error = searchParams.error === "true";

  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex, nofollow" />
        <title>{success ? "Email Confirmed" : "Confirmation"}</title>
      </head>
      <body
        style={{
          margin: 0,
          padding: 0,
          background: "#f5f5f5",
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "100vh",
        }}
      >
        <div
          style={{
            background: "#ffffff",
            borderRadius: "12px",
            padding: "48px 40px",
            maxWidth: "440px",
            width: "100%",
            margin: "24px",
            textAlign: "center",
            boxShadow: "0 2px 16px rgba(0,0,0,0.08)",
          }}
        >
          {success ? (
            <>
              <div style={{ fontSize: "40px", marginBottom: "20px" }}>✓</div>
              <p
                style={{
                  margin: "0 0 12px",
                  fontSize: "22px",
                  fontWeight: 700,
                  color: "#111111",
                }}
              >
                Email confirmed!
              </p>
              <p style={{ margin: 0, fontSize: "15px", color: "#666666", lineHeight: 1.6 }}>
                You can now log in to your account.
              </p>
            </>
          ) : error ? (
            <>
              <div style={{ fontSize: "40px", marginBottom: "20px" }}>✕</div>
              <p
                style={{
                  margin: "0 0 12px",
                  fontSize: "22px",
                  fontWeight: 700,
                  color: "#111111",
                }}
              >
                Something went wrong.
              </p>
              <p style={{ margin: 0, fontSize: "15px", color: "#666666", lineHeight: 1.6 }}>
                Your confirmation link may have expired. Please try again or contact support.
              </p>
            </>
          ) : (
            <p style={{ margin: 0, fontSize: "15px", color: "#666666" }}>
              Verifying your email…
            </p>
          )}
        </div>
      </body>
    </html>
  );
}
