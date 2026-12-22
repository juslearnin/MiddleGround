import type { Metadata } from "next";
import type { ReactNode } from "react";
import { MotionProvider } from "@/components/MotionProvider";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "MiddleGround — Find the fairest place to meet.",
  description:
    "An AI-powered group planner that finds meetup locations everyone can agree on — fairly.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen font-sans antialiased selection:bg-violet-500/30 selection:text-violet-100">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
