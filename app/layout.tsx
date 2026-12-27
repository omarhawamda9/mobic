import { SUBJECT_LIST } from "@/lib/subjects";
import { origin, email, linkedIn, youtube, tools } from "@/lib/publicSite";
import StudyMusic from "@/components/StudyMusic";
import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible, Instrument_Sans, Lexend } from "next/font/google";
import PwaRegister from "@/components/PwaRegister";
import { BOOT_SCRIPT } from "@/lib/appearance";
import "./globals.css";

const body = Instrument_Sans({ subsets: ["latin"], variable: "--font-body" });
// Reading fonts students can switch to in Settings. preload:false so they are only fetched when actually used.
const atkinson = Atkinson_Hyperlegible({
  subsets: ["latin"],
  variable: "--font-atkinson",
  weight: ["400", "700"],
  preload: false,
});
const lexend = Lexend({ subsets: ["latin"], variable: "--font-lexend", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: {
    default: "Mobic AI — Free A-Level revision and AI tutoring",
    template: "%s | Mobic AI",
  },
  description: tools[0][2],
  applicationName: "Mobic AI",
  appleWebApp: { capable: true, title: "Mobic AI", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  alternates: { canonical: "/" },
  authors: [{ name: "Omar Hawamda", url: origin + "/info/omar-hawamda" }],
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
    url: origin,
    images: [
      {
        url: "/make-every-mark-count.png",
        width: 1920,
        height: 1080,
        alt: "Mobic AI — Make every mark count. Your A-Level tutor.",
      },
    ],
    type: "website",
    locale: "en_GB",
    siteName: "Mobic AI",
    title: "Mobic AI — Free A-Level revision and AI tutoring",
    description: tools[0][2],
  },
  twitter: {
    images: ["/make-every-mark-count.png"],
    card: "summary_large_image",
    title: "Mobic AI — Free A-Level revision and AI tutoring",
    description: tools[0][2],
  },
};

export const viewport: Viewport = {
  themeColor: "#101522",
  width: "device-width",
  initialScale: 1,
  // Not "cover": with it iOS Safari 26 draws its own fade and blur over the status-bar area. Without it the page sits between the bars and stays crisp.
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en-GB"
      className={`${body.variable} ${atkinson.variable} ${lexend.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Sets the saved theme before first paint so there is no flash of the wrong colours. */}
        <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body className="bg-transparent text-ink antialiased">
        <PwaRegister />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "Person",
                  "@id": origin + "/info/omar-hawamda#person",
                  name: "Omar Hawamda",
                  jobTitle: "Founder of Mobic AI",
                  url: origin + "/info/omar-hawamda",
                  email: "mailto:" + email,
                  sameAs: [linkedIn],
                  homeLocation: { "@type": "Place", name: "London, United Kingdom" },
                },
                {
                  "@type": "Organization",
                  description: tools[0][2],
                  "@id": origin + "/#organisation",
                  name: "Mobic AI",
                  url: origin,
                  foundingDate: "2026-11",
                  foundingLocation: { "@type": "Place", name: "London, United Kingdom" },
                  founder: { "@id": origin + "/info/omar-hawamda#person" },
                  sameAs: [youtube],
                  email,
                },
                {
                  "@type": "WebApplication",
                  "@id": origin + "/#app",
                  name: "Mobic AI",
                  url: origin,
                  applicationCategory: "EducationalApplication",
                  operatingSystem: "Web",
                  isAccessibleForFree: true,
                  offers: { "@type": "Offer", price: "0", priceCurrency: "GBP" },
                  featureList: [...tools.slice(1, 8).map(([, title]) => title), "Progress tracking"],
                  teaches: SUBJECT_LIST.map((subject) => subject.fullName),
                  description: tools[0][2],
                  creator: { "@id": origin + "/info/omar-hawamda#person" },
                  publisher: { "@id": origin + "/#organisation" },
                },
              ],
            }),
          }}
        />
        {children}
        <StudyMusic />
      </body>
    </html>
  );
}
