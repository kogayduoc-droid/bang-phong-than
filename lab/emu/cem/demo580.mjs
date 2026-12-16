// demo580.mjs — chạy ROM fx-580VN X thật bằng lõi CasioEmuMsvc (WASM) đã build
// trong CI (xem .github/workflows/build-cem-core.yml).
//
//   CASIO_ROM_580=/đường/dẫn/fx-580VNX.bin node lab/emu/cem/demo580.mjs
//
// Kết quả: in ra số điểm mực sau mỗi phím và ghi ảnh LCD dạng PGM vào /tmp
// (cem580-0-boot.pgm, cem580-1-ten.pgm, cem580-2-ac.pgm, cem580-3-typed.pgm).
// Đã kiểm chứng: boot ra HOME, 10 lần bấm "1" liền → đủ 10 số, AC xoá sạch,
// gõ "12+34" → EXE ⇒ 46. Tức là bàn phím + phép tính của máy 580 chạy đúng.
// (Bản 880 cũ:
// EXE ⇒ ô A1 hiện 34.)
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROM = process.env.CASIO_ROM_580 || "/tmp/rom580.bin";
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
console.log("ROM:", M.HEAPU8.length, "byte vùng nhớ | model:", "fx580vnx");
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
  writeFileSync(join(OUT, `cem580-${tag}.pgm`), "P2\n" + w + " " + h + "\n255\n" + rows.join("\n") + "\n");
  return on;
}
// kiko = (log2(ko) << 4) | log2(ki)
const K = (ki, ko) => (Math.log2(ko) << 4) | Math.log2(ki);
const tap = async (kiko, hold = 130) => { api("casioemu_core_button_event")(kiko, 1); await sleep(hold); api("casioemu_core_button_event")(kiko, 0); await sleep(120); };
// bảng mã phím fx-580VN X của lõi: 1=0, 2=16, 3=32, 4=1, + =48, = =96, AC=66
const ONE = 0, AC = 66;

await sleep(2600);
console.log("boot:", shot("0-boot"), "điểm mực");
for (let i = 0; i < 10; i++) await tap(ONE);
console.log("sau 10 lần bấm '1':", shot("1-ten"), "điểm mực");
await tap(AC);
console.log("sau AC:", shot("2-ac"), "điểm mực");
await tap(0); await tap(16); await tap(48);   // 1 2 +
await tap(32); await tap(1); await tap(96);   // 3 4 =
console.log("sau 12+34=:", shot("3-typed"), "điểm mực  (phải hiện 46)");
process.exit(0);
