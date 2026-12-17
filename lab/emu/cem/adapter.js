// adapter.js — bọc lõi CasioEmuMsvc (WASM, GPL-3.0) cho app, để nó dùng được
// y như `../runner.js` cũ: nạp ROM, bấm phím, lấy điểm ảnh LCD, reset.
//
// Vì sao dùng lõi này: lõi cũ (casio-emu-rs) chạy CPU theo từng bước gọi từ JS
// nên mỗi lần bấm phím app phải "đẩy" 45.000 chu kỳ một cách đồng bộ — trên máy
// yếu/iOS bị khựng. Lõi này chạy vòng lặp của chính nó (60 khung/giây, theo
// đồng hồ thật) nên phím ăn tự nhiên và mượt hơn.
//
// Khác biệt cần biết:
//  * Lõi là **singleton** (một emulator cho toàn trang) — tạo Session mới là
//    thay máy đang chạy.
//  * Tiến trình chạy theo thời gian thực ⇒ boot/reset phải `await`.
//  * Không có poke/peek ⇒ các tính năng launcher/game (đọc-ghi RAM) chỉ chạy
//    trên lõi cũ.
//
// File lõi nằm cùng thư mục: CasioEmuCore.js / .wasm (do CI của repo dựng ra,
// xem .github/workflows/build-cem-core.yml).

/** Hai dòng máy app hỗ trợ (hardware_id của lõi: 4 = ClassWiz, 5 = ClassWiz II). */
export const CEM_MODELS = {
  fx580vnx: { type: 4, name: "Casio fx-580VN X" },
  fx880btg: { type: 5, name: "Casio fx-880BTG" },
};

/** Có lõi mượt không (file đã được CI commit vào repo chưa). */
export function available() {
  return typeof globalThis.fetch === "function" && typeof globalThis.document !== "undefined";
}

const MIN_HOLD = 120;   // ms — đủ để firmware quét thấy phím đang giữ
const MIN_GAP = 50;     // ms — nghỉ giữa hai phím để firmware thấy phím đã nhả

let MOD = null;
let LOADING = null;

/** Tải file nhị phân bằng XHR (WKWebView không cho fetch với scheme riêng). */
function xhrBinary(url) {
  return new Promise((resolve, reject) => {
    try {
      const x = new XMLHttpRequest();
      x.open("GET", url, true);
      x.responseType = "arraybuffer";
      x.onload = () => {
        if (x.status === 200 || (x.status === 0 && x.response)) resolve(x.response);
        else reject(new Error("HTTP " + x.status + " cho " + url));
      };
      x.onerror = () => reject(new Error("không đọc được " + url));
      x.send();
    } catch (e) { reject(e); }
  });
}

/** Nạp module WASM (một lần). `opts.wasmBinary` để chạy trong app không cần fetch. */
export async function loadCore(opts = {}) {
  if (MOD) return MOD;
  if (LOADING) return LOADING;
  LOADING = (async () => {
    // Bản HTML một file gộp code thành IIFE -> không còn import.meta.url.
    let base = "";
    try { base = new URL(".", import.meta.url).href; } catch (_) { /* dùng tài nguyên nhúng sẵn */ }
    const isNode = typeof document === "undefined";
    const locateFile = opts.locateFile || ((p) => (isNode ? decodeURIComponent(new URL("./", import.meta.url).pathname) + p : base + p));
    let factory = globalThis.CasioEmuCoreModule;
    if (!factory && !base) throw new Error("thiếu CasioEmuCoreModule (bản nhúng không có glue)");
    if (!factory) {
      await new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = base + "CasioEmuCore.js";
        s.onload = () => resolve();
        s.onerror = () => reject(new Error("không tải được CasioEmuCore.js"));
        document.head.appendChild(s);
      });
      factory = globalThis.CasioEmuCoreModule;
    }
    if (!factory) throw new Error("CasioEmuCore.js không tạo được factory");
    const arg = {
      locateFile,
      print: (t) => console.log("[cem]", t),
      printErr: (t) => console.log("[cem]", t),
    };
    const embed = globalThis.__CEM_ASSETS || null;    // bản HTML một file: nhúng sẵn
    const wasmBytes = opts.wasmBinary || (embed && embed.wasm) || null;
    const dataBytes = opts.data || (embed && embed.data) || null;
    if (wasmBytes) {
      // Bản emscripten này KHÔNG đọc Module.wasmBinary nữa (nó luôn gọi
      // instantiateAsync(void 0, …)), nên phải đưa wasm qua hook instantiateWasm.
      arg.wasmBinary = wasmBytes;                       // cho bản glue cũ
      arg.instantiateWasm = (imports, success) => {
        WebAssembly.instantiate(wasmBytes, imports)
          .then((res) => success(res.instance, res.module))
          .catch((err) => { console.error("[cem] instantiateWasm:", err); throw err; });
        return {};                                      // chưa có exports ngay
      };
    } else if (!isNode) {
      // WKWebView + scheme riêng không cho `fetch()`; XHR thì được (như lõi cũ).
      arg.wasmBinary = await xhrBinary(base + "CasioEmuCore.wasm");
    }
    if (dataBytes) {
      // Glue kiểm tra `constructor.name === "ArrayBuffer"` -> phải trả ArrayBuffer.
      const buf = dataBytes instanceof ArrayBuffer
        ? dataBytes
        : dataBytes.buffer.slice(dataBytes.byteOffset, dataBytes.byteOffset + dataBytes.byteLength);
      arg.getPreloadedPackage = () => buf;
    } else if (!isNode) {
      // File .data (font GUI) — tải sẵn bằng XHR rồi đưa vào, khỏi phụ thuộc fetch.
      try {
        const data = await xhrBinary(base + "CasioEmuCore.data");
        arg.getPreloadedPackage = () => data;
      } catch (_) { /* không có .data cũng chạy */ }
    }
    const m = await factory(arg);
    if (!m || !m._casioemu_core_init_real_rom) throw new Error("module cem thiếu hàm core");
    return m;
  })();
  try {
    MOD = await LOADING;
  } catch (err) {
    LOADING = null;          // lần sau thử lại được (đừng nhớ promise hỏng)
    throw err;
  }
  return MOD;
}

