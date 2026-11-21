import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${playfair.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-navy-900"
        >
          Skip to main content
        </a>
        <main id="main" className="flex-1">
          {children}
        </main>
      </body>
    </html>
  );
}
