# Tài liệu bàn giao: Giặt Là Cô Ba

**Người bàn giao:** Tuan Pham  
**Ngày:** 31/12/2026

## App làm gì

Ứng dụng web quản lý tiệm giặt **Giặt Là Cô Ba**, phục vụ nhân viên quầy thực hiện các nghiệp vụ hằng ngày:
- Tạo phiếu nhận đồ với thông tin: tên khách, số điện thoại (10 số, bắt đầu bằng `0`), dịch vụ (`wash` — Giặt 15.000 đ/kg, `wash_dry` — Giặt sấy 20.000 đ/kg, `wash_iron` — Giặt ủi 30.000 đ/kg), số kg (`0 < weight <= 100`), và tùy chọn **Giặt gấp (+30%)**.
- Tự động tính tiền theo công thức dùng chung ở `src/pricing.js`: giảm **10%** cho đơn `>= 5 kg`, sau đó cộng **30%** nếu là phiếu giặt gấp; hiển thị tạm tính khớp hoàn toàn với số lưu trong CSDL.
- Tự động tính ngày hẹn trả: phiếu thường sau **2 ngày**, phiếu giặt gấp **trong ngày** (`receivedDate`).
- Quản lý danh sách phiếu (hiển thị nhãn **GẤP** với phiếu gấp), tìm kiếm theo tên/SĐT, lọc theo trạng thái và chuyển trạng thái theo vòng đời 5 trạng thái (`received` → `washing` → `ready` → `delivered`, hoặc `received` → `cancelled`).
- Thống kê nhanh số phiếu đã trả và tổng doanh thu trong ngày (`GET /api/report`).

## Cách chạy và kiểm

- **Yêu cầu:** Node.js `>= 22.13.0` (dùng `node:sqlite` tích hợp sẵn).
- **Cài đặt, build và chạy bản chính thức:**
  ```bash
  npm install
  npm run build
  npm start
  ```
  Truy cập `http://localhost:4310` (có thể đổi qua biến môi trường `PORT` và `DB_PATH`).
- **Chạy chế độ dev (2 terminal):**
  - Terminal 1: `npm start` (backend API cổng `4310`).
  - Terminal 2: `npm run dev` (Vite dev server cổng `4311`, proxy `/api` sang `http://localhost:4310`).
- **Chạy bộ test tự động:**
  ```bash
  node --test
  ```
  Gồm `test/discount.test.js` (4 test case cho lỗi giảm giá 5 kg) và `test/express-order.test.js` (7 test case cho công thức dùng chung, API giặt gấp và migration `shop.db` cũ).

## Sơ đồ

### Kiến trúc tổng thể (FE – BE – DB)

```mermaid
flowchart LR
  User["Nhân viên quầy (Trình duyệt)"] -->|"HTTP :4310 (hoặc Vite :4311)"| FE["React SPA (src/App.jsx, dist/)"]
  FE -->|"Dùng chung công thức tạm tính"| Pricing["src/pricing.js (calculateOrderTotal)"]
  FE -->|"REST API (/api/orders, /api/report)"| BE["Node.js HTTP Server (server.js)"]
  BE -->|"Tính thành tiền khi lưu"| Pricing
  BE -->|"node:sqlite (DatabaseSync)"| DB[("SQLite (shop.db / DB_PATH)")]
```

### Vòng đời 5 trạng thái phiếu giặt

```mermaid
stateDiagram-v2
  [*] --> received: POST /api/orders
  received --> washing: Chuyển trạng thái
  received --> cancelled: Huỷ phiếu (có xác nhận)
  washing --> ready: Chuyển trạng thái
  ready --> delivered: Giao khách (ghi delivered_date)
  delivered --> [*]
  cancelled --> [*]
```

Ba điều agent giải thích mà tôi đã tự đối chiếu:

| Điều agent nói | Tôi kiểm bằng cách | Đúng hay sai |
|---|---|---|
| Ứng dụng chạy ở cổng `4310` (không phải `3000` như README cũ) và phục vụ giao diện từ `dist/` sau khi `npm run build` | Chạy `npm run build` rồi `npm start`, quan sát log `Dang chay o http://localhost:4310` và mở trực tiếp `http://localhost:4310` trên trình duyệt | Đúng |
| Khi khởi tạo mới có sẵn 4 phiếu mẫu và bộ lọc/nút chuyển trạng thái hỗ trợ đủ 5 trạng thái (`Mới nhận`, `Đang giặt`, `Chờ trả`, `Đã trả`, `Đã huỷ`) | Mở `http://localhost:4310`, đếm danh sách 4 phiếu mẫu (Anh Dũng, Chị Mai, Bác Tâm, Chị Hạnh) và kiểm tra dropdown lọc trạng thái + các nút chuyển trạng thái trên từng thẻ phiếu | Đúng |
| Trước khi sửa bug #7, nhập 5 kg Giặt sấy thì UI tạm tính `90.000 đ` nhưng lưu xuống server thành `100.000 đ` do backend viết `weight > 5` thay vì `weight >= 5` | Thử nhập phiếu 5 kg Giặt sấy trên `http://localhost:4310` trước khi sửa, đối chiếu tạm tính `90.000 đ` với kết quả lưu `100.000 đ` và phiếu mẫu Chị Hạnh (lưu bằng chứng tại `docs/evidence/bug-before.png`) | Đúng |

