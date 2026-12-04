import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "PT Visi Tiga Media — Videotron, AV Integration & Managed NOC",
  description:
    "Solusi terintegrasi display LED videotron, sistem audio-visual komersial, perawatan berkala SLA, dan pusat kendali NOC real-time.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-white text-[#141c27]">
        {children}
      </body>
    </html>
  );
}
