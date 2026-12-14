// runner.test.mjs — tự kiểm tra lớp điều khiển emulator bằng Node.
//
//   node lab/emu/runner.test.mjs
//
// Phần 1 (không cần ROM): parse hex, cấu trúc ROP chain, launcher, bảng phím.
// Phần 2 (nếu có ROM): chỉ chạy khi đặt biến môi trường CASIO_ROM=/duong/dan/rom.bin
//   (không có ROM trong repo vì ROM là firmware có bản quyền của CASIO).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  initEmu, createEmu, parseHex, PHASE, FX580VNX, COMMON_LAUNCHER_HEX, COMMON_LAUNCHER_LEN,
} from "./runner.js";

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
const launcherHex = parseHex(fs.readFileSync(path.join(here, "../sample/flappy-launcher.hex"), "utf8"));
check("parseHex ra 768 byte", payload.length === 768, String(payload.length));
check("word đầu = setlr_pc 0x308D0", payload[0] === 0xD0 && payload[1] === 0x08 && payload[2] === 0x33 && payload[3] === 0x30,
      [...payload.slice(0, 4)].map(b => b.toString(16)).join(" "));
check("word 2 (buffer_clear) = 0x08C60", payload[4] === 0x60 && payload[5] === 0x8C, "");
check("launcher PDF 76 byte", launcherHex.length === 76, String(launcherHex.length));
check("launcher nhúng == launcher PDF", JSON.stringify([...parseHex(COMMON_LAUNCHER_HEX)]) === JSON.stringify([...launcherHex]));
check("launcher copy 0x3FE byte", COMMON_LAUNCHER_LEN === 0x3FE && payload.length <= COMMON_LAUNCHER_LEN);

const mod = await initEmu({ wasm: wasmBytes });
check("WASM khởi tạo được", !!mod.Emulator);
const keys = JSON.parse(mod.key_table_json());
check("bảng phím có 50 phím", keys.length === 50, String(keys.length));
check("có phím UP", keys.some(k => k.label === "UP"));
check("có phím = (EXE)", keys.some(k => k.label === "=" && k.ki === FX580VNX.exeKey.ki && k.ko === FX580VNX.exeKey.ko));
check("mọi phím có toạ độ lưới hợp lệ", keys.every(k =>
  k.x0 >= 0 && k.y0 >= 0 && k.x1 > k.x0 && k.y1 > k.y0 && k.x1 <= 43 && k.y1 <= 28));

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
  console.log("     core odd-PC mask: " + s.oddPcFixed +
              (s.oddPcFixed ? "" : " (core cũ — runner tự mask từng bước, chậm hơn)"));

  // Boot firmware rồi chạy launcher như trên máy thật.
  s.boot(2000000, 200000);
  const boot = s.status();
  check("boot xong tới menu (PC 0x9F7A)", boot.addr === 0x9F7A, "0x" + boot.addr.toString(16));
  check("sau boot D139 = 0", boot.d139 === 0, String(boot.d139));

  const res = s.launch(payload);
  check("launcher chạy (D139 = 1)", res.launched && res.d139 === 1, JSON.stringify(res));
  check("payload nằm ở 0xE9E0", s.peek(FX580VNX.payloadOrg) === payload[0]);
  check("launcher nằm ở 0xD180", s.peek(FX580VNX.launcherBase) === launcherHex[0]);
  check("phần đầu payload đã copy sang 0xD730", s.peek(FX580VNX.execBase) === payload[0] && s.peek(0xD732) === payload[2]);

  // Chạy game: phải vẽ được màn hình và lặp nhiều vòng (không dừng sau 1 frame).
  let renders = 0;
  const renderAddrs = new Set([0x9470, 0x947E]);
  for (let i = 0; i < 60; i++) {
    // mỗi khối 12k bước; đếm số lần PC đi qua render (0x9470/0x947E)
    if (s.oddPcFixed) {
      // core đã patch: step thô nhanh, chỉ kiểm tra điểm dừng
      s.emu.step(12000);
    } else {
      for (let k = 0; k < 12000; k++) {
        const q = s.emu.get_pc();
        const pc = q[1] | (q[2] << 8);
        if (pc & 1) s.emu.set_pc(((q[0] & 0x0f) << 16) | (pc & ~1));
        const full = ((q[0] & 0x0f) << 16) | (pc & ~1);
        if (renderAddrs.has(full)) renders++;
        s.emu.step(1);
      }
      s.lastCycles = s.emu.cycles();
    }
    if (!s.oddPcFixed) continue;
  }
  let lit = 0;
  const px = s.render();
  for (const v of px) if (v) lit++;
  const st = s.status();
  check("CPU không dừng (phase running)", st.phase === PHASE.RUNNING, st.phase);
  check("màn hình có pixel sáng (game đã vẽ)", lit > 100, "lit=" + lit);
  check("vẫn ở chế độ hiển thị F800 (D139 != 0)", st.d139 !== 0, String(st.d139));
  console.log("     sau khi chạy: PC=0x" + st.addr.toString(16).toUpperCase() +
              " SP=0x" + st.sp.toString(16).toUpperCase() + " lit=" + lit +
              " cycles=" + Math.round(st.cycles) + (s.oddPcFixed ? "" : " renders=" + renders));
}

console.log("\n" + pass + " pass, " + fail + " fail");
process.exit(fail ? 1 : 0);
