import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bản đồ Ký ức Cá nhân",
    short_name: "Bản đồ Ký ức",
    description:
      "Biến ảnh trong điện thoại thành hành trình trên bản đồ theo ngày và mục, lưu hoàn toàn trên máy.",
    start_url: "/trips",
    display: "standalone",
    background_color: "#f7f4ee",
    theme_color: "#1d5c48",
    lang: "vi",
    icons: [
      {
        src: "/globe.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/favicon.ico",
        sizes: "48x48",
        type: "image/x-icon",
      },
    ],
  };
}