/** log2 của một bit đơn (1,2,4,…,128) → chỉ số dòng/cột. */
function bitIndex(v) {
  for (let i = 0; i < 8; i++) if ((1 << i) === v) return i;
  return -1;
}

/** (ki, ko) của app → mã `kiko` của lõi: (log2(ko) << 4) | log2(ki). */
export function toKiko(ki, ko) {
  if (!ki && !ko) return 0xff;              // ON = mã nguồn riêng của lõi
  const i = bitIndex(ki), o = bitIndex(ko);
  if (i < 0 || o < 0) return -1;           // mã không hợp lệ
  return (o << 4) | i;
}

/** Một phiên máy. */
export class Session {
  constructor(M, rom, modelId) {
    this.M = M;
    this.rom = rom;
    this._id = modelId;
    this.lcd = { width: 192, height: 64 };
    this.oddPcFixed = true;
    this.phase = "booted";
    this.booted = false;
    this._queue = [];            // [{kind:'down', kiko} | {kind:'up'}]
    this._last = null;           // mã phím đang giữ
    this._hold = null;           // phím lõi đang giữ
    this._holdAt = 0;
    this._freeAt = 0;
    this._timer = null;
    this._started = false;
    this._buf = new Uint8Array(this.lcd.width * this.lcd.height);
  }

  _api(n) { return this.M["_" + n]; }
  modelId() { return this._id; }
  modelName() { return (CEM_MODELS[this._id] || {}).name || this._id; }

  /** Bắt đầu chạy lõi + bơm phím (một sự kiện mỗi nhịp ~16 ms). */
  start() {
    if (this._started) return;
    this._started = true;
    this._api("casioemu_core_start")();
    this._timer = setInterval(() => this._pump(), 16);
  }

  /* Firmware quét bàn phím theo chu kỳ riêng (~100 ms một vòng trên ROM thật),
     nên giữ phím ngắn hơn thế là mất phím. Vì vậy mỗi phím được giữ tối thiểu
     MIN_HOLD ms; nhả sớm hơn thì lõi vẫn giữ tới khi đủ. Các lần bấm xếp hàng
     nên bấm nhanh 10 lần vẫn ra đủ 10 ký tự (không gộp). */
  _pump() {
    const now = Date.now();
    const head = this._queue.length ? this._queue[0] : null;
    if (this._hold != null) {
      const held = now - this._holdAt;
      const wantUp = head && head.kind === "up";
      if ((wantUp && held >= MIN_HOLD) || held >= MIN_HOLD + 250) {
        try { this._api("casioemu_core_button_event")(this._hold, 0); } catch (_) { /* bỏ */ }
        this._hold = null;
        this._freeAt = now + MIN_GAP;
        if (wantUp) this._queue.shift();
      }
      return;
    }
    if (!head || now < this._freeAt) return;
    this._queue.shift();
    if (head.kind !== "down") return;        // 'up' mồ côi: bỏ
    try { this._api("casioemu_core_button_event")(head.kiko, 1); } catch (_) { /* bỏ */ }
    this._hold = head.kiko;
    this._holdAt = now;
  }

