"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";

const BRANDS = [
  { key: "cleanguys", label: "Clean Guys" },
  { key: "almashauto", label: "Almash Auto" },
  { key: "adrunners", label: "Ad Runners" },
  { key: "buybackprogram", label: "BuyBack Program" },
  { key: "zillions", label: "Zillions" },
];

interface BlogPost {
  id: string;
  source: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content_html: string;
  post_url: string | null;
  meta_description: string | null;
  og_image: string | null;
  featured_image_url: string | null;
  is_published: boolean;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const EMPTY_FORM = {
  title: "",
  slug: "",
  excerpt: "",
  content_html: "",
  post_url: "",
  meta_description: "",
  og_image: "",
  featured_image_url: "",
  is_published: false,
};

function BlogsContent() {
  const searchParams = useSearchParams();
  const initialBrand = searchParams.get("brand") ?? BRANDS[0].key;

  const [selectedBrand, setSelectedBrand] = useState(initialBrand);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedPost, setSelectedPost] = useState<BlogPost | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [preview, setPreview] = useState(false);
  const [tab, setTab] = useState<"content" | "seo">("content");

  const [form, setForm] = useState(EMPTY_FORM);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/admin/blogs?source=${selectedBrand}`);
    const data = await res.json();
    setPosts(data.posts ?? []);
    setLoading(false);
  }, [selectedBrand]);

  useEffect(() => {
    fetchPosts();
    setSelectedPost(null);
    setIsNew(false);
  }, [fetchPosts]);

  function openPost(post: BlogPost) {
    setSelectedPost(post);
    setIsNew(false);
    setPreview(false);
    setTab("content");
    setForm({
      title: post.title,
      slug: post.slug,
      excerpt: post.excerpt ?? "",
      content_html: post.content_html,
      post_url: post.post_url ?? "",
      meta_description: post.meta_description ?? "",
      og_image: post.og_image ?? "",
      featured_image_url: post.featured_image_url ?? "",
      is_published: post.is_published,
    });
    setSaveMsg("");
  }

  function openNew() {
    setSelectedPost(null);
    setIsNew(true);
    setPreview(false);
    setTab("content");
    setForm(EMPTY_FORM);
    setSaveMsg("");
  }

  async function handleSave() {
    setSaving(true);
    setSaveMsg("");

    const payload = {
      ...form,
      excerpt: form.excerpt || null,
      post_url: form.post_url || null,
      meta_description: form.meta_description || null,
      og_image: form.og_image || null,
      featured_image_url: form.featured_image_url || null,
    };

    if (isNew) {
      const res = await fetch("/api/admin/blogs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, source: selectedBrand }),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveMsg("Created");
        setIsNew(false);
        setSelectedPost(data.post);
        await fetchPosts();
      } else {
        setSaveMsg(data.error ?? "Error");
      }
    } else if (selectedPost) {
      const res = await fetch(`/api/admin/blogs/${selectedPost.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveMsg("Saved");
        setSelectedPost(data.post);
        await fetchPosts();
      } else {
        setSaveMsg(data.error ?? "Error");
      }
    }

    setSaving(false);
    setTimeout(() => setSaveMsg(""), 3000);
  }

  async function handleDelete() {
    if (!selectedPost || !confirm("Delete this post?")) return;
    setDeleting(true);
    await fetch(`/api/admin/blogs/${selectedPost.id}`, { method: "DELETE" });
    setSelectedPost(null);
    setIsNew(false);
    await fetchPosts();
    setDeleting(false);
  }

  const hasEditor = selectedPost || isNew;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">Blogs</h1>
          <p className="text-zinc-400 text-sm">{posts.length} post{posts.length !== 1 ? "s" : ""}</p>
        </div>
      </div>

      <div className="flex gap-4 h-[calc(100vh-12rem)]">
        {/* Brand + post list */}
        <div className="w-64 flex-shrink-0 flex flex-col gap-2">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
            {BRANDS.map((b) => (
              <button
                key={b.key}
                onClick={() => setSelectedBrand(b.key)}
                className={`w-full text-left px-4 py-2.5 text-sm transition-colors border-b border-zinc-800 last:border-0 ${
                  selectedBrand === b.key
                    ? "bg-zinc-800 text-white"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-800/60"
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-xl flex-1 overflow-y-auto">
            <div className="p-2 border-b border-zinc-800">
              <button
                onClick={openNew}
                className="w-full text-left px-3 py-2 text-sm text-zinc-400 hover:text-white hover:bg-zinc-800/60 rounded-lg transition-colors"
              >
                + New post
              </button>
            </div>
            {loading && <p className="text-zinc-500 text-xs px-4 py-3">Loading…</p>}
            {!loading && posts.length === 0 && (
              <p className="text-zinc-500 text-xs px-4 py-3">No posts yet</p>
            )}
            {posts.map((p) => (
              <button
                key={p.id}
                onClick={() => openPost(p)}
                className={`w-full text-left px-4 py-3 border-b border-zinc-800/50 last:border-0 transition-colors ${
                  selectedPost?.id === p.id ? "bg-zinc-800" : "hover:bg-zinc-800/40"
                }`}
              >
                <p className="text-sm text-white truncate">{p.title}</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className={`text-xs ${p.is_published ? "text-green-400" : "text-zinc-500"}`}>
                    {p.is_published ? "Published" : "Draft"}
                  </span>
                  <span className="text-zinc-600 text-xs">
                    {new Date(p.created_at).toLocaleDateString()}
                  </span>
                </div>
                {p.post_url && (
                  <a
                    href={p.post_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="text-xs text-zinc-500 hover:text-zinc-300 underline truncate block mt-0.5 transition-colors"
                  >
                    View post ↗
                  </a>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Editor */}
        <div className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col overflow-hidden">
          {!hasEditor ? (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-zinc-500 text-sm">Select a post or create a new one</p>
            </div>
          ) : (
            <>
              {/* Toolbar */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
                <div className="flex items-center gap-3">
                  <span className="text-sm text-zinc-300 font-medium">
                    {isNew ? "New Post" : form.title || "Untitled"}
                  </span>
                  <button
                    onClick={() => setPreview((v) => !v)}
                    className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
                  >
                    {preview ? "Edit" : "Preview"}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  {saveMsg && (
                    <span
                      className={`text-xs ${
                        saveMsg === "Saved" || saveMsg === "Created"
                          ? "text-green-400"
                          : "text-red-400"
                      }`}
                    >
                      {saveMsg}
                    </span>
                  )}
                  {!isNew && selectedPost && (
                    <button
                      onClick={handleDelete}
                      disabled={deleting}
                      className="text-xs text-zinc-500 hover:text-red-400 transition-colors disabled:opacity-50"
                    >
                      Delete
                    </button>
                  )}
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    className="bg-white text-zinc-900 text-xs font-medium px-3 py-1.5 rounded-lg hover:bg-zinc-100 disabled:opacity-50 transition-colors"
                  >
                    {saving ? "Saving…" : isNew ? "Create" : "Save"}
                  </button>
                </div>
              </div>

              {preview ? (
                <div className="flex-1 overflow-y-auto p-6">
                  {form.featured_image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={form.featured_image_url}
                      alt="Featured"
                      className="w-full max-h-64 object-cover rounded-lg mb-4"
                    />
                  )}
                  <h2 className="text-xl font-semibold text-white mb-2">{form.title}</h2>
                  {form.excerpt && (
                    <p className="text-zinc-400 text-sm mb-4 italic">{form.excerpt}</p>
                  )}
                  <div
                    className="prose prose-invert prose-sm max-w-none text-zinc-300"
                    dangerouslySetInnerHTML={{ __html: form.content_html }}
                  />
                </div>
              ) : (
                <>
                  {/* Tab bar */}
                  <div className="flex border-b border-zinc-800 px-4">
                    {(["content", "seo"] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setTab(t)}
                        className={`px-3 py-2 text-xs capitalize transition-colors border-b-2 -mb-px ${
                          tab === t
                            ? "border-white text-white"
                            : "border-transparent text-zinc-500 hover:text-zinc-300"
                        }`}
                      >
                        {t === "seo" ? "SEO & Images" : "Content"}
                      </button>
                    ))}
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {tab === "content" ? (
                      <>
                        <Field label="Title">
                          <input
                            value={form.title}
                            onChange={(e) => {
                              const title = e.target.value;
                              setForm((f) => ({
                                ...f,
                                title,
                                slug: isNew ? slugify(title) : f.slug,
                              }));
                            }}
                            placeholder="Post title"
                            className={inputCls}
                          />
                        </Field>
                        <Field label="Slug">
                          <input
                            value={form.slug}
                            onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                            placeholder="post-url-slug"
                            className={inputCls}
                          />
                        </Field>
                        <Field label="Live URL (optional)">
                          <input
                            value={form.post_url}
                            onChange={(e) => setForm((f) => ({ ...f, post_url: e.target.value }))}
                            placeholder="https://..."
                            className={inputCls}
                          />
                        </Field>
                        <Field label="Excerpt (optional)">
                          <input
                            value={form.excerpt}
                            onChange={(e) => setForm((f) => ({ ...f, excerpt: e.target.value }))}
                            placeholder="Short summary shown in post listings"
                            className={inputCls}
                          />
                        </Field>
                        <Field label="Content (HTML)">
                          <textarea
                            value={form.content_html}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, content_html: e.target.value }))
                            }
                            rows={14}
                            placeholder="<p>Write your post here…</p>"
                            className={`${inputCls} font-mono text-xs resize-none`}
                          />
                        </Field>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.is_published}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, is_published: e.target.checked }))
                            }
                            className="w-4 h-4 rounded"
                          />
                          <span className="text-sm text-zinc-300">Published</span>
                        </label>
                        {selectedPost?.updated_at && (
                          <p className="text-xs text-zinc-600">
                            Last saved {new Date(selectedPost.updated_at).toLocaleString()}
                          </p>
                        )}
                      </>
                    ) : (
                      <>
                        <Field label="Featured Image URL">
                          <input
                            value={form.featured_image_url}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, featured_image_url: e.target.value }))
                            }
                            placeholder="https://... (shown at top of post)"
                            className={inputCls}
                          />
                        </Field>
                        {form.featured_image_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={form.featured_image_url}
                            alt="Featured preview"
                            className="w-full max-h-40 object-cover rounded-lg"
                          />
                        )}
                        <Field label="Meta Description (SEO)">
                          <textarea
                            value={form.meta_description}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, meta_description: e.target.value }))
                            }
                            rows={3}
                            placeholder="150–160 character description for search engines"
                            className={`${inputCls} resize-none`}
                          />
                          <p className="text-xs text-zinc-600 mt-1">
                            {form.meta_description.length}/160 characters
                          </p>
                        </Field>
                        <Field label="OG Image URL (social share preview)">
                          <input
                            value={form.og_image}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, og_image: e.target.value }))
                            }
                            placeholder="https://... (1200×630px recommended)"
                            className={inputCls}
                          />
                        </Field>
                        {form.og_image && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={form.og_image}
                            alt="OG image preview"
                            className="w-full max-h-40 object-cover rounded-lg"
                          />
                        )}
                        <div className="bg-zinc-800/50 rounded-lg p-3 text-xs text-zinc-400 space-y-1">
                          <p className="font-medium text-zinc-300">How to add images</p>
                          <p>Upload your image to any hosting service (Google Drive, Supabase Storage, Cloudinary, etc.) and paste the public URL above.</p>
                          <p>For Supabase Storage: Dashboard → Storage → Upload → Copy public URL.</p>
                        </div>
                      </>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const inputCls =
  "w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs text-zinc-400 mb-1">{label}</label>
      {children}
    </div>
  );
}

export default function BlogsPage() {
  return (
    <Suspense>
      <BlogsContent />
    </Suspense>
  );
}
