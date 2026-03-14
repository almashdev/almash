"use client";

import { useEffect, useRef, useState } from "react";

export function StorySection() {
  const [isVisible, setIsVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
        }
      },
      { threshold: 0.1 }
    );

    if (sectionRef.current) {
      observer.observe(sectionRef.current);
    }

    return () => observer.disconnect();
  }, []);

  return (
    <section
      id="story"
      ref={sectionRef}
      className="py-24 md:py-32 bg-[#1A1A1A]"
    >
      <div className="mx-auto max-w-3xl px-6">
        <div
          className={`transition-all duration-700 ${isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"}`}
        >
          <p className="text-sm font-semibold tracking-widest uppercase text-[#C0392B]">
            The Story
          </p>
          <h2 className="mt-4 text-3xl md:text-4xl font-bold text-[#F5F0EB] tracking-tight">
            How It Started
          </h2>
        </div>

        <div className="mt-12 space-y-8">
          <p
            className={`text-lg text-[#F5F0EB]/80 leading-relaxed transition-all duration-700 delay-100 ${isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"}`}
          >
            Almash didn&apos;t start with a plan. It started with a hoverboard.
          </p>

          <p
            className={`text-lg text-[#F5F0EB]/80 leading-relaxed transition-all duration-700 delay-200 ${isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"}`}
          >
            In 2016, with savings from a minimum wage job, the first business —
            OntarioBoard — launched by buying a few hoverboards and selling them
            at events using guerilla tactics: offer test rides, discount the
            purchase by what was already spent, close the sale on the spot. It
            worked.
          </p>

          <p
            className={`text-lg text-[#F5F0EB]/80 leading-relaxed transition-all duration-700 delay-300 ${isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"}`}
          >
            From there, each business was started because a real opportunity
            showed up — a gap in the market, a skill that transferred, a
            question that kept coming from customers. Businesses were started,
            refined, and sometimes wound down. The ones that worked got better
            systems. The brand got built.
          </p>

          <p
            className={`text-lg text-[#F5F0EB]/80 leading-relaxed transition-all duration-700 delay-[400ms] ${isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"}`}
          >
            Today Almash operates across local services, custom merchandise,
            marketing, vehicles, marketplaces, and fintech. Each business runs
            on its own, under the same operating philosophy: find real demand,
            build a real system, and make it last.
          </p>

          <p
            className={`text-lg font-semibold text-[#C0392B] transition-all duration-700 delay-500 ${isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"}`}
          >
            Toronto, Canada.
          </p>
        </div>
      </div>
    </section>
  );
}
