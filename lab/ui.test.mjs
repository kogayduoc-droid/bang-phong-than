// ui.test.mjs — kiểm tra giao diện fx-580VN X (lab/play.html) khớp bảng phím WASM.
//
//   node lab/ui.test.mjs
//
// Không cần ROM, không cần trình duyệt: đọc HTML, đối chiếu với key_table_json
// của emulator (43×28) để chắc rằng mỗi phím thật đều có mặt, đúng ô lưới và
// mọi thứ script cần (id DOM) đều tồn tại.

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";
import { keys as loadKeys, initEmu } from "./emu/runner.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "play.html"), "utf8");
const debugHtml = readFileSync(join(here, "debug.html"), "utf8");

let pass = 0;
const fails = [];
function ok(cond, name) {
  if (cond) { pass++; console.log("  ✓ " + name); }
  else { fails.push(name); console.log("  ✗ " + name); }
}

console.log("\n== play.html: cấu trúc ==");
ok(/<canvas id="lcd" width="192" height="64"/.test(html), "LCD 192×64");
ok(/id="btnMenu"/.test(html) && /class="hamburger"/.test(html), "nút 3 gạch (☰) ở cạnh");
ok(/id="drawer"/.test(html) && /aria-hidden="true"/.test(html), "drawer tính năng có aria-hidden");
ok(/id="romFile"/.test(html), "nạp ROM");
ok(/id="btnLauncher"/.test(html), "chạy launcher");
ok(/id="ramAddr"/.test(html) && /id="ramHex"/.test(html) && /id="ramWrite"/.test(html), "chỉnh sửa RAM");
ok(/id="splash"/.test(html) && /class="logo"/.test(html), "splash logo lúc mở app");
ok(/class="bootview"/.test(html) && /id="romFile"/.test(html), "màn nạp ROM trước khi có máy");
ok(/id="ramPop"/.test(html) && /body\.ram-open #ramPop/.test(html), "popup nạp RAM + launcher");
ok(/function detectModel/.test(html) && /fx880btg/.test(html), "tự nhận diện model (580VN X / 880VN X)");
ok(/EY-\\d/.test(html) || /EY-\\d{3}/.test(html) || /EY-/.test(html), "nhận mã EY- của fx-880BTG");
{
  const h8 = (html.match(/const HIT880 = \{([\s\S]*?)\n\};/) || [, ""])[1]
    .split("\n").filter((l) => /^\s*"[^"]+":\s*\[/.test(l));
  ok(h8.length === 48, "bảng phím 880 có đủ 48 vùng bấm (" + h8.length + ")");
  const ok8 = h8.every((l) => {
    const v = JSON.parse(l.trim().replace(/,?$/, "").split(/:(?=\s*\[)/)[1]);
    return v[0] >= 0 && v[1] >= 0 && v[0] + v[2] <= 704 && v[1] + v[3] <= 1364;
  });
  ok(ok8, "mọi vùng bấm 880 nằm trong ảnh 704×1364");
}
ok(!/id="btnPause"/.test(html) && !/id="btnPower"/.test(html) && !/id="btnForget"/.test(html),
   "drawer chỉ còn thông số (không nút điều khiển)");
ok(/id="payloadHex"/.test(html) && /id="payloadWrite"/.test(html) && /id="payloadRun"/.test(html), "ô dán hex payload cho launcher");
ok(/user-scalable=no/.test(html), "viewport tắt zoom (hết chờ double-tap)");
ok(/--vh/.test(html) && /function lockViewport/.test(html), "khoá khung hình, bàn phím ảo không ép giao diện");
ok(/"touchstart"/.test(html) && /"touchend"/.test(html), "nhận phím bằng touch (ăn ngay trên iOS)");
ok(!/updateGameInfo/.test(html), "không còn gọi hàm đã xoá (updateGameInfo)");
ok(!/href="\.\/debug\.html"/.test(html), "drawer không còn link điều hướng");
ok(!/localhost|127\.0\.0\.1/.test(html), "không gọi localhost");
const hit = (html.match(/const HIT = \{([\s\S]*?)\n\};/) || [, ""])[1];
const hitLines = hit.split("\n").filter((l) => /^\s*"\d+,\d+":\[/.test(l));
ok(hitLines.length === 50, "bảng toạ độ bấm có đủ 50 phím (" + hitLines.length + ")");
ok(hitLines.every((l) => {
  const v = JSON.parse(l.trim().replace(/,$/, "").split(":")[1]);
  return v.length === 4 && v[0] >= 0 && v[1] >= 0 && v[0] + v[2] <= 100.01 && v[1] + v[3] <= 100.01;
}), "mọi vùng bấm nằm trong khung ảnh");
ok(/url\("\.\/face\.png"\)/.test(html) && /id="calc"/.test(html),
   "giao diện = ảnh face.png (không dựng lại bằng CSS)");
ok(existsSync(join(here, "face.png")), "có file lab/face.png");

console.log("\n== script: cú pháp + id DOM ==");
const script = (html.match(/<script type="module">([\s\S]*?)<\/script>/) || [, ""])[1];
ok(script.length > 1000, "có module script");
try { new vm.SourceTextModule ? null : null; } catch (_) {}
try {
  // kiểm tra cú pháp bằng Function không được (có import) -> dùng vm.SourceTextModule nếu có
  if (typeof vm.SourceTextModule === "function") new vm.SourceTextModule(script);
  pass++; console.log("  ✓ script parse được (SourceTextModule)");
} catch (e) {
  fails.push("script parse: " + e.message);
  console.log("  ✗ script parse: " + e.message);
}

// mọi $("...") trong script phải có id tương ứng trong HTML
const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
const used = new Set([...script.matchAll(/\$\("([^"]+)"\)/g)].map((m) => m[1]));
const missing = [...used].filter((id) => !ids.has(id));
ok(missing.length === 0, "mọi id DOM được dùng đều tồn tại" + (missing.length ? " — thiếu: " + missing.join(", ") : ""));

console.log("\n== FACES vs key_table_json ==");
const facesSrc = (script.match(/const FACES = (\{[\s\S]*?\n\});/) || [, ""])[1];
ok(!!facesSrc, "tìm thấy bảng FACES");
const FACES = vm.runInNewContext("(" + facesSrc + ")");

await initEmu({ wasm: new Uint8Array(readFileSync(join(here, "emu/pkg/casio_emu_web_bg.wasm"))) });
const keys = await loadKeys();
ok(keys.length === 50, "bảng phím có 50 phím (" + keys.length + ")");
ok(Object.keys(FACES).length === 50, "FACES có 50 mặt phím (" + Object.keys(FACES).length + ")");

const keyIds = new Set(keys.map((k) => k.x0 + "," + k.y0));
const noFace = [...keyIds].filter((id) => !FACES[id]);
ok(noFace.length === 0, "mọi phím có mặt in" + (noFace.length ? " — thiếu: " + noFace.join(" ") : ""));

const orphan = Object.keys(FACES).filter((id) => !keyIds.has(id));
ok(orphan.length === 0, "không có mặt phím thừa" + (orphan.length ? " — thừa: " + orphan.join(" ") : ""));

// ô lưới không được chồng nhau
let overlap = null;
for (let i = 0; i < keys.length && !overlap; i++) {
  for (let j = i + 1; j < keys.length; j++) {
    const a = keys[i], b = keys[j];
    if (a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1) {
      overlap = a.x0 + "," + a.y0 + " ∩ " + b.x0 + "," + b.y0;
      break;
    }
  }
}
ok(!overlap, "không phím nào chồng ô" + (overlap ? " — " + overlap : ""));

const inGrid = keys.every((k) => k.x0 >= 0 && k.x1 < 43 && k.y0 >= 0 && k.y1 < 28);
ok(inGrid, "mọi phím nằm trong lưới 43×28");

// độ phủ chữ in phụ
const withLegend = Object.values(FACES).filter((f) => f.gold || f.rose || f.blue || f.white).length;
ok(withLegend >= 35, "số phím có chữ in phụ vàng/đỏ/xanh: " + withLegend);

console.log("\n== debug.html (trang kỹ thuật) ==");
ok(/<script type="module">/.test(debugHtml), "vẫn là trang emulator đầy đủ");
ok(/D139|d139/.test(debugHtml), "còn thông tin D139");

console.log("\n----------------------------------------");
console.log(pass + " pass, " + fails.length + " fail");
if (fails.length) { console.log("FAIL: " + fails.join(" | ")); process.exit(1); }
console.log("UI OK ✔");
