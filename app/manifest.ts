import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bản đồ Ký ức Cá nhân",
    short_name: "Bản đồ Ký ức",
    description:
      "Biến ảnh trong điện thoại thành hành trình trên bản đồ theo ngày và mục, lưu hoàn toàn trên máy.",
    start_url: "/trips",
    display: "standalone",
    background_color: "#f6efe3",
    theme_color: "#1f5f5b",
    lang: "vi",
    icons: [
      {
        src: "/logo.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
