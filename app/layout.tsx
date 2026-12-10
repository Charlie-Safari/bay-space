import type { Metadata, Viewport } from "next";
import MountainTimeFooter from "./components/mountain-time-footer";
import SiteExperience from "./components/site-experience";
import { getSiteUrl } from "../lib/site-url";
import "./globals.css";
import "./components/future-theme.css";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  applicationName: "BaySpace",
  title: "bay-space",
  description: "A new perspective. Stories, ideas, and conversations from Bay Space.",
  appleWebApp: {
    capable: true,
    title: "BaySpace",
    statusBarStyle: "black-translucent",
  },
  icons: {
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    title: "bay-space",
    description: "A new perspective. Stories, ideas, and conversations from Bay Space.",
    url: "/",
    siteName: "bay-space",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#020402",
  colorScheme: "dark",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <SiteExperience>
          {children}
          <MountainTimeFooter />
        </SiteExperience>
      </body>
    </html>
  );
}
