# FLAPPY CHICK BIRD — fx-580VN X

Nguồn: `FLAPPY BIRD ON CASIO 580.pdf` (Google Drive), tác giả **BimBimBeuBeu / Toán Cá studio**.
Loại: **RAM game** — không phải file cài đặt, không cần ROM.

## Thông số đã xác minh

| | Payload | Launcher |
|---|---|---|
| Địa chỉ nạp | `0xE9E0` | `0xD180` |
| Kích thước | 768 byte = 384 word | 76 byte = 38 word |
| Kết thúc | `0xECDF` | `0xD1CB` |
| Word đầu tiên (như PDF) | `D008` → `33 30` → `60 8C` → `30 30` | `fd 20` → `30 30` → `30 30` → `30 30` |
| Chuỗi nhận dạng | `Score:` @ `0xECD8` | tham chiếu `E0 E9` (= `0xE9E0`) |
| Vùng nhớ | RAM `0xD000–0xEFFF` (8 KB, ClassWiz) | cùng vùng |

## Có gì trong thư mục này

```
payload.hex    hex gốc, copy nguyên văn từ PDF (16 byte/dòng)
payload.bin    binary sau khi đọc hex (768 byte)
launcher.hex   hex launcher copy từ PDF
launcher.bin   binary (76 byte)
run.lua        sinh bởi tools/gen_lua_loader.py — nạp + chạy trong emulator
```

## Chạy thử trong emulator CasioEmuX

```bash
# 1. build CasioEmuX (Windows: build.bat, Linux: mingw32-make trong emulator/)
# 2. nap + nhay vao payload
./casioemu models/fx580vnx script=games/flappy-chick/run.lua
```

Script `run.lua` sẽ:
1. `emu:set_paused(true)`
2. Ghi 768 byte vào RAM tại `0xE9E0` qua `data[...]` (API ghi RAM — đã kiểm tra
   tồn tại trong `Chipset/MMU.cpp` dòng 144)
3. Đọc lại, verify khớp 100 % (nếu lệch → báo lỗi ngay, không đoán)
4. Đặt `cpu.csr = 0x00`, `cpu.pc = 0xE9E0` và chạy
5. Gắn `data:watch()` để xem game ghi vào ô nhớ nào

## ⚠️ Đã test tới đâu

| Việc | Trạng thái |
|---|---|
| Đọc hex từ PDF → 768 byte chẵn | ✅ xong |
| Xác nhận địa chỉ/vùng RAM hợp lệ | ✅ xong |
| Tìm thấy `Score:` và tham chiếu `0xE9E0` | ✅ xong |
| Dịch ngược ra assembly sạch | ❌ **chưa** — ~16 % byte không khớp opcode, xem `README.md` mục 6 |
| Chạy thật trong emulator | ⚠️ chưa (sandbox này không build được CasioEmuX: thiếu SDL2 + toolchain Windows) |

## Nếu bạn có bản hex gốc

Nếu PDF chỉ là bản in của một file `.txt` / `.docx` / ảnh chụp, bản gốc sẽ có
byte-order đúng. Gửi lên Drive (hoặc dán trực tiếp vào chat) là tôi:
- chạy lại `tools/casio_ramgame.py check`
- dịch ngược và **annotate từng hàm** của game
- dựng lại sprite chim/ống từ vùng dữ liệu cuối payload

## Ghi công

Game và hướng dẫn gốc: **BimBimBeuBeu / Toán Cá studio**.
Tài liệu ở đây chỉ phân tích kỹ thuật để học, không phân phối lại sản phẩm của tác giả.
