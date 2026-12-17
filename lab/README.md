# CASIO LAB — vọc và chạy game RAM fx-580VN X trên iPhone

Hai trang web tĩnh, chạy hoàn toàn trong trình duyệt, **không cần Mac, không cần
App Store, không kèm ROM**:

| Trang | Việc |
|---|---|
| `index.html` | CASIO LAB: hex editor, disassembler nX-U8, mini CPU, sprite viewer |
| `play.html` | **Máy tính fx-580VN X**: giao diện dựng lại theo máy thật (thân carbon, viền bạc, LCD, đủ 50 phím + chữ in phụ vàng/đỏ), nút **☰** ở cạnh mở bảng tính năng — nạp ROM, nạp game, chạy ROP payload |
| `debug.html` | Trang kỹ thuật của emulator: D139, RAM, chạy từng khối, nhật ký |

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

## Giao diện `play.html` (máy thật)

- Thân máy đen vân carbon, viền bạc, logo **CASIO / fx-580VN X / CLASSWIZ**, LCD xanh nhạt.
- **50 phím** đặt đúng lưới 43×28 của bảng phím emulator (`key_table_json`), mỗi phím in
  đúng mặt phím thật + chữ in phụ **vàng (SHIFT) / đỏ (ALPHA) / xanh** như máy.
  Bảng `FACES` trong `play.html` khoá theo `"x0,y0"` nên vị trí và mã phím (`ki/ko`)
  luôn khớp, kể cả khi tên key trong WASM khác.
- **Nút 3 gạch (☰)** bám cạnh trái máy: mở drawer tính năng — trạng thái (PC/SP/fps),
  nạp ROM, nạp game, chạy game, ON/khởi động lại, tương phản LCD, toàn màn hình, nhật ký.
- Nạp ROM xong máy **tự chạy liên tục** như máy thật: bấm phím là thấy kết quả trên LCD.
- Kích thước máy do `fit()` tính theo chỗ trống thật của màn hình (`visualViewport`),
  nên iPhone / iPad / desktop đều vừa khít, không bao giờ bị cắt hàng phím cuối.
  Chữ co theo `--w`/`--u`.
- Nắp phím nằm trong luồng flex (không dùng `position:absolute`) nên chữ trên nắp
  không bị cắt — đây là lỗi làm phím **=** bị trống trên WebKit trước đây.
- Nhấn/nhả phím theo **chu kỳ CPU**: trước khi nhả, app chạy bù đủ ~45.000 chu kỳ
  (vài lần quét ma trận) nên bấm nhanh cỡ nào firmware cũng nhận — sửa lỗi
  "thỉnh thoảng bấm không ăn".
- ROM đã nạp được **nhớ lại** (IndexedDB) cho lần mở sau; có nút *Xoá ROM đã lưu*.
- File game lớn (bội số 64 KB, ví dụ 256 KB) được nhận diện là **ROM** chứ không phải
  payload RAM và có nút *Nạp file này làm ROM*; header MacBinary 128 byte được tự bỏ.

## Chạy game RAM trên `play.html`

Payload Flappy trong PDF là một **ROP chain** — chuỗi 4-byte `[addr_lo, addr_hi,
seg, 00]` gọi các **gadget có sẵn trong ROM firmware**. Vì vậy nó cần ROM
mới chạy được (xem *Giới hạn* bên dưới).

1. **ROM của bạn**: bấm *Nạp rom.bin* → chọn bản dump fx-580VN X (CY-298A, 256 KB)
2. **Payload**: *Nạp mẫu Flappy* (hoặc file `.hex`/`.bin` khác — tối đa 1022 byte)
3. *Chạy game* → app tự làm đúng các bước như trên máy thật:
   - boot firmware (2.000.000 bước, tới menu `0x9F7A`);
   - ghi payload vào `0xE9E0` (bản backup) và launcher vào `0xD180` (vùng nhập
     lệnh PRGM);
   - bấm và giữ phím **=** (EXE): firmware thực thi launcher, launcher copy
     payload từ `0xE9E0` → `0xD730` (0x3FE byte) rồi nhảy vào `0xD730`;
   - chờ tới khi `0xD139` thành 1 (buffer hiển thị F800 được chọn) và payload đã
     nằm ở `0xD730`;
   - sau đó vòng lặp game tự chạy: mỗi vòng ~50.000 bước (vẽ + đọc phím + tự copy
     lại chính nó mỗi vòng nên chain không bị phá).
