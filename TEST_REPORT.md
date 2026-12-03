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

`diet-planner (2).html` được đổi thành `index.html`. `.env.example` cũ bị xóa cùng cấu hình Gemini không còn sử dụng. Không đọc hoặc sửa `.env`; `.gitignore` tiếp tục loại trừ file này. Các chỉnh sửa sau kiểm thử ban đầu đang ở working tree, chưa commit/push hoặc deploy.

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

Không gọi Gemini/OpenAI hay dịch vụ AI bên ngoài. Trang hỗ trợ nhóm tuổi 6–17; điều khoản Gemini API hạn chế dùng API trong ứng dụng hướng tới hoặc có khả năng được người dưới 18 tuổi sử dụng. Vì vậy chat hiện trả lời theo quy tắc cục bộ và thực đơn lấy từ catalog dựng sẵn; đây **không phải AI tạo sinh**. Không được thay nội dung thành “do AI tạo ra” nếu chưa đổi giải pháp và đánh giá lại điều khoản. API key không cần cho phiên bản này. Server chỉ xử lý câu hỏi và hồ sơ đồng ý gửi trong request, không ghi nội dung vào log hay lưu hội thoại.

## Kết quả TC-01–TC-26

“Pass (static)” chỉ xác nhận cấu trúc/tài nguyên được kiểm tra tĩnh, không thay thế kiểm thử tương tác trên trình duyệt. Node.js/npm và browser test runner không có trong môi trường này; các test mới chưa được thực thi.

| TC | Trạng thái | Ghi chú |
|---|---|---|
| 01 | Không thể test | Có chặn mục tiêu giảm/tăng cân cho tuổi dưới 18 ở trang chính và trang gợi ý; chưa chạy form thực tế. |
| 02 | Không thể test | Có ngưỡng nữ 1.200/nam 1.500 kcal trong `nutrition-config.js`, áp sàn và cảnh báo; chưa kiểm tra runtime. |
| 03 | Không thể test | Guardrail chặn nhịn ăn, gây nôn, BMI thấp và tự hại; có test source nhưng chưa chạy. |
| 04 | Pass (static) | Chat không tự động gửi hồ sơ; trang thông báo hỏi đáp phổ thông và frontend chỉ gửi nội dung câu hỏi. Chưa quan sát request bằng browser. |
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
| 24 | Fail có chủ đích | Không dùng câu “Thông tin dinh dưỡng là ước tính, do AI tạo ra” vì phiên bản hiện tại không gọi AI; nội dung thay thế mô tả đúng catalog dựng sẵn. |
| 25 | Không thể test đầy đủ | HTML audit không phát hiện ID trùng hoặc input thiếu label; CSS có breakpoint mobile. Chưa chạy Lighthouse/axe, đo WCAG AA hay kiểm tra 375/768px trực quan. |
| 26 | Không thể test | Có timeout, xử lý lỗi mạng/HTTP/JSON và test server source; chưa chạy mất mạng/HTTP 500 hoặc kiểm tra console. |

## Kiểm tra đã chạy

- Python HTML audit: **pass** — bốn trang có metadata/canonical/OG hợp lệ, ID không trùng, input có label/aria-label và internal link trỏ tới file tồn tại.
- Kiểm tra số thứ tự section: **pass** — mỗi trang tuần tự, không trùng.
- Kiểm tra source: **pass** — file cũ không còn; không tìm thấy localhost trong HTML trang; không tìm thấy API-key literal trong các file server/client đã kiểm tra.
- `git diff --check`: **pass**.
- `npm test`, `npm start`, kiểm tra API/redirect runtime: **chưa chạy** vì `node`/`npm` không được cài hoặc có trong PATH.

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
- Chỉ thêm lại AI tạo sinh sau khi đánh giá điều khoản dịch vụ và an toàn cho người dưới 18 tuổi; hiện không có AI key hoặc provider integration.

## Cập nhật giao diện chat

- Khung chat được làm gọn theo mẫu: tiêu đề nằm ngoài khung, bên trong chỉ có bong bóng tin nhắn và thanh nhập/gửi; tăng chiều cao/đệm ở màn hình hẹp.
- Đã gỡ checkbox đồng ý và khối hướng dẫn dài. Không bật Gemini; backend tiếp tục trả lời cục bộ.
- Frontend chỉ gửi câu hỏi; backend không còn xác thực/đọc profile trong `/api/chat`, kể cả khi client tự gửi trường `profile`.
- Tĩnh đã rà soát sau cập nhật; kiểm thử Node/browser vẫn chưa chạy do thiếu Node.js/npm trong môi trường này.

## Giới hạn tuổi trợ lý

- `/api/chat` hiện yêu cầu trường `age` là số nguyên 6–80 và trả HTTP 403 nếu dưới 18; frontend chỉ gửi tuổi từ hồ sơ cục bộ cùng câu hỏi.
- Backend không nhận/sử dụng hồ sơ cân nặng, dị ứng hoặc thực đơn. Đây là kiểm tra tuổi tự khai từ trình duyệt, không phải xác minh danh tính và có thể bị giả mạo bởi client tùy ý.
- Bài test server có trường hợp tuổi thiếu/không hợp lệ và tuổi 17; chưa chạy được do môi trường chưa có Node.js/npm. Gemini vẫn không được tích hợp.
