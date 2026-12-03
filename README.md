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

Port lấy từ `PORT` do môi trường cấp, mặc định `3000`; host mặc định `0.0.0.0`. Ứng dụng không cần `.env`, API key hay cài thư viện bên thứ ba phía server.

## Deploy Render

Repository đã có `render.yaml` cho Render Blueprint:

1. Đẩy các thay đổi lên GitHub.
2. Trong Render, chọn **New → Blueprint**, kết nối repository và xác nhận cấu hình.
3. Chờ trạng thái **Live**, mở `https://<service>.onrender.com/` và kiểm tra `/healthz` trả `{"status":"ok"}`.
4. Thử các trang trên một điện thoại hoặc mạng khác để xác nhận truy cập công khai.

Render Free có thể đưa dịch vụ vào trạng thái ngủ khi không được dùng; lần mở lại có thể chậm. `render.yaml` không yêu cầu biến bí mật. Xóa `GEMINI_API_KEY`/`GEMINI_MODEL` cũ khỏi Environment của dịch vụ nếu đã từng thêm; server hiện tại không dùng chúng.

URL cũ `/diet-planner%20(2).html` được server chuyển hướng 301 về `/`. Các liên kết nội bộ dùng URL mới.

## AI, an toàn và dữ liệu

Để giữ website phù hợp với luồng tuổi 6–17 và không gửi dữ liệu sức khỏe lên Gemini Free Tier, chat hiện dùng câu trả lời quy tắc cục bộ trên server và gợi ý bữa ăn từ danh sách dựng sẵn. Đây không phải mô hình AI tạo sinh; phản hồi chỉ là thông tin phổ thông, không phải tư vấn y tế. Không có API key trong frontend hoặc backend.

Điều khoản Gemini API hiện cấm dùng API trong ứng dụng hướng tới hoặc có khả năng được người dưới 18 tuổi sử dụng; Free Tier cũng cảnh báo không gửi dữ liệu cá nhân/nhạy cảm. Nếu sau này thay nhà cung cấp, cần đánh giá điều khoản, đối tượng người dùng và quy định dữ liệu trước khi triển khai.

- Hồ sơ dùng chung (`nutrition_profile_v1`), lịch sử sức khỏe và danh sách đi chợ được lưu trong `localStorage` của trình duyệt; dữ liệu không đồng bộ giữa thiết bị. Hồ sơ còn đến khi người dùng xóa.
- Câu hỏi chat được gửi tới máy chủ của chính website trên Render. Hồ sơ chỉ được gửi khi người dùng chọn checkbox đồng ý (mặc định tắt). Server xử lý trong bộ nhớ của request, không ghi nội dung chat/hồ sơ ra log và không lưu hội thoại. Render vẫn có thể lưu metadata vận hành theo chính sách nền tảng.
- Dữ liệu nhập tự do trong câu hỏi vẫn được gửi tới máy chủ website; không nhập thông tin không cần thiết.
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

Đặt Nginx trước ứng dụng để chuyển HTTPS về cổng Node; chỉ mở cổng 80/443 trên firewall. Không cần thêm API key.