## README cũ sai ở đâu

| Hạng mục | Nội dung trong `README.md` cũ | Thực tế trong mã nguồn & khi chạy |
|---|---|---|
| Lệnh chạy | `npm run server` | Không tồn tại script `server`; phải chạy `npm run build` rồi `npm start` (hoặc `npm run dev` ở chế độ dev) |
| Cổng mặc định | `http://localhost:3000` | Backend chạy ở `http://localhost:4310` (`PORT`), Vite dev ở `http://localhost:4311` |
| Mốc giảm giá 10% | "Giảm 10% cho đơn từ 10 kg" | Giảm 10% cho đơn từ `>= 5 kg` theo bảng giá quầy |
| Vòng đời trạng thái | 3 trạng thái: `đang nhận -> đang giặt -> đã trả` | 5 trạng thái: `received -> washing -> ready -> delivered` và `received -> cancelled` |
| Xuất CSV | "Xuất file CSV doanh thu cuối tháng" | Đã bị bỏ từ trước (chỉ còn comment `/api/export` trong `server.js`) |
| Lưu trữ dữ liệu | Lưu trong `data.json` | Lưu bằng SQLite trong `shop.db` (hoặc `DB_PATH`) qua `node:sqlite` |
| Yêu cầu môi trường & tính năng mới | Không đề cập phiên bản Node, báo cáo ngày, hay giặt gấp | Yêu cầu `Node.js >= 22.13.0`; có `GET /api/report` và tùy chọn Giặt gấp (+30%) |

## Phiếu lỗi #7

- **Commit:** `14034a3` — `fix(pricing): apply 10% discount for orders >= 5kg and fix seed total`
- **Cách tái hiện:** Mở `http://localhost:4310`, chọn dịch vụ `Giặt sấy` (20.000 đ/kg), nhập khối lượng `5` kg. Màn hình tạm tính hiển thị `90.000 đ`, nhưng bấm **Lưu phiếu** thì phiếu tạo ra lưu `100.000 đ` (khớp với ảnh trước khi sửa tại [bug-before.png](evidence/bug-before.png)).
- **Nguyên nhân (lời của tôi):** Công thức tính tiền bị viết lặp ở 2 nơi (`src/App.jsx` và `server.js`). Phía giao diện viết đúng điều kiện `w >= 5`, còn phía server lại viết `weight > 5` nên đơn đúng `5 kg` không được giảm 10%. Đồng thời dữ liệu seed của Chị Hạnh (5 kg giặt sấy) cũng ghi cứng `100000`.
- **Đã sửa gì:**
  - Sửa điều kiện giảm giá trong `server.js` từ `weight > 5` thành `weight >= 5` (sau đó gom chung về `src/pricing.js` ở commit `2fb2d5f`).
  - Sửa tổng tiền phiếu mẫu Chị Hạnh từ `100000` thành `90000`.
  - Bổ sung 4 test tự động trong `test/discount.test.js` (mốc `5 kg` cho cả 3 dịch vụ, mốc lân cận `4.9 kg` / `5.1 kg`, và phiếu mẫu Chị Hạnh).
  - Ảnh xác nhận sau khi sửa: [bug-after.png](evidence/bug-after.png).
- **Test đỏ trước, xanh sau:**
  - **Trước khi sửa (TDD đỏ):** Chạy `node --test test/discount.test.js` thất bại ở các case đúng `5 kg` (`expected 90000, actual 100000` cho `wash_dry`; `67500` vs `75000` cho `wash`; `135000` vs `150000` cho `wash_iron`) và phiếu mẫu Chị Hạnh (`100000` thay vì `90000`).
  - **Sau khi sửa (TDD xanh):** Chạy `node --test test/discount.test.js` đạt **4/4 pass**; kiểm tra lại trên `localhost:4310` thấy tạm tính và giá lưu đều là `90.000 đ`.
- **Phiếu đã lưu sai trước đó: xử lý thế nào, ai quyết:**
  - Mã nguồn chỉ sửa dữ liệu seed cho DB mới, **không tự động ghi đè** tổng tiền của các phiếu cũ đang tồn tại trong `shop.db` cũ để tránh tự ý thay đổi số liệu kế toán/đối soát.
  - Với phiếu lỗi cụ thể của Chị Hạnh còn trong máy, chủ tiệm (**cô Ba**) là người quyết định cập nhật lại thành `90.000 đ` (hoặc tạo phiếu bù/điều chỉnh) sau khi sao lưu `shop.db` sang `shop.db.backup`.

## Yêu cầu đổi: giặt gấp