4. Dùng **bàn phím trên màn hình** (đủ 50 phím, đúng vị trí lưới 43×28 của máy)
   hoặc bàn phím máy tính (mũi tên, Enter, số…). Trong game: bấm **▲** để chim
   bay lên.

### Kỹ thuật đã làm rõ trong quá trình port

- Payload **không phải mã máy chạy trực tiếp**: `setlr_pc` → `buffer_clear` →
  `smallprint` → `render.ddd4`… là các *gadget call*, CPU `pop pc` nhảy dọc chain.
- Launcher PDF (`0xD180`, 76 byte) đã chứa toàn bộ mẹo khởi động cộng đồng:
  trigger `FD 20 30 30` → `setlr` / `setsfr` → copy `0xE9E0` → `0xD730` → nhảy
  vào `0xD730`. Các con trỏ nội bộ trong chain (`0xD7xx`, `0xD9xx`) tính theo
  base `0xD730`.
- **`0xD139` là thanh ghi chọn buffer hiển thị**: `0` → `0xE3D4`, `≠0` → `0xF800`.
  Renderer của emulator đọc `0xF800`, nên game chỉ hiện trên màn hình khi
  payload (hoặc launcher) đã đặt `0xD139 ≠ 0`. Khi chạy qua launcher thật thì
  payload tự đặt — không cần poke tay.
- `render()` của casio-emu-rs chỉ vẽ khi `SCREEN_MODE` (`0xF031`) `& 7 == 5`; sau
  `setsfr` của launcher nó là `0x15` (15 & 7 = 5) nên đạt.
- **Mask PC lẻ** (đã vá trong `lab/emu/patch_lib.py` → `src/cpu.rs` `Cpu::fetch`):
  phần cứng nX-U8/100 bỏ bit 0 của PC khi đọc lệnh (`if (reg_pc & 1) reg_pc &= ~1`,
  giống `CasioEmuX CPU::Fetch`). Payload gọi các địa chỉ lẻ kiểu `0xA121` và dựa
  vào việc mask thành `0xA120`. Core gốc của casio-emu-rs không mask nên đọc lệch
  nửa lệnh → gặp opcode lạ tại `0xA147` → CPU đứng hình. `runner.js` dò
  `emu.has_odd_pc_mask()` (hoặc thử fetch tại `0x9F7B`); nếu core chưa build lại
  thì nó tự mask PC từng bước từ JS (chậm hơn nhưng vẫn chạy đúng).
- Phím **=** phải giữ ~vài trăm bước sau khi ghi vào `0xD180`: nhả sớm hơn thì
  firmware chưa kịp thực thi, launcher không chạy (D139 vẫn 0). `runner.launch()`
  giữ 800 bước rồi chờ tiếp.

### API WASM đã thêm (patch `lab/emu/patch_lib.py`)

`casio-emu-rs` gốc chỉ nạp ROM. Patch thêm, build qua GitHub Actions
(`.github/workflows/build-casio-wasm.yml`) rồi commit vào `lab/emu/pkg/`:

```js
emu.peek(addr)           emu.poke(addr, v)        emu.poke_block(addr, bytes)
emu.peek_data(addr)      emu.poke_data(addr, v)   // toàn data space (RAM+SFR)
emu.set_pc(addr)         emu.get_pc() -> [csr,lo,hi]
emu.set_sp(addr)         emu.get_sp()
emu.ram_base()           emu.ram_size()            emu.load_ram(bytes)
emu.has_odd_pc_mask()    // true: core đã vá mask PC lẻ khi fetch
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
node lab/emu/runner.test.mjs                       # 11 test không cần ROM
CASIO_ROM=/duong/dan/rom.bin node lab/emu/runner.test.mjs   # 23 test với ROM thật
node --experimental-vm-modules lab/ui.test.mjs      # 23 test giao diện (50 phím, ☰, drawer…)
```

