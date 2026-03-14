"use client";

import { useEffect, useRef } from "react";
import { businesses } from "@/data/businesses";

export function HeroSection() {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scrollContainer = scrollRef.current;
    if (!scrollContainer) return;

    let animationId: number;
    let position = 0;

    const animate = () => {
      position -= 0.5;
      if (scrollContainer.firstElementChild) {
        const firstChild = scrollContainer.firstElementChild as HTMLElement;
        if (Math.abs(position) >= firstChild.offsetWidth + 48) {
          position = 0;
        }
      }
      scrollContainer.style.transform = `translateX(${position}px)`;
      animationId = requestAnimationFrame(animate);
    };

    animationId = requestAnimationFrame(animate);

    return () => cancelAnimationFrame(animationId);
  }, []);

  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth" });
    }
  };

  const businessNames = businesses.map((b) => b.name).join(" · ");
  const repeatedNames = `${businessNames} · ${businessNames} · ${businessNames}`;

  return (
    <section className="relative min-h-screen flex items-center justify-center bg-[#0D0D0D] overflow-hidden">
      {/* Animated background text */}
      <div className="absolute inset-0 flex items-center overflow-hidden opacity-[0.04] pointer-events-none">
        <div
          ref={scrollRef}
          className="flex whitespace-nowrap text-[8rem] md:text-[12rem] font-bold text-[#F5F0EB] tracking-tight"
        >
          <span className="px-12">{repeatedNames}</span>
          <span className="px-12">{repeatedNames}</span>
        </div>
      </div>

      {/* Content */}
      <div className="relative z-10 mx-auto max-w-4xl px-6 text-center">
        <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-[#F5F0EB] leading-tight tracking-tight text-balance">
          Building practical businesses across services, commerce, and
          technology.
        </h1>
        <p className="mt-6 text-lg md:text-xl text-[#F5F0EB]/70 max-w-2xl mx-auto text-pretty">
          Almash is a portfolio of companies built around real demand, scalable
          systems, and long-term brand value.
        </p>
        <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
          <button
            onClick={() => scrollToSection("portfolio")}
            className="px-8 py-3 bg-[#C0392B] text-[#F5F0EB] font-medium rounded-md hover:bg-[#A93226] transition-colors"
          >
            Explore the Portfolio
          </button>
          <button
            onClick={() => scrollToSection("story")}
            className="px-8 py-3 border border-[#F5F0EB]/20 text-[#F5F0EB] font-medium rounded-md hover:bg-[#F5F0EB]/5 transition-colors"
          >
            Our Story
          </button>
        </div>
      </div>

      {/* Subtle scroll indicator */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce">
        <div className="w-6 h-10 border-2 border-[#F5F0EB]/20 rounded-full flex justify-center pt-2">
          <div className="w-1 h-2 bg-[#F5F0EB]/40 rounded-full" />
        </div>
      </div>
    </section>
  );
}
