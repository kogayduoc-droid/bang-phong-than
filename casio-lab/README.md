# CASIO LAB — vọc máy tính Casio bằng game RAM (không cần ROM)

Thư mục thực hành để bạn **tự làm game kiểu Flappy Bird chạy trên fx-580VN X** —
hoặc sửa/thay game có sẵn — mà **không cần dump ROM, không xâm phạm bản quyền firmware**.

Xuất phát từ file `FLAPPY BIRD ON CASIO 580.pdf` trên Drive của bạn
(game *FLAPPY CHICK BIRD*, tác giả **BimBimBeuBeu / Toán Cá studio**).

---

## 1. Game này thực chất là gì

Nó **không phải** file cài đặt, **không phải** app. Trên máy tính cầm tay dòng
fx-580VN X / fx-991EX có chế độ **PRGM** cho phép bạn lưu chuỗi hex, và máy có thể
**nhảy tới chạy mã máy nằm trong RAM**. File PDF chỉ đưa cho bạn **2 khối hex**:

| Khối | Địa chỉ | Kích thước | Vai trò |
|---|---|---|---|
| **Payload** (mã máy game) | `0xE9E0` | **768 byte** (384 word) | Toàn bộ logic game: vẽ chim, ống, va chạm, tính điểm |
| **Launcher** | `0xD180` | **76 byte** (38 word) | Đoạn "bắc cầu" để ROM gốc nhảy vào payload |

Cả hai đều nằm trong **RAM** của fx-580VN X:

```
RAM (BatteryBackedRAM, HW_CLASSWIZ): 0xD000 ─────────────── 0xEFFF   (8 KB)

 0xD000                                                    0xEFFF
   │                                                          │
   │   ┌─ launcher 0xD180-0xD1CB (76 B)                       │
   │   │                        ┌─ payload 0xE9E0-0xECDF ─────┼──┐
   ▼   ▼                        ▼                            ▼  ▼
```

Đây là **điểm mấu chốt về pháp lý**: RAM là bộ nhớ *của bạn*, ghi gì vào cũng được,
tắt máy là sạch. **Không hề đụng vào ROM** — thứ duy nhất có bản quyền CASIO.

---

## 2. Vì sao cách này đáng học

| | Ghi vào RAM | Flash ROM |
|---|---|---|
| Cần ROM dump? | **Không** | Có |
| Nguy cơ brick máy thật | Không (tắt máy là sạch) | **Có** |
| Vướng bản quyền firmware | Không | Có |
| Độ khó | Thấp — chỉ cần gõ hex | Cao — ROP, exploit, checksum |
| Độ bền | Mất khi tắt nguồn | Vĩnh viễn |

Cộng đồng `u68` (fork của fxesdev) đi xa hơn bằng hướng này: họ viết hẳn
**hex-editor, ball-game** cho máy CW — đều là chương trình chạy trong RAM.

---

## 3. Công cụ trong thư mục này

```bash
# Xem 1 khoi hex co hop le khong, co vua RAM khong, byte-order co dung khong
python3 tools/casio_ramgame.py check games/flappy-chick/payload.hex --base 0xE9E0

# Kiem tra khoi nay chay duoc tren model nao
python3 tools/casio_ramgame.py map --base 0xE9E0 --size 768

# hex <-> binary
python3 tools/casio_ramgame.py pack   games/flappy-chick/payload.hex -o p.bin
python3 tools/casio_ramgame.py unpack games/flappy-chick/payload.bin -o p.hex

# Dich nguoc ma may ra assembly (nX-U8/100)
python3 tools/nxu8asm.py games/flappy-chick/payload.hex --base 0xE9E0 --swap

# Nap vao emulator CasioEmuX roi nhay vao chay
python3 tools/gen_lua_loader.py games/flappy-chick/payload.bin \
        --base 0xE9E0 -o games/flappy-chick/run.lua
./casioemu models/fx580vnx script=games/flappy-chick/run.lua
```

| File | Việc |
|---|---|
| `tools/nxu8asm.py` | Disassembler nX-U8/100 (tự viết, không cần build C++) |
| `tools/casio_ramgame.py` | `check` / `pack` / `unpack` / `map` khối RAM-game |
| `tools/gen_lua_loader.py` | Sinh Lua nhúng cả khối byte → nạp vào emulator |
| `tools/poke_ram.lua` | Script mẫu: ghi RAM + nhảy PC + watchpoint |

---

## 4. Quy trình trên máy thật fx-580VN X

