import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/auth-provider";
import { SiteBar } from "@/components/site-bar";
import { SupportChat } from "@/components/support-chat";

export const metadata: Metadata = {
  title: "團購好朋友",
  description: "開團、選購登記、結單與採購彙整，一站完成。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-Hant" className="h-full antialiased">
      <body className="min-h-full">
        <SiteBar />
        <AuthProvider>{children}</AuthProvider>
        <SupportChat />
      </body>
    </html>
  );
}
