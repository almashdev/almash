"use client";

import Link from "next/link";
import {
  Sparkles,
  Shirt,
  Megaphone,
  Rocket,
  Repeat,
  PiggyBank,
  Car,
  Smartphone,
  type LucideIcon,
} from "lucide-react";
import { businesses } from "@/data/businesses";

const iconMap: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  shirt: Shirt,
  megaphone: Megaphone,
  rocket: Rocket,
  repeat: Repeat,
  piggyBank: PiggyBank,
  car: Car,
  smartphone: Smartphone,
};

export function BusinessGrid() {
  return (
    <section id="portfolio" className="py-24 md:py-32 bg-[#F5F0EB]">
      <div className="mx-auto max-w-7xl px-6">
        <div className="text-center mb-16">
          <p className="text-sm font-semibold tracking-widest uppercase text-[#C0392B]">
            Portfolio
          </p>
          <h2 className="mt-4 text-3xl md:text-4xl font-bold text-[#1A1A1A] tracking-tight">
            Our Businesses
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {businesses.map((business) => {
            const Icon = iconMap[business.icon];
            return (
              <Link
                key={business.slug}
                href={`/${business.slug}`}
                className="group relative bg-white rounded-lg p-8 shadow-sm border border-[#E8E3DE] hover:shadow-md hover:border-[#C0392B]/20 transition-all duration-300"
              >
                <div className="flex items-start gap-4">
                  <div className="flex-shrink-0 w-12 h-12 rounded-lg bg-[#F5F0EB] flex items-center justify-center group-hover:bg-[#C0392B]/10 transition-colors">
                    {Icon && (
                      <Icon className="w-6 h-6 text-[#4A4A4A] group-hover:text-[#C0392B] transition-colors" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-bold tracking-wide uppercase text-[#1A1A1A] group-hover:text-[#C0392B] transition-colors">
                      {business.name}
                    </h3>
                    <p className="mt-2 text-sm text-[#4A4A4A] leading-relaxed">
                      {business.shortDescription}
                    </p>
                  </div>
                </div>
                <div className="absolute bottom-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="text-sm font-medium text-[#C0392B]">
                    View &rarr;
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
