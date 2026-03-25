import { MetadataRoute } from "next";
import { businesses } from "@/data/businesses";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://almash.ca";

  const businessPages = businesses.map((b) => ({
    url: `${base}/${b.slug}`,
    lastModified: new Date(),
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  return [
    {
      url: base,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 1,
    },
    ...businessPages,
  ];
}
