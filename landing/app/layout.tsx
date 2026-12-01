import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { LocaleProvider } from "@/lib/i18n";
import { SITE_URL } from "@/lib/site";
import { ThemeProvider } from "@/lib/theme";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const TITLE = "Markloop — Design together, in a loop";
const DESCRIPTION =
  "Markloop is the collaborative canvas for real HTML. Pin feedback on live elements, discuss in threads, and let MCP-native AI agents apply the fixes — vibe design, not pixel pushing.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: TITLE,
    template: "%s · Markloop",
  },
  description: DESCRIPTION,
  applicationName: "Markloop",
  keywords: [
    "design feedback",
    "HTML prototype review",
    "design collaboration",
    "AI design agent",
    "MCP",
    "Model Context Protocol",
    "vibe design",
    "design to code",
    "Figma alternative",
    "collaborative canvas",
    "AI code review loop",
  ],
  authors: [{ name: "Markloop" }],
  creator: "Markloop",
  publisher: "Markloop",
  category: "technology",
  // No `languages` alternates: translations are client-side on the same
  // URL — hreflang requires a distinct URL per language to be valid.
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "Markloop",
    title: TITLE,
    description: DESCRIPTION,
    locale: "en_US",
    alternateLocale: ["vi_VN", "zh_CN"],
    images: [
      {
        url: "/image/2.png",
        width: 1672,
        height: 941,
        alt: "Markloop — review, comment, AI fixes, loop. The collaborative design platform that ships.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/image/2.png"],
    creator: "@markloop",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export const viewport: Viewport = {
  themeColor: "#090a0b",
  colorScheme: "dark light",
};

// Structured data: app + website + organization, for rich results
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      name: "Markloop",
      url: SITE_URL,
      applicationCategory: "DesignApplication",
      operatingSystem: "Web",
      description: DESCRIPTION,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
        description: "Free for small teams",
      },
      featureList: [
        "Pinned feedback on live HTML elements",
        "Threaded discussions",
        "MCP-native AI agents",
        "Git-like version history",
        "Workspaces and roles",
      ],
    },
    {
      "@type": "WebSite",
      name: "Markloop",
      url: SITE_URL,
      inLanguage: ["en", "vi", "zh-CN"],
    },
    {
      "@type": "Organization",
      name: "Markloop",
      url: SITE_URL,
      logo: `${SITE_URL}/icon.png`,
      slogan: "Design together, in a loop.",
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* no-flash: apply the saved theme before first paint (default: dark) */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("markloop-theme")==="light")document.documentElement.dataset.theme="light"}catch(e){}`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
        <ThemeProvider>
          <LocaleProvider>
            <Navbar />
            {children}
            <Footer />
          </LocaleProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
