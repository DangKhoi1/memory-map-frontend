# Kế hoạch cải thiện UI — Bản đồ Ký ức Cá nhân

> Cập nhật: 07/12/2026  
> Phạm vi: rà soát và cải thiện trải nghiệm giao diện hiện có trong `memory-map-frontend/`. Đây là kế hoạch triển khai theo ưu tiên, không thay đổi nguyên tắc sản phẩm (dữ liệu lưu trên máy, riêng tư trước, mobile-first).

## Mục tiêu

- Giao diện tiếng Việt hiển thị đúng, nhất quán trên mọi route.
- Người dùng mới hiểu cách bắt đầu và có thể tạo hành trình không cần đoán bước tiếp theo.
- Các thao tác nhập, gắn vị trí, xem story và xuất kết quả có trạng thái/feedback rõ ràng.
- Giao diện sáng/tối và mobile/desktop nhất quán, dễ tiếp cận.

## Hiện trạng đã rà soát

- Có các route: `/`, `/trips`, `/trips/[id]`, `/trips/[id]/fix`, `/trips/[id]/story`, `/trips/[id]/summary`, `/settings`.
- Workspace đã có bản đồ, sidebar desktop, bottom sheet mobile, nhập ảnh, lọc ảnh thiếu vị trí, tạo địa điểm thủ công, story và xuất/chia sẻ.
- `globals.css` đã có token theme sáng/tối, focus-visible và reduced-motion; landing page vẫn dùng màu tối hard-code.
- Nhiều chuỗi tiếng Việt trong các component đang bị lỗi mã hóa (mojibake), gồm nội dung mặc định và nhãn UI.
- Một số thao tác phá hủy (xóa hành trình/xóa toàn bộ dữ liệu) cần được rà lại cách xác nhận và khả năng hủy.

## Nguyên tắc thiết kế

1. Giữ giao diện công cụ gọn, ưu tiên hoàn thành tác vụ; không thêm hiệu ứng chỉ để trang trí.
2. Giữ thông tin riêng tư và xử lý ảnh tại máy như hiện tại; mọi lời giải thích về quyền riêng tư phải đúng với hành vi thực tế.
3. Tối ưu thao tác một tay trên điện thoại; desktop tận dụng không gian mà không làm thay đổi thứ bậc thông tin.
4. Dùng chung token và mẫu tương tác cho trạng thái mặc định, hover, focus, disabled, loading, success và error.
5. Không thay đổi quy tắc dữ liệu/tuyến bản đồ trong phạm vi công việc UI trừ khi một lỗi giao diện phụ thuộc trực tiếp vào chúng.

## Lộ trình

### P0 — Khôi phục chất lượng hiển thị tiếng Việt

**Mục tiêu:** Không còn chuỗi mojibake trong UI hoặc dữ liệu mặc định mới.

- Rà toàn bộ file giao diện và nội dung được hiển thị: `app/`, `components/`, cùng các helper tạo tiêu đề/mẫu dữ liệu.
- Chuyển nội dung về UTF-8 đúng; kiểm tra dấu tiếng Việt, dấu câu, ký hiệu ngày tháng và tên địa danh.
- Rà cả label, `title`, `aria-label`, thông báo toast, trạng thái loading/empty/error và nội dung mẫu.
- Kiểm tra chuỗi title mặc định khi tạo hành trình mới và hành trình mẫu; tránh lưu chuỗi lỗi vào IndexedDB.

**Hoàn thành khi:** tìm kiếm source không còn chuỗi mojibake phổ biến; các màn hình chính hiển thị tiếng Việt đúng ở trình duyệt.

**Phạm vi chính:** `app/page.tsx`, `components/MemoryWorkspace.tsx`, `TripsLibrary.tsx`, `SettingsView.tsx`, `TripSummaryView.tsx`, `TripStoryView.tsx`, `TripFixView.tsx`, `NewPlaceModal.tsx`, `ShareExportPanel.tsx`, `StoryPlayer.tsx`, `lib/`.

### P1 — Đồng bộ theme và nền tảng UI

