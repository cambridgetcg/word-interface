import type { Metadata } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["opsz", "SOFT", "WONK"],
});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://cambridgetcg.github.io/word-interface/"),
  title: {
    default: "WORD INTERFACE — the internet, in words",
    template: "%s · WORD INTERFACE",
  },
  description:
    "No buttons. No menus. No friction. Just words that mean what they say. A natural language interface built on YOUSPEAK.",
  openGraph: {
    title: "WORD INTERFACE — the internet, in words",
    description:
      "No buttons. No menus. No friction. Just words that mean what they say.",
    url: "https://cambridgetcg.github.io/word-interface/",
    siteName: "WORD INTERFACE",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "WORD INTERFACE — the internet, in words",
    description:
      "No buttons. No menus. No friction. Just words that mean what they say.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${geistSans.variable} ${geistMono.variable} h-full motion-safe:scroll-smooth antialiased`}
    >
      <body className="min-h-full flex flex-col bg-ink text-bone">{children}</body>
    </html>
  );
}