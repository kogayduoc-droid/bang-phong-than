// demo880.mjs — chạy ROM fx-880BTG thật bằng lõi CasioEmuMsvc (WASM) đã build
// trong CI (xem .github/workflows/build-cem-core.yml).
//
//   CASIO_ROM_880=/đường/dẫn/fx-880BTG.bin node lab/emu/cem/demo880.mjs
//
// Kết quả: in ra số điểm mực sau mỗi phím và ghi ảnh LCD dạng PGM vào /tmp
// (cem-0-boot.pgm, cem-1-right.pgm, cem-5-typed.pgm, cem-6-exe.pgm).
// Đã kiểm chứng: HOME → RIGHT đổi ô chọn → mở Spreadsheet → gõ "12+22" →
// EXE ⇒ ô A1 hiện 34. Tức là bàn phím và phép tính của máy 880 chạy đúng.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROM = process.env.CASIO_ROM_880 || "/tmp/rom880.bin";
const OUT = process.env.OUT_DIR || "/tmp";

const factory = createRequire(import.meta.url)(join(HERE, "CasioEmuCore.js"));
const M = await factory({ locateFile: (p) => join(HERE, p), print: () => {}, printErr: (s) => console.log("[core]", s) });
const api = (n) => M["_" + n];
const allocStr = (s) => { const p = M._malloc(s.length + 1); M.HEAPU8.set(new TextEncoder().encode(s + "\0"), p); return p; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const rom = new Uint8Array(readFileSync(ROM));
const rp = M._malloc(rom.length);
M.HEAPU8.set(rom, rp);
api("casioemu_core_set_model_id")(allocStr("fx880btg"));
const rc = api("casioemu_core_init_real_rom")(rp, rom.length, 0, 5 /* HW_CLASSWIZ_II */, 0);
if (rc !== 0) { console.log("init_real_rom lỗi", rc); process.exit(3); }
console.log("ROM:", M.HEAPU8.length, "byte vùng nhớ | model:", "fx880btg");
api("casioemu_core_start")();

function shot(tag) {
  api("casioemu_core_update_frame")();
  const w = api("casioemu_core_frame_width")(), h = api("casioemu_core_frame_height")();
  const ptr = api("casioemu_core_frame_ptr")();
  const px = M.HEAPU8.subarray(ptr, ptr + w * h * 4);
  let on = 0; const rows = [];
  for (let y = 0; y < h; y++) {
    const row = [];
    for (let x = 0; x < w; x++) { const a = px[(y * w + x) * 4 + 3]; if (a > 127) on++; row.push(a); }
    rows.push(row.join(" "));
  }
  writeFileSync(join(OUT, `cem-${tag}.pgm`), "P2\n" + w + " " + h + "\n255\n" + rows.join("\n") + "\n");
  return on;
}
// kiko = (log2(ko) << 4) | log2(ki)  — giống `button_map` trong model.lua của lõi
const K = (ki, ko) => (Math.log2(ko) << 4) | Math.log2(ki);
const tap = async (kiko, hold = 120) => { api("casioemu_core_button_event")(kiko, 1); await sleep(hold); api("casioemu_core_button_event")(kiko, 0); await sleep(250); };

await sleep(2500);
console.log("HOME:", shot("0-boot"), "điểm mực");
await tap(K(0x40, 0x10));                      // RIGHT
console.log("sau RIGHT:", shot("1-right"));
await tap(K(0x04, 0x10)); await tap(K(0x40, 0x10));   // AC, RIGHT -> Spreadsheet
await tap(K(0x40, 0x08));                      // OK
await tap(K(0x01, 0x01)); await tap(K(0x01, 0x02));   // 1 2
await tap(K(0x01, 0x08));                      // +
await tap(K(0x01, 0x02)); await tap(K(0x01, 0x02));   // 2 2
console.log("sau 12+22:", shot("5-typed"));
await tap(K(0x01, 0x40));                      // EXE
console.log("sau EXE (A1 phải = 34):", shot("6-exe"));
process.exit(0);
