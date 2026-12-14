// runner.js — lop dieu khien emulator nX-U8/100 (casio-emu-rs WASM) de
// nap va chay "game RAM" (ROP payload) cua fx-580VN X.
//
// Module nay khong phu thuoc DOM: dung duoc ca trong trinh duyet (play.html)
// va trong Node (de tu kiem tra). Khong nhung ROM: nguoi dung tu nap rom.bin.
//
// Cach chay DUNG (da kiem chung tren rom CY-298A thuc te trong sandbox):
//   1. Boot firmware toi man hinh menu (2 trieu buoc).
//   2. Ghi payload (backup) vao 0xE9E0 va launcher PDF (76 byte) vao 0xD180
//      — dung vung nhap lenh PRGM tren may that.
//   3. Bam phim [=] (EXE) va GIU ~ vai tram buoc: firmware chay launcher,
//      launcher copy payload 0xE9E0 -> 0xD730 (0x3FE byte) roi nhay vao.
//      Ket qua: 0xD139 thanh 1 (chon buffer hien thi F800) va game tu vong lap.
//   4. Payload tu render + doc phim (getkey) + tu copy lai chinh no moi vong
//      (~50.000 buoc/vong tren emulator). Tha phim bat ky luc nao deu duoc
//      latched vao F040 va dug vao vong quet ke tiep.

import init, { Emulator, key_table_json } from "./pkg/casio_emu_web.js";

/** Pha cua may sau khi nap ROM. */
export const PHASE = {
  EMPTY: "empty",       // chua co ROM (hoac vua reset)
  BOOTED: "booted",     // firmware da boot len menu
  RUNNING: "running",   // payload ROP dang chay
  STALLED: "stalled",   // CPU dung (gap lenh la)
};

/** Dia chi trong RAM cua fx-580VN X (HW_CLASSWIZ: 0xD000-0xEFFF). */
export const FX580VNX = {
  ramBase: 0xD000,
  ramSize: 0x2000,
  payloadOrg: 0xE9E0,   // noi launcher PDF lay ban backup cua payload
  execBase: 0xD730,     // launcher copy payload toi day roi nhay vao
  launcherBase: 0xD180, // vung nhap chuong trinh (PRGM) tren may that
  pivot: 0x20D64,       // gadget `pop pc` (8E F2) trong ROM CY-298A
  displaySel: 0xD139,   // 0 -> E3D4, !=0 -> F800 (buffer hien thi; renderer doc F800)
  screenMode: 0xF031,   // SFR SCREEN_MODE: (gia tri & 7) == 5 => renderer ve
  vram: 0xF800,
  exeKey: { ki: 1, ko: 0x40 }, // phim "=" / EXE (getkey: F040=0xFE, F046=0x40)
};

/** Launcher PDF goc 76 byte (giong `lab/sample/flappy-launcher.hex`).
 *  Trigger `FD 20 30 30` + copy 0xE9E0 -> 0xD730 (0x3FE = 1022 byte) roi nhay
 *  vao 0xD730. Launcher nay la thu that su chay tren firmware: payload tu vong
 *  lap duoc vi no tu copy lai chinh no moi vong. */
export const COMMON_LAUNCHER_HEX =
  "fd 20 30 30 30 30 30 30 e0 e9 30 d7 24 d7 34 7b 31 30 d4 e3 30 fe 16 74 31 " +
  "fd 3a 9d 30 fe 01 01 74 89 31 fe 08 ea 32 d7 30 30 d4 76 31 30 74 89 31 30 " +
  "ba ea d4 76 31 30 e0 a0 30 30 fe 03 a8 a8 30 fe 02 e2 30 30 87 34 30 2c 35 36";

export const COMMON_LAUNCHER_LEN = 0x3FE; // 1022 byte: do dai launcher PDF copy

let wasmReady = null;

/**
 * Khoi tao module WASM (goi nhieu lan ok).
 * Trong trinh duyet: init() tu tai casio_emu_web_bg.wasm canh file JS.
 * Trong Node: truyen `wasm` la duong dan/byte cua file .wasm.
 */
export async function initEmu(opts = {}) {
  if (!wasmReady) {
    wasmReady = opts.wasm ? init({ module_or_path: opts.wasm }) : init();
  }
  await wasmReady;
  return { Emulator, key_table_json };
}

function hexBytes(text) {
  const clean = String(text).replace(/[^0-9a-fA-F]/g, "");
  const out = new Uint8Array(clean.length >> 1);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.substr(i * 2, 2), 16);
  }
  return out;
}

/** Doc file .hex (cac cap hex, co the co khoang trang/xuong dong) thanh byte. */
export function parseHex(text) {
  return hexBytes(text);
}

/**
 * Tao emulator voi ROM nguoi dung tu nap.
 * @param {Uint8Array} romBytes  ROM fx-580VN X (CY-298A, 256 KB)
 * @param {string} [modelId]     mac dinh "fx580vnx"
 */