1. **Vào PRGM**, tạo program mới, gõ hex **launcher** (`0xD180`, 76 byte)
   theo cặp — đúng như mục *"Token / Assign hex"* trong PDF gốc.
2. Xoá các byte rác (PDF ghi: `[▶]×5 → [DEL]×2 → [▶]×5`) để con trỏ đúng chỗ.
3. Đặt biến `M = 0`, `C = 1` (theo hướng dẫn trong PDF).
4. Chạy program → launcher ghi payload vào `0xE9E0` rồi nhảy vào đó.
5. Chơi bằng phím. **Tắt máy là mất**, phải nạp lại.

> Trên máy thật: nếu game treo, tháo pin/`ON` để reset — RAM sạch, không hỏng gì.

---

## 5. Muốn tự làm game của mình?

Hiện tại **bạn phải viết assembly nX-U8/100** rồi assemble ra hex — vì:

- `CasioEmuX` chỉ có **disassembler**, không có assembler.
- Bộ toolchain assembler (`u8-sdk` / `U8DevTool`) của cộng đồng dùng
  Wine/Windows, chưa có bản chạy Linux/ARM sạch.

**Đường ngắn nhất để có game của riêng bạn** (tôi có thể làm cùng bạn):
1. Viết "game" bằng **Python mô phỏng** trước (logic, va chạm, điểm) — dễ sửa.
2. Xuất ra **assembly nX-U8** + bảng sprite 1-bit.
3. Tôi viết thêm **assembler** (`tools/nxu8asm.py --assemble`) để ra hex.
4. Test bằng `gen_lua_loader.py` + CasioEmuX, rồi mới gõ lên máy thật.

Màn hình fx-580VN X là **192×63 pixel, 1-bit** → sprite phải là bitmap 1-bit,
đúng như khối `Score:` + vùng dữ liệu ở cuối payload.

---

## 6. ⚠️ Kết quả giải mã — nói thẳng

Tôi đã thử dịch ngược payload bằng **trình dịch ngược chính thức** của cộng đồng
(`coder114514/CasioEmuX-win`, `disas-cpp`) và bằng tool tự viết. Kết quả:

| Byte-order thử | Số byte `.DB` (không dịch được) |
|---|---|
| Giữ nguyên như PDF | 131 / 768 (17,1 %) |
| Đảo 2 byte mỗi word | 123 / 768 (16,0 %) |
| Đảo nibble mỗi byte | 125 / 768 (16,3 %) |
| Đảo cả 4 ký tự | 135 / 768 (17,6 %) |
| Đọc ngược từ cuối | 127 / 768 (16,5 %) |
| Thử ghép lại theo cột (2,3,4,6,8 cột) | 122–129 / 768 |

**Không biến thể nào cho ra code sạch.** Kết luận trung thực:

- ✅ Cấu trúc thì **chắc chắn đúng**: 768 byte chẵn, 384 word, base `0xE9E0`,
  vừa khít RAM `0xD000–0xEFFF`, có chuỗi `Score:` ở `0xECD8`.
- ✅ Địa chỉ launcher `0xD180` có tham chiếu `E0 E9` = `0xE9E0` → trỏ đúng payload.
- ❌ Nhưng **byte-order khôi phục từ PDF không khớp bảng opcode**.
  Nguyên nhân khả dĩ: PDF là **bản trích xuất văn bản**, bị mất/bóp méo khoảng trắng
  theo cột, hoặc payload không phải 100 % code (lẫn bảng sprite/dữ liệu).

→ Vì vậy tôi **không** tuyên bố "đã giải mã được game". Các tool ở đây là để bạn
**tự kiểm chứng**. Nếu bạn có **bản hex gốc trong file .txt/.docx** (không qua PDF)
thì tỉ lệ dịch được sẽ cao hơn nhiều — gửi tôi, tôi phân tích tiếp.

---

## 7. Giấy phép & ghi công

- Game **FLAPPY CHICK BIRD** — tác giả **BimBimBeuBeu / Toán Cá studio**.
  Tài liệu này chỉ **phân tích kỹ thuật** file người dùng tự cung cấp, không
  phân phối lại sản phẩm của tác giả.
- Emulator dùng để test: **CasioEmuX** (LBPHacker → user202729 → qiufuyu123 →
  Xyzstk → fxesdev), **GPL-3.0**.
- Disassembler tham chiếu: `coder114514/CasioEmuX-win` (GPL-3.0).
- Firmware ROM Casio: **không** kèm theo đây, và tài liệu này **không** hướng dẫn
  lấy ROM lậu.
