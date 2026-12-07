# Prompt xây dựng Bản đồ ký ức

Dec 7, 2026 · @Khôi

## Cách dùng

Một prompt chính, dán vào công cụ AI viết code; prompt này bắt AI làm từng giai đoạn và dừng lại chờ bạn duyệt, thay vì làm một mạch rồi hỏng.

1. Làm mục "Cần chuẩn bị trước" bên dưới (có thể làm dần, không cần xong hết).
2. Mở thư mục dự án trống trong Claude Code hoặc Cursor, dán toàn bộ khối prompt chính.
3. AI sẽ làm **giai đoạn 0** (kiểm tra đọc GPS) rồi dừng. Bạn thử trang kiểm tra trên điện thoại thật, báo kết quả.
4. Dùng câu lệnh ở mục cuối để cho AI làm tiếp từng giai đoạn.

Prompt dùng được với v0, Lovable hay Bolt, nhưng Claude Code và Cursor hợp hơn vì làm việc trực tiếp trên thư mục dự án, chạy được lệnh và kiểm thử.

## Cần chuẩn bị trước

AI không được tự bịa khóa API hay dữ liệu, nên những thứ sau phải do bạn cung cấp; mỗi thứ chỉ cần đến đúng giai đoạn ghi bên cạnh.

| Thứ cần có | Cần từ giai đoạn | Ghi chú |
| --- | --- | --- |
| Khoảng 50 ảnh thử: ảnh gốc iPhone, ảnh gốc Android, ảnh tải từ Zalo, ảnh chụp màn hình | 0 | Dùng để kiểm tra điện thoại nào còn giữ GPS |
| Một iPhone và một điện thoại Android thật | 0 | Giả lập không đủ để kiểm tra việc mất GPS |
| Khóa API nền bản đồ (MapTiler hoặc Stadia, gói miễn phí) | 1 | Đặt trong file môi trường, không ghi thẳng vào code |
| Dịch vụ tìm địa điểm theo tên (MapTiler Geocoding hoặc tương đương) | 1 | Dùng khi người dùng gõ tên địa điểm cho ảnh thiếu GPS |
| File ranh giới tỉnh Việt Nam (GeoJSON) sau sáp nhập 2025, kèm bảng tên cũ sang tên mới | 2 | Phải kiểm tra giấy phép; nếu chưa có, AI phải hỏi bạn chứ không tự tạo |
| Vài bản nhạc không bản quyền (file mp3) | 3 | Tự tải và đặt vào thư mục nhạc của dự án |
| Dự án Supabase (miễn phí) | 4 | Cho link chia sẻ; lưu ảnh đã chọn, đã thu nhỏ |

## Prompt chính

Sao chép toàn bộ khối dưới đây và dán vào Claude Code hoặc Cursor trong thư mục dự án trống.

