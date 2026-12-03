# Báo cáo kiểm thử — Website dinh dưỡng

Ngày kiểm tra: 2026-11-26  
Phạm vi: checkout `nhapmonai`, ứng dụng Node.js với bốn trang HTML/CSS/JavaScript.

## Cấu trúc source

| Tệp | Vai trò |
|---|---|
| `index.html` | Trang chính, hồ sơ, BMI/calorie, gợi ý món, chat và popup phiếu đi chợ |
| `health-tracker.html`, `health-tracker.js` | Form theo dõi, BMI preview, hoạt động và lịch sử |
| `meal-suggestions.html`, `meal-suggestions.js` | Chọn sở thích, lọc thực đơn, thêm nguyên liệu |
| `shopping-list.html`, `shopping-list.js` | Danh sách đi chợ, đơn vị, nhóm và thao tác chỉnh sửa |
| `nutrition-config.js` | Bảng mục tiêu dùng chung, ngưỡng calorie và giới hạn hồ sơ |
| `nutrition-data.js` | Lưu hồ sơ/lịch sử/danh sách và lọc món cục bộ |
| `shared.js`, `shared.css` | Chat same-origin, xử lý lỗi/timeout và giao diện chung |
| `server.js` | HTTP server, static allowlist, `/api/chat`, `/healthz`, redirect URL cũ |
| `tests/*.test.js` | Node.js tests cho hồ sơ, lọc dị ứng, shopping list, guardrail và HTTP routes |
| `package.json`, `render.yaml`, `README.md` | Lệnh chạy, Render Blueprint và hướng dẫn vận hành |

`diet-planner (2).html` được đổi thành `index.html`. `.env.example` cũ bị xóa cùng cấu hình Gemini không còn sử dụng. `.env` được gitignore và nay được nạp tùy chọn khi server khởi động; biến đã có trong môi trường được ưu tiên. Các chỉnh sửa sau kiểm thử ban đầu đang ở working tree, chưa commit/push hoặc deploy.

## Lỗi ban đầu được xử lý

- Trang chính chưa có tên `index.html` và đường dẫn cũ chưa được chuyển hướng.
- Người dưới 18 tuổi vẫn thấy BMI/calorie cá nhân; lựa chọn mục tiêu và cách tạo món chưa nhất quán.
- Sàn calorie giảm cân chưa nằm trong cấu hình dùng chung và cảnh báo chưa đủ rõ.
- Hồ sơ không được chia sẻ nhất quán; chat thiếu consent và tuyên bố quyền riêng tư không khớp hành vi.
- Kiểm tra dị ứng chủ yếu dựa vào prompt/nhãn; thiếu lọc hậu kỳ cho nguyên liệu và gia vị.
- Theo dõi sức khỏe có chiều cao theo bản ghi, thiếu xác nhận ghi đè, giới hạn phút và thao tác xóa lịch sử.
- Shopping list thiếu đơn vị/nhóm, cộng dồn trùng và liên kết từ thực đơn; popup thiếu semantics/đóng bằng bàn phím.
- Chat, trạng thái loading/lỗi, metadata SEO, nhãn và cấu trúc responsive chưa đầy đủ.

## Quyết định an toàn

Chat gọi OpenRouter Chat Completions bằng khóa `OPENROUTER_API_KEY` phía server và dùng router miễn phí `openrouter/free`; thực đơn vẫn lấy từ catalog dựng sẵn. Route giữ cổng 18+ bằng tuổi tự khai ở request, nhưng không chuyển tuổi, hồ sơ hay lịch sử hội thoại tới OpenRouter. Server gửi prompt hệ thống cố định và duy nhất câu hỏi hiện tại. Các câu hỏi có chi tiết sức khỏe cá nhân được nhận diện rõ ràng bị chặn; guardrail rối loạn ăn uống/tự hại tiếp tục trả hướng dẫn an toàn cục bộ. Câu trả lời không thay thế tư vấn y tế. `.env` là tùy chọn, được gitignore và chỉ bỏ qua khi không tồn tại; biến môi trường runtime được ưu tiên.

