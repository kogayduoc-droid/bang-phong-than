// runner.js — lop dieu khien emulator nX-U8/100 (casio-emu-rs WASM) de
// nap va chay "game RAM" (ROP payload) cua fx-580VN X.
//
// Module nay khong phu thuoc DOM: dung duoc ca trong trinh duyet (play.html)
// va trong Node (de tu kiem tra). Khong nhung ROM: nguoi dung tu nap rom.bin.

import init, { Emulator, key_table_json } from "./pkg/casio_emu_web.js";

/** Pha cua may sau khi nap ROM. */
export const PHASE = {
  EMPTY: "empty",       // chua co ROM
  BOOTED: "booted",     // firmware da boot len menu
  RUNNING: "running",   // payload ROP dang chay
  STALLED: "stalled",   // CPU dung (cho phim hoac gap lenh la)
};

/** Dia chi trong RAM cua fx-580VN X (HW_CLASSWIZ: 0xD000-0xEFFF). */
export const FX580VNX = {
  ramBase: 0xD000,
  ramSize: 0x2000,
  payloadOrg: 0xE9E0,   // noi PDF bao nap payload
  execBase: 0xD730,     // launcher chung copy payload toi day roi nhay vao
  launcherBase: 0xD180, // vung nhap chuong trinh (PRGM) tren may that
  pivot: 0x20D64,       // gadget `pop pc` (8E F2) trong ROM CY-298A
  screenMode: 0xF031,   // SFR SCREEN_MODE: 5 = dot matrix
  vram: 0xF800,
};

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
    this.lastCycles = 0;
    this.stalls = 0;
    this.payloadCopied = false;
    this.lcd = {
      width: emu.lcd_width(),
      height: emu.lcd_height(),
    };
  }

  modelName() { return this.emu.model_name(); }
  modelId() { return this.emu.model_id(); }

  /** Boot firmware toi menu (chay theo tung khoi de khong treo UI). */
  boot(totalSteps = 2000000, chunk = 200000) {
    let done = 0;
    while (done < totalSteps) {
      const n = Math.min(chunk, totalSteps - done);
      this.emu.step(n);
      done += n;
    }
    this.phase = PHASE.BOOTED;
    this.lastCycles = this.emu.cycles();
    return this.emu.cycles();
  }

  /** Bo qua boot: giu trang thai vua reset. */
  skipBoot() {
    this.phase = PHASE.BOOTED;
    this.lastCycles = this.emu.cycles();
  }

  /**
   * Nap payload ROP vao RAM va kich hoat chain.
   *
   * Mac dinh: copy payload toi 0xD730 (giong launcher chung), dat SP = 0xD730
   * roi nhay vao gadget `pop pc` (0x20D64). `fixWord2` doi word thu 3 tu
   * 0xA121 (nhu PDF) thanh 0xA120 (mid-function jump hop le) de thu.
   */
  injectPayload(payloadBytes, opts = {}) {
    const {
      base = FX580VNX.execBase,
      pivot = FX580VNX.pivot,
      fixWord2 = false,
      screenMode5 = true,
    } = opts;
    const data = payloadBytes instanceof Uint8Array ? payloadBytes : new Uint8Array(payloadBytes);
    const payload = data.slice();
    if (fixWord2) {
      for (let i = 0; i + 3 < payload.length; i += 4) {
        const addr = payload[i] | (payload[i + 1] << 8);
        if (addr === 0xA121) {
          payload[i] = 0x20;
          payload[i + 1] = 0xA1;
        }
      }
    }
    this.emu.poke_block(base, payload);
    if (screenMode5) {
      // render() cua casio-emu-rs chi ve khi SCREEN_MODE = 5 (dot matrix).
      this.emu.poke_data(FX580VNX.screenMode, 5);
    }
    this.emu.set_sp(base);
    this.emu.set_pc(pivot);
    this.phase = PHASE.RUNNING;
    this.lastCycles = this.emu.cycles();
    this.stalls = 0;
    this.payloadCopied = true;
    return payload.length;
  }

  /** Chay tiep mot khoi buoc; tra ve trang thai. */
  step(n = 20000) {
    const before = this.emu.cycles();
    this.emu.step(n);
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
    this.payloadCopied = false;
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
