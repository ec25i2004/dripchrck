import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DripCheck — Does this fit actually go hard?",
  description:
    "AI-powered fashion styling, outfit evaluation, digital wardrobe, and social fashion platform for Gen Z.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#060608] text-white selection:bg-[#B4FF00] selection:text-black">
        {children}
      </body>
    </html>
  );
}
