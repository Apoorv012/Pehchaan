import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { allFontVariables } from "@/lib/site/fonts";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

/** The app's own type (sites use their theme fonts). */
const geist = Geist({ subsets: ["latin"], variable: "--f-geist", display: "swap" });

export const metadata: Metadata = {
  title: "Pehchaan: your shop's website, made by talking",
  description: "Answer a few questions by voice, chat or taps. Get a website that feels like your business, and an assistant that runs it with you.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${allFontVariables} ${geist.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
