import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

// Self-hosted: contributors in Iran must not depend on Google Fonts or any CDN.
const vazir = localFont({
  src: "../fonts/Vazirmatn.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-vazir",
});

export const metadata: Metadata = {
  title: "زبون دشتی | با هم نگهش داریم",
  description:
    "جمله‌های فارسی رو به دشتی خودت بنویس تا یه مدل زبانی باز برای زبون دشتی ساخته بشه.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Android: the open keyboard shrinks the page instead of covering it, so the
  // short-screen rules in globals.css apply and the submit button stays reachable.
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf6ef" },
    { media: "(prefers-color-scheme: dark)", color: "#11181a" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fa" dir="rtl" className={vazir.variable}>
      <body>
        <SiteHeader />
        <main>
          <div className="container">{children}</div>
        </main>
        <footer className="site-footer">
          <div className="container">
            پروژهٔ دانشجویی دانشگاه خلیج فارس، بوشهر · برای حفظ زبون دشتی
          </div>
        </footer>
      </body>
    </html>
  );
}
