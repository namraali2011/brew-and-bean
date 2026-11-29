import type { Metadata } from "next";
import { Geist, Playfair_Display } from "next/font/google";
import "./globals.css";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
});

export const metadata: Metadata = {
  title: {
    default: "Brew & Bean | Fresh Coffee, Fresh Moments",
    template: "%s | Brew & Bean",
  },
  description:
    "Discover handcrafted coffee, refreshing drinks, fresh sandwiches and delicious desserts at Brew & Bean.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${geist.variable} ${playfair.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}