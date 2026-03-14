"use client";

import { useEffect, useRef, useState } from "react";
import { timeline } from "@/data/businesses";

export function TimelineSection() {
  const [visibleItems, setVisibleItems] = useState<Set<number>>(new Set());
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const index = parseInt(
            entry.target.getAttribute("data-index") || "0"
          );
          if (entry.isIntersecting) {
            setVisibleItems((prev) => new Set([...prev, index]));
          }
        });
      },
      { threshold: 0.2 }
    );

    itemRefs.current.forEach((ref) => {
      if (ref) observer.observe(ref);
    });

    return () => observer.disconnect();
  }, []);

  return (
    <section className="py-24 md:py-32 bg-[#F5F0EB]">
      <div className="mx-auto max-w-4xl px-6">
        <div className="text-center mb-16">
          <p className="text-sm font-semibold tracking-widest uppercase text-[#C0392B]">
            Timeline
          </p>
          <h2 className="mt-4 text-3xl md:text-4xl font-bold text-[#1A1A1A] tracking-tight">
            A Decade of Building
          </h2>
        </div>

        <div className="relative">
          {/* Timeline line */}
          <div className="absolute left-0 md:left-1/2 top-0 bottom-0 w-px bg-[#C0392B]/20 md:-translate-x-1/2" />

          <div className="space-y-12">
            {timeline.map((entry, index) => (
              <div
                key={index}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                data-index={index}
                className={`relative flex flex-col md:flex-row md:items-center gap-4 md:gap-8 transition-all duration-700 ${
                  visibleItems.has(index)
                    ? "opacity-100 translate-y-0"
                    : "opacity-0 translate-y-8"
                } ${index % 2 === 0 ? "md:flex-row-reverse md:text-right" : ""}`}
              >
                {/* Timeline dot */}
                <div className="absolute left-0 md:left-1/2 w-4 h-4 bg-[#C0392B] rounded-full border-4 border-[#F5F0EB] md:-translate-x-1/2 -translate-x-1.5" />

                {/* Year */}
                <div className="md:w-1/2 pl-8 md:pl-0">
                  <span className="text-4xl md:text-5xl font-bold text-[#C0392B]/20">
                    {entry.year}
                  </span>
                </div>

                {/* Content */}
                <div
                  className={`md:w-1/2 pl-8 md:pl-0 ${index % 2 === 0 ? "md:pr-8" : "md:pl-8"}`}
                >
                  <h3 className="text-lg font-bold text-[#1A1A1A] tracking-wide">
                    {entry.business}
                  </h3>
                  <p className="mt-2 text-sm text-[#4A4A4A] leading-relaxed">
                    {entry.origin}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
