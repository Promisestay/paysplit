import type { Metadata } from "next";
import { Arimo, Inter } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

const arimo = Arimo({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-arimo",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "PaySplit",
    template: "%s | PaySplit",
  },
  description:
    "Automatically split your confirmed salary into goal-based Wallets and external Beneficiaries.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${arimo.variable}`}>
      <body className="font-sans">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
