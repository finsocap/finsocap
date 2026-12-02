import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/Providers/AuthProvider";
import { ThemeProvider } from "@/components/Providers/ThemeProvider";
import GlobalTopProgressBar from "@/components/Global/TopProgressBar";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#ffffff",
  colorScheme: "light",
};

export const metadata: Metadata = {
  title: {
    default: "Finsocap - Operations & CRM Dashboard",
    template: "%s | Finsocap Dashboard",
  },
  description:
    "Enterprise White-label Content & Operations Management Dashboard.",
  robots: {
    index: false,
    follow: false,
  },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  manifest: "/site.webmanifest",
};

import { ToastProvider } from "@/components/Global/ToastNotification";
import ProductionConsoleGuard from "@/components/Global/ProductionConsoleGuard";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} h-full antialiased`}
      style={{ colorScheme: "light" }}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){
              try {
                var p = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || navigator.userAgent || '';
                var isWin = /Win/i.test(p);
                var isMac = /Mac/i.test(p);
                document.documentElement.setAttribute('data-os', isWin ? 'windows' : isMac ? 'macos' : 'default');
              } catch (e) {
                document.documentElement.setAttribute('data-os', 'default');
              }
            })();`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-[#f4f6fa] text-slate-800 font-sans transition-colors duration-200 selection:bg-blue-600 selection:text-white">
        <ThemeProvider>
          <AuthProvider>
            <ToastProvider>
              <ProductionConsoleGuard />
              <GlobalTopProgressBar />
              {children}
            </ToastProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
