"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { businesses } from "@/data/businesses";

export function Navigation() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-[#1A1A1A]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <Link
            href="/"
            className="font-[var(--font-pacifico)] text-2xl text-[#C0392B] hover:opacity-90 transition-opacity"
            style={{ fontFamily: "var(--font-pacifico), Pacifico, cursive" }}
          >
            Almash
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden lg:flex items-center gap-1">
            <Link
              href="/"
              className="px-3 py-2 text-sm text-[#F5F0EB]/80 hover:text-[#F5F0EB] transition-colors"
            >
              Home
            </Link>
            {businesses.map((business) => (
              <Link
                key={business.slug}
                href={`/${business.slug}`}
                className="px-3 py-2 text-sm text-[#F5F0EB]/80 hover:text-[#F5F0EB] transition-colors"
              >
                {business.name}
              </Link>
            ))}
          </div>

          {/* Mobile Menu Button */}
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="lg:hidden p-2 text-[#F5F0EB] hover:text-[#C0392B] transition-colors"
            aria-label={isOpen ? "Close menu" : "Open menu"}
          >
            {isOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation */}
      {isOpen && (
        <div className="lg:hidden border-t border-[#2A2A2A] bg-[#1A1A1A]">
          <div className="px-4 py-4 space-y-1">
            <Link
              href="/"
              onClick={() => setIsOpen(false)}
              className="block px-3 py-2 text-[#F5F0EB]/80 hover:text-[#F5F0EB] hover:bg-[#2A2A2A] rounded-md transition-colors"
            >
              Home
            </Link>
            {businesses.map((business) => (
              <Link
                key={business.slug}
                href={`/${business.slug}`}
                onClick={() => setIsOpen(false)}
                className="block px-3 py-2 text-[#F5F0EB]/80 hover:text-[#F5F0EB] hover:bg-[#2A2A2A] rounded-md transition-colors"
              >
                {business.name}
              </Link>
            ))}
          </div>
        </div>
      )}
    </nav>
  );
}
