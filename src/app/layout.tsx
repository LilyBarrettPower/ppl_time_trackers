import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // "%s" is replaced by each page's own title, e.g. "Clients · Job Time Tracker".
  title: {
    template: "%s · Job Time Tracker",
    default: "Job Time Tracker",
  },
  description: "Track time on jobs and calculate billable amounts.",
};

export const viewport: Viewport = {
  // Lets the layout extend under the iPhone notch / home indicator; the
  // mobile nav then pads itself with env(safe-area-inset-bottom).
  viewportFit: "cover",
  // Colours the phone's browser bar to match the app's surface colour.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#16191e" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-NZ"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
