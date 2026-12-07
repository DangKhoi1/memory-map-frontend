import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bản đồ Ký ức — Kiểm tra EXIF & GPS (Tuần 1)",
  description:
    "Ứng dụng biến ảnh trong điện thoại thành hành trình bản đồ kể chuyện và video dọc 9:16, ưu tiên riêng tư.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
