# Remotee — Remote IT Jobs

## Chạy dự án

Ứng dụng dùng HTML/CSS/JavaScript, ES modules, Web Crypto và một máy chủ Node.js cục bộ để ghi hồ sơ ứng tuyển. Không mở trực tiếp bằng `file://` hoặc máy chủ tĩnh vì chúng không thể ghi dữ liệu vào JSON.

Chạy lệnh sau tại thư mục dự án:

```powershell
node server.js
```

Sau đó mở `http://127.0.0.1:8000`.

## Dữ liệu và giới hạn bản mẫu

- Việc làm lấy từ [Jobicy Jobs API](https://jobicy.com/jobs-rss-feed), được cache trong trình duyệt tối đa 6 giờ; mỗi tin có liên kết nguồn và nút ứng tuyển chuyển đến Jobicy.
- `data/users.json` là dữ liệu khởi tạo dạng mảng JSON. Trình duyệt không thể ghi ngược vào tệp này; tài khoản đăng ký và phiên đăng nhập được lưu riêng trong `localStorage` của thiết bị.
- Khi người dùng xác nhận đã ứng tuyển trên Jobicy, máy chủ ghi hồ sơ gồm thông tin tài khoản, việc làm, thời gian gửi và trạng thái `pending` vào `data/applications.json`. Trang hồ sơ hiển thị trạng thái “Chờ duyệt”; quản lý có thể đổi `status` thành `approved` hoặc `rejected` trong tệp JSON. Tệp ứng tuyển không được phục vụ trực tiếp qua HTTP.
- Mật khẩu bản mẫu được băm PBKDF2 trước khi lưu cục bộ, nhưng đây không thay thế backend xác thực. Không dùng thông tin đăng nhập thật. Để triển khai công khai cần máy chủ, cơ sở dữ liệu và xác thực phía server.
- Máy chủ này chỉ bind vào `127.0.0.1` cho mục đích phát triển cục bộ; không triển khai công khai vì đăng nhập và phiên người dùng hiện vẫn nằm phía trình duyệt.
- Phân trang việc làm hiện chạy trên tối đa 100 kết quả mỗi truy vấn từ API.