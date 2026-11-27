import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { SiteHeader } from "@/components/site-header";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Hotel RM DSS",
    template: "%s · Hotel RM DSS",
  },
  description:
    "Revenue decision support for two Portuguese hotels — forecasting, allocation, overbooking, and pricing models.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ThemeProvider>
          <SiteHeader />
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-6 md:py-8 lg:px-8">
            {children}
          </main>
          <footer className="border-t py-4">
            <p className="mx-auto max-w-7xl px-4 text-center text-xs text-muted-foreground md:px-6 lg:px-8">
              Hotel RM DSS · CO4031 Data Warehouses &amp; Decision Support Systems ·
              Five models on a DuckDB star schema
            </p>
          </footer>
        </ThemeProvider>
      </body>
    </html>
  );
}
