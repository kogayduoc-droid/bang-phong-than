#!/usr/bin/env bash
# build-ipa.sh — đóng gói app iOS (WKWebView nhúng lab/) thành file .ipa.
#
# Chạy trên macOS có Xcode (GitHub Actions runner macos-15).
# Không cần file .xcodeproj: biên dịch App.swift thẳng bằng swiftc + sdk iphoneos,
# tự ghép Payload/CasioEmu.app rồi zip thành .ipa.
#
#   bash ios/build-ipa.sh            # -> ios/dist/CasioEmu.ipa
#
# Ký:
#   - Mặc định (không có secret): ký ad-hoc (`codesign -s -`) => IPA "unsigned",
#     cài bằng Sideloadly / AltStore / Apple Configurator (máy tự ký lại bằng
#     Apple ID của bạn).
#   - Nếu có IOS_CERT_P12 + IOS_CERT_PASSWORD + IOS_PROVISION_PROFILE (base64) và
#     IOS_BUNDLE_ID / IOS_TEAM_ID: ký bằng chứng chỉ thật trong keychain tạm
#     => IPA cài trực tiếp qua AltStore/Sideloadly bằng hồ sơ của bạn.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP_SRC="$ROOT/ios/app"
WEB_SRC="$ROOT/lab"
OUT_DIR="${IOS_OUT_DIR:-$ROOT/ios/dist}"
APP_NAME="CasioEmu"
BIN="$APP_NAME"
BUILD_DIR="$(mktemp -d)"
APP="$BUILD_DIR/Payload/$APP_NAME.app"

VERSION="${IOS_APP_VERSION:-1.0}"
BUILD_NUMBER="${IOS_BUILD_NUMBER:-1}"
BUNDLE_ID="${IOS_BUNDLE_ID:-com.kogayduoc.casioemu}"
MIN_IOS="${IOS_MIN_VERSION:-15.0}"

echo "== build-ipa =="
echo "  repo      : $ROOT"
echo "  xcode     : $(xcodebuild -version 2>/dev/null | head -2 | tr '\n' ' ')"
SDK_PATH="$(xcrun --sdk iphoneos --show-sdk-path)"
echo "  iphoneos  : $SDK_PATH"

# ---------- 1. biên dịch App.swift ----------
mkdir -p "$APP"
echo "-- swiftc (arm64-apple-ios$MIN_IOS) --"
xcrun --sdk iphoneos swiftc \
  -target "arm64-apple-ios$MIN_IOS" \
  -sdk "$SDK_PATH" \
  -parse-as-library \
  -O \
  -module-name "$APP_NAME" \
  -framework UIKit -framework WebKit \
  -o "$APP/$BIN" \
  "$APP_SRC/App.swift"
ls -l "$APP/$BIN"

# ---------- 2. Info.plist ----------
cp "$APP_SRC/Info.plist" "$APP/Info.plist"
PB="/usr/libexec/PlistBuddy"
$PB -c "Set :CFBundleExecutable $BIN" "$APP/Info.plist"
$PB -c "Set :CFBundleIdentifier $BUNDLE_ID" "$APP/Info.plist"
$PB -c "Set :CFBundleName $APP_NAME" "$APP/Info.plist"
$PB -c "Set :CFBundleShortVersionString $VERSION" "$APP/Info.plist"
$PB -c "Set :CFBundleVersion $BUILD_NUMBER" "$APP/Info.plist"
$PB -c "Add :MinimumOSVersion string $MIN_IOS" "$APP/Info.plist" 2>/dev/null \
  || $PB -c "Set :MinimumOSVersion $MIN_IOS" "$APP/Info.plist"
$PB -c "Add :CFBundleSupportedPlatforms array" "$APP/Info.plist" 2>/dev/null || true
$PB -c "Add :CFBundleSupportedPlatforms:0 string iPhoneOS" "$APP/Info.plist" 2>/dev/null || true
$PB -c "Add :DTPlatformName string iphoneos" "$APP/Info.plist" 2>/dev/null || true
$PB -c "Add :DTSDKName string iphoneos$MIN_IOS" "$APP/Info.plist" 2>/dev/null || true

# ---------- 3. nhúng web app (lab/) ----------
mkdir -p "$APP/web"
for item in index.html play.html face.png sw.js manifest.webmanifest icon-512.png selftest.js README.md \
            emu sample; do
  if [ -e "$WEB_SRC/$item" ]; then
    cp -R "$WEB_SRC/$item" "$APP/web/"
  fi
done
# bỏ file test / python khỏi bundle cho gọn
rm -f "$APP/web/emu/runner.test.mjs" "$APP/web/emu/patch_lib.py"
find "$APP/web" -name '.DS_Store' -delete
echo "-- web trong bundle --"
(cd "$APP/web" && find . -type f | sort | sed 's/^/   /')
# kiểm tra file sống còn
for f in play.html face.png index.html emu/runner.js emu/pkg/casio_emu_web.js emu/pkg/casio_emu_web_bg.wasm; do
  test -f "$APP/web/$f" || { echo "THIẾU $APP/web/$f"; exit 1; }
