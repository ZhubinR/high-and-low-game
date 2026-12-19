import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "بالا یا پایین؟",
  description: "پیش‌بینی زنده قیمت در ۶۰ ثانیه با امتیازدهی سمت سرور",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-dvh antialiased selection:bg-[#9fe870] selection:text-[#163300]">
        {children}
      </body>
    </html>
  );
}
