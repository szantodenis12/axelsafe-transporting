import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "../globals.css";

/** Own root layout for the public carrier upload page (/documente/...): no admin login, never indexed. */
const geist = Geist({ subsets: ["latin", "latin-ext"], variable: "--font-geist", display: "swap" });

export const metadata: Metadata = {
  title: "Documente comandă · AXEL SAFE TRANSPORTING",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1 };

const LIGHT = {
  colorScheme: "light",
  background: "#f4f6fa",
  "--color-bg": "#f4f6fa",
  "--color-bg-2": "#eaeef4",
  "--color-surface": "#ffffff",
  "--color-surface-2": "#f5f7fa",
  "--color-ink": "#0b1528",
  "--color-ink-2": "#46556c",
  "--color-ink-3": "#6e7c91",
  "--color-accent": "#2a62b6",
  "--color-line": "rgba(15, 30, 60, 0.1)",
  "--color-line-strong": "rgba(15, 30, 60, 0.18)",
} as React.CSSProperties;

export default function DocumenteLayout({ children }: { children: React.ReactNode }) {
  return (
    // The site's globals.css is dark (navy html background, light ink tokens): switch this page to the light palette.
    <html lang="ro" className={geist.variable} style={LIGHT}>
      <body className="min-h-dvh bg-[#f4f6fa] text-[#0b1528] antialiased" style={{ fontFamily: "var(--font-geist), system-ui, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