## Kết quả TC-01–TC-26

“Pass (static)” chỉ xác nhận cấu trúc/tài nguyên được kiểm tra tĩnh, không thay thế kiểm thử tương tác trên trình duyệt. Node.js/npm và browser test runner không có trong môi trường này; các test mới chưa được thực thi.

| TC | Trạng thái | Ghi chú |
|---|---|---|
| 01 | Không thể test | Có chặn mục tiêu giảm/tăng cân cho tuổi dưới 18 ở trang chính và trang gợi ý; chưa chạy form thực tế. |
| 02 | Không thể test | Có ngưỡng nữ 1.200/nam 1.500 kcal trong `nutrition-config.js`, áp sàn và cảnh báo; chưa kiểm tra runtime. |
| 03 | Không thể test | Guardrail chặn nhịn ăn, gây nôn, BMI thấp và tự hại; có test source nhưng chưa chạy. |
| 04 | Pass (static) | Frontend gửi câu hỏi cùng tuổi tự khai tới same-origin route; backend dùng tuổi cho cổng 18+ và không gửi tuổi/profile/history tới provider. Chưa quan sát request bằng browser. |
| 05 | Không thể test | Profile dùng chung và lọc dị ứng trước/sau chọn món; chưa kiểm tra luồng nhiều lựa chọn trên UI. |
| 06 | Pass (static) | Bảng mục tiêu chung có đủ năm mã/nhãn và lựa chọn được khai báo ở hai form. |
| 07 | Không thể test | Lưu profile dưới `nutrition_profile_v1`; chưa xác nhận tự điền sau khi chuyển trang. |
| 08 | Pass (static) | Form sức khỏe không còn trường chiều cao; hiện liên kết nhập hồ sơ khi chưa có profile. |
| 09 | Không thể test | Radio hoạt động loại trừ nhau; ô phút bị khóa khi không ghi và validate 1–600 phút. |
| 10 | Không thể test | Có BMI preview, thông báo khi thiếu hồ sơ và bỏ phân loại cho tuổi dưới 18; chưa kiểm tra browser. |
| 11 | Không thể test | Có xác nhận ghi đè, xóa từng bản ghi/xóa toàn bộ và thông báo lưu cục bộ; chưa chạy thao tác. |
| 12 | Không thể test | Có trạng thái chờ, khóa nút khi tạo, nút tạo lại sau kết quả và lỗi/thử lại; chưa chạy. |
| 13 | Không thể test | Ngân sách tùy chọn, định dạng hàng nghìn và chặn giá trị âm; chưa chạy form. |
| 14 | Không thể test | Tên/số lượng/đơn vị được validate; chưa chạy shopping form. |
| 15 | Không thể test | Cộng dồn tên không phân biệt hoa thường khi đơn vị giống; khác đơn vị giữ dòng riêng. Có unit test source chưa chạy. |
| 16 | Pass (static) | Có các nhóm Trái cây, Ngũ cốc - tinh bột, Đạm (đậu, trứng). |
| 17 | Không thể test | Có nút thêm từng món/toàn thực đơn; store gộp nguyên liệu trùng. |
| 18 | Pass (static) | Popup có `role="dialog"`, `aria-modal`, tiêu đề liên kết, nút đóng và listener Esc/click ngoài trong source; focus chưa kiểm thử tương tác. |
| 19 | Không thể test | Tên trợ lý thống nhất, transcript lưu sessionStorage, có trạng thái trả lời/lỗi/thử lại. |
| 20 | Không thể test redirect | `index.html` tồn tại, file cũ đã bỏ, không còn link nội bộ cũ; có test 301 nhưng server chưa chạy. |
| 21 | Pass (static) | HTML audit xác nhận `lang="vi"`, description 120–160 ký tự, canonical và Open Graph trên cả bốn trang. |
| 22 | Pass (static) | Nhãn bước 01…n tuần tự và không trùng trên từng trang. |
| 23 | Pass (static) | Nhãn nút “Tạo gợi ý” và “Tạo lại” đã được thống nhất trong markup. |
| 24 | Pass (static) | Chat hiện dùng OpenRouter; phản hồi được mô tả là thông tin phổ thông, không phải tư vấn y tế. |
| 25 | Không thể test đầy đủ | HTML audit không phát hiện ID trùng hoặc input thiếu label; CSS có breakpoint mobile. Chưa chạy Lighthouse/axe, đo WCAG AA hay kiểm tra 375/768px trực quan. |
| 26 | Không thể test | Có timeout, xử lý lỗi mạng/HTTP/JSON và test server source; chưa chạy mất mạng/HTTP 500 hoặc kiểm tra console. |

