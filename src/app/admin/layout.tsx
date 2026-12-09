import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "../globals.css";
import "./admin.css";

/**
 * Root layout for the admin platform (separate root from the public /[locale] tree).
 * Everything under /admin is noindex; the proxy also sets X-Robots-Tag.
 * Theme: data-theme on <html>, set before first paint from localStorage (else the system preference).
 */

const geist = Geist({ subsets: ["latin", "latin-ext"], variable: "--font-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin", "latin-ext"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Platformă · AXEL SAFE TRANSPORTING", template: "%s · AXEL SAFE" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#060B16" },
    { media: "(prefers-color-scheme: light)", color: "#f3f5f9" },
  ],
};

// Keep in sync with THEME_KEY in components/admin/shell/ThemeToggle.tsx
const THEME_SCRIPT = `(function(){try{var t=null;try{t=localStorage.getItem('axel_admin_theme')}catch(e){}if(t!=='dark'&&t!=='light')t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';document.documentElement.setAttribute('data-theme',t);document.documentElement.style.colorScheme=t}catch(e){}})()`;

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ro" data-theme="dark" className={`${geist.variable} ${geistMono.variable} admin-root`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh text-ink antialiased">
        <div aria-hidden className="admin-ambient" />
        {children}
      </body>
    </html>
  );
}
