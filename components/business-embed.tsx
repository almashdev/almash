"use client";

import { useState, useEffect } from "react";
import { ExternalLink } from "lucide-react";
import type { Business } from "@/data/businesses";

interface BusinessEmbedProps {
  business: Business;
}

export function BusinessEmbed({ business }: BusinessEmbedProps) {
  const noEmbed = "noEmbed" in business && business.noEmbed;
  const [iframeError, setIframeError] = useState(noEmbed);
  const [isLoading, setIsLoading] = useState(!noEmbed);
  const [ogImage, setOgImage] = useState<string | null>(null);

  useEffect(() => {
    const skip = "noEmbed" in business && business.noEmbed;
    setIframeError(skip ? true : false);
    setIsLoading(skip ? false : true);
    setOgImage(null);
  }, [business.slug]);

  useEffect(() => {
    if (!noEmbed) return;
    fetch(`/api/og-image?url=${encodeURIComponent(business.url)}`)
      .then((r) => r.json())
      .then((data) => setOgImage(data.image ?? null))
      .catch(() => null);
  }, [business.slug, business.url, noEmbed]);

  const handleIframeLoad = () => {
    setIsLoading(false);
  };

  const handleIframeError = () => {
    setIframeError(true);
    setIsLoading(false);
  };

  return (
    <div className="pt-16 flex flex-col h-screen">
      {/* Header Bar */}
      <div className="flex-shrink-0 h-20 bg-[#1A1A1A] flex items-center justify-between px-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-bold tracking-wide uppercase text-[#F5F0EB]">
            {business.name}
          </h1>
          <p className="text-sm text-[#F5F0EB]/60 hidden sm:block">
            {business.description}
          </p>
        </div>
        <a
          href={business.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 px-5 py-2.5 bg-[#C0392B] text-[#F5F0EB] text-sm font-medium rounded-md hover:bg-[#A93226] transition-colors"
        >
          Open Full Site
          <ExternalLink className="w-4 h-4" />
        </a>
      </div>

      {/* Iframe or Fallback */}
      <div className="flex-1 relative">
        {isLoading && !iframeError && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#F5F0EB]">
            <div className="flex flex-col items-center gap-4">
              <div className="w-8 h-8 border-2 border-[#C0392B] border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-[#4A4A4A]">Loading {business.name}...</p>
            </div>
          </div>
        )}

        {iframeError ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#F5F0EB] overflow-y-auto">
            <div className="w-full max-w-2xl mx-auto px-6 py-10 text-center">
              {ogImage && (
                <a
                  href={business.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block mb-8 rounded-xl overflow-hidden shadow-md border border-[#E8E3DE] hover:shadow-lg transition-shadow"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={ogImage}
                    alt={`${business.name} preview`}
                    className="w-full object-cover"
                  />
                </a>
              )}
              <h2 className="text-2xl font-bold tracking-wide uppercase text-[#1A1A1A]">
                {business.name}
              </h2>
              <p className="mt-3 text-[#4A4A4A]">{business.description}</p>
              <a
                href={business.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex items-center gap-2 px-8 py-3 bg-[#C0392B] text-[#F5F0EB] font-medium rounded-md hover:bg-[#A93226] transition-colors"
              >
                Visit Site
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        ) : (
          <iframe
            src={business.url}
            className="w-full h-full border-0"
            title={business.name}
            onLoad={handleIframeLoad}
            onError={handleIframeError}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          />
        )}
      </div>
    </div>
  );
}
