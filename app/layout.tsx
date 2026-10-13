import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { BottomNav } from "@/components/ui/BottomNav";
import "@/styles/tokens.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "FootyCoach",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        {children}
        <BottomNav />
      </body>
    </html>
  );
}
