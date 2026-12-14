# CASIO LAB — vọc và chạy game RAM fx-580VN X trên iPhone

Hai trang web tĩnh, chạy hoàn toàn trong trình duyệt, **không cần Mac, không cần
App Store, không kèm ROM**:

| Trang | Việc |
|---|---|
| `index.html` | CASIO LAB: hex editor, disassembler nX-U8, mini CPU, sprite viewer |
| `play.html` | **CASIO EMU**: chạy **emulator nX-U8/100 thật** (casio-emu-rs WASM) để nạp ROM của bạn rồi chạy ROP payload |

```bash
cd lab && python3 -m http.server 8080 --bind 0.0.0.0
```

Mở `http://<ip>:8080` trên iPhone (cùng Wi-Fi), hoặc dùng link preview.

## Cài thành app trên iPhone (PWA)

1. Mở `play.html` bằng **Safari** (iOS chỉ cho Safari cài PWA)
2. **Chia sẻ** → **Thêm vào MH chính**
3. Mở từ icon → chạy toàn màn hình, **offline được** (service worker cache cả WASM)

Đây là cách "port lên iOS" không cần build native: một PWA chạy trong WebKit của
iOS, thêm được vào màn hình chính, dùng được offline, và quan trọng nhất — **cùng
một engine với bản desktop** (casio-emu-rs biên dịch sang WebAssembly).

## Chạy game RAM trên `play.html`

Payload Flappy trong PDF là một **ROP chain** — chuỗi 4-byte `[addr_lo, addr_hi,
0x30|seg, 0x30]` gọi các **gadget có sẵn trong ROM firmware**. Vì vậy nó cần ROM
mới chạy được (xem *Giới hạn* bên dưới).

1. **ROM của bạn**: bấm *Nạp rom.bin* → chọn bản dump fx-580VN X (CY-298A, 256 KB)
2. *Boot firmware* → máy lên menu như thật
3. **Payload**: *Nạp mẫu Flappy* (hoặc file `.hex`/`.bin` khác)
4. *Nạp & kích hoạt chain* → app ghi payload vào RAM, đặt `SP` = đầu chain,
   `PC` = gadget `pop pc` (`0x20D64`), rồi chạy từng khối 12k bước mỗi frame
5. Dùng **bàn phím trên màn hình** (lấy từ bảng phím của model) để bấm

### Kỹ thuật đã làm rõ trong quá trình port

- Payload **không phải mã máy chạy trực tiếp**: `setlr_pc` → `buffer_clear` →
  `smallprint` → `render.ddd4`… là các *gadget call*, CPU `pop pc` nhảy dọc chain.
- Launcher chung của cộng đồng (`0xD180`) **copy payload từ `0xE9E0` sang `0xD730`**
  rồi mới nhảy vào → các con trỏ nội bộ trong chain (`0xD7xx`, `0xD9xx`) tính
  theo base `0xD730`. Đó là lý do `play.html` mặc định nạp vào `0xD730`.
- `render()` của casio-emu-rs chỉ vẽ khi `SCREEN_MODE` (`0xF031`) = 5 (dot
  matrix) → app đặt sẵn giá trị này khi nạp payload.
- **Lệch phiên bản ROM**: với bản CY-298A (emulator), word thứ 3 của payload
  (`0xA121`) rơi vào giữa lệnh ở `0x210F7` (opcode `0xFF80` không có trong bảng
  lệnh nX-U16) → CPU dừng. Chain chạy đúng qua `setlr_pc` (0x308D0) →
  `buffer_clear` (0x8C60, 192 vòng) rồi mới tới đó. Checkbox *"sửa word lỗi
  0xA121→0xA120"* cho chain đi tiếp (vào `render_bitmap`, `render`…). Nếu payload
  gốc gõ đúng cho phiên bản ROM khác của bạn, hãy bỏ tick.

### API WASM đã thêm (patch `lab/emu/patch_lib.py`)

`casio-emu-rs` gốc chỉ nạp ROM. Patch thêm, build qua GitHub Actions
(`.github/workflows/build-casio-wasm.yml`) rồi commit vào `lab/emu/pkg/`:

```js
emu.peek(addr)           emu.poke(addr, v)        emu.poke_block(addr, bytes)
emu.peek_data(addr)      emu.poke_data(addr, v)   // toàn data space (RAM+SFR)
emu.set_pc(addr)         emu.get_pc() -> [csr,lo,hi]
emu.set_sp(addr)         emu.get_sp()
emu.ram_base()           emu.ram_size()            emu.load_ram(bytes)
```

Cùng các API gốc: `step(n)`, `press(ki,ko)`, `release()`, `render()`, `reset()`,
`lcd_width/height()`, `model_id/name()`, `press`, `key_table_json()`.

## Tab của CASIO LAB (`index.html`)

| Tab | Việc |
|---|---|
| **Bộ nhớ & sửa** | Hex dump, bấm byte để sửa, đánh dấu byte đã sửa, xuất `.hex`/`.bin` |
| **Disassemble** | Dịch ngược nX-U8/100, đổi base, thử little-endian ↔ swap |
| **Chạy thử** | Mini CPU: chạy tới khi gặp chỗ gọi ROM, xem trace/thanh ghi |
| **Sprite** | Đoán bitmap 1-bit, bấm để phóng to, sửa byte để đổi hình |

## Tự kiểm thử

```bash
node lab/selftest.js                               # 22 test (lab: hex, disasm, sprite…)
node lab/emu/runner.test.mjs                       # 6 test không cần ROM
CASIO_ROM=/duong/dan/rom.bin node lab/emu/runner.test.mjs   # +10 test với ROM thật
```

## Giới hạn (nói thẳng)

- **Cần ROM** để chạy payload: payload là ROP chain gọi hàm trong ROM. App **không
  kèm ROM** — bạn tự nạp bản dump của máy bạn.
- Chain Flappy trong PDF có **word 2 (`0xA121`) không khớp** bản ROM CY-298A dùng
  để test trong sandbox này (opcode lạ `0xFF80` tại `0x210F7`). Đã kiểm chứng
  phần đầu chain chạy đúng (`setlr_pc` → `buffer_clear` 192 vòng). Có checkbox
  sửa để đi tiếp; cần payload/ROM đúng cặp phiên bản mới ra tới màn hình game.
- Không có màn hình hiển thị nào trong sandbox này (không Xcode, không trình duyệt
  headless) → phần UI/Canvas được kiểm tra cú pháp + test logic bằng Node, chưa
  bấm tay trên Safari thật.

## Ghi công & giấy phép

- Game FLAPPY CHICK BIRD — BimBimBeuBeu / Toán Cá studio.
- `lab/emu/pkg/*` là bản build của [devilAPI/casio-emu-rs](https://github.com/devilAPI/casio-emu-rs)
  (**GPL-3.0-or-later**) + patch ở `lab/emu/patch_lib.py` → dùng/nhúng vào app thì
  app phải theo GPL-3.0.
- Tài liệu cơ chế ROP: `Kin1009/CWiz`, `luongvantam/VECF-Wiki` (tiếng Việt).
- Không kèm ROM, không hướng dẫn lấy ROM lậu.
