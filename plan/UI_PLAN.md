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

## Phương án bố cục và sắp xếp nút

### Nguyên tắc phân cấp hành động

- Mỗi màn hình chỉ có một hành động chính nổi bật; hành động thường dùng đặt trực tiếp, hành động phụ đặt cạnh hoặc trong menu “Thêm”.
- Gom nút theo đối tượng và ngữ cảnh: hành trình, ảnh/địa điểm, xuất bản; không trộn thao tác phá hủy với thao tác thường ngày.
- Trên điện thoại, ưu tiên CTA dễ chạm ở vùng dưới/ngón cái; không để các nút icon nhỏ hoặc chỉ hiện khi hover.
- Nút thao tác trên bản đồ chỉ xuất hiện khi có ngữ cảnh phù hợp; tránh phủ nhiều control cố định lên vùng bản đồ.

### 1. Workspace bản đồ `/trips/[id]` — màn hình cần ưu tiên bố cục

**Desktop:** giữ bố cục hai cột hiện tại: sidebar điều khiển bên trái, bản đồ chiếm phần còn lại. Tổ chức sidebar thành ba vùng theo thứ tự:

1. **Header hành trình:** nút quay lại, tên hành trình có thể sửa; bên phải gom theme và menu “Thêm” (cài đặt hành trình/xóa dữ liệu chuyến này nếu giữ tính năng). Đưa “Kể chuyện” và “Tổng kết” thành hai hành động rõ ràng, cùng hàng; “Kể chuyện” là CTA chính khi đã có ảnh phù hợp.
2. **Thanh thao tác và lọc:** CTA chính “Thêm ảnh”; CTA phụ “Thêm địa điểm” trong cùng nhóm. Ngày lọc ở hàng riêng; khi có ảnh thiếu vị trí, hiển thị banner cảnh báo có số lượng và nút “Gắn vị trí” dẫn tới luồng fix. Không đặt xóa cạnh các CTA này.
3. **Danh sách nội dung:** cấu trúc Ngày → Mục → Địa điểm, có phân cấp thị giác và số lượng. Các thao tác đổi tên/sắp xếp/xóa ảnh đặt trong menu theo từng mục/điểm, không rải thành hàng icon thường trực.

**Mobile:** giữ bản đồ làm nền chính và bottom sheet làm bảng điều khiển; điều chỉnh thứ bậc như sau:

- **Thanh trên cùng:** quay lại (trái), tên hành trình (giữa, rút gọn), menu “Thêm” (phải). Đưa theme vào menu để dành chỗ cho nội dung hành trình.
- **Bản đồ:** để bản đồ thoáng; các control map chuẩn (định vị/lớp bản đồ) gom ở góc trên hoặc phải, cách vùng marker. Chỉ hiện trạng thái ghim khi người dùng đang ở chế độ chọn vị trí; kèm nút “Hủy” và hướng dẫn ngắn.
- **Bottom sheet thu gọn:** handle kéo + thống kê ngắn (số ngày/địa điểm) và một hàng CTA ưu tiên. “Thêm ảnh” là nút chính; thao tác “Thêm địa điểm” là nút phụ. Trạng thái thu gọn không nên chiếm quá nhiều chiều cao bản đồ.
- **Bottom sheet mở rộng:** đầu sheet có tiêu đề/danh sách và CTA nhỏ gọn; bộ lọc ngày và banner “ảnh thiếu vị trí” nằm trên danh sách, không che handle. Mở danh sách không làm mất các nút điều khiển bản đồ cần thiết.
- **Kể chuyện/Tổng kết:** không đặt hai nút này cố định trong header hẹp. Đưa vào menu hành trình hoặc thanh hành động dưới cùng khi sheet mở rộng; khi sheet thu gọn có thể hiện một CTA “Xem hành trình” nếu người dùng đã có ảnh.
- **Xóa:** đặt trong menu “Thêm” trên cấp hành trình; xóa điểm nằm trong menu điểm. Luôn có xác nhận mô tả đúng phạm vi.

**Mô hình trạng thái:**

| Trạng thái | Hành động chính | Hành động phụ |
| --- | --- | --- |
| Chưa có ảnh | Thêm ảnh | Thêm địa điểm thủ công, xem dữ liệu mẫu |
| Đang nhập ảnh | Hiển thị tiến độ, khóa thao tác nhập trùng | Hủy nhập nếu luồng hiện hỗ trợ an toàn |
| Có ảnh, còn thiếu vị trí | Gắn vị trí | Thêm ảnh, xem danh sách đầy đủ |
| Đã có nội dung hoàn chỉnh | Kể chuyện hoặc xem bản đồ (tùy mục tiêu màn hình) | Tổng kết/xuất, thêm ảnh |
| Đang ghim vị trí | Chạm bản đồ để chọn + xác nhận phạm vi | Hủy |

### 2. Thư viện `/trips`

