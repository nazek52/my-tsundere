import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ая — живой собеседник",
  description: "AI-персонаж из Астаны с настроением, памятью и своей жизнью",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className="h-full antialiased">
      <body className="h-full">{children}</body>
    </html>
  );
}
