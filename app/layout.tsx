import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Color Wars Cast",
  description: "Replays of the Color Wars top-4 games, with an AI commentator.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
