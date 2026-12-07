# Kiến trúc Dự án — Bản đồ Ký ức Cá nhân

## Cấu trúc thư mục
- `memory-map-frontend/`: Ứng dụng Next.js (App Router, TypeScript, Tailwind CSS v4).
- `plan/`: Kế hoạch triển khai 10 tuần ([PLAN.md](../plan/PLAN.md)).
- `docs/`: Tài liệu kỹ thuật và kiến trúc hệ thống.

## Thành phần chính hiện tại (`memory-map-frontend`)
- `lib/db.ts`: Lưu trữ dữ liệu ảnh thu nhỏ và tọa độ GPS tại máy bằng IndexedDB (`dexie`).
- `lib/exifReader.ts`: Đọc metadata EXIF (`exifr`) và tạo ảnh thu nhỏ qua `createImageBitmap`.
- `lib/sampleTrip.ts`: Dữ liệu hành trình Đà Lạt mẫu để thử nghiệm nhanh.
- `components/JourneyMap.tsx`: Bản đồ tương tác MapLibre GL (nối tuyến đường theo thời gian, marker ảnh, chế độ gắn vị trí tay).
- `components/MemoryWorkspace.tsx`: Giao diện chính 2 cột (danh sách gom theo ngày bên trái, bản đồ + thanh trượt dòng thời gian bên phải).
