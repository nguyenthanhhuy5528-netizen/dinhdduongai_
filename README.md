# Website dinh dưỡng

## Cấu trúc và phương án triển khai

Giao diện là HTML/CSS/JavaScript tĩnh; `server.js` là backend Node.js nhỏ, phục vụ các trang và proxy yêu cầu AI tới Gemini. Trình duyệt chỉ gọi `/api/chat` cùng domain; `GEMINI_API_KEY` chỉ tồn tại ở backend. Không thể dùng static hosting thuần túy để bật AI an toàn.

Render Web Service là lựa chọn đơn giản cho cấu trúc hiện tại: một dịch vụ chạy cả website lẫn backend, nhận `PORT` do nền tảng cấp và không phụ thuộc máy cá nhân hay cửa sổ PowerShell. Render Free ngủ sau 15 phút không có truy cập và lần mở lại thường mất khoảng một phút. Gemini API có free tier nhưng quota giới hạn và phụ thuộc model/tài khoản; Google cho biết dữ liệu free tier có thể được dùng để cải thiện sản phẩm. Dự án cũng có thể chạy trên VPS với PM2 hoặc systemd. Netlify cần chuyển backend sang Netlify Functions trước khi dùng; hướng dẫn bên dưới ưu tiên Render.

Trang sức khỏe và danh sách mua sắm hiện lưu bằng `localStorage` của trình duyệt, vì vậy dữ liệu không đồng bộ giữa thiết bị. Các thư viện giao diện hiện tải từ CDN nên cần kết nối Internet.

## Chạy thử trên máy

Cần Node.js 20.12 trở lên. Trong thư mục này:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
npm start
```

Thêm `GEMINI_API_KEY` từ Google AI Studio vào `.env`, giữ `GEMINI_MODEL=gemini-3.5-flash-lite`, rồi mở `http://localhost:3000`. Không ghi đè `.env` đang có và không đưa tệp này lên GitHub. Trên PowerShell, có thể dừng server bằng `Ctrl+C`; trên môi trường deploy, nền tảng quản lý tiến trình thay bạn.

## Đưa dự án lên GitHub và Render

1. Tạo một repository GitHub **private**. Chỉ đưa nội dung thư mục `nhapmonai` vào repo; không đưa các tài liệu/bảng tính nằm ở thư mục cha.
2. Từ PowerShell tại `nhapmonai`, khởi tạo và đẩy mã nguồn (thay URL bằng repository của bạn):

   ```powershell
   git init
   git add .
   git status
   git commit -m "Prepare nutrition website for deployment"
   git branch -M main
   git remote add origin https://github.com/USERNAME/REPOSITORY.git
   git push -u origin main
   ```

   Trước khi commit, kiểm tra `git status` không liệt kê `.env`. `.gitignore` đã loại `.env`, `node_modules` và cache Netlify.
3. Tạo Gemini API key tại [Google AI Studio](https://aistudio.google.com/apikey). Kiểm tra model và free quota có sẵn cho tài khoản. Không dán key vào HTML, JavaScript, GitHub, hoặc chat; chỉ nhập ở cài đặt môi trường của Render.
4. Trên Render, chọn **New → Blueprint**, kết nối repository và xác nhận `render.yaml`. Nếu tạo Web Service thủ công, đặt Root Directory là thư mục chứa `package.json`, Build Command là `npm install`, Start Command là `npm start`.
5. Trong Environment của dịch vụ, đặt `GEMINI_API_KEY` bằng key vừa tạo và `GEMINI_MODEL` là `gemini-3.5-flash-lite`. Xóa biến `OPENAI_API_KEY` cũ nếu đã thêm. Lưu thay đổi và deploy. Chờ trạng thái **Live**.
6. Mở URL `https://<service>.onrender.com/`; kiểm tra `/healthz` trả `{"status":"ok"}`. Gửi thử câu hỏi ở widget chat và tạo gợi ý bữa ăn. Mở URL trên điện thoại dùng mạng di động hoặc nhờ người khác mở để xác nhận truy cập công khai, không chỉ trong mạng nhà.

Chat và gợi ý thực đơn gửi nội dung tới Google Gemini. Theo điều khoản Gemini API Free Tier, nội dung có thể được dùng để cải thiện sản phẩm; chỉ dùng dữ liệu giả khi demo, không nhập hồ sơ sức khỏe thật. Free quota có giới hạn tốc độ/ngày và có thể thay đổi; khi hết quota, chờ quota hồi phục hoặc kiểm tra Google AI Studio. Backend giới hạn tối đa 20 yêu cầu/phút cho mỗi địa chỉ client theo header của proxy, ngoài giới hạn kích thước và timeout; bộ đếm trong RAM sẽ được đặt lại khi dịch vụ khởi động lại và không thay thế hệ thống chống lạm dụng cho quy mô lớn. Giữ repository private và không gửi `.env`.

Render Free ngủ sau 15 phút không có truy cập; yêu cầu tiếp theo có thể mất khoảng một phút để khởi động. Dịch vụ AI còn phụ thuộc vào việc Google AI Studio cấp quota miễn phí cho tài khoản và model đã chọn.

## Domain và HTTPS

Sau khi dịch vụ Render hoạt động:

1. Mở dịch vụ trong Render, chọn **Settings → Custom Domains**, rồi thêm domain (ví dụ `www.example.com`).
2. Tại nhà cung cấp DNS, tạo đúng record Render hiển thị. Thông thường `www` dùng CNAME tới hostname Render; domain gốc dùng loại ALIAS/ANAME hoặc A record theo hướng dẫn cụ thể trong Render. Không tự đoán địa chỉ IP.
3. Nếu muốn dùng cả domain gốc và `www`, thêm cả hai domain trong Render và cấu hình chuyển hướng domain chính tại đó hoặc DNS provider.
4. Chờ DNS cập nhật, xác minh domain trong Render và đợi chứng chỉ TLS được cấp. Chỉ chuyển link chia sẻ sang `https://` sau khi trang mở được với HTTPS hợp lệ.

## Chạy nền trên VPS (thay thế Render)

Cài Node.js 20.12+, tải repository vào VPS, tạo tệp môi trường chỉ đọc được bởi tài khoản dịch vụ và chạy PM2:

```bash
cd /opt/nutrition-website
npm install
sudo install -m 600 /dev/null /etc/nutrition-website.env
sudo nano /etc/nutrition-website.env
```

Trong `/etc/nutrition-website.env`, đặt `GEMINI_API_KEY=...` và `GEMINI_MODEL=gemini-3.5-flash-lite`. Sau đó:

```bash
sudo npm install --global pm2
pm2 start npm --name nutrition-website -- start
pm2 save
pm2 startup
```

Chạy lệnh `sudo ...` mà PM2 in ra để bật khởi động cùng máy. Đặt Nginx trước ứng dụng để chuyển HTTPS về cổng Node, chỉ mở cổng 80/443 trên firewall, rồi dùng Certbot để cấp/gia hạn SSL. Không mở trực tiếp cổng ứng dụng ra Internet.

## Bảo mật và dữ liệu

- Backend giới hạn kích thước yêu cầu, thời gian chờ Gemini, tốc độ yêu cầu và số tin nhắn lịch sử; không trả API key về trình duyệt.
- Không commit `.env`; nếu key từng bị chia sẻ, thu hồi key đó và tạo key mới.
- Hồ sơ sức khỏe/danh sách mua sắm nằm trong trình duyệt người dùng, không được backup hay đồng bộ bởi dịch vụ.
- BMI chỉ mang tính tham khảo; nội dung dinh dưỡng do AI tạo có thể sai và không thay thế tư vấn y tế.
