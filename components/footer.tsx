import Link from "next/link";
import { businesses } from "@/data/businesses";

export function Footer() {
  return (
    <footer className="bg-[#0D0D0D] py-16">
      <div className="mx-auto max-w-7xl px-6">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-12">
          {/* Logo and Location */}
          <div className="flex flex-col gap-4">
            <Link
              href="/"
              className="text-3xl text-[#C0392B]"
              style={{ fontFamily: "var(--font-pacifico), Pacifico, cursive" }}
            >
              Almash
            </Link>
            <p className="text-sm text-[#F5F0EB]/60">Toronto, Canada</p>
            <div className="flex flex-col gap-2">
              <a
                href="tel:+16475753377"
                className="text-sm text-[#F5F0EB]/60 hover:text-[#F5F0EB] transition-colors"
              >
                +1 (647) 575-3377
              </a>
              <a
                href="https://wa.me/16475753377"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-[#F5F0EB]/60 hover:text-[#F5F0EB] transition-colors"
              >
                WhatsApp
              </a>
            </div>
          </div>

          {/* Business Links */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-12 gap-y-4">
            {businesses.map((business) => (
              <Link
                key={business.slug}
                href={`/${business.slug}`}
                className="text-sm text-[#F5F0EB]/60 hover:text-[#F5F0EB] transition-colors"
              >
                {business.name}
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-16 pt-8 border-t border-[#2A2A2A]">
          <p className="text-xs text-[#F5F0EB]/40 text-center">
            &copy; {new Date().getFullYear()} Almash. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
