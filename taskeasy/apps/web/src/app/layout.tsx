import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Fraunces, Source_Sans_3 } from "next/font/google";
import Script from "next/script";
import { AuthProvider } from "@/lib/auth-context";
import { HubChrome } from "@/components/hub-chrome";
import { HubEmbedClass } from "@/components/hub-embed-class";
import "./globals.css";

const sourceSans = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-source-sans",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
});

export const metadata: Metadata = {
  title: "Rajshree Energy — Tasks",
  description: "Internal task delegation and tracking platform",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const embedded = (await headers()).get("sec-fetch-dest") === "iframe";
  return (
    <html lang="en" className={embedded ? "hub-embedded" : undefined}>
      <body className={`${sourceSans.variable} ${fraunces.variable} font-sans`}>
        <Script id="hub-embed" strategy="beforeInteractive">
          {`if(window.self!==window.top)document.documentElement.classList.add("hub-embedded");`}
        </Script>
        <HubEmbedClass />
        <AuthProvider>
          <HubChrome embedded={embedded}>{children}</HubChrome>
        </AuthProvider>
      </body>
    </html>
  );
}
