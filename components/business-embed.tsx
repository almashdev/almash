"use client";

import { useState, useEffect } from "react";
import { ExternalLink } from "lucide-react";
import type { Business } from "@/data/businesses";

interface BusinessEmbedProps {
  business: Business;
}

export function BusinessEmbed({ business }: BusinessEmbedProps) {
  const noEmbed = "noEmbed" in business && business.noEmbed;
  const [isLoading, setIsLoading] = useState(true);
  const [iframeError, setIframeError] = useState(false);

  useEffect(() => {
    setIsLoading(true);
    setIframeError(false);
  }, [business.slug]);

  const iframeSrc = noEmbed
    ? `/api/proxy?url=${encodeURIComponent(business.url)}`
    : business.url;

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

      {/* Iframe */}
      <div className="flex-1 relative">
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#F5F0EB]">
            <div className="flex flex-col items-center gap-4">
              <div className="w-8 h-8 border-2 border-[#C0392B] border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-[#4A4A4A]">Loading {business.name}...</p>
            </div>
          </div>
        )}

        {iframeError ? (
          <div className="absolute inset-0 flex items-center justify-center bg-[#F5F0EB]">
            <div className="text-center px-6">
              <p className="text-[#4A4A4A] mb-4">{business.name} could not be loaded.</p>
              <a
                href={business.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#C0392B] text-[#F5F0EB] font-medium rounded-md hover:bg-[#A93226] transition-colors"
              >
                Open in new tab
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        ) : (
          <iframe
            key={business.slug}
            src={iframeSrc}
            className="w-full h-full border-0"
            title={business.name}
            onLoad={() => setIsLoading(false)}
            onError={() => {
              setIframeError(true);
              setIsLoading(false);
            }}
          />
        )}
      </div>
    </div>
  );
}
