import type { Metadata } from "next";
import "./globals.css";
import DebugPanel from "./DebugPanel";
import { debugBootScript } from "./debugBoot";
import { DICTA_URL } from "./vocalized";

export const metadata: Metadata = {
  metadataBase: new URL("https://daf-ru.com"),
  title: "Daf-Ru — Талмуд на русском",
  description: "Учимся читать оригинальный лист: Гемара, русский перевод и Раши.",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }, { url: "/favicon-32.png", sizes: "32x32", type: "image/png" }],
    shortcut: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    title: "Daf-Ru — Талмуд на русском",
    description: "Учимся читать оригинальный лист: Гемара, русский перевод и Раши.",
    images: ["/og.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Daf-Ru — Талмуд на русском",
    description: "Учимся читать оригинальный лист: Гемара, русский перевод и Раши.",
    images: ["/og.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru"><body><script dangerouslySetInnerHTML={{ __html: debugBootScript }} />{children}<DebugPanel /><footer className="siteFooter" aria-label="Информация о сайте"><p>Daf-Ru — учебный проект Pitronot Group, 2026</p><p className="siteFooterContact">Написать нам: <a href="mailto:info@daf-ru.com">info@daf-ru.com</a></p><p>Версия 1.0 · Опубликовано <time dateTime="2026-12-01">01.12.2026</time></p><p className="siteFooterSources">Использованы материалы: <a href="https://www.sefaria.org" target="_blank" rel="noopener noreferrer">Sefaria</a> и <a href={DICTA_URL} target="_blank" rel="noopener noreferrer">Dicta</a> (огласовки; лицензия <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA</a>)</p></footer></body></html>
  );
}
