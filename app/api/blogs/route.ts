import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

const ALLOWED_ORIGINS = [
  "https://cleanguys.ca",
  "https://www.cleanguys.ca",
  "https://almashauto.ca",
  "https://www.almashauto.ca",
  "https://adrunners.ca",
  "https://www.adrunners.ca",
  "https://buybackprogram.ca",
  "https://www.buybackprogram.ca",
  "https://zillions.ca",
  "https://www.zillions.ca",
];

function corsHeaders(origin: string | null) {
  const allowed =
    origin && (ALLOWED_ORIGINS.includes(origin) || origin.endsWith(".vercel.app"))
      ? origin
      : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export async function OPTIONS(req: NextRequest) {
  const origin = req.headers.get("origin");
  return new NextResponse(null, { status: 204, headers: corsHeaders(origin) });
}

export async function GET(req: NextRequest) {
  const origin = req.headers.get("origin");
  const source = req.nextUrl.searchParams.get("source");
  const slug = req.nextUrl.searchParams.get("slug");

  if (!source) {
    return NextResponse.json(
      { error: "source is required" },
      { status: 400, headers: corsHeaders(origin) }
    );
  }

  const db = getSupabaseAdmin();

  if (slug) {
    // Single post by slug
    const { data, error } = await db
      .from("blog_posts")
      .select(
        "id, source, title, slug, content_html, excerpt, post_url, meta_description, og_image, featured_image_url, published_at, created_at"
      )
      .eq("source", source)
      .eq("slug", slug)
      .eq("is_published", true)
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Post not found" },
        { status: 404, headers: corsHeaders(origin) }
      );
    }

    return NextResponse.json({ post: data }, { headers: corsHeaders(origin) });
  }

  // All published posts for a source
  const { data, error } = await db
    .from("blog_posts")
    .select(
      "id, source, title, slug, excerpt, post_url, meta_description, og_image, featured_image_url, published_at, created_at"
    )
    .eq("source", source)
    .eq("is_published", true)
    .order("published_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500, headers: corsHeaders(origin) }
    );
  }

  return NextResponse.json({ posts: data ?? [] }, { headers: corsHeaders(origin) });
}
