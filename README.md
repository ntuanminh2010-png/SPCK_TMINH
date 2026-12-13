# Remotee — Remote IT Jobs

## Chạy dự án

Ứng dụng thuần HTML/CSS/JavaScript, gọi Jobicy API để lấy việc làm và dùng `localStorage` cho dữ liệu tài khoản, phiên đăng nhập, cache và hồ sơ ứng tuyển. Không có backend riêng.

Mở bằng VS Code Live Server hoặc một dịch vụ host tĩnh. ES modules, `fetch` và Web Crypto cần HTTP/HTTPS; không mở trực tiếp bằng `file://`.

## Cấu trúc dự án

```text
index.html, jobs.html, job-detail.html, auth.html, profile.html
├── css/
│   ├── variables.css  # Design tokens
│   ├── base.css       # Reset, thành phần dùng chung
│   ├── layout.css     # Layout và giao diện các trang
│   └── style.css      # Giao diện trang chủ và kiểu tương thích
├── js/
│   ├── api.js         # Jobicy API, cache và lọc dữ liệu
│   ├── auth.js        # Điều phối đăng nhập và đăng ký
│   ├── storage.js     # Tài khoản, phiên và hồ sơ trong localStorage
│   ├── ui.js          # Render giao diện và thông báo
│   └── main.js        # Sự kiện và điều phối theo trang
├── data/
│   └── users.json     # Dữ liệu tài khoản khởi tạo
└── image/             # Tài nguyên hình ảnh
```

`login.html`, `register.html` và `trangchu.html` là các trang chuyển hướng tương thích với đường dẫn cũ.

## Dữ liệu và giới hạn bản mẫu

- Việc làm lấy từ [Jobicy Jobs API](https://jobicy.com/jobs-rss-feed) và được cache trong trình duyệt tối đa 6 giờ. Hồ sơ ứng tuyển chỉ được lưu trong `localStorage`; ứng dụng không chuyển người dùng sang Jobicy để ứng tuyển.
- `data/users.json` chỉ là dữ liệu khởi tạo; tài khoản đăng ký, phiên đăng nhập và hồ sơ ứng tuyển được lưu riêng trong `localStorage` của trình duyệt hiện tại. Trình duyệt không ghi ngược dữ liệu vào tệp JSON trong dự án.
- Hồ sơ ứng tuyển được lưu với trạng thái “Lưu cục bộ”; không được đồng bộ hoặc gửi tới người duyệt. Muốn có hàng đợi duyệt chung cần bổ sung backend sau khi được chấp thuận.
- Mật khẩu bản mẫu được băm PBKDF2 trước khi lưu cục bộ, nhưng đây không thay thế xác thực phía máy chủ. Không dùng thông tin đăng nhập thật.
- Phân trang việc làm hiện chạy trên tối đa 100 kết quả mỗi truy vấn từ API.