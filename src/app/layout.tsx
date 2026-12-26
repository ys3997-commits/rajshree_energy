import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Newsreader, Outfit } from "next/font/google";
import "./globals.css";
import { EndSessionOnNewVisit } from "@/components/EndSessionOnNewVisit";
import { HubEmbedClass } from "@/components/HubEmbedClass";
import { HubEmbedScript } from "@/components/HubEmbedScript";

const outfit = Outfit({
  variable: "--font-body",
  subsets: ["latin"],
  display: "swap",
  preload: true,
});

const newsreader = Newsreader({
  variable: "--font-display",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
  preload: true,
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: {
    default: "Rajshree Hub",
    template: "%s · Rajshree Hub",
  },
  applicationName: "Rajshree Hub",
  description: "Sign in once to open Yura Books, Task Easy, or Documents.",
  icons: {
    icon: [{ url: "/yura-mark.svg", type: "image/svg+xml" }],
    apple: [{ url: "/yura-mark.svg" }],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const embedded = (await headers()).get("sec-fetch-dest") === "iframe";
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${newsreader.variable} h-full antialiased${
        embedded ? " hub-embedded" : ""
      }`}
    >
      <body className="h-full min-h-full">
        <HubEmbedScript />
        <HubEmbedClass />
        <EndSessionOnNewVisit />
        {children}
      </body>
    </html>
  );
}