- **Commit:** `2fb2d5f` — `feat(orders): add express laundry option with 30% surcharge and same-day pickup`
- **Đã đổi gì:**
  - Tạo mô-đun dùng chung `src/pricing.js` (`SERVICE_PRICES`, `calculateOrderTotal(service, weight, isExpress)`) để frontend và backend dùng cùng một công thức: giảm 10% nếu `>= 5 kg`, rồi cộng 30% nếu `isExpress === true`, làm tròn `Math.round`.
  - Cập nhật `server.js`: thêm cột `express INTEGER NOT NULL DEFAULT 0` vào schema bảng `orders`, bổ sung hàm `ensureExpressColumn(db)` tự động migrate `shop.db` cũ, cập nhật `toJson` trả về `express: Boolean(r.express)`, và cập nhật `POST /api/orders` đọc `b.express === true` để tính giá gấp + đặt `pickupDate = day(0)` (trong ngày).
  - Cập nhật `src/App.jsx` và `src/style.css`: thêm checkbox **Giặt gấp (+30%)** trên form nhập phiếu, tính tạm tính qua `calculateOrderTotal`, hiển thị badge **GẤP** trên thẻ phiếu.
  - Bổ sung 7 test tự động trong `test/express-order.test.js` (unit test công thức, API tạo/lấy/cập nhật phiếu gấp & phiếu thường, và migration từ DB cũ).
  - Ảnh xác nhận giao diện mới: [change-request.png](evidence/change-request.png).
- **Dữ liệu cũ được giữ bằng cách nào, tôi đã thử ra sao:**
  - Khi server khởi động trên `shop.db` cũ chưa có cột `express`, hàm `ensureExpressColumn(db)` kiểm tra `PRAGMA table_info(orders)` và chạy `ALTER TABLE orders ADD COLUMN express INTEGER NOT NULL DEFAULT 0`. SQLite tự động gán `express = 0` cho toàn bộ dòng cũ và giữ nguyên `total`, `pickup_date`, `status`.
  - Đã kiểm chứng tự động bằng suite `Migration: Tương thích ngược với shop.db schema cũ` trong `test/express-order.test.js` (tạo DB cũ không có cột `express`, chèn phiếu cũ, khởi động `server.js`, xác nhận phiếu cũ giữ nguyên `total: 45000`, `pickupDate: '2026-12-22'`, `express: false`, đồng thời tạo mới phiếu gấp `78000` thành công) và kiểm chứng trực tiếp trên `shop.db` thực tế (sao lưu `shop.db.backup` trước khi thử).
- **Cách quay lại bản trước:**
  - Mã nguồn: dùng `git revert 2fb2d5f` (hoặc tạo nhánh/checkout về commit `14034a3`), sau đó chạy lại `npm run build` và `npm start`.
  - Dữ liệu: dừng server và khôi phục tệp `shop.db` từ bản sao lưu `shop.db.backup` nếu cần quay lại đúng schema/dữ liệu trước khi thêm cột `express`.

## Rủi ro và nợ kỹ thuật (chưa làm)

1. **Dữ liệu `shop.db` cũ còn phiếu 5 kg lưu sai `100.000 đ`:** Nếu triển khai trên một file `shop.db` cũ chưa xử lý tay, phiếu cũ vẫn giữ nguyên `100.000 đ` vì commit `14034a3` chỉ sửa dữ liệu seed cho DB mới.
2. **Không kiểm tra chặt kiểu dữ liệu trường `express` trong `POST /api/orders`:** `server.js` dùng `b.express === true`; nếu client gửi sai kiểu (ví dụ `"true"`, `1`) thì API không trả `400` mà âm thầm tạo phiếu thường (`express: false`).
3. **Gọi `day(0)` hai lần khi tạo phiếu gấp:** `pickupDate` và `received_date` trong `POST /api/orders` gọi `day(0)` tách rời; nếu request chạy đúng ranh giới `23:59:59` → `00:00:00`, hai ngày có thể lệch nhau 1 ngày.
4. **Migration `ensureExpressColumn(db)` chưa bọc `try/catch`:** Nếu tệp `shop.db` bị khóa (locked) hoặc chỉ-đọc (read-only) lúc khởi động, tiến trình server sẽ crash ngay khi chạy `ALTER TABLE`.
5. **Làm tròn số thập phân lẻ:** `src/pricing.js` chỉ gọi `Math.round` ở bước cuối cùng thay vì làm tròn sau khi giảm 10% trước khi nhân `1.3` (có thể chênh 1 đ ở số kg lẻ hiếm gặp; tuy nhiên FE và BE dùng chung hàm nên luôn khớp nhau).
6. **Phòng vệ dữ liệu `NULL` khi tìm kiếm:** `GET /api/orders?q=...` gọi `rows[i].customer.toLowerCase()` và `rows[i].phone.indexOf(q)` mà chưa guard trường hợp `customer`/`phone` là `NULL` trong DB cũ (nợ kỹ thuật có sẵn từ trước).
7. **Tính năng còn thiếu / vận hành:** Chưa có xác thực người dùng, chưa có tính năng in phiếu, chưa có cơ chế sao lưu `shop.db` tự động, và các tệp ảnh minh chứng `docs/evidence/*.png` đang được lưu trực tiếp trong git (cần tránh đưa thêm file binary lớn về sau).
