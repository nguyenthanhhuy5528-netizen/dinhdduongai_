# Website dinh dưỡng

Ứng dụng gồm các trang HTML/CSS/JavaScript và một HTTP server Node.js nhỏ. Trang chủ ở `index.html`; các trang theo dõi sức khỏe, gợi ý món ăn và danh sách đi chợ cùng chạy trên một dịch vụ.

## Chạy local

Cần Node.js 20.12 trở lên. Trong thư mục dự án:

```powershell
npm start
```

Mở `http://localhost:3000`. Chạy kiểm thử bằng:

```powershell
npm test
```

Port lấy từ `PORT` do môi trường cấp, mặc định `3000`; host mặc định `0.0.0.0`. Chat cần `OPENROUTER_API_KEY` để gọi OpenRouter. Server tự nạp `.env` ở thư mục dự án nếu có; file này là tùy chọn, được gitignore, và các biến đã có trong môi trường chạy sẽ được ưu tiên.

## Deploy Render

Repository đã có `render.yaml` cho Render Blueprint:

1. Đẩy các thay đổi lên GitHub.
2. Trong Render, chọn **New → Blueprint**, kết nối repository và xác nhận cấu hình.
3. Chờ trạng thái **Live**, mở `https://<service>.onrender.com/` và kiểm tra `/healthz` trả `{"status":"ok"}`.
4. Thử các trang trên một điện thoại hoặc mạng khác để xác nhận truy cập công khai.

Render Free có thể đưa dịch vụ vào trạng thái ngủ khi không được dùng; lần mở lại có thể chậm. Trong Render, thêm `OPENROUTER_API_KEY` vào Environment của dịch vụ. Không dùng `GEMINI_API_KEY`, `GEMINI_MODEL` hay OpenAI key.

URL cũ `/diet-planner%20(2).html` được server chuyển hướng 301 về `/`. Các liên kết nội bộ dùng URL mới.

## AI, an toàn và dữ liệu

Chat gọi OpenRouter Chat Completions bằng `OPENROUTER_API_KEY` phía server và dùng model router miễn phí `openrouter/free`. Gợi ý bữa ăn lấy từ danh sách dựng sẵn. Câu trả lời chỉ là thông tin phổ thông, không phải tư vấn y tế.

- Hồ sơ dùng chung (`nutrition_profile_v1`), lịch sử sức khỏe và danh sách đi chợ được lưu trong `localStorage` của trình duyệt; dữ liệu không đồng bộ giữa thiết bị. Hồ sơ còn đến khi người dùng xóa.
- Route trợ lý chỉ chấp nhận tuổi hồ sơ 18–80; tuổi được kiểm tra ở backend. Đây là kiểm tra dữ liệu tự khai trong hồ sơ cục bộ, không phải xác minh danh tính/tuổi. Các trang theo dõi và lập thực đơn vẫn giữ phạm vi tuổi hiện có.
- Câu hỏi và tuổi tự khai được gửi tới máy chủ website để áp dụng giới hạn 18+; đây không phải xác minh danh tính/tuổi. Tuổi chỉ dùng ở route để kiểm tra và không được gửi tới OpenRouter.
- Máy chủ chỉ gửi prompt hệ thống cố định và câu hỏi hiện tại tới OpenRouter; không gửi tuổi, hồ sơ hay lịch sử hội thoại. Các câu hỏi có chi tiết sức khỏe cá nhân rõ ràng bị chặn trước khi gọi provider. Lịch sử chat chỉ lưu trong `sessionStorage` của tab này.
- Nội dung người dùng tự nhập trong câu hỏi vẫn được gửi tới máy chủ website; tránh nhập thông tin cá nhân không cần thiết. Render có thể lưu metadata vận hành theo chính sách nền tảng.
- Các thư viện giao diện và phông chữ tải từ CDN cần kết nối Internet.

## Domain và HTTPS

Trong Render, mở dịch vụ → **Settings → Custom Domains** và thêm tên miền. Tạo DNS record đúng như Render hướng dẫn (thường `www` dùng CNAME); không tự đoán địa chỉ IP cho domain gốc. Chờ DNS cập nhật và chứng chỉ TLS được cấp trước khi chia sẻ URL HTTPS.

## Chạy nền trên VPS (tùy chọn)

Cài Node.js 20.12+, tải repository và cài PM2:

```bash
cd /opt/nutrition-website
npm install
sudo npm install --global pm2
pm2 start npm --name nutrition-website -- start
pm2 save
pm2 startup
```

Đặt Nginx trước ứng dụng để chuyển HTTPS về cổng Node; chỉ mở cổng 80/443 trên firewall. Cấp `OPENROUTER_API_KEY` cho tiến trình Node qua biến môi trường, không đưa khóa vào mã nguồn.
