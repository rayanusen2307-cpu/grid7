import type { Metadata, Viewport } from "next";
import { Unbounded } from "next/font/google";
import "./globals.css";

// Без preload: на медленной сети шрифт не отбирает канал у первого показа текста
const font = Unbounded({ subsets: ["cyrillic", "latin"], variable: "--font", display: "swap", preload: false });

export const metadata: Metadata = {
  title: "GRID 7. Семь спорткаров в одном гараже",
  description: "Концепт 3D-автосалона: подойдите к машине, поменяйте цвет, покрутите её в студии. Салон вымышленный.",
};
export const viewport: Viewport = { themeColor: "#0a0b0c", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={font.variable}>
      <body>{children}</body>
    </html>
  );
}