export async function createEmu(romBytes, modelId = "fx580vnx", opts = {}) {
  const mod = await initEmu(opts);
  const rom = romBytes instanceof Uint8Array ? romBytes : new Uint8Array(romBytes);
  if (rom.length < 0x10000) {
    throw new Error("ROM qua ngan (" + rom.length + " byte). Can ROM fx-580VN X 256 KB.");
  }
  const emu = mod.Emulator.new_with_model(rom, modelId);
  return new Session(emu, rom);
}

/** Mot phien lam viec voi emulator. */
export class Session {
  constructor(emu, rom) {
    this.emu = emu;
    this.rom = rom;
    this.phase = PHASE.EMPTY;
    this.booted = false;
    this.lastCycles = 0;
    this.stalls = 0;
    this.payloadCopied = false;
    this.launched = false;
    this.lcd = {
      width: emu.lcd_width(),
      height: emu.lcd_height(),
    };
    // Core WASM da duoc patch mask bit 0 cua PC khi fetch chua?
    // (patch_lib.py -> src/cpu.rs Cpu::fetch). Do 1 lan, khong doan.
    this.oddPcFixed = this._probeOddPcMask();
  }

  modelName() { return this.emu.model_name(); }
  modelId() { return this.emu.model_id(); }

  /** Do xem core WASM co tu mask PC le khi fetch khong (giong CasioEmuX).
   *  Core build lai tu patch_lib.py (src/cpu.rs) co `has_odd_pc_mask()` -> true.
   *  Core cu thi thu fetch tai dia chi le 0x9F7B: core da patch se mask ve
   *  0x9F7A (NOP) va PC sau buoc = 0x9F7C; core goc doc nua lenh -> lenh la ->
   *  PC giu nguyen 0x9F7B. Tra ve true/false va khoi phuc PC/SP. */
  _probeOddPcMask() {
    if (typeof this.emu.has_odd_pc_mask === "function") {
      try { if (this.emu.has_odd_pc_mask()) return true; } catch (e) { /* do tiep */ }
    }
    const q = this.emu.get_pc();
    const csr = q[0] & 0x0f;
    const pc = q[1] | (q[2] << 8);
    const sp = this.emu.get_sp();
    try {
      const odd = (csr << 16) | 0x9F7B;
      this.emu.set_pc(odd);
      this.emu.step(1);
      const r = this.emu.get_pc();
      const after = ((r[0] & 0x0f) << 16) | (r[1] | (r[2] << 8));
      return after === ((csr << 16) | 0x9F7C);
    } catch (e) {
      return false;
    } finally {
      this.emu.set_pc((csr << 16) | pc);
      this.emu.set_sp(sp);
    }
  }

  /** Boot firmware toi menu (chay theo tung khoi de khong treo UI). */
  boot(totalSteps = 2000000, chunk = 200000) {
    let done = 0;
    while (done < totalSteps) {
      const n = Math.min(chunk, totalSteps - done);
      this.emu.step(n);
      done += n;
    }
    this.phase = PHASE.BOOTED;
    this.booted = true;
    this.lastCycles = this.emu.cycles();
    return this.emu.cycles();
  }

  /** Bo qua boot: giu trang thai vua reset (chi de test/chan doan; KHONG
   *  chay duoc game — launcher can firmware da boot). */
  skipBoot() {
    this.phase = PHASE.BOOTED;
    this.booted = false;
    this.lastCycles = this.emu.cycles();
  }

  /**
   * Chay 1 buoc (1 lenh CPU) — mask PC le truoc khi fetch neu core chua patch.
   * Core da patch (oddPcFixed) thi day la `emu.step(1)` thuan.
   */
  _stepOne() {
    if (!this.oddPcFixed) {
      const q = this.emu.get_pc();
      const csr = q[0] & 0x0f;
      const pc = q[1] | (q[2] << 8);
      if (pc & 1) this.emu.set_pc((csr << 16) | (pc & ~1));
    }
    this.emu.step(1);
  }

  /** Chay n buoc: core da patch thi goi thang emu.step(n) (nhanh), core cu
   *  thi mask PC le tung buoc. */
  _stepN(n) {
    if (this.oddPcFixed) {
      this.emu.step(n);
    } else {
      for (let i = 0; i < n; i++) this._stepOne();
    }
  }

