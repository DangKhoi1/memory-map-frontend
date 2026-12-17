# MASTER PLAN — MEMORY MAP

**Phiên bản:** 1.0  
**Ngày lập:** 17/12/2026  
**Định hướng:** Phát triển Memory Map thành không gian lưu giữ, khám phá và sống lại những ký ức cá nhân thông qua thời gian, địa điểm, hình ảnh và câu chuyện.

> *"Every place holds a story. Every moment deserves to be remembered."*

---

## 1. Nguyên tắc bất biến

1. **Local-First**: Dữ liệu cá nhân lưu trên thiết bị (IndexedDB) theo mặc định.
2. **Privacy-First**: Người dùng quyết định dữ liệu nào được chia sẻ; không tự động tải ảnh gốc lên máy chủ.
3. **Memory-First**: Ưu tiên ký ức và câu chuyện thay vì chỉ số bản đồ thuần túy.
4. **Simple by Design**: Giao diện tối giản, dễ dùng bằng một tay trên mobile, tránh nhồi nhét tính năng.
5. **Progressive Development**: Phát triển từng giai đoạn, kiểm thử với người thật trước khi mở rộng.
6. **Data Ownership**: Người dùng toàn quyền xuất, sao lưu và khôi phục dữ liệu.

## 2. Ba quyết định kiến trúc cốt lõi

1. **Không phá cấu trúc 3 cấp `Ngày → Mục → Địa điểm/Ảnh`** hiện tại.
2. **Không để Memory Graph hay My Places làm thay đổi quy tắc tuyến độc lập giữa các mục** (cùng ngày + cùng mục mới nối tuyến).
3. **Không triển khai AI, chia sẻ nhóm hay photobook** trước khi dữ liệu cá nhân, backup và quyền riêng tư (Phase 0) đủ vững.

## 3. Lộ trình 5 Giai đoạn (Roadmap)

| Giai đoạn | Trọng tâm | Thời gian ước lượng |
|---|---|---|
| **Phase 0 — Foundation & Data Safety** | RLS Supabase, thu hồi link chia sẻ, backup/restore dữ liệu lớn, MP4/WebM, HEIC, offline/error | 2–3 tuần |
| **Phase 1 — Memory Experience** | Quick Memory (< 2 phút), Memory Calendar, tìm kiếm & lọc nâng cao, Memory Timeline, On This Day | 3–4 tuần |
| **Phase 2 — Place & Personal History** | My Places (lượt ghé thăm, lần đầu/gần nhất), Then & Now nâng cao, thống kê tỉnh thành, Memory Graph v1 | 3–4 tuần |
| **Phase 3 — Deep Memory & Storytelling** | Voice Memory, Memory Time Capsule, Story nâng cao, Memory Story AI (opt-in), cải thiện xuất video | 3–4 tuần |
| **Phase 4 — Memory Book & Expansion** | Memory Book (PDF A4/A3), mẫu bố cục, trang tổng kết năm, nghiên cứu photobook & chia sẻ nhóm | 3–4 tuần |

## 4. Định hướng dài hạn

`Personal Memory Journal` (nhật ký số) ──▶ `Personal Memory Archive` (kho lưu trữ đa phương tiện có cấu trúc) ──▶ `Personal Memory Experience` (sống lại ký ức qua Bản đồ, Timeline, Story, Book).

Mọi tính năng mới phải trả lời được câu hỏi: *"Điều này có giúp người dùng lưu giữ, tìm lại hoặc sống lại một ký ức có ý nghĩa không?"*
