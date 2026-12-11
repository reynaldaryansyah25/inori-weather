import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AppearanceProvider } from "@/components/appearance";
import "./globals.css";
export const metadata: Metadata = {
  title: "INORI / Weather Station",
  description: "PT Inori Asa Karya station observations.",
};
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const initial = (await cookies()).get("inori-theme")?.value === "light" ? "light" : "dark";
  return (
    <html lang="en" data-theme={initial}>
      <body>
        <AppearanceProvider initial={initial}>{children}</AppearanceProvider>
      </body>
    </html>
  );
}