## Giới hạn (nói thẳng)

- **Cần ROM** để chạy payload: payload là ROP chain gọi hàm trong ROM. App **không
  kèm ROM** — bạn tự nạp bản dump của máy bạn.
- **Chỉ chạy đúng với ROM fx-580VN X CY-298A** (bản dùng để test: gadget `pop pc`
  = `0x20D64`, `render.ddd4` = `0x947E`, `getkey` = `0x2F5EA`…). ROM phiên bản
  khác sẽ lệch địa chỉ gadget → không chạy.
- Payload tối đa **1022 byte** (0x3FE) vì launcher PDF copy cố định 0x3FE byte.
- Emulator WASM chạy ~3–4 ms cho 12.000 bước (≈ 0,3–0,4× tốc độ máy thật);
  mỗi vòng game Flappy ~50.000 bước ≈ 15 ms, tức ~2–3 vòng/giây trong trình duyệt.
- Nếu `lab/emu/pkg/` chưa được build lại sau khi vá mask PC lẻ thì runner tự mask
  PC trong JS (vẫn đúng, chỉ chậm hơn ~10×).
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

## Giao diện = đúng ảnh chụp màn hình (`lab/face.png`)

`lab/play.html` **không dựng lại UI bằng CSS**. Mặt máy là một tấm ảnh
`lab/face.png` (828 × 1396 px, cắt từ ảnh chụp màn hình của bạn; chỉ bỏ thanh
trình duyệt iOS ở trên/dưới, phần máy tính giữ nguyên từng pixel).

Bố cục: thanh tính năng **trên** (☰ + tên máy) · ảnh máy **căn giữa** · thanh
tính năng **dưới** (Nạp ROM · Chạy game · ON · Log). Ảnh luôn giữ tỉ lệ
828 : 1396, không bao giờ bị kéo méo hay cắt.

Trên ảnh chỉ có hai lớp vô hình:

1. **LCD sống** — `canvas#lcd` đặt đúng ô xanh của màn hình trong ảnh
   (`left 10.8696% · top 5.0859% · w 78.0193% · h 18.5530%`). Nền LCD của
   emulator dùng đúng `#d6e3d6` cho khớp màu xanh trên ảnh.
2. **50 vùng bấm** — bảng `HIT` trong `play.html`: mỗi phím một hình chữ nhật
   `[left, top, width, height]` tính theo % của tấm ảnh, **đo trực tiếp trên
   ảnh** bằng cách dò từng nắp phím (18 nắp trắng, 22 nắp đen, DEL/AC xanh),
   4 phím tròn (khoanh xám) và 4 cánh D-pad.

   Lý do phải làm từng phím: UI trong ảnh **không dùng lưới 43 × 28** — hàng
   phím chức năng có bước 117 px còn hàng phím số có bước 140 px, nên nếu suy
   ra từ lưới ma trận thì bấm sẽ lệch (đúng lỗi "nút bị lệch" trước đây).

Đổi ảnh khác: thay `lab/face.png` giữ tỉ lệ 828 × 1396 rồi đo lại `HIT`
(script dò nắp phím nằm trong lịch sử commit).

## Phím, launcher, RAM

- **Bấm nhanh liên tiếp**: sau khi nhả phím, `forceRelease()` chạy thêm
  `SCAN_CYCLES` bước để firmware kịp **quét thấy trạng thái nhả** rồi mới bấm
  phím kế tiếp. Thiếu bước này thì bấm dồn (nhất là cùng một phím) sẽ mất phím.
- **Không hiện chữ khi bấm**: `.cap .face{display:none}` — nắp phím chỉ loé sáng
  24% rồi tắt, không bao giờ vẽ chữ đè lên ảnh.
- **Launcher** (`#btnLauncher`, thanh dưới "Launcher"): đọc payload đang có trong
  RAM tại `0xE9E0` (tối đa 1022 byte), đưa qua `Session.launch()` — launcher PDF
  vào `0xD180`, giữ `=` để firmware copy sang `0xD730` và nhảy vào payload.
