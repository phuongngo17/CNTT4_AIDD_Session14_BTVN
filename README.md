# Giặt Là Cô Ba — Ứng dụng Quản lý Tiệm Giặt

Ứng dụng web quản lý nhận phiếu giặt, tính tiền tự động, theo dõi trạng thái xử lý và báo cáo doanh thu trong ngày cho tiệm **Giặt Là Cô Ba**.

## Yêu cầu môi trường

- **Node.js >= 22.13.0** (sử dụng mô-đun `node:sqlite` tích hợp sẵn).

## Cách chạy

### Chạy bản production (khuyến nghị)

```bash
npm install
npm run build
npm start
```

Mở trình duyệt tại: `http://localhost:4310`

Biến môi trường hỗ trợ:
- `PORT`: cổng chạy HTTP server (mặc định `4310`).
- `DB_PATH`: đường dẫn tệp cơ sở dữ liệu SQLite (mặc định `shop.db` ở thư mục gốc).

Ví dụ chạy trên cổng và CSDL riêng:

```bash
PORT=4320 DB_PATH=./test-shop.db npm start
```

### Chạy chế độ phát triển (dev)

Chạy đồng thời backend và Vite dev server:

```bash
# Terminal 1: backend API (cổng 4310)
npm start

# Terminal 2: frontend dev server (cổng 4311, tự proxy /api sang http://localhost:4310)
npm run dev
```

Mở trình duyệt tại: `http://localhost:4311`

### Chạy kiểm thử tự động

```bash
node --test
```

## Bảng giá và quy tắc tính tiền

Công thức tính tiền dùng chung giữa frontend và backend tại `src/pricing.js`:

| Mã dịch vụ | Tên hiển thị | Đơn giá / kg |
|---|---|---|
| `wash` | Giặt | 15.000 đ |
| `wash_dry` | Giặt sấy | 20.000 đ |
| `wash_iron` | Giặt ủi | 30.000 đ |

Quy tắc tính tiền và ngày hẹn trả:
- **Giảm giá theo khối lượng**: Giảm **10%** cho đơn từ **>= 5 kg**.
- **Tùy chọn Giặt gấp (`express: true`)**:
  - Cộng thêm **30%** **sau khi** đã áp dụng giảm giá 10% (nếu đủ `>= 5 kg`).
  - Hẹn trả **trong ngày** (`pickupDate = receivedDate`). Phiếu thường hẹn trả **sau 2 ngày**.
  - Hiển thị nhãn **GẤP** trên danh sách phiếu.
  - Ví dụ:
    - 3 kg Giặt sấy gấp: `3 × 20.000 × 1.3 = 78.000 đ`
    - 5 kg Giặt sấy thường: `5 × 20.000 × 0.9 = 90.000 đ`
    - 5 kg Giặt sấy gấp: `5 × 20.000 × 0.9 × 1.3 = 117.000 đ`

## Vòng đời 5 trạng thái phiếu giặt

```text
received (Mới nhận) -> washing (Đang giặt) -> ready (Chờ trả) -> delivered (Đã trả)
                   \-> cancelled (Đã huỷ)
```

- Chỉ phiếu ở trạng thái `received` mới được phép chuyển sang `cancelled`.
- Khi chuyển sang `delivered`, hệ thống tự ghi nhận `deliveredDate` là ngày hiện tại để tính vào doanh thu trong ngày.

## Danh sách API Endpoint

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| `GET` | `/api/orders` | Lấy danh sách phiếu (sắp xếp mới nhất trước). Hỗ trợ query `?q=` (tìm theo tên hoặc SĐT) và `?status=` (lọc theo trạng thái). |
| `POST` | `/api/orders` | Tạo phiếu mới. Body JSON: `{ customer, phone, service, weight, express? }` (`express` mặc định `false`). Trả về `201` kèm object phiếu có trường `express`. |
| `POST` | `/api/orders/:id/status` | Chuyển trạng thái phiếu theo vòng đời hợp lệ. Body JSON: `{ status }`. Trả về `200` (hoặc `404`/`409` nếu không tồn tại / chuyển sai bước). |
| `GET` | `/api/report` | Báo cáo doanh thu các phiếu đã trả (`delivered`) theo ngày. Hỗ trợ query `?date=YYYY-MM-DD` (mặc định hôm nay). Trả về `{ date, count, revenue }`. |

## Lưu trữ dữ liệu

- Dữ liệu được lưu bằng **SQLite** tại tệp `shop.db` (hoặc đường dẫn cấu hình qua `DB_PATH`).
- Khi khởi động trên bảng `orders` trống, server tự động tạo 4 phiếu mẫu.
- Khi nâng cấp từ `shop.db` cũ chưa có cột `express`, server tự động thêm cột `express INTEGER NOT NULL DEFAULT 0` mà không làm mất dữ liệu cũ.
- Muốn khởi tạo lại dữ liệu từ đầu, dừng server và xóa (hoặc sao lưu) tệp `shop.db`.
