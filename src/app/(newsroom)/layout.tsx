import type { Metadata } from "next";
import "../globals.css";
import { fontVariables } from "@/lib/fonts";

export const metadata: Metadata = { title: "SLASH Newsroom", robots: { index: false, follow: false } };

export default function NewsroomRoot({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body className="min-h-screen bg-soft antialiased">{children}</body>
    </html>
  );
}