- **Chỉnh sửa RAM** (`#btnRam`, thanh dưới "RAM"): đọc/ghi trực tiếp RAM bằng
  `emu.peek_data` / `emu.poke_data` — nhập địa chỉ hex, xem 32 byte, sửa rồi
  "Ghi vào RAM"; nút "Payload mẫu" nạp sẵn payload Flappy vào `0xE9E0`.
- **Dán hex payload** (`#payloadHex` + `#payloadWrite` / `#payloadRun`): dán mã máy
  (cách dấu cách `3E 01 5B` hoặc viết liền `3E015B`), ghi thẳng vào `0xE9E0`
  (tối đa 1022 byte, phần dư bị xoá 0), rồi bấm "Chạy launcher" hoặc "Ghi & chạy".
- **Bấm là ăn trên iOS**: phím nhận bằng `touchstart`/`touchend` (`{passive:false}`)
  chứ không chỉ `pointerdown` — WKWebView trước đây còn chờ nhận diện double-tap
  (~300 ms) nên bấm 2 lần liên tiếp bị gộp thành 1 cử chỉ; pointer chỉ dùng cho
  chuột/bút. Viewport có `user-scalable=no` để tắt hẳn zoom.
- **Không bị ép khung hình**: `--vw`/`--vh` do `lockViewport()` tính từ layout
  viewport; khi bàn phím ảo mở (gõ hex) thì giữ nguyên khung cũ nên máy tính
  không bị bóp lại, thanh trên/dưới không trượt mất; ô nhập đang gõ được
  `scrollIntoView` vào giữa.
- **Đã bỏ `updateGameInfo()`** (hàm của mục Game cũ) — nếu còn gọi thì sau khi nạp
  ROM sẽ nhảy vào `catch`: model hiện "lỗi", vòng lặp không chạy, LCD đứng im.
- Mục **Game** (nạp file .bin/.hex) đã bỏ theo yêu cầu.

## Chống màn hình trắng khi mở lại app

`ios/app/App.swift`:
- nền `view.backgroundColor` đổi sang `#3a3b3e` (trước là màu sáng → lộ trắng);
- thêm `webViewWebContentProcessDidTerminate` → **tải lại** `casio://local/play.html`
  (iOS hay kill WebKit content process khi app ở nền lâu, đây chính là nguyên
  nhân màn hình trắng);
- `viewDidAppear` tải lại nếu `webView.url == nil`;
- status bar dùng chữ sáng (`.lightContent`).

## Luồng mở app (2026-12-16)

- **Splash**: `#splash` hiện logo SVG (tự vẽ, ~1 KB) + tên app, hiện dần ~0,9 s rồi
  `opacity/visibility` → ẩn, mới lộ màn nạp ROM. Logo nằm ngay trong HTML nên
  không cần thêm file ảnh nào.
- **Màn nạp ROM** (`#bootview`, `.bootcard`): chọn `rom.bin` → `detectModel()` đọc
  mã in trong ROM (`CY-###`) để biết máy nào:
  - `CY-298A` → **fx-580VN X** (có mặt máy thật, `lab/face.png`);
  - `CY-3xx`  → **fx-880VN X / 880BTG** (core WASM có model `fx880btg`, màn 192×64;
    **chưa có ảnh mặt máy 880** nên đang dùng tạm ảnh 580 + hiện ghi chú);
  - không đọc được mã → boot thử từng model, chọn model cho LCD nhiều điểm sáng.
  Nạp xong: `body.has-rom` → màn nạp ROM ẩn, giao diện máy hiện ra dưới.
- **Thanh dưới**: `ROM` (quay lại màn nạp), `Nạp RAM`, `ON`.
- **Popup nạp RAM** (`#ramPop`, mở bằng nút `Nạp RAM`): dán hex payload → ghi
  `0xE9E0`, `Launcher`, `Payload mẫu`, và xem/sửa 32 byte RAM tại địa chỉ bất kỳ.
- **Drawer ☰**: chỉ còn **thông số** (Model, Phím, PC, SP, Tốc độ, Chu kỳ, ROM, LCD)
  và nhật ký — không còn nút điều khiển nào.
