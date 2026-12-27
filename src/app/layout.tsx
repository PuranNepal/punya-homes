import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import { DemoDataBanner } from "@/components/compliance/DemoDataBanner";
import { PrivatePreviewBanner } from "@/components/compliance/PrivatePreviewBanner";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { resolveAccess } from "@/server/config/access";
import { getEnv } from "@/server/config/env";
import { getSiteSettings } from "@/server/settings/settings-store";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"] });

// Mode and compliance settings are read per request (runtime env), never baked in at build.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Punya Homes | Homes for Sale in Middle Tennessee",
  description:
    "Search homes for sale throughout Middle Tennessee with personalized assistance from Punya Nepal, REALTOR®, Realty ONE Group Music City.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const env = getEnv();
  const settings = await getSiteSettings();
  const access = resolveAccess(env, settings);
  const showPlaceholders = env.APP_MODE === "development";
  const usingMockData = env.PROPERTY_DATA_PROVIDER === "mock";

  return (
    <html lang="en" className={`${inter.variable} ${playfair.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-navy-900"
        >
          Skip to main content
        </a>
        {!access.isPublic && <PrivatePreviewBanner />}
        {usingMockData && <DemoDataBanner />}
        <Header settings={settings} showPlaceholders={showPlaceholders} />
        <main id="main" className="flex-1">
          {children}
        </main>
        {/* Listing pages show the IDX disclaimer once real IDX data is connected (Phase 7+). */}
        <Footer settings={settings} showPlaceholders={showPlaceholders} showIdxDisclaimer={!usingMockData} />
      </body>
    </html>
  );
}
