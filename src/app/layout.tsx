import type { Metadata } from "next";
import { Fraunces, IBM_Plex_Mono, Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { SiteHeader } from "@/components/site-header";

/* Display serif — headings, section titles, verdict sentences. */
const fraunces = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-fraunces",
  display: "swap",
});

/* Body & UI — labels, buttons, form text. */
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

/* Numbers — every KPI, price, date and table digit. */
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Night Audit · Hotel RM DSS",
    template: "%s · Night Audit",
  },
  description:
    "Revenue decision support for two Portuguese hotels — forecasting, allocation, overbooking, and pricing models, read like a night auditor's ledger.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${inter.variable} ${plexMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col bg-background text-ink">
        <ThemeProvider>
          <SiteHeader />
          <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 pb-16 pt-8 md:px-6 lg:px-8">
            {children}
          </main>
          <footer className="border-t border-hairline bg-chrome">
            <p className="data-stamp mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-2 gap-y-1 px-4 py-4 md:px-6 lg:px-8">
              <span className="text-ink">Hotel RM DSS</span>
              <span aria-hidden="true" className="text-ink-muted">
                ·
              </span>
              <span>CO4031 Data Warehouses &amp; Decision Support Systems</span>
              <span aria-hidden="true" className="text-ink-muted">
                ·
              </span>
              <span>Five models on a DuckDB star schema</span>
            </p>
          </footer>
        </ThemeProvider>
      </body>
    </html>
  );
}
