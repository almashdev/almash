"use client";

import { useEffect, useRef, useState } from "react";

export function PhilosophySection() {
  const [isVisible, setIsVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
        }
      },
      { threshold: 0.3 }
    );

    if (sectionRef.current) {
      observer.observe(sectionRef.current);
    }

    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      className="py-24 md:py-32 bg-[#1A1A1A]"
    >
      <div className="mx-auto max-w-4xl px-6 text-center">
        <div
          className={`transition-all duration-1000 ${isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"}`}
        >
          <blockquote className="text-2xl md:text-3xl lg:text-4xl font-medium text-[#F5F0EB] leading-relaxed tracking-tight text-balance">
            Every Almash business starts with a real problem and a practical
            answer. No trends chased, no hype followed. Build the system, make
            it repeatable, and let the brand compound over time.
          </blockquote>
          <div className="mt-8 flex justify-center">
            <div className="w-16 h-1 bg-[#C0392B]" />
          </div>
        </div>
      </div>
    </section>
  );
}
