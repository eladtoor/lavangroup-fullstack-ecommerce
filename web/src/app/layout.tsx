import type { Metadata, Viewport } from "next";
import { Heebo, Jost } from "next/font/google";
import { Providers } from "./providers";
import { getNavCategories } from "@/lib/catalog-server";
import { CANONICAL_BASE_URL } from "@/lib/category-slugs";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
// Load Font Awesome CSS FIRST
import "@fortawesome/fontawesome-free/css/all.min.css";
// Load globals.css AFTER Font Awesome so our font-display overrides work
import "./globals.css";
import dynamic from "next/dynamic";
import GoogleTagManager from "@/components/GoogleTagManager";
import GTranslateScript from "@/components/GTranslateScript";
import NavBar from "@/components/NavBar";
// Footer is now dynamically imported below

// Code split non-critical components to reduce initial bundle size (saves ~242 KiB)
const FloatingWhatsAppButton = dynamic(() => import("@/components/FloatingWhatsAppButton"), {
  ssr: false,
  loading: () => null, // Don't show loading state
});
const AccessibilityWidget = dynamic(() => import("@/components/AccessibilityWidget"), {
  ssr: false,
  loading: () => null, // Don't show loading state
});
// Code split Footer to reduce initial bundle
const Footer = dynamic(() => import("@/components/Footer"), {
  ssr: true, // Footer is important for SEO, keep SSR
});

// Site fonts match lavan.pl: Heebo for Hebrew text, Jost for the LAVAN wordmark and figures.
const heebo = Heebo({
  subsets: ["hebrew", "latin"],
  display: "swap",
  preload: true,
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-sans",
});
const jost = Jost({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  weight: ["400", "500"],
  variable: "--font-latin",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,  // Allow zoom for accessibility (up to 5x)
  userScalable: true,  // Enable user zoom (accessibility requirement)
  themeColor: "#1B2B4B",
  colorScheme: "light",
  viewportFit: "cover",  // Support iPhone notch/Dynamic Island
};

export const metadata: Metadata = {
  metadataBase: new URL(CANONICAL_BASE_URL),
  title: {
    template: "%s | Lavangroup",
    default: "Lavangroup - חומרי בניין ושיפוצים",
  },
  description: "לבן גרופ – ספק חומרי בניין לקבלנים, חברות בנייה ובונים פרטיים. מחירי סיטונאי, אספקה חינם לאתר הבניה, ליווי טכני ויעוץ מקצועי. טמבור, קלסימו איקס, פוליסיד ועוד.",
  keywords: ["חומרי בניין", "גבס", "שיפוצים", "אביזרים", "לבן גרופ", "קבלנים", "סיטונאי", "מחירי קבלן", "איטום", "טיח", "שפכטל", "דבק קרמיקה", "לוחות גבס", "צבעים", "חומרי גמר", "אספקה לאתרי בניה", "חברות בנייה", "בונים פרטיים", "הנחות כמות", "טמבור לקבלנים", "קלסימו איקס", "פוליסיד", "סופרקריל"],
  authors: [{ name: "Lavangroup" }],
  icons: {
    icon: "/logo.png",
    apple: "/logo.png",
  },
  manifest: "/manifest.json",
  openGraph: {
    title: "Lavangroup - חומרי בניין ושיפוצים",
    description: "חנות מקוונת לחומרי בניין, גבס, אביזרים ועוד",
    url: "/",
    siteName: "Lavangroup",
    locale: "he_IL",
    type: "website",
    images: [
      {
        url: "/logo.png",
        width: 800,
        height: 600,
        alt: "Lavangroup Logo",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Lavangroup - חומרי בניין ושיפוצים",
    description: "חנות מקוונת לחומרי בניין, גבס, אביזרים ועוד. משלוחים מהירים לכל הארץ",
    images: ["/logo.png"],
    creator: "@lavangroup",
    site: "@lavangroup",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialCategories = await getNavCategories();

  return (
    <html lang="he" dir="rtl" className={`${heebo.variable} ${jost.variable}`}>
      <head>
        {/* Preconnect to external resources for faster loading */}
        <link rel="preconnect" href="https://res.cloudinary.com" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
        <link rel="preconnect" href="https://www.googletagmanager.com" />
        <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
        <link rel="preconnect" href="https://vee-crm.com" />
        <link rel="dns-prefetch" href="https://vee-crm.com" />
      </head>
      <body className={`${heebo.className} flex flex-col min-h-screen`}>
        <GoogleTagManager />
        <Providers initialCategories={initialCategories}>
          <GTranslateScript />
          <NavBar />
          <main className="flex-grow">{children}</main>
          <Footer />
          <FloatingWhatsAppButton />
          <AccessibilityWidget />
          <ToastContainer
            position="top-right"
            autoClose={3000}
            hideProgressBar={false}
            newestOnTop
            closeOnClick
            rtl={true}
            pauseOnFocusLoss
            draggable
            pauseOnHover
            theme="light"
          />
        </Providers>
      </body>
    </html>
  );
}
