import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");
  if (!url) return new NextResponse("Missing url", { status: 400 });

  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return new NextResponse("Failed to fetch", { status: 502 });
  }

  const contentType = res.headers.get("content-type") ?? "text/html";
  const body = await res.text();

  let finalBody = body;
  if (contentType.includes("text/html")) {
    // Inject base tag so relative URLs resolve against the real origin
    const baseTag = `<base href="${url}">`;
    if (/<head[^>]*>/i.test(finalBody)) {
      finalBody = finalBody.replace(/<head[^>]*>/i, (m) => `${m}${baseTag}`);
    } else {
      finalBody = baseTag + finalBody;
    }

    // Neutralize common frame-busting JS patterns
    finalBody = finalBody
      .replace(
        /if\s*\(\s*(?:window\.)?top\s*!={1,2}=?\s*(?:window\.)?(?:self|window)\s*\)/gi,
        "if(false)"
      )
      .replace(
        /if\s*\(\s*(?:window\.)?(?:self|window)\s*!={1,2}=?\s*(?:window\.)?top\s*\)/gi,
        "if(false)"
      )
      .replace(/top\.location(?:\.href)?\s*=/gi, "void(0);/*")
      .replace(/window\.top\.location/gi, "window.self.location");
  }

  const headers = new Headers({ "content-type": contentType });
  // Deliberately omit X-Frame-Options and Content-Security-Policy
  // so the browser allows this in an iframe

  return new NextResponse(finalBody, { status: res.status, headers });
}
