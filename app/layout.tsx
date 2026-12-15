import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible, Bricolage_Grotesque, Instrument_Sans, Lexend } from "next/font/google";
import { BOOT_SCRIPT } from "@/lib/appearance";
import "./globals.css";

// Display face has a bit of ink-trap character for headings; body face stays quiet and legible.
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display", weight: ["500", "600", "700"] });
const body = Instrument_Sans({ subsets: ["latin"], variable: "--font-body" });
// Reading fonts students can switch to in Settings. preload:false so they are only fetched when actually used.
const atkinson = Atkinson_Hyperlegible({ subsets: ["latin"], variable: "--font-atkinson", weight: ["400", "700"], preload: false });
const lexend = Lexend({ subsets: ["latin"], variable: "--font-lexend", preload: false });

export const metadata: Metadata = {
  title: {
    default: "Mobic AI — UK A-Level AI Tutor & Past Paper Generator",
    template: "%s | Mobic AI",
  },
  description:
    "Step-by-step UK A-Level AI tutor and custom AQA & Edexcel past-paper generator founded by Omar Hawamda, featuring mark schemes, model answers, and 2026 grade boundaries for Biology (7402), Chemistry (7405), and Mathematics (9MA0).",
  applicationName: "Mobic AI",
  keywords: [
    "Mobic",
    "Mobic AI",
    "MobicAI",
    "Omar Hawamda",
    "Omar Hawamda Mobic AI",
    "Founder of Mobic AI",
    "A-Level AI tutor",
    "UK A-Level revision",
    "A-Level past paper generator",
    "A-Level exam question generator",
    "A-Level mark scheme",
    "A-Level model answers",
    "A-Level 2026 grade boundaries",
    "AQA A-Level Biology",
    "AQA Biology 7402",
    "AQA Biology past papers",
    "AQA Biology revision",
    "AQA Biology mark scheme",
    "AQA A-Level Chemistry",
    "AQA Chemistry 7405",
    "AQA Chemistry past papers",
    "AQA Chemistry revision",
    "AQA Chemistry mechanisms",
    "Edexcel A-Level Maths",
    "Edexcel Mathematics 9MA0",
    "Edexcel Maths past papers",
    "Edexcel Pure Maths",
    "Edexcel Statistics and Mechanics",
    "Year 12 revision",
    "Year 13 revision",
    "Sixth form revision tool",
    "AI homework solver UK",
    "Upload working photo AI tutor",
    "Physics and Maths Tutor alternative",
    "Save My Exams alternative",
    "A-Level Physics revision",
    "A-Level Economics revision",
    "A-Level Further Mathematics",
  ],
  authors: [{ name: "Omar Hawamda", url: "https://vercel.app" }],
  creator: "Omar Hawamda",
  publisher: "Mobic AI",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
    },
  },
  openGraph: {
    type: "website",
    locale: "en_GB",
    siteName: "Mobic AI",
    title: "Mobic AI — UK A-Level AI Tutor & Past Paper Generator",
    description:
      "Founded by Omar Hawamda. Instant step-by-step A-Level tutoring and custom 1–20 question AQA & Edexcel practice papers with mark schemes and 2026 grade boundaries.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Mobic AI — UK A-Level AI Tutor & Past Paper Generator",
    description:
      "Founded by Omar Hawamda. Custom AQA & Edexcel past-paper practice with mark schemes, 2026 grade boundaries, and photo-working AI tutoring.",
  },
};

export const viewport: Viewport = {
  themeColor: "#0E1630",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-GB" className={`${display.variable} ${body.variable} ${atkinson.variable} ${lexend.variable}`} suppressHydrationWarning>
      <head>
        {/* Sets the saved theme before first paint so there is no flash of the wrong colours. */}
        <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body className="bg-canvas text-ink antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "Person",
                  name: "Omar Hawamda",
                  jobTitle: "Founder of Mobic AI",
                  description:
                    "Founder of Mobic AI and UK A-Level student studying Biology, Chemistry, and Mathematics.",
                  url: "https://vercel.app",
                  sameAs: [
                    "https://linkedin.com[YOUR-LINKEDIN-HANDLE]",
                    "https://github.com",
                  ],
                },
                {
                  "@type": "WebApplication",
                  name: "Mobic AI",
                  url: "https://vercel.app",
                  applicationCategory: "EducationalApplication",
                  founder: {
                    "@type": "Person",
                    name: "Omar Hawamda",
                  },
                  description:
                    "UK A-Level AI tutor and custom AQA & Edexcel past-paper generator founded by Omar Hawamda.",
                },
              ],
            }),
          }}
        />
        {children}
      </body>
    </html>
  );
}
