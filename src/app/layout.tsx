import type { Metadata } from "next";
import { Big_Shoulders, Space_Grotesk } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const bigShoulders = Big_Shoulders({
  variable: "--font-big-shoulders",
  subsets: ["latin"],
  weight: ["700", "800"],
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Vikings Tryout",
    template: "%s · Vikings Tryout",
  },
  description: "Peneira, avaliação e Draft da Vikings League — Pro Clubs / EA Sports FC.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${bigShoulders.variable} ${spaceGrotesk.variable} dark h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-bg text-text">
        {children}
        <Toaster position="bottom-right" richColors />
      </body>
    </html>
  );
}