  /** Chờ lõi chạy đủ thời gian thật (ms). */
  settle(ms = 120) {
    return new Promise((r) => setTimeout(r, ms));
  }

  async boot(total = 0, chunk = 0) {
    this.start();
    await this.settle(2500);        // firmware 580/880 cần ~2 s đồng hồ thật để lên màn hình
    // Máy chậm (điện thoại, lõi một luồng) có thể chưa vẽ xong: đợi tới khi LCD
    // có nội dung thật, tối đa ~5 s nữa — tránh nhận sai model / màn hình trống.
    for (let i = 0; i < 12; i++) {
      const f = this.render();
      let n = 0;
      for (let k = 0; k < f.length; k++) if (f[k]) { n++; if (n > 5) break; }
      if (n > 5) break;
      await this.settle(400);
    }
    this.booted = true;
    this.phase = "booted";
    return this.status().cycles;
  }

  async reset() {
    this._queue.length = 0;
    this._last = null;
    this._hold = null;
    this._api("casioemu_core_reset")();
    await this.settle(600);
    this.booted = true;
    this.phase = "booted";
  }

  press(ki, ko) {
    const kiko = toKiko(ki, ko);
    if (kiko >= 0) this._queue.push({ kind: "down", kiko });
  }

  release() { this._queue.push({ kind: "up" }); }

  /** Lõi tự chạy nên `step` không cần đẩy chu kỳ; trả số chu kỳ hiện tại. */
  step() { return this.status().cycles; }

  status() {
    return {
      cycles: this._api("casioemu_core_cpu_time")(),
      addr: 0,
      sp: 0,
      running: !!this._api("casioemu_core_is_running")(),
    };
  }

  /** Điểm ảnh LCD: 192x64, mỗi phần tử 0/1 (1 = mực). */
  render() {
    const a = (n) => this.M["_" + n];
    a("casioemu_core_update_frame")();
    const w = a("casioemu_core_frame_width")();
    const h = a("casioemu_core_frame_height")();
    const ptr = a("casioemu_core_frame_ptr")();
    const out = this._buf;
    out.fill(0);
    if (!ptr || !w || !h) return out;
    const px = this.M.HEAPU8.subarray(ptr, ptr + w * h * 4);
    const W = this.lcd.width;
    for (let y = 0; y < Math.min(h, this.lcd.height); y++) {
      for (let x = 0; x < Math.min(w, W); x++) {
        if (px[(y * w + x) * 4 + 3] > 127) out[y * W + x] = 1;
      }
    }
    return out;
  }

  /* Launcher/game (đọc-ghi RAM) chỉ có trên lõi cũ. */
  peek() { throw new Error("lõi mượt không đọc được RAM — chuyển sang lõi cũ để dùng launcher"); }
  poke() { throw new Error("lõi mượt không ghi được RAM — chuyển sang lõi cũ để dùng launcher"); }
  launch() { throw new Error("lõi mượt không chạy được launcher — chuyển sang lõi cũ"); }

  destroy() {
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    this._hold = null;
    this._started = false;
    try { this._api("casioemu_core_stop")(); } catch (_) { /* bỏ */ }
  }
}

/** Tạo máy (singleton của lõi: tạo máy mới = thay máy đang chạy). */
export async function createEmu(romBytes, modelId = "fx580vnx", opts = {}) {
  const model = CEM_MODELS[modelId];
  if (!model) throw new Error("lõi mượt không hỗ trợ model " + modelId);
  const M = await loadCore(opts);
  const rom = romBytes instanceof Uint8Array ? romBytes : new Uint8Array(romBytes);
  const ptr = M._malloc(rom.length);
  M.HEAPU8.set(rom, ptr);
  const idPtr = M._malloc(modelId.length + 1);
  M.HEAPU8.set(new TextEncoder().encode(modelId + "\0"), idPtr);
  M._casioemu_core_set_model_id(idPtr);
  const rc = M._casioemu_core_init_real_rom(ptr, rom.length, 0, model.type, 0);
  M._free(idPtr);
  M._free(ptr);
  if (rc !== 0) throw new Error("lõi mượt không nạp được ROM (mã " + rc + ") — chỉ hỗ trợ fx-580VN X / fx-880BTG");
  return new Session(M, rom, modelId);
}
