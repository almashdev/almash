import type { Metadata } from 'next'
import { DM_Sans, Pacifico, Geist_Mono } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
});

const pacifico = Pacifico({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-pacifico",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: {
    default: 'Almash: Building Practical Businesses',
    template: '%s | Almash',
  },
  description: 'Almash is a portfolio of companies built around real demand, scalable systems, and long-term brand value. Services, commerce, and technology. Toronto, Canada.',
  keywords: ['Almash', 'portfolio', 'holding company', 'Toronto', 'business', 'services', 'technology', 'merch', 'window cleaning', 'car rental', 'door hanger advertising'],
  authors: [{ name: 'Almash' }],
  metadataBase: new URL('https://almash.ca'),
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'Almash: Building Practical Businesses',
    description: 'A portfolio of companies built around real demand, scalable systems, and long-term brand value. Toronto, Canada.',
    type: 'website',
    url: 'https://almash.ca',
    siteName: 'Almash',
    locale: 'en_CA',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Almash: Building Practical Businesses',
    description: 'A portfolio of companies built around real demand, scalable systems, and long-term brand value. Toronto, Canada.',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`${dmSans.variable} ${pacifico.variable} ${geistMono.variable} font-sans antialiased`}>
        {children}
        <Analytics />
      </body>
    </html>
  )
}
