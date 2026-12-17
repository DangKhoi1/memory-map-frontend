# DATA MODEL & BUSINESS RULES — MEMORY MAP

## 1. Cấu trúc phân cấp 3 cấp (Bắt buộc giữ nguyên)

```text
Date (dd/mm/yy)
└── Memory Item (groupName)
    └── Memory Point (MemoryPhoto)
        ├── Photos (thumbnailUrl, storyUrl, galleryUrls)
        ├── Notes (placeName, caption, category)
        ├── Audio (Voice Memory - Phase 3)
        └── Visit Info (capturedAtMs, coordinates, provinceNew/Old, weatherLabel)
```

---

## 2. Schema hiện tại (`lib/db.ts` — Dexie v3)

### `trips` (`TripRecord`)
- `id`: string (primary key)
- `title`: string
- `createdAtMs`, `updatedAtMs`: number
- `homeLat`, `homeLng`: number | null
- `privacyBlurEnabled`: boolean
- `blurRadiusKm`: number (`0.5 | 1 | 2`)

### `photos` (`MemoryPhoto`)
- `id`: string (primary key)
- `tripId`: string (index)
- `fileName`, `fileSizeKB`, `isHeic`, `camera`
- `capturedAtMs`, `capturedAtLabel`, `dayKey`
- `groupName`: string (mặc định `"Chuyến đi chính"`)
- `latitude`, `longitude`: number | null
- `locationSource`: `"exif" | "manual" | "none"`
- `thumbnailUrl`, `storyUrl`, `galleryUrls`
- `placeName`, `category` (`"travel" | "food" | "memory" | "home" | "other"`), `caption`, `chapter`
- `provinceNew`, `provinceOld`, `weatherLabel`
- `sortOrder`, `isStandalone`, `isDuplicate`

### `settings` (`TripSettings`)
- Cài đặt gắn theo trip / toàn cục.

---

## 3. Quy tắc nghiệp vụ bất biến

1. **Quy tắc nối tuyến (`getGroupKey`)**:
   - Khóa nhóm tuyến là `${day}::${groupName}`.
   - Các điểm trong **cùng ngày + cùng mục** được nối tuyến theo thứ tự `sortOrder ?? capturedAtMs`.
   - Hai mục khác nhau (kể cả trong cùng ngày và đi qua cùng một tọa độ) **tuyệt đối không tự động nối tuyến**.
2. **Độc lập của lớp tổng hợp (`My Places` / `Memory Graph`)**:
   - Một địa điểm `A2` có thể xuất hiện ở Ngày A (Mục 1) và Ngày B (Mục 1).
   - `My Places` và `Memory Graph` chỉ đọc và tổng hợp thống kê (số lượt ghé, lần đầu/gần nhất, ảnh xưa-nay), **không tạo bản ghi trùng** và **không thay đổi tuyến gốc** của từng mục.
3. **Tính toàn vẹn khi Backup / Restore**:
   - Backup JSON cần giữ phiên bản schema để tương thích khi mở rộng thêm Audio (`Phase 3`) hoặc Time Capsule (`Phase 2/3`).
   - Dữ liệu chia sẻ (`ShareablePhotoPayload`) luôn tách riêng, loại bỏ thông tin nhạy cảm (`camera`, `fileName` gốc, tọa độ gần nhà khi bật `privacyBlurEnabled`).