- **Bấm phím**: mỗi lần bấm chạy ngay `SCAN_CYCLES` chu kỳ để firmware quét thấy
  phím (không phụ thuộc vòng `requestAnimationFrame` nữa) — trước đây gõ 10 số
  chỉ hiện ~6 vì phím nhanh bị bỏ qua.

## fx-880VN X (880BTG)

- **Ảnh mặt máy**: `lab/face-880.png` (828×1388) lấy nguyên phần máy trong ảnh người
  dùng gửi (bỏ thanh Safari trên/dưới); menu in trên LCD đã xoá để canvas sống vẽ đè.
- **Bảng phím**: `HIT880` — 48 vùng bấm đo trên chính ảnh đó (pixel ảnh, đổi sang %
  khi dựng). Ô LCD của 880: `10.1449% / 2.6657% / 79.8309% / 19.0922%`.
- **Nhận diện**: ROM fx-880BTG có mã `EY-###` (ví dụ `EY-023B`) → model `fx880btg`;
  fx-580VN X là `CY-298A`. Không đọc được mã thì boot thử và so điểm sáng LCD.
- **Mã phím**: lõi WASM hiện chỉ xuất **một** bảng mã phím (của 580VN X), nên
  `MAP880` ánh xạ nhãn phím 880 sang phím 580 tương đương (số, phép tính, sin/cos/
  tan, √, x², log, ln, (, ), a/b, ×10ˣ, Ans, DEL, AC, EXE→`=`, 4 phím mũi tên).
  Các phím riêng của 880 được mượn mã 580 gần nghĩa nhất để bấm là có phản hồi:
  HOME/SETTINGS→MODE, TOOLS→Abs, CATALOG→x³, VARIABLE→RCL, FUNCTION→ALPHA,
  UNDO→DEL, FORMAT→S⇔D, phím `x`→xⁿ. Muốn đúng 100% thì cần dò ma trận phím
  bằng ROM 880 thật (lõi có sẵn tên phím CW: HOME/SETUP/TOOLS/CATLG/OK…).

## Dò mã phím 880 ngay trên máy (không cần gửi ROM)

Lõi WASM chỉ xuất bảng mã phím của 580VN X, nên phím 880 phải dò bằng chính ROM
trên máy người dùng: ☰ → **Công cụ 880** → **🔎 Dò mã phím 880**.

- Chọn phím → **Thử mã này**: app `reset()` + `boot()` lại máy (2.000.000 chu kỳ),
  chụp LCD, gửi thử cặp `(ki, ko)`, chạy 60.000 + 60.000 chu kỳ rồi so số điểm ảnh
  đổi. Có đổi ⇒ mã đó tác động được firmware.
- Đúng thứ mong muốn ⇒ **Lưu mã** → ghi `localStorage["casio.keymap.fx880btg"]`,
  `buildKeys880()` dùng mã đã học trước `MAP880`.
- **Xuất bảng mã**: in JSON (48 phím) vào nhật ký để copy gửi lại, sau đó hardcode
  vào `MAP880`/`FACE880` cho mọi người.
- Danh sách mã thử: `ki ∈ {0,1,…,8,16,32,64,128}` × `ko ∈ {1,2,4,8,16,32,64,128}`
  = 104 tổ hợp (`PROBE_CODES`).

## Máy 880 thật — kiểm chứng với ROM gốc (2026-12-16)

ROM `fx-880BTG.bin` (1.048.576 byte, có `EY-023B` ở `0x71FEE`) đã nạp được vào
sandbox để thử thật, nên phần này không còn là phỏng đoán:

* **Lõi nhận đúng model.** `createEmu(rom, "fx880btg")` → `Casio fx-880BTG`,
  LCD 192×64. Boot 2.000.000 bước ⇒ vẽ đúng **màn hình HOME** của 880
  (`lab/proof/880-boot.png`: Calculate / Statistics / Distribution /
  Spreadsheet / Table / Equation, có icon).
* **Mã phím thật của dòng CW ii** lấy từ bảng `CW2_KEYS` của lõi
  (`src/cw2_keys.inc`) và **đối chiếu vị trí** với 48 vùng bấm trên ảnh mặt máy
  người dùng: 48/48 khớp, lệch tâm < 1,3 % ⇒ bảng `KEY880` trong `play.html`
  (ON 0x00/0x00, HOME 0x80/0x02, 7 0x04/0x01, EXE 0x01/0x40, …).
