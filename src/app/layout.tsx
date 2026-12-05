import type { Metadata } from "next";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "CoachingVerse — School & Coaching Management",
    template: "%s · CoachingVerse",
  },
  description:
    "Multi-tenant school and coaching management platform with exams, attendance, fees and a SuperAdmin billing layer.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {children}
        <Toaster richColors position="top-right" closeButton />
      </body>
    </html>
  );
}