done

# ---------- 4. ký ----------
SIGN_MODE="adhoc"
if [ -n "${IOS_CERT_P12:-}" ] && [ -n "${IOS_CERT_PASSWORD:-}" ] && [ -n "${IOS_PROVISION_PROFILE:-}" ]; then
  SIGN_MODE="real"
  echo "-- ký bằng chứng chỉ thật (keychain tạm) --"
  KC="$BUILD_DIR/build.keychain-db"
  security create-keychain -p "" "$KC"
  security set-keychain-settings -lut 3600 "$KC"
  security unlock-keychain -p "" "$KC"
  echo "$IOS_CERT_P12" | base64 -D > "$BUILD_DIR/cert.p12"
  security import "$BUILD_DIR/cert.p12" -k "$KC" -P "$IOS_CERT_PASSWORD" -T /usr/bin/codesign
  security list-keychains -d user -s "$KC" $(security list-keychains -d user | tr -d '"')
  security set-key-partition-list -S apple-tool:,apple: -k "" "$KC" >/dev/null 2>&1 || true

  echo "$IOS_PROVISION_PROFILE" | base64 -D > "$BUILD_DIR/profile.mobileprovision"
  mkdir -p "$HOME/Library/MobileDevice/Provisioning Profiles"
  cp "$BUILD_DIR/profile.mobileprovision" "$HOME/Library/MobileDevice/Provisioning Profiles/"
  security cms -D -i "$BUILD_DIR/profile.mobileprovision" > "$BUILD_DIR/decoded.plist"
  plutil -extract Entitlements xml1 -o "$BUILD_DIR/entitlements.plist" "$BUILD_DIR/decoded.plist"
  cp "$BUILD_DIR/profile.mobileprovision" "$APP/embedded.mobileprovision"

  IDENTITY="${IOS_SIGN_IDENTITY:-}"
  if [ -z "$IDENTITY" ]; then
    IDENTITY="$(security find-identity -v -p codesigning "$KC" | awk -F'"' '/Apple (Development|Distribution)/ {print $2; exit}')"
  fi
  echo "  identity: ${IDENTITY:-<không tìm thấy>}"
  if [ -n "$IDENTITY" ]; then
    codesign --force --sign "$IDENTITY" --keychain "$KC" --timestamp=none \
      --entitlements "$BUILD_DIR/entitlements.plist" "$APP"
    codesign --verify --deep --strict "$APP" && echo "  codesign verify OK"
  else
    echo "  CANH BAO: khong tim thay identity -> chuyen sang ad-hoc"
    SIGN_MODE="adhoc"
  fi

  # team id trong hồ sơ phải khớp bundle id
  PROFILE_APPID="$($PB -c 'Print :Entitlements:application-identifier' "$BUILD_DIR/decoded.plist" 2>/dev/null || true)"
  echo "  profile app-id: ${PROFILE_APPID:-?}"
  echo "  bundle id      : $BUNDLE_ID"
fi

if [ "$SIGN_MODE" = "adhoc" ]; then
  echo "-- ký ad-hoc (IPA unsigned cho Sideloadly/AltStore) --"
  # ad-hoc chỉ cần binary + bundle hợp lệ; ký từ trong ra ngoài
  find "$APP" -type f -perm -u+x -not -name "$BIN" -exec codesign --force --sign - {} \; 2>/dev/null || true
  codesign --force --sign - --timestamp=none "$APP"
  codesign --verify --deep --strict "$APP" && echo "  codesign verify OK (adhoc)"
fi

# ---------- 5. zip thành .ipa ----------
mkdir -p "$OUT_DIR"
IPA="$OUT_DIR/CasioEmu.ipa"
rm -f "$IPA"
(cd "$BUILD_DIR" && zip -qry "$IPA" Payload)
ls -lh "$IPA"
echo "-- IPA contents --"
unzip -l "$IPA" | sed -n '1,40p'
echo "-- kich thuoc tong --"
du -sh "$APP"

# ghi thông tin phiên bản
{
  echo "CasioEmu.ipa — CASIO EMU (WKWebView + CasioEmuMsvc/casio-emu-rs WASM)"
  echo "built     : $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "version   : $VERSION ($BUILD_NUMBER)"
  echo "bundle id : $BUNDLE_ID"
  echo "min iOS   : $MIN_IOS"
  echo "sign      : $SIGN_MODE"
  echo "source    : $(git -C "$ROOT" rev-parse HEAD 2>/dev/null || echo unknown)"
  echo "note      : KHONG kem ROM CASIO. Nguoi dung tu nap rom.bin."
  echo "license   : GPL-3.0-or-later (casio-emu-rs + CasioEmuMsvc)"
  echo "core      : mac dinh CasioEmuMsvc (muot); giu casio-emu-rs cho launcher/RAM"
} > "$OUT_DIR/VERSION.txt"
cat "$OUT_DIR/VERSION.txt"
echo "== done: $IPA =="
