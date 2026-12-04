import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Curveline",
  description: "A progress curve you can show your client, updated by you or your agents.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