- Header gọn: tên sản phẩm ở trái; cài đặt/theme trong cụm phụ; “Hành trình mới” là CTA chính ở bên phải trên desktop.
- Trên điện thoại, đặt CTA “Hành trình mới” toàn chiều rộng ở đầu nội dung, trước lưới thẻ; nút tạo mẫu ở menu phụ hoặc cuối trang.
- Thẻ hành trình bấm được để mở; nội dung theo thứ tự tên → khoảng ngày → tiến độ ảnh có vị trí và số tỉnh.
- Thao tác xóa là menu dấu ba chấm trên thẻ, luôn khả dụng bằng cảm ứng; không dùng nút chỉ xuất hiện khi rê chuột.
- Lưới một cột trên điện thoại, hai trên tablet, ba trên desktop; ảnh bìa giữ tỷ lệ/crop thống nhất.

### 3. Trang đầu `/`

- Nếu không có hành trình, trình bày lời giới thiệu ngắn và một CTA chính “Tạo hành trình mới”. “Xem hành trình mẫu” là CTA phụ.
- Trên desktop có thể giữ minh họa quả địa cầu cạnh nội dung; trên điện thoại xếp nội dung và CTA trước, minh họa sau để hành động xuất hiện sớm.
- Chuyển trang này sang theme token dùng chung; không để một route bị khóa ở màu tối.

### 4. Gắn vị trí nhanh `/trips/[id]/fix`

- Chia bố cục thành danh sách ảnh thiếu vị trí và bản đồ/chọn địa điểm; trên mobile ưu tiên ảnh/ngày đang xử lý, bản đồ ở vùng đủ lớn để chạm chính xác.
- CTA “Gắn vị trí cho ngày” hoặc “Gắn vị trí cho ảnh” phải nêu rõ phạm vi; giữ “Bỏ qua” và “Quay lại” ở vị trí ổn định.
- Nhóm ảnh theo ngày; hiển thị tiến độ còn bao nhiêu ảnh/ngày cần xử lý.

### 5. Story `/trips/[id]/story`

- Dành màn hình cho nội dung dọc 9:16: ảnh/video ở trung tâm, thông tin địa điểm/chú thích gọn, điều khiển phát ở vùng dưới.
- Gom thoát và thiết lập vào thanh trên; không đặt cạnh nút phát các thao tác chỉnh sửa/xóa.
- Trên desktop dùng khung preview dọc có nền trung tính; trên mobile ưu tiên nội dung toàn màn hình và vùng an toàn hệ điều hành.

### 6. Tổng kết `/trips/[id]/summary`

- Bố cục theo trình tự: xem trước kết quả → chỉnh riêng tư → chọn định dạng/xuất → sao lưu/khôi phục ở nhóm riêng.
- Chỉ một CTA chính cho định dạng/luồng đang được chọn; hành động phụ không cạnh tranh thị giác.
- Tiến độ xuất hiển thị ngay trong CTA hoặc gần đó; khi hoàn tất đưa hành động tiếp theo rõ ràng như tải xuống/chia sẻ.

### 7. Cài đặt `/settings`

- Dùng các nhóm cài đặt có tiêu đề rõ: bản đồ, quyền riêng tư, dữ liệu trên thiết bị.
- Các lựa chọn dạng segmented control/radio đặt cạnh mô tả ngắn và trạng thái đã chọn; thông báo “đã lưu” đặt tại nhóm thay vì toast chung nếu có thể.
- Nhóm xóa dữ liệu tách biệt ở cuối, dùng màu nguy hiểm vừa đủ và xác nhận bằng hộp thoại/nội dung rõ phạm vi.

## Ưu tiên bố cục để triển khai

1. Workspace: sắp xếp lại header, nhóm CTA, bộ lọc và menu hành động theo desktop/mobile.
2. Thư viện: đưa “Hành trình mới” thành CTA dễ thấy và sửa hành động xóa để dùng tốt trên cảm ứng.
3. Luồng gắn vị trí: làm rõ phạm vi ảnh/ngày và tiến độ.
4. Summary/story/settings: tổ chức nút theo thứ tự xem → cấu hình → thực hiện → phản hồi.

Khi triển khai từng mục, giữ nguyên hành vi dữ liệu; thay đổi cấu trúc component chỉ để làm rõ thứ bậc và khả năng thao tác.

## Cách nghiệm thu

- Mỗi P được rà trên màn hình thực tế ở kích thước điện thoại và desktop; kiểm tra cả theme sáng và tối khi có hỗ trợ.
- Xác nhận bằng thao tác UI các trạng thái empty/loading/success/error liên quan tới hạng mục vừa sửa.
- Dùng bàn phím cho các luồng chính và kiểm tra focus; dùng cảm ứng/viewport nhỏ cho bottom sheet và các hành động trên thẻ.
- Không mở rộng sang thay đổi kiến trúc dữ liệu, quy tắc nối đường hoặc backend chia sẻ công khai trong kế hoạch UI này.

## Ngoài phạm vi

- Thay đổi logic tự động phân nhóm, lọc trùng, xác định vị trí nhà hoặc quy tắc nối tuyến.
- Thêm đăng nhập, backend, chia sẻ công khai hoặc dịch vụ bản đồ mới.
- Làm mới thương hiệu/đổi hẳn phong cách giao diện khi chưa có yêu cầu riêng.