**Mục tiêu:** Các route chia sẻ cùng hệ thống màu và hành vi theme.

- Thay màu hard-code ở landing page bằng CSS variables đang có trong `globals.css`.
- Xác định và áp dụng nhất quán chế độ mặc định, lựa chọn sáng/tối và lưu lựa chọn theme giữa các route.
- Kiểm tra tương phản chữ/nền, đường viền, trạng thái chọn và màu cảnh báo ở cả hai theme.
- Chuẩn hóa khoảng cách, kích thước nút, bo góc và cách trình bày focus; ưu tiên chuẩn hóa những thành phần lặp lại trước.
- Giữ accent cho hành động chính và trạng thái đang chọn; hạn chế hiệu ứng 3D trên các màn hình thao tác.

**Hoàn thành khi:** landing, thư viện, workspace, story, summary và settings không bị lệch theme; mọi control quan trọng đọc được ở cả hai chế độ.

**Phạm vi chính:** `app/globals.css`, `app/page.tsx`, `components/ThemeToggle.tsx` và các component có màu hard-code.

### P2 — Onboarding và thư viện hành trình

**Mục tiêu:** Người mới biết nên làm gì; người dùng cũ quét nhanh được danh sách hành trình.

- Làm rõ lời giới thiệu ngắn: tạo hành trình bằng ảnh hoặc thêm điểm thủ công, ảnh được xử lý/lưu tại máy nếu đúng với triển khai hiện tại.
- Ở thư viện rỗng, cung cấp hướng dẫn ngắn và CTA chính để tạo hành trình; CTA mẫu là lựa chọn phụ.
- Phân biệt trạng thái thư viện rỗng với trạng thái đang tải và lỗi đọc dữ liệu.
- Trên thẻ hành trình, ưu tiên tên, khoảng ngày và tiến độ ảnh có vị trí; giữ số tỉnh như thông tin bổ trợ.
- Hiển thị hành động xóa theo cách tìm thấy được trên cảm ứng, không chỉ dựa vào hover; xác nhận xóa có nêu rõ hành trình sẽ bị xóa.
- Rà header ở bề rộng nhỏ khi tên dài hoặc có nhiều hành động.

**Hoàn thành khi:** người dùng mới tìm được bước tiếp theo trong một lần nhìn; thao tác xóa có xác nhận rõ và có thể hủy.

**Phạm vi chính:** `app/page.tsx`, `components/TripsLibrary.tsx`.

### P3 — Workspace bản đồ và xử lý ảnh

**Mục tiêu:** Người dùng hiểu trạng thái ảnh và biết cách hoàn thành các điểm còn thiếu.

- Làm rõ các trạng thái: chưa có ảnh, đang nhập, đã nhập, ảnh thiếu GPS, ảnh trùng, lỗi định dạng/đọc ảnh và không có kết quả lọc.
- Hiển thị tiến độ nhập theo số ảnh đã xử lý/tổng số; báo kết quả cuối cùng và các ảnh cần chú ý.
- Tăng khả năng khám phá thao tác có icon: cung cấp nhãn/tooltip và accessible name phù hợp.
- Làm rõ bottom sheet có các mức thu gọn/mở rộng và trạng thái hiện tại; kiểm tra vùng kéo/nút điều khiển trên điện thoại.
- Làm rõ việc gắn một vị trí áp dụng cho ảnh hay cho cả ngày trước khi lưu; phản hồi sau khi ghim cần chỉ đúng kết quả.
- Rà độ dài tiêu đề hành trình, danh sách ngày/mục dài, ảnh nhiều và trạng thái không có ảnh khớp bộ lọc.
- Kiểm tra thông tin thẻ điểm đang chọn và sự liên hệ giữa marker trên bản đồ với mục tương ứng trong danh sách.

**Hoàn thành khi:** người dùng nhận biết được ảnh nào cần xử lý, thao tác gắn vị trí có phạm vi rõ, và không có nút quan trọng chỉ dùng được bằng hover.

**Phạm vi chính:** `components/MemoryWorkspace.tsx`, `JourneyMap.tsx`, `NewPlaceModal.tsx`.