  /**
   * Nap payload + launcher roi kich hoat nhu tren may that:
   * payload -> 0xE9E0 (ban backup), launcher -> 0xD180 (vung nhap PRGM),
   * bam va giu phim [=] cho firmware chay launcher (copy 0xE9E0 -> 0xD730
   * 0x3FE byte) roi nhay vao payload.
   *
   * @param {Uint8Array} payloadBytes  ROP chain (<= 1022 byte)
   * @param {object} [opts]
   * @param {Uint8Array} [opts.launcher]  launcher (mac dinh launcher PDF 76B)
   * @param {boolean} [opts.bootIfNeeded=true]
   * @returns {{steps:number, launched:boolean, d139:number}}
   */
  launch(payloadBytes, opts = {}) {
    const {
      launcher = hexBytes(COMMON_LAUNCHER_HEX),
      bootIfNeeded = true,
      holdSteps = 800,
      waitSteps = 300000,
    } = opts;
    const data = payloadBytes instanceof Uint8Array ? payloadBytes : new Uint8Array(payloadBytes);
    if (!data.length) throw new Error("Payload rong.");
    if (data.length > COMMON_LAUNCHER_LEN) {
      throw new Error("Payload " + data.length + " byte > " + COMMON_LAUNCHER_LEN +
        " byte: launcher PDF chi copy 0x3FE byte.");
    }
    if (!this.booted) {
      if (!bootIfNeeded) throw new Error("Can boot firmware truoc khi chay launcher.");
      this.boot();
    }
    this.emu.poke_block(FX580VNX.payloadOrg, data);
    this.emu.poke_block(FX580VNX.launcherBase, launcher);

    // Bam va giu "=" (EXE). Nha phim qua som (truoc ~600 buoc) thi firmware
    // chua kip thuc thi lenh nhap -> khong chay. Giu toi khi co phan hoi
    // (D139 != 0), roi cho launcher copy xong payload sang 0xD730.
    // Launcher copy 0x3FE byte, ~123k buoc sau khi bam "=".
    const exe = FX580VNX.exeKey;
    const base = FX580VNX.execBase;
    // Byte khac 0 cuoi cung cua payload (byte 0 o cuoi payload de nham voi RAM
    // chua ghi; launcher copy tuan tu tung byte nen phai doi byte nay).
    let last = data.length - 1;
    while (last > 0 && data[last] === 0) last--;
    const copied = () => {
      if (this.emu.peek_data(base) !== data[0]) return false;
      if (this.emu.peek_data(base + 1) !== data[1]) return false;
      if (this.emu.peek_data(base + last) !== data[last]) return false;
      return true;
    };
    this.emu.press(exe.ki, exe.ko);
    let steps = 0;
    const chunk = 50;
    while (steps < holdSteps) {
      const n = Math.min(chunk, holdSteps - steps);
      this._stepN(n);
      steps += n;
    }
    let d139 = this.emu.peek_data(FX580VNX.displaySel);
    let done = copied();
    while (steps < waitSteps && !(d139 !== 0 && done)) {
      this._stepN(chunk);
      steps += chunk;
      d139 = this.emu.peek_data(FX580VNX.displaySel);
      if (d139 !== 0) done = copied();
    }
    this.emu.release();
    this.payloadCopied = done;
    this.launched = d139 !== 0 && done;
    this.phase = this.launched ? PHASE.RUNNING : PHASE.BOOTED;
    this.lastCycles = this.emu.cycles();
    this.stalls = 0;
    return { steps, launched: this.launched, d139, copied: done };
  }

  /** Chay tiep mot khoi buoc; tra ve trang thai. */
  step(n = 12000) {
    const before = this.emu.cycles();
    // Core goc chua mask PC le: phai mask tung buoc (cham hon nhieu).
    this._stepN(n);
    const after = this.emu.cycles();
    if (after === before && this.phase === PHASE.RUNNING) {
      this.stalls += 1;
      if (this.stalls >= 3) this.phase = PHASE.STALLED;
    } else {
      this.stalls = 0;
      if (this.phase === PHASE.STALLED) this.phase = PHASE.RUNNING;
    }
    this.lastCycles = after;
    return this.phase;
  }

  press(ki, ko) { this.emu.press(ki, ko); }
  release() { this.emu.release(); }
  reset() {
    this.emu.reset();
    this.phase = PHASE.EMPTY;
    this.booted = false;
    this.payloadCopied = false;
    this.launched = false;
  }

  /** Trang thai hien thi cho UI. */
  status() {
    const p = this.emu.get_pc();
    const csr = p[0] & 0x0f;
    const pc = p[1] | (p[2] << 8);
    return {
      phase: this.phase,
      csr,
      pc,
      addr: (csr << 16) | pc,
      sp: this.emu.get_sp(),
      cycles: this.emu.cycles(),
      psw: this.emu.psw(),
      screenMode: this.emu.peek_data(FX580VNX.screenMode),
      d139: this.emu.peek_data(FX580VNX.displaySel),
      launched: this.launched,
      oddPcFixed: this.oddPcFixed,
    };
  }

  /** Anh LCD: Uint8Array width*height, 1 = diem sang. */
  render() {
    return this.emu.render();
  }

  /** Doc 1 byte data space (debug). */
  peek(addr) { return this.emu.peek_data(addr); }

  /** Dump VRAM thanh chuoi hex (debug). */
  vramHex(bytes = 16) {
    const out = [];
    for (let i = 0; i < bytes; i++) {
      out.push(this.emu.peek_data(FX580VNX.vram + i).toString(16).padStart(2, "0"));
    }
    return out.join(" ");
  }
}

/** Danh sach phim cua model hien tai (JSON tu WASM). */
export async function keys(opts = {}) {
  const mod = await initEmu(opts);
  return JSON.parse(mod.key_table_json());
}