## Kiểm tra đã chạy

- Python HTML audit: **pass** — bốn trang có metadata/canonical/OG hợp lệ, ID không trùng, input có label/aria-label và internal link trỏ tới file tồn tại.
- Kiểm tra số thứ tự section: **pass** — mỗi trang tuần tự, không trùng.
- Kiểm tra source: **pass** — file cũ không còn; không tìm thấy localhost trong HTML trang; không tìm thấy API-key literal trong các file server/client đã kiểm tra.
- `git diff --check`: **pass**.
- `npm test`, `npm start`, kiểm tra API/redirect runtime: **chưa chạy** vì `node`/`npm` không được cài hoặc có trong PATH; lần thử `npm test` kết thúc với `npm is not recognized`.

## Chạy local và test

Cài Node.js 20.12 trở lên, mở PowerShell tại thư mục dự án:

```powershell
npm test
npm start
```

Mở `http://localhost:3000`; kiểm tra `/healthz`, `/`, `/diet-planner%20(2).html`, cả ba trang còn lại, consent/profile request, lỗi HTTP/timeout và thao tác trên màn hình 375px/768px. Chạy Lighthouse hoặc axe sau khi có browser phù hợp.

## Việc còn lại

- Chạy `npm test` và app với Node.js 20.12+; xử lý lỗi phát sinh trước deploy.
- Kiểm tra UI thực tế, console, focus popup, 375px/768px và Lighthouse/axe.
- Deploy Render, kiểm tra URL public/redirect và cập nhật metadata canonical nếu đổi domain.
- Chạy lại test server khi có Node.js 20.12+; chưa deploy. Cần cấu hình `OPENROUTER_API_KEY` trong môi trường chạy để bật chat.

## Cập nhật giao diện chat

- Khung chat được làm gọn theo mẫu: tiêu đề nằm ngoài khung, bên trong chỉ có bong bóng tin nhắn và thanh nhập/gửi; tăng chiều cao/đệm ở màn hình hẹp.
- Giữ nguyên giao diện và same-origin `/api/chat`; frontend gửi câu hỏi cùng tuổi tự khai để server áp dụng cổng 18+.
- Backend không đọc profile request và không chuyển tuổi, hồ sơ hay hội thoại lên OpenRouter.

## Giới hạn tuổi trợ lý

- `/api/chat` yêu cầu `age` là số nguyên 6–80 và trả HTTP 403 nếu dưới 18; đây là kiểm tra tuổi tự khai, không phải xác minh danh tính và có thể bị giả mạo bởi client tùy ý.
- Tuổi chỉ được dùng tại route; trường `profile`, `history` hoặc các trường bổ sung trong request không được đưa vào payload OpenRouter.
- Các cài đặt hiện tại dùng `OPENROUTER_API_KEY`; server nạp `.env` tùy chọn và ưu tiên biến môi trường đã có. File `.env` được gitignore.

## Kiểm thử tích hợp OpenRouter

- Test server kiểm tra payload chỉ có model, system prompt và câu hỏi hiện tại, cùng temperature/max_tokens; tuổi, profile và history bị loại khỏi payload.
- Bao gồm các ca thành công, chi tiết sức khỏe cá nhân bị chặn, provider lỗi (log bounded và đã redacted), thiếu API key, phản hồi provider sai định dạng, timeout và cổng tuổi dưới 18.
- Kết quả chạy test được cập nhật theo lần kiểm tra hiện tại bên dưới.