```markdown
# VAI TRÒ
Bạn là kỹ sư phần mềm cấp cao, giúp tôi xây dựng 'Bản đồ ký ức': một web app (PWA) biến ảnh trong điện thoại thành hành trình trên bản đồ, kể chuyện được và xuất được video dọc để chia sẻ. Giao diện app bằng tiếng Việt; tên biến, tên file và comment trong code bằng tiếng Anh.

# TIÊU CHÍ THÀNH CÔNG
- Người dùng mới tự tạo hành trình đầu tiên từ ảnh của họ trong dưới 2 phút.
- Với 300 ảnh, người dùng chỉnh tay dưới 10 chỗ.
- Trên 50% ảnh có vị trí là mức cần đạt; nếu thấp hơn, việc gắn vị trí bằng tay phải cực dễ.
- Ít nhất 3/5 người thử muốn gửi kết quả cho người khác.

# NGUYÊN TẮC (không được vi phạm)
1. Riêng tư trước: ảnh gốc không bao giờ rời máy người dùng. Chỉ ảnh người dùng chọn chia sẻ, đã thu nhỏ và đã xóa GPS chính xác, mới được tải lên.
2. Tự động trước, chỉnh tay sau.
3. Điện thoại trước: thiết kế cho màn hình khoảng 375px trước, máy tính sau. Phải mượt trên Android tầm trung.
4. Không bắt đăng ký tài khoản cho đến khi người dùng chọn tạo link chia sẻ.
5. Không làm 3D. Không dùng hiệu ứng WebGL nặng ngoài bản đồ (MapLibre đã dùng WebGL, điện thoại giới hạn số vùng WebGL cùng lúc).
6. Không bịa: không bịa khóa API, URL, dữ liệu ranh giới tỉnh, bảng tên tỉnh cũ sang mới, hay số liệu. Thiếu gì thì dừng lại và hỏi tôi.
7. Tọa độ ảnh không gửi cho dịch vụ bên thứ ba, trừ tính năng tôi đồng ý rõ ràng. Tra tỉnh làm cục bộ bằng file ranh giới đi kèm.

# CÔNG NGHỆ
- Next.js (App Router) + TypeScript (strict) + Tailwind CSS. Phần lõi (đọc ảnh, bản đồ, lưu trữ) là client component ('use client'), chạy trong trình duyệt.
- PWA: manifest + service worker (ví dụ Serwist), cài được ra màn hình chính, mở được giao diện và dữ liệu đã lưu khi mất mạng.
- Đọc ảnh: exifr (ngày chụp, GPS). heic2any chỉ dùng khi trình duyệt không tự đọc được HEIC.
- Bản đồ: MapLibre GL JS. Khóa nền bản đồ lấy từ biến môi trường.
- Lưu trong máy: IndexedDB qua Dexie. Chỉ lưu ảnh thu nhỏ (cạnh dài khoảng 480px cho lưới ảnh) và dữ liệu; ảnh được chọn làm đại diện lưu thêm bản cạnh dài 1600px, JPEG. Không lưu ảnh gốc.
- Việc nặng (thu nhỏ ảnh, băm ảnh, phát hiện ảnh mờ) chạy trong Web Worker, theo từng đợt, có thanh tiến độ.
- Xuất video: Canvas + MediaRecorder; kiểm tra codec bằng MediaRecorder.isTypeSupported trên Safari và Chrome, có phương án dự phòng.
- Máy chủ chỉ từ giai đoạn 4: Supabase (Postgres, Storage, Auth). Không dùng NestJS, không dùng Google Drive hay Cloudinary làm kho lưu. Viết lớp lưu trữ qua một interface để sau này chuyển sang Cloudflare R2 được.
- Test: Vitest cho logic thuần (đoán nhà, chia chuyến, chọn ảnh, làm mờ vị trí).
- Thử PWA trên điện thoại cần HTTPS: dùng tunnel (ví dụ Cloudflare Tunnel hoặc ngrok) và hướng dẫn tôi cách mở.

# THIẾT KẾ VÀ TEMPLATE
- Tạo AGENTS.md ngay từ đầu (cách chạy, quy tắc code, quy ước đặt tên). Đầu giai đoạn 1, đề xuất 2 hướng thiết kế để tôi chọn, rồi mới tạo DESIGN.md (màu, chữ, khoảng cách, bo góc, quy tắc chuyển động).
- Các thành phần giao diện lấy cảm hứng từ prompt mẫu miễn phí của design.dev/templates. Khi tới giai đoạn cần, tôi sẽ dán prompt mẫu tương ứng; nếu tôi chưa dán, hãy tự làm bản đơn giản nhưng truy cập được (bàn phím, focus, aria): Skeleton Loader, Toast Notifications, Modal & Dialog, Searchable Dropdown, Date Range Picker, Form Wizard, Bento Grid, Stacking Cards. Giai đoạn ra mắt: landing page kiểu Mobile App.
- Không dùng trong luồng chính: Fluid Simulation, Particle Morph, Ball Pit, Dither Shader, Halftone Shader, WebGL Slider, Volumetric Light, Metaball Cursor, Dotted Globe.
- Dùng một bộ icon duy nhất, nhất quán, giấy phép tự do.

# CÁCH LÀM VIỆC
- Làm lần lượt từng giai đoạn bên dưới. Hết mỗi giai đoạn: chạy build, lint, test; commit; tóm tắt ngắn đã làm gì, cách tôi thử trên điện thoại, phần nào chưa chắc; rồi DỪNG và chờ tôi nói 'tiếp tục'. Không tự sang giai đoạn sau.
- Nếu một tiêu chí hoàn thành không đạt, báo thẳng, đừng che.
- Chỉ làm đúng phạm vi giai đoạn. Ý tưởng mới ghi vào BACKLOG.md.
- Commit nhỏ, thông điệp rõ. Có file .env.example liệt kê mọi biến môi trường; không commit khóa thật.

# GIAI ĐOẠN 0: Kiểm tra kỹ thuật (tuần 1), quan trọng nhất
Làm trang /gps-test (chưa cần đẹp):
- Ô chọn nhiều ảnh (input file, ảnh, multiple).
- Với mỗi ảnh hiện: tên, loại, kích thước, ngày chụp, vĩ độ và kinh độ hoặc 'không có GPS', và việc đọc có thành công không (nhất là HEIC).
- Tổng kết 'X/Y ảnh có GPS' và nút sao chép kết quả dạng bảng văn bản để tôi gửi lại.
- Hướng dẫn ngắn trên trang: thử chọn ảnh từ Thư viện ảnh và từ mục Tệp, trên Safari iPhone và Chrome Android.
Hoàn thành khi: tôi biết chắc cách chọn ảnh nào giữ được GPS trên mỗi hệ.
Sau đó DỪNG. Nếu iPhone mất GPS dù đã thử các cách, đề xuất phương án (hướng dẫn chọn qua mục Tệp, hoặc bọc bằng Capacitor để đọc thư viện ảnh trực tiếp) kèm ưu nhược điểm để tôi quyết.

# GIAI ĐOẠN 1: Bản dùng được đầu tiên (tuần 2-3)
- Nhập nhiều ảnh: đọc EXIF, tạo ảnh thu nhỏ trong Web Worker theo đợt, lưu IndexedDB. Hiện '120/200 ảnh có vị trí' ngay sau khi nhập. Dùng Skeleton Loader và Toast.
- Ảnh thiếu GPS: màn hình gắn vị trí, tìm theo tên (Searchable Dropdown, dùng dịch vụ tìm địa điểm theo tên mà tôi cung cấp khóa) hoặc bấm lên bản đồ. Sau khi gắn một ảnh, gợi ý áp dụng cho các ảnh cùng ngày bằng một chạm.
- Bản đồ MapLibre: điểm ảnh, đường nối theo thời gian, thanh trượt dòng thời gian, lọc theo khoảng ngày (Date Range Picker).
- Luồng tạo hành trình dạng Form Wizard: chọn ảnh, kiểm tra vị trí, đặt tên, xem.
- Nút sao lưu ra file và khôi phục từ file (vì trình duyệt có thể xóa dữ liệu). Nhắc người dùng thêm app ra màn hình chính trên iPhone.
- Không tài khoản, không máy chủ.
Hoàn thành khi: 5 người quen, dùng ảnh của họ, tạo hành trình trong dưới 2 phút.

# GIAI ĐOẠN 2: Tự động hóa (tuần 4-5)
- Đoán nhà: nơi có nhiều ảnh nhất (gom theo ô lưới); người dùng xác nhận hoặc sửa; lưu trong máy.
- Tự chia chuyến đi: các đợt ảnh ở xa nhà (mặc định hơn 30 km) và cách nhau hơn 36 giờ thì tách chuyến; các tham số là hằng số dễ chỉnh. Tên gợi ý dạng 'Đà Lạt, 3 ngày, tháng 4/2024'.
- Loại ảnh gần trùng (chụp cách nhau tối đa 60 giây và băm hình ảnh gần giống, ví dụ dHash) và ảnh mờ (phương sai Laplacian trên ảnh thu nhỏ). Mỗi điểm giữ 1-3 ảnh đại diện; người dùng đổi lại được.
- Tên tỉnh: tra cục bộ từ file ranh giới, hiện tên mới và tên cũ. Nếu tôi chưa cung cấp dữ liệu hợp lệ, DỪNG và hỏi, không tự tạo bảng.
- Tên địa điểm chi tiết (quán, phường) bằng tra ngược tọa độ: chỉ làm khi tôi đồng ý, có nút bật rõ ràng, và không dùng cho điểm trong bán kính nhà.
- Viết test cho đoán nhà, chia chuyến, nhận ảnh trùng.
Hoàn thành khi: với 300 ảnh, người dùng chỉnh tay dưới 10 chỗ.

# GIAI ĐOẠN 3: Kể chuyện (tuần 6-7)
- Chế độ Play: bản đồ bay (flyTo) qua từng điểm, hiện ảnh và một dòng chú thích (tùy chọn) ở mỗi điểm.
- Gom thành chương, đặt ảnh bìa và tiêu đề; trình bày các chương bằng Stacking Cards khi cuộn (chỉ CSS).
- Nhạc nền chọn từ các file nhạc tôi bỏ vào thư mục nhạc; không tự tải nhạc.
- Tôn trọng chế độ giảm chuyển động của hệ thống.
Hoàn thành khi: một chuyến đi xem từ đầu đến cuối mượt trên điện thoại tầm trung.

# GIAI ĐOẠN 4: Chia sẻ (tuần 8-10)
- Xuất video dọc 9:16, 720x1280, dài 30-60 giây; kiểm tra codec; báo rõ nếu thiết bị không hỗ trợ và đưa phương án dự phòng.
- Link chia sẻ: chỉ yêu cầu đăng nhập (Supabase Auth) khi người dùng bấm tạo link. Chỉ tải lên ảnh được chọn, cạnh dài tối đa 1600px, JPEG, tối đa khoảng 1-2 MB mỗi ảnh, đã xóa toàn bộ EXIF. Mặc định làm mờ vị trí: ẩn hoặc gộp mọi điểm trong bán kính 1 km quanh nhà, không lộ tọa độ chính xác. Có màn hình xem trước đúng như người nhận sẽ thấy (Modal & Dialog) và nút xóa link. Trang xem link render sẵn ảnh xem trước (Open Graph) cho Zalo và Facebook.
- Row Level Security: chỉ chủ link mới sửa và xóa được.
- Ảnh tổng kết 'Năm 2026 của tôi' bằng Bento Grid: số tỉnh, số km, số địa điểm, xuất ra ảnh để đăng.
- Landing page giới thiệu dựa trên mẫu Mobile App.
Hoàn thành khi: thử với 20 người; 12/20 muốn gửi kết quả cho người khác.

# CHƯA LÀM (để sau giai đoạn 4)
Bản đồ tô màu các tỉnh đã đi; nhắc 'Ngày này năm xưa'; album chung cho cặp đôi và gia đình; bọc Capacitor hoặc Tauri.

# BẮT ĐẦU
Khởi tạo dự án, tạo AGENTS.md, rồi làm giai đoạn 0 và dừng lại chờ tôi.
```

