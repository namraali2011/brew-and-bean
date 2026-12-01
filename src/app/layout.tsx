import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

import { CartProvider } from "@/components/cart/cart-provider";
import GlobalCartDrawer from "@/components/cart/global-cart-drawer";

// ============================================
// WEBSITE METADATA
// ============================================

export const metadata: Metadata = {
  title: {
    default: "Brew & Bean | Coffee, Food & Good Moments",
    template: "%s | Brew & Bean",
  },

  description:
    "Discover freshly brewed coffee, delicious sandwiches, desserts and more at Brew & Bean. Explore our menu and order your favourites.",

  applicationName: "Brew & Bean",

  keywords: [
    "Brew and Bean",
    "coffee shop",
    "café",
    "fresh coffee",
    "sandwiches",
    "desserts",
    "online food ordering",
  ],

  robots: {
    index: true,
    follow: true,
  },
};

// ============================================
// ROOT LAYOUT
// ============================================

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({
  children,
}: RootLayoutProps) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f8f4ed] text-[#321e18] antialiased">
        <CartProvider>
          {children}
          <GlobalCartDrawer />
        </CartProvider>
      </body>
    </html>
  );
}