### P4 — Story, tổng kết và cài đặt

**Mục tiêu:** Các màn hình đầu ra giúp xem lại và xuất hành trình mà không gây bất ngờ.

- Story: làm rõ play/pause, tiến độ, điều hướng điểm, thoát và trạng thái thiếu ảnh; kiểm tra vùng an toàn cho nội dung dọc 9:16.
- Summary/export: nhóm rõ xem trước, tùy chọn riêng tư/làm mờ, xuất ảnh/video và sao lưu/khôi phục; thông báo tiến trình, thành công và lỗi.
- Settings: nhóm cài đặt bản đồ, riêng tư và xóa dữ liệu; giải thích tác động của từng lựa chọn ngay tại chỗ.
- Xóa toàn bộ dữ liệu: xác nhận nêu đúng phạm vi, cung cấp hủy rõ ràng và tránh phụ thuộc vào bấm lặp lại khó hiểu.
- Rà trạng thái lỗi/không hỗ trợ của trình duyệt cho xuất media và khôi phục dữ liệu.

**Hoàn thành khi:** người dùng thấy trước nội dung/tùy chọn sẽ xuất, hiểu được thiết lập riêng tư, và nhận phản hồi hữu ích nếu tác vụ thất bại.

**Phạm vi chính:** `components/StoryPlayer.tsx`, `TripStoryView.tsx`, `ShareExportPanel.tsx`, `TripSummaryView.tsx`, `SettingsView.tsx`.

### P5 — Responsive, khả năng tiếp cận và rà soát hoàn thiện

**Mục tiêu:** Toàn bộ luồng dùng được bằng cảm ứng, bàn phím và các thiết lập hỗ trợ.

- Kiểm tra các bề rộng điện thoại nhỏ, điện thoại lớn, tablet và desktop; ưu tiên workspace và header.
- Kiểm tra thứ tự Tab, focus-visible, nhãn cho control, tương phản, vùng chạm và trạng thái focus khi mở/đóng modal.
- Kiểm tra `prefers-reduced-motion`; chuyển động chỉ diễn đạt trạng thái và không cản trở thao tác.
- Kiểm tra danh sách dài, nội dung tiếng Việt dài, thiếu ảnh bìa, dữ liệu rỗng và lỗi lưu/trình duyệt.
- Rà lại nhất quán visual giữa các route sau khi các phần ưu tiên cao đã ổn định.

**Hoàn thành khi:** luồng cốt lõi không bị cắt/tràn ở màn hình mục tiêu; các hành động chính dùng được bằng bàn phím và cảm ứng.

## Thứ tự triển khai đề xuất

1. P0 — sửa mã hóa tiếng Việt.
2. P1 — thống nhất theme và token.
3. P2 — onboarding/thư viện, gồm xác nhận xóa từng hành trình.
4. P3 — workspace, trạng thái nhập và gắn vị trí.
5. P4 — story, summary/export và settings.
6. P5 — rà responsive/accessibility và hoàn thiện xuyên suốt.

## Cách nghiệm thu

- Mỗi P được rà trên màn hình thực tế ở kích thước điện thoại và desktop; kiểm tra cả theme sáng và tối khi có hỗ trợ.
- Xác nhận bằng thao tác UI các trạng thái empty/loading/success/error liên quan tới hạng mục vừa sửa.
- Dùng bàn phím cho các luồng chính và kiểm tra focus; dùng cảm ứng/viewport nhỏ cho bottom sheet và các hành động trên thẻ.
- Không mở rộng sang thay đổi kiến trúc dữ liệu, quy tắc nối đường hoặc backend chia sẻ công khai trong kế hoạch UI này.

## Ngoài phạm vi

- Thay đổi logic tự động phân nhóm, lọc trùng, xác định vị trí nhà hoặc quy tắc nối tuyến.
- Thêm đăng nhập, backend, chia sẻ công khai hoặc dịch vụ bản đồ mới.
- Làm mới thương hiệu/đổi hẳn phong cách giao diện khi chưa có yêu cầu riêng.
