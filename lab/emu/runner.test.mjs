// runner.test.mjs — tự kiểm tra lớp điều khiển emulator bằng Node.
//
//   node lab/emu/runner.test.mjs
//
// Phần 1 (không cần ROM): parse hex, cấu trúc ROP chain, bảng phím.
// Phần 2 (nếu có ROM): chỉ chạy khi đặt biến môi trường CASIO_ROM=/duong/dan/rom.bin
//   (không có ROM trong repo vì ROM là firmware có bản quyền của CASIO).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initEmu, createEmu, parseHex, PHASE, FX580VNX } from "./runner.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const wasmPath = path.join(here, "pkg/casio_emu_web_bg.wasm");
const wasmBytes = fs.readFileSync(wasmPath);

let pass = 0, fail = 0;
function check(name, cond, extra = "") {
  if (cond) { pass++; console.log("  ok  " + name); }
  else { fail++; console.log("  FAIL " + name + (extra ? " — " + extra : "")); }
}

// ---------- Phần 1: không cần ROM ----------
console.log("== Phần 1: không cần ROM ==");

const sampleHex = fs.readFileSync(path.join(here, "../sample/flappy.hex"), "utf8");
const payload = parseHex(sampleHex);
check("parseHex ra 768 byte", payload.length === 768, String(payload.length));
check("word đầu = setlr_pc 0x308D0", payload[0] === 0xD0 && payload[1] === 0x08 && payload[2] === 0x33 && payload[3] === 0x30,
      [...payload.slice(0, 4)].map(b => b.toString(16)).join(" "));
check("word 2 (buffer_clear) = 0x08C60", payload[4] === 0x60 && payload[5] === 0x8C, "");

const mod = await initEmu({ wasm: wasmBytes });
check("WASM khởi tạo được", !!mod.Emulator);
const keys = JSON.parse(mod.key_table_json());
check("bảng phím có 50 phím", keys.length === 50, String(keys.length));
check("có phím UP", keys.some(k => k.label === "UP"));

// Cần ROM thật mới tạo được Emulator
const romPath = process.env.CASIO_ROM;
if (!romPath || !fs.existsSync(romPath)) {
  console.log("\n== Phần 2: bỏ qua (đặt CASIO_ROM=/duong/dan/rom.bin để chạy) ==");
} else {
  console.log("\n== Phần 2: có ROM " + romPath + " ==");
  const rom = new Uint8Array(fs.readFileSync(romPath));
  const s = await createEmu(rom, "fx580vnx", { wasm: wasmBytes });
  check("model fx-580VN X", s.modelId() === "fx580vnx", s.modelId());
  check("LCD 192x64", s.lcd.width === 192 && s.lcd.height === 64);
  check("RAM base 0xD000, size 0x2000", s.emu.ram_base() === 0xD000 && s.emu.ram_size() === 0x2000);

  // Nap payload vao 0xD730 va kich hoat chain
  const n = s.injectPayload(payload, { fixWord2: true });
  check("nạp đủ 768 byte", n === 768, String(n));
  check("peek lại byte cuối khớp", s.peek(FX580VNX.execBase + 767) === payload[767]);
  check("SP = 0xD730", s.status().sp === 0xD730, "0x" + s.status().sp.toString(16));
  check("PC = gadget pop pc 0x20D64", s.status().addr === FX580VNX.pivot, "0x" + s.status().addr.toString(16));

  // Chay toi khi CPU dung (hoac het 60 khoi)
  for (let i = 0; i < 60 && s.step(20000) !== PHASE.STALLED; i++) { /* chay */ }
  const st = s.status();
  check("CPU chạy rồi dừng (stalled)", st.phase === PHASE.STALLED, st.phase);
  check("chu kỳ > 0", st.cycles > 0, String(st.cycles));
  check("SP đã đi qua chain (pop tăng SP)", st.sp > 0xD730, "0x" + st.sp.toString(16));
  console.log("     dừng tại PC=0x" + st.addr.toString(16).toUpperCase() + " SP=0x" + st.sp.toString(16).toUpperCase() + " cycles=" + Math.round(st.cycles));
}

console.log("\n" + pass + " pass, " + fail + " fail");
process.exit(fail ? 1 : 0);
