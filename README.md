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

Port lấy từ `PORT` do môi trường cấp, mặc định `3000`; host mặc định `0.0.0.0`. Trợ lý hiện trả lời cục bộ theo quy tắc, không cần `.env`, API key hay cài thư viện bên thứ ba phía server.

## Deploy Render

Repository đã có `render.yaml` cho Render Blueprint:

1. Đẩy các thay đổi lên GitHub.
2. Trong Render, chọn **New → Blueprint**, kết nối repository và xác nhận cấu hình.
3. Chờ trạng thái **Live**, mở `https://<service>.onrender.com/` và kiểm tra `/healthz` trả `{"status":"ok"}`.
4. Thử các trang trên một điện thoại hoặc mạng khác để xác nhận truy cập công khai.

Render Free có thể đưa dịch vụ vào trạng thái ngủ khi không được dùng; lần mở lại có thể chậm. `render.yaml` không yêu cầu biến bí mật. Server hiện tại không dùng `GEMINI_API_KEY`, `GEMINI_MODEL` hay OpenAI key.

URL cũ `/diet-planner%20(2).html` được server chuyển hướng 301 về `/`. Các liên kết nội bộ dùng URL mới.

## AI, an toàn và dữ liệu

Chat là giao diện trao đổi trên website, nhưng phần trả lời hiện dùng quy tắc cục bộ ở server, không gọi Gemini hay mô hình AI tạo sinh. Gợi ý bữa ăn lấy từ danh sách dựng sẵn. Phản hồi chỉ là thông tin phổ thông, không phải tư vấn y tế.

Điều khoản Gemini API hiện cấm dùng API trong ứng dụng hướng tới hoặc có khả năng được người dưới 18 tuổi sử dụng; Free Tier cũng cảnh báo không gửi dữ liệu cá nhân/nhạy cảm. Nếu sau này thay nhà cung cấp, cần đánh giá điều khoản, đối tượng người dùng và quy định dữ liệu trước khi triển khai.

- Hồ sơ dùng chung (`nutrition_profile_v1`), lịch sử sức khỏe và danh sách đi chợ được lưu trong `localStorage` của trình duyệt; dữ liệu không đồng bộ giữa thiết bị. Hồ sơ còn đến khi người dùng xóa.
- Route trợ lý chỉ chấp nhận tuổi hồ sơ 18–80; tuổi được kiểm tra ở backend. Đây là kiểm tra dữ liệu tự khai trong hồ sơ cục bộ, không phải xác minh danh tính/tuổi. Các trang theo dõi và lập thực đơn vẫn giữ phạm vi tuổi hiện có.
- Câu hỏi và tuổi được gửi tới máy chủ website trên Render để giới hạn truy cập trợ lý cục bộ. Frontend không gửi cân nặng, dị ứng hoặc thực đơn; server bỏ qua trường `profile` nếu client tự thêm vào request. Lịch sử hội thoại chỉ lưu trong `sessionStorage` của tab này.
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

Đặt Nginx trước ứng dụng để chuyển HTTPS về cổng Node; chỉ mở cổng 80/443 trên firewall. Trợ lý cục bộ không cần API key.
