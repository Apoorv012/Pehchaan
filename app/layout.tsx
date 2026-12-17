import type { Metadata } from "next";
import { allFontVariables } from "@/lib/site/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pehchaan: your shop's website, made by talking",
  description: "Answer a few questions by voice, chat or taps. Get a website that feels like your business, and an assistant that runs it with you.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${allFontVariables} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
