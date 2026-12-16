// adapter.test.mjs — kiểm tra lõi mượt (CasioEmuMsvc) trong Node.
//   node lab/emu/cem/adapter.test.mjs
// Cần ROM thật: CASIO_ROM_580 / CASIO_ROM_880 (mặc định /tmp/rom580.bin, /tmp/rom880.bin).
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
let pass = 0; const fails = [];
const ok = (c, n) => c ? (pass++, console.log("  ✓ " + n)) : (fails.push(n), console.log("  ✗ " + n));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ink = (buf) => { let n = 0; for (const v of buf) if (v) n++; return n; };

globalThis.CasioEmuCoreModule = require(join(HERE, "CasioEmuCore.js"));
const adapter = await import("./adapter.js");
const opts = { locateFile: (p) => join(HERE, p), wasmBinary: readFileSync(join(HERE, "CasioEmuCore.wasm")) };

const rom580 = process.env.CASIO_ROM_580 || "/tmp/rom580.bin";
const rom880 = process.env.CASIO_ROM_880 || "/tmp/rom880.bin";

if (existsSync(rom580)) {
  const s = await adapter.createEmu(new Uint8Array(readFileSync(rom580)), "fx580vnx", opts);
  ok(s.modelName().includes("580"), "580: model " + s.modelName());
  await s.boot();
  ok(ink(Uint8Array.from(s.render())) > 5, "580: boot ra màn hình (" + ink(Uint8Array.from(s.render())) + " điểm)");
  ok(s.lcd.width === 192 && s.lcd.height === 64, "580: LCD 192x64 (khung lõi + hàng trạng thái)");
  /* 10 lần bấm "1": đo bằng mực lớn nhất qua vài khung (con trỏ nhấp nháy nên
     mực dao động). So sánh bấm RẤT NHANH với bấm chậm: bằng nhau tức là không
     mất phím nào. */
  const maxInk = async (n = 8) => {
    let m = 0;
    for (let i = 0; i < n; i++) { m = Math.max(m, ink(Uint8Array.from(s.render()))); await sleep(400); }
    return m;
  };
  const typeTen = async (gap) => {
    s.press(0x04, 0x10); await sleep(200); s.release(); await sleep(500);   // AC
    for (let i = 0; i < 10; i++) { s.press(0x01, 0x01); await sleep(40); s.release(); await sleep(gap); }
    await sleep(2500);                                                      // hàng đợi phím chạy hết
    return maxInk();
  };
  const fast = await typeTen(60);
  const slow = await typeTen(320);
  ok(fast === slow && fast > 200, "580: 10 lần bấm NHANH cho đúng 10 ký tự (mực " + fast + " = bấm chậm " + slow + ")");
  s.destroy();
} else {
  console.log("  (bỏ qua 580: không có " + rom580 + ")");
}

if (existsSync(rom880)) {
  const s = await adapter.createEmu(new Uint8Array(readFileSync(rom880)), "fx880btg", opts);
  ok(s.modelName().includes("880"), "880: model " + s.modelName());
  await s.boot();
  const home = Uint8Array.from(s.render());
  ok(ink(home) > 1000, "880: boot ra HOME (" + ink(home) + " điểm)");
  const K = (ki, ko) => adapter.toKiko(ki, ko);
  ok(K(0x40, 0x10) === 0x46 && K(0x04, 0x01) === 0x02 && adapter.toKiko(0, 0) === 0xff,
     "880: mã kiko đúng (RIGHT=0x46, 7=0x02, ON=0xff)");
  // RIGHT hai lần: mỗi lần phải đổi màn hình (lõi cũ chỉ ăn lần đầu)
  const dif = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; };
  s.press(0x40, 0x10); await sleep(60); s.release(); await sleep(400);
  const one = Uint8Array.from(s.render());

  ok(dif(home, one) > 50, "880: RIGHT lần 1 đổi màn hình (" + dif(home, one) + " điểm)");
  s.press(0x40, 0x10); await sleep(60); s.release(); await sleep(400);
  const two = Uint8Array.from(s.render());

  ok(dif(one, two) > 50, "880: RIGHT lần 2 VẪN ăn (" + dif(one, two) + " điểm)");
  s.destroy();
} else {
  console.log("  (bỏ qua 880: không có " + rom880 + ")");
}

console.log("\n" + pass + " pass, " + fails.length + " fail");
if (fails.length) { for (const f of fails) console.log("  - " + f); process.exit(1); }
process.exit(0);
