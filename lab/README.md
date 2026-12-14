# CASIO LAB (web/PWA)

Công cụ **vọc game RAM Casio fx-580VN X** ngay trên điện thoại — không cần ROM,
không cần Mac, không cần tài khoản App Store.

```bash
cd lab && python3 -m http.server 8080 --bind 0.0.0.0
```

Mở `http://localhost:8080` trên máy tính, hoặc mở địa chỉ preview trên iPhone.

## Cài thành app trên iPhone (PWA)

1. Mở trang bằng **Safari** (không phải Chrome — iOS chỉ cho Safari cài PWA)
2. Nút **Chia sẻ** → **Thêm vào MH chính**
3. Mở từ icon ngoài MH chính → chạy toàn màn hình, **offline được** (service worker)

## 4 tab

| Tab | Việc |
|---|---|
| **Bộ nhớ & sửa** | Hex dump, bấm byte để sửa, đánh dấu byte đã sửa, xuất `.hex`/`.bin` |
| **Disassemble** | Dịch ngược nX-U8/100, đổi base, thử little-endian ↔ swap |
| **Chạy thử** | Mini CPU: chạy tới khi gặp chỗ gọi ROM, xem trace/thanh ghi |
| **Sprite** | Đoán bitmap 1-bit, bấm để phóng to, sửa byte để đổi hình |

## Trung thực về giới hạn

Payload Flappy chỉ **768 byte** vì nó **gọi hàm trong ROM** để vẽ màn hình và đọc phím.
Nên bản web này:

- ✅ sửa dữ liệu / đổi sprite / đổi hằng số → được
- ✅ xuất `.hex` đã patch → gõ vào máy thật được
- ⚠️ **chạy ra màn hình thật → cần ROM** (hoặc emulator chính hãng trên PC)

Mini CPU sẽ dừng đúng ở chỗ gọi ROM và **nói rõ lý do** — đó không phải lỗi mà là
ranh giới kỹ thuật thật của kỹ thuật "game RAM".

## Tự kiểm thử

```bash
node selftest.js     # 22 test: nạp, disasm, mini CPU, sprite, xuất file
```

## Ghi công

Game FLAPPY CHICK BIRD — BimBimBeuBeu / Toán Cá studio.
Bảng opcode: CasioEmuX (GPL-3.0), disas-cpp (coder114514, GPL-3.0).
Không kèm ROM, không hướng dẫn lấy ROM lậu.
