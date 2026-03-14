import { notFound } from "next/navigation";
import { Metadata } from "next";
import { businesses } from "@/data/businesses";
import { Navigation } from "@/components/navigation";
import { BusinessEmbed } from "@/components/business-embed";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  return businesses.map((business) => ({
    slug: business.slug,
  }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const business = businesses.find((b) => b.slug === slug);

  if (!business) {
    return {
      title: "Not Found — Almash",
    };
  }

  return {
    title: `${business.name} — Almash`,
    description: business.description,
    openGraph: {
      title: `${business.name} — Almash`,
      description: business.description,
    },
  };
}

export default async function BusinessPage({ params }: PageProps) {
  const { slug } = await params;
  const business = businesses.find((b) => b.slug === slug);

  if (!business) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-[#F5F0EB]">
      <Navigation />
      <BusinessEmbed business={business} />
    </main>
  );
}
