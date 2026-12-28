# J2ME H5 Web Loader

Ứng dụng web H5 giao diện dọc mô phỏng **J2ME Loader** (chạy JVM thật MIDP 2.0 / CLDC 1.1 / 3D M3G / MIDI / RMS):
- Nạp & đọc tệp `.JAR` / `.JAD` cục bộ hoặc dán **link `.jar` online** để chơi ngay / tải lưu vào IndexedDB.
- Đa tab gọn bên trái với nút `＋`, mỗi tab một dữ liệu riêng biệt (`asyncStorage__p_*`, cài đặt & IMEI riêng).
- Bàn phím ảo T9 & D-Pad 5 chiều kiểu điện thoại thật, hỗ trợ phím cứng máy tính, màn hình pixel sắc nét & FPS cao (VSync / 60 FPS).

## Bật kết nối mạng cho game `.JAR` online (TCP / HTTP / SSL)

Trình duyệt không thể tự mở raw TCP socket (`socket://host:port`), và **GitHub Pages chỉ phục vụ web tĩnh** nên không có sẵn máy chủ proxy.

Thư mục [`proxy/`](./proxy) chứa sẵn máy chủ **WebSocket → TCP/TLS proxy** tương thích với `bld/net.js`:

1. **Chạy thử cục bộ:**
   ```bash
   cd proxy
   npm install
   ALLOW_PRIVATE=1 npm start
   ```
   Sau đó nhập `ws://localhost:8080/__proxy` vào mục **Proxy WebSocket (game TCP online)** trong **Cài đặt** (hoặc trong nút ⚙ khi đang chơi).

2. **Deploy miễn phí lên Render / Railway / Fly.io / Docker:**
   - Có sẵn [`proxy/render.yaml`](./proxy/render.yaml) và [`proxy/Dockerfile`](./proxy/Dockerfile).
   - Sau khi deploy, lấy URL `https://<ten-app>.onrender.com` rồi điền vào **Cài đặt** dưới dạng:
     ```
     wss://<ten-app>.onrender.com/__proxy
     ```
   - Có thể truyền trực tiếp qua URL: `main.html?jar=<url_jar>&proxy=wss://<ten-app>.onrender.com/__proxy`.
