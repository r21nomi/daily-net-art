import type { Metadata } from "next";
import { DotGothic16, Zen_Kaku_Gothic_New } from "next/font/google";
import { SITE_NAME } from "@/lib/site";
import "./globals.css";

const sans = Zen_Kaku_Gothic_New({ weight: ["400", "700", "900"], preload: false, variable: "--font-sans" });
const dot = DotGothic16({ weight: "400", preload: false, variable: "--font-dot" });

export const metadata: Metadata = {
  title: { default: SITE_NAME, template: `%s — ${SITE_NAME}` },
  description: "毎日ひとつ、遊び心のあるウェブアート作品を紹介するページ。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className={`${sans.variable} ${dot.variable}`}>
      <body>{children}</body>
    </html>
  );
}
