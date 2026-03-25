import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";

export async function GET(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const source = req.nextUrl.searchParams.get("source") ?? "";

  let query = db
    .from("blog_posts")
    .select(
      "id, source, title, slug, excerpt, post_url, meta_description, og_image, featured_image_url, is_published, published_at, created_at, updated_at"
    )
    .order("created_at", { ascending: false });

  if (source) query = query.eq("source", source);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ posts: data ?? [] });
}

export async function POST(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const body = await req.json();

  const { source, title, slug, content_html, excerpt, post_url, meta_description, og_image, featured_image_url, is_published } = body;
  if (!source || !title || !slug) {
    return NextResponse.json({ error: "source, title, slug required" }, { status: 400 });
  }

  const { data, error } = await db
    .from("blog_posts")
    .insert({
      source,
      title,
      slug,
      content_html: content_html ?? "",
      excerpt: excerpt ?? null,
      post_url: post_url ?? null,
      meta_description: meta_description ?? null,
      og_image: og_image ?? null,
      featured_image_url: featured_image_url ?? null,
      is_published: is_published ?? false,
      published_at: is_published ? new Date().toISOString() : null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ post: data }, { status: 201 });
}