* **Phím chỉ ăn lần đầu.** Bấm RIGHT một lần: ô chọn nhảy Calculate →
  Statistics (đúng). Bấm tiếp: màn hình đứng, `PC` kẹt ở `0x6e00`,
  `int_mask=0x22` (bit bàn phím vẫn mở) nhưng firmware không được đánh thức
  nữa (`lab/proof/880-stuck.png`). Tức là firmware 880 chờ **ngắt bàn phím**,
  còn lõi mới đẩy được ngắt đó một lần ⇒ **chưa tính được** trên ROM 880.
  Đây là giới hạn của lõi (ClassWiz II mới hỗ trợ một phần), không phải lỗi
  bảng mã phím — đổi mã phím không cứu được.
* **Vì vậy** app cho dùng **mặt máy 880 với ROM 580** (“☰ → Máy 880 → Dùng mặt
  máy 880 với ROM 580”): giao diện theo ảnh thật, phím và phép tính chạy bằng
  lõi 580 (mã phím vay `MAP880`). Khi lõi chạy được ROM 880 thì `KEY880` đã
  sẵn sàng, không phải dò lại.
* Công cụ **Dò mã phím 880** vẫn giữ để thử nghiệm: nó in ra mã nào làm màn
  hình đổi; với ROM 580 nó xác nhận đúng (ki=4, ko=1 ⇒ phím 7).
* ROM 1 MiB **không** nằm trong repo (bản quyền của Casio); đường dẫn Dropbox
  của người dùng: `/fx-880BTG.bin`.

## Lõi thay thế cho máy 880: CasioEmuMsvc (WASM) — đã kiểm chứng

