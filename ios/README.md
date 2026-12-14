# CASIO EMU — bản iOS (.ipa)

Ứng dụng iOS để **chạy ROP payload / game RAM fx-580VN X trên iPhone**, đóng gói
thành `.ipa` bằng GitHub Actions (runner macOS có Xcode). Không cần Mac, không
cần App Store, không cần file `.xcodeproj`.

## Bên trong app

App chỉ là **cái khung WKWebView**; toàn bộ UI + emulator là `lab/` nhúng vào
`CasioEmu.app/web/`:

```
ios/app/App.swift      WKWebView + WKURLSchemeHandler "casio://" (phục vụ file
                       trong bundle với đúng MIME: text/javascript, application/wasm)
ios/app/Info.plist     bundle id, tên hiển thị, orientation, launch screen
ios/build-ipa.sh       swiftc -sdk iphoneos -> Payload/CasioEmu.app -> zip -> .ipa
```

Vì sao dùng custom scheme `casio://` thay vì `file://`: WKWebView chặn ES module
+ `fetch(wasm)` trên `file://`; custom scheme phục vụ được `play.html`,
`emu/runner.js`, `emu/pkg/casio_emu_web_bg.wasm` y như trên web, **offline hoàn
toàn** (không cần mạng, không cần service worker).

`App.swift` thêm một user script bỏ thuộc tính `accept` của `<input type=file>`
để iOS cho chọn **`rom.bin`** bất kỳ từ app Files.

**KHÔNG nhúng ROM.** ROM là firmware có bản quyền của CASIO; người dùng tự nạp
`rom.bin` của mình trong app (Nạp rom.bin → Boot → Nạp payload → kích hoạt chain).

## Build tự động (GitHub Actions)

Workflow `.github/workflows/build-ios-ipa.yml`:

- chạy khi push đổi `ios/**`, `lab/play.html`, `lab/emu/runner.js`, `lab/emu/pkg/**`…
  hoặc bấm **Run workflow** (tab Actions)
- runner `macos-15`, Xcode sẵn có → `ios/build-ipa.sh`
- **Verify**: kiểm tra `.ipa` có `Payload/CasioEmu.app/CasioEmu`,
  `Info.plist`, `web/play.html`, `web/emu/pkg/casio_emu_web_bg.wasm`
- **Upload artifact** `CasioEmu-ipa` (trong tab Actions của run)
- **Release** `ipa-latest` (link tải stable):
  <https://github.com/kogayduoc-droid/bang-phong-than/releases/tag/ipa-latest>
  → tải `CasioEmu.ipa` **trực tiếp bằng iPhone**
- tuỳ chọn `commit_ipa=true` khi Run workflow: commit luôn `.ipa` vào `ios/dist/`

## Ký IPA

| Chế độ | Cách làm | Cài thế nào |
|---|---|---|
| **Ad-hoc** (mặc định) | không cần secret gì | Sideloadly / AltStore / Apple Configurator → app được ký lại bằng Apple ID của bạn (7 ngày, hoặc 1 năm nếu có Apple Developer) |
| **Hồ sơ thật** | đặt secret repo: `IOS_CERT_P12` (base64 .p12), `IOS_CERT_PASSWORD`, `IOS_PROVISION_PROFILE` (base64 .mobileprovision), `IOS_BUNDLE_ID` (phải khớp `application-identifier` trong hồ sơ) | cài trực tiếp IPA đã ký (AltStore/Sideloadly/TestFlight…) |

Secret tuỳ chọn: `IOS_TEAM_ID`, `IOS_SIGN_IDENTITY`, `IOS_APP_VERSION`.
Bundle ID mặc định: `com.kogayduoc.casioemu` — đổi bằng biến `IOS_BUNDLE_ID` (hoặc
sửa `ios/build-ipa.sh`) cho khớp hồ sơ của bạn.

## Build tay trên máy Mac

```bash
bash ios/build-ipa.sh              # -> ios/dist/CasioEmu.ipa
IOS_BUNDLE_ID=com.yourname.casioemu bash ios/build-ipa.sh
IOS_CERT_P12=... IOS_CERT_PASSWORD=... IOS_PROVISION_PROFILE=... bash ios/build-ipa.sh
```

## Cài lên iPhone (không cần Mac)

1. Mở link release trên iPhone: `https://github.com/kogayduoc-droid/bang-phong-than/releases/tag/ipa-latest`
   → tải `CasioEmu.ipa`
2. Dùng **Sideloadly** (trên PC/Mac) hoặc **AltStore** (trên máy) sideload IPA
   bằng Apple ID của bạn → app xuất hiện trên màn hình chính
3. Mở app → **Nạp rom.bin** (bản dump fx-580VN X của bạn) → **Boot firmware**
   → **Nạp mẫu Flappy** → **Nạp & kích hoạt chain**

> Lưu ý: app ký ad-hoc **không** cài bằng AirDrop/Apple Configurator trực tiếp
> nếu chưa qua re-sign; Sideloadly/AltStore xử lý việc đó.

## Thay đổi web rồi muốn IPA mới?

`lab/` là nguồn duy nhất. Sửa `lab/*` → workflow tự chạy khi đường dẫn nằm trong
`paths:` (hoặc bấm Run workflow) → release `ipa-latest` được cập nhật.

## Giấy phép

App nhúng `casio-emu-rs` (WASM, GPL-3.0-or-later) ⇒ **app phải phát hành theo
GPL-3.0**. Nguồn đầy đủ của app là repo này (mã Swift ở `ios/`, web ở `lab/`,
patch emulator ở `lab/emu/patch_lib.py`).