## Câu lệnh tiếp tục

Sau mỗi giai đoạn, AI sẽ dừng; dùng các câu dưới đây để đi tiếp, đổi số giai đoạn cho đúng.

**Sang giai đoạn kế tiếp**

```markdown
Tiếp tục: làm giai đoạn 1. Trước khi viết code, đề xuất 2 hướng thiết kế để tôi chọn, rồi tạo DESIGN.md. Nhắc lại tiêu chí hoàn thành của giai đoạn này và chỉ làm đúng phạm vi.
```

**Báo kết quả thử trên điện thoại (sau giai đoạn 0)**

```markdown
Kết quả thử: [dán bảng kết quả từ trang /gps-test, ghi rõ loại máy và cách chọn ảnh]. Dựa trên kết quả này, nói thẳng cách chọn ảnh nào giữ được GPS, rồi đề xuất cách vào giai đoạn 1. Chưa viết code.
```

**Khi iPhone mất GPS**

```markdown
Trên iPhone, ảnh chọn qua trình duyệt mất GPS. Hãy so sánh ba hướng: (1) hướng dẫn người dùng chọn ảnh qua mục Tệp, (2) bọc code hiện có bằng Capacitor để đọc thư viện ảnh trực tiếp, (3) chỉ hỗ trợ Android ở bản đầu. Với mỗi hướng nêu công sức, chi phí, rủi ro, và phần code nào giữ lại được. Chưa viết code, chờ tôi chọn.
```

**Khi tiêu chí hoàn thành không đạt**

```markdown
Tiêu chí [ghi tiêu chí] chưa đạt: [mô tả điều quan sát được]. Tìm nguyên nhân gốc, đề xuất cách sửa nhỏ nhất, và đừng mở rộng phạm vi. Viết test tái hiện lỗi trước khi sửa nếu là logic thuần.
```

**Khi dán prompt mẫu từ design.dev**

```markdown
Dưới đây là prompt mẫu cho [tên template]. Làm theo nó nhưng điều chỉnh cho dự án này: Tailwind, TypeScript, ưu tiên điện thoại, theo DESIGN.md, nhẹ cho Android tầm trung, và không thêm thư viện nặng nếu CSS làm được.

[dán prompt mẫu]
```