Lõi `casio-emu-rs` chỉ đẩy được **một** lần ngắt bàn phím cho firmware CW ii. Lõi
[`telecomadm1145/CasioEmuMsvc`](https://github.com/telecomadm1145/CasioEmuMsvc)
(GPL-3.0, C++) thì chạy đúng dòng này. Vì sandbox không tải được release asset
của GitHub, `lab/emu/cem/` là bản **tự dựng trong CI của repo này**:

* Workflow: `.github/workflows/build-cem-core.yml` — clone repo lõi (commit ghim
  trong `lab/emu/cem/VERSION.txt`), cài emsdk, `-DCASIOEMU_CORE_WEB=ON`, rồi
  commit `CasioEmuCore.js/.wasm/.data` (≈3,4 MB) vào repo để `git pull` là có.
* Chạy thử: `CASIO_ROM_880=/tmp/rom880.bin node lab/emu/cem/demo880.mjs`.
* Kết quả với ROM thật của người dùng (đã kiểm 2026-12-16):
  `EY-023 B (8113)` — checksum firmware khớp; boot ra **HOME** của 880
  (`lab/proof/cem-880-home.png`); **mỗi lần bấm phím đều ăn** (RIGHT đổi ô chọn,
  vào Spreadsheet gõ `12+22`, EXE ⇒ ô A1 = **34**) —
  `lab/proof/cem-880-typed.png`, `lab/proof/cem-880-answer.png`.
* Cách gửi phím: `casioemu_core_button_event(kiko, 1/0)` với
  `kiko = (log2(ko) << 4) | log2(ki)` — cùng hệ với `KEY880` trong `play.html`.
* Khung hình: `update_frame()` rồi đọc RGBA ở `frame_ptr()` (192×63, alpha =
  độ đậm mực; camera đã trộn hai lớp 1/3 + 2/3 như máy thật).
* Chưa nhúng vào app: đây mới là bước kiểm chứng. Máy 880 vẫn đang dùng lõi cũ.

## Lõi mượt cho cả 580 lẫn 880 (mặc định từ 2026-12-16)

App có **hai lõi**, chọn trong ☰ → **Lõi giả lập**:

| Lõi | Dùng khi | Ưu / nhược |
|---|---|---|
| **Mượt — CasioEmuMsvc** (mặc định) | dùng máy hằng ngày, cả fx-580VN X và fx-880BTG | CPU chạy vòng lặp riêng theo đồng hồ thật ⇒ bấm phím tự nhiên, không khựng; **không** đọc/ghi RAM nên không có launcher |
| **Cũ — casio-emu-rs** | cần launcher/game RAM, xem/sửa RAM | có `poke/peek` + launcher; CPU chạy theo từng bước gọi từ JS nên dễ khựng khi bấm nhanh |

Cách nối: `lab/emu/cem/adapter.js` bọc lõi WASM thành đúng API cũ
(`createEmu/press/release/step/render/reset/boot/status`), nên `play.html` chỉ
đổi một chỗ. Vài điểm cần biết:

* Lõi là **singleton** — tạo Session mới là thay máy đang chạy.
* Lõi chạy theo **thời gian thực** ⇒ `boot()`/`reset()` phải `await`.
* Phím gửi qua `casioemu_core_button_event(kiko, 1/0)` với
  `kiko = (log2(ko) << 4) | log2(ki)`; ON = `0xFF`.
* Firmware quét bàn phím ~100 ms một vòng, nên adapter **giữ mỗi phím ≥120 ms**
  và nghỉ ≥50 ms giữa hai phím; các lần bấm xếp hàng nên gõ nhanh 10 lần vẫn ra
  đủ 10 ký tự (test: `node lab/emu/cem/adapter.test.mjs` → 9/9).
* Khung hình lõi xuất ra 192×63 (bỏ hàng trạng thái). CI của repo **vá**
  `core_api.cpp` để giữ hàng đó ⇒ app nhận đúng 192×64 khớp ô LCD trên mặt máy.
* Nếu file lõi không tải được (mạng chặn, thiếu file) app **tự lùi** về lõi cũ
  và ghi vào nhật ký.

File lõi nằm ở `lab/emu/cem/` (`CasioEmuCore.js/.wasm/.data`, ~3,4 MB, do
workflow `.github/workflows/build-cem-core.yml` dựng từ commit ghim trong
`VERSION.txt`) và được nhúng vào .ipa cùng `lab/`.

### Kiểm chứng lõi mượt trên fx-580VN X (2026-12-16)

```
CASIO_ROM_580=/tmp/rom580.bin node lab/emu/cem/demo580.mjs
```

Kết quả trên ROM `CY-298A` (`CY-298 A (BB26)`, khung 192×64 có hàng trạng thái):

| Bước | Số điểm mực |
|---|---|
| boot | 42 |
| 10 lần bấm phím `1` liền nhau (130 ms/phím) | 342 (= 42 + 10 × 30) |
| `AC` | 42 (xoá sạch) |
| gõ `12+34` rồi `=` | 297 — màn hình hiện **12+34** và kết quả **46** |

Ảnh: `lab/proof/cem-580.png`. Test tự động: `node lab/emu/cem/adapter.test.mjs` (9/9).

## Bản HTML một file (không cần server, không cần IPA)

```
cd tools && npm install     # lần đầu (esbuild)
cd tools && npm run build:html
# -> dist/casio-emu.html  (~5 MB: JS đã gộp + ảnh mặt máy + 2 lõi WASM nhúng base64)
```

Mở file đó bằng Safari/Chrome là chạy; **không cần mạng, không cần server**.
Bản này cũng được phát hành ở release `web-latest`.

Điều kiện để chạy được như vậy (đã sửa trong repo):

* Lõi web phải build **không pthread**: bản gốc dùng `-sUSE_PTHREADS=1` nên cần
  `SharedArrayBuffer`, tức là trang phải có COOP/COEP — `file://`, GitHub Pages
  và WKWebView đều không có, nên lõi im lặng không chạy. Workflow
  `build-cem-core.yml` giờ vá `CMakeLists.txt` bỏ pthread (lõi web vốn không
  dùng thread để tick).
* Glue Emscripten mới **không đọc** `Module.wasmBinary` nữa → adapter đưa wasm
  qua hook `instantiateWasm`, và `.data` qua `getPreloadedPackage` (phải trả
  `ArrayBuffer`, không phải `Uint8Array`).
* App bọc `localStorage` (Safari chặn ở `file://` → dùng bộ nhớ tạm).
