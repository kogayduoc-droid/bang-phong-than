// build-html.mjs — dựng **một file HTML duy nhất** chứa cả app: JS đã gộp, ảnh mặt
// máy, lõi mượt (wasm + data) và lõi cũ (wasm) đều nhúng base64.
//
//   cd tools && npm install     (lần đầu, để có esbuild)
//   cd tools && npm run build:html
//   -> dist/casio-emu.html  (~4,7 MB, mở trực tiếp bằng Safari/Chrome, không cần server)
//
// Vì sao phải nhúng: mở file:// hoặc trong WKWebView scheme riêng thì XHR/fetch bị
// chặn, nên wasm phải nằm sẵn trong file.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const LAB = join(ROOT, "lab");
const OUT_DIR = join(ROOT, "dist");
const OUT = join(OUT_DIR, "casio-emu.html");

const read = (p) => readFileSync(p);
const b64 = (p) => read(p).toString("base64");
const dataUrl = (p, mime) => `data:${mime};base64,${b64(p)}`;

console.log("• đọc", join(LAB, "play.html"));
let html = read(join(LAB, "play.html")).toString("utf8");

/* 1) Gộp JS: module script -> một IIFE (chạy được cả khi không phải module). */
const m = html.match(/<script type="module">([\s\S]*?)<\/script>/);
if (!m) throw new Error("không thấy <script type=module> trong play.html");
const abs = (spec) => `"${join(LAB, spec.slice(2))}"`;      // "./x" -> "/.../lab/x"
const entry = m[1]
  .replace(/from "\.\/([^"]+)"/g, (_a, p) => `from ${abs("./" + p)}`)
  .replace(/import\("\.\/([^"]+)"\)/g, (_a, p) => `import(${abs("./" + p)})`);
const tmpDir = join(OUT_DIR, ".tmp");
mkdirSync(tmpDir, { recursive: true });
const tmpEntry = join(tmpDir, "entry.js");
writeFileSync(tmpEntry, entry);

console.log("• gộp JS (esbuild) — có cả adapter lõi mượt…");
const bundled = await build({
  entryPoints: [tmpEntry],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["safari15"],
  write: false,
  logLevel: "error",
  legalComments: "none",
});
const js = bundled.outputFiles[0].text;
rmSync(tmpDir, { recursive: true, force: true });

/* 2) Ảnh mặt máy -> data URL (CSS lẫn chuỗi trong JS). */
const face580 = dataUrl(join(LAB, "face.png"), "image/png");
const face880 = dataUrl(join(LAB, "face-880.png"), "image/png");

/* 3) Lõi WASM -> base64 nhúng. */
console.log("• nhúng lõi mượt (wasm + data) và lõi cũ (wasm)…");
const cemWasm = b64(join(LAB, "emu/cem/CasioEmuCore.wasm"));
const cemData = b64(join(LAB, "emu/cem/CasioEmuCore.data"));
const legacyWasm = b64(join(LAB, "emu/pkg/casio_emu_web_bg.wasm"));

const loader = `<script>
/* Tài nguyên nhúng sẵn của bản HTML một file (giải mã khi cần, không chặn trang). */
(function () {
  var B64 = {
    cemWasm: "${cemWasm}",
    cemData: "${cemData}",
    legacy: "${legacyWasm}"
  };
  function dec(s) {
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  var cache = {};
  function lazy(key) {
    return function () {
      if (!cache[key]) cache[key] = dec(B64[key]);
      return cache[key];
    };
  }
  Object.defineProperty(window, "__LEGACY_WASM", { configurable: true, get: lazy("legacy") });
  window.__CEM_ASSETS = {
    get wasm() { return lazy("cemWasm")(); },
    get data() { return lazy("cemData")(); }
  };
})();
</script>`;

/* 3b) Glue của lõi mượt (CasioEmuCore.js) — nhúng thành script riêng để nó tự gán
   globalThis.CasioEmuCoreModule, không cần tải file rời. */
const cemGlue = read(join(LAB, "emu/cem/CasioEmuCore.js")).toString("utf8");
if (/<\/script/i.test(cemGlue)) throw new Error("glue chứa </script> — cần escape");

/* 4) Ghép lại. */
html = html
  .replace('<link rel="manifest" href="./manifest.webmanifest">', "")
  .replace(/<script type="module">[\s\S]*?<\/script>/,
    loader + "\n<script>/* CasioEmuCore.js (GPL-3.0, CasioEmuMsvc) — glue WASM */\n" + cemGlue + "</script>" +
    "\n<script>/* app */\n" + js + "</script>")
  .replace(/url\("\.\/face\.png"\)/g, `url("${face580}")`)
  .replace(/"\.\/face\.png"/g, JSON.stringify(face580))
  .replace(/"\.\/face-880\.png"/g, JSON.stringify(face880));

const size = Buffer.byteLength(html);
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT, html);
console.log("✔ " + OUT);
console.log("  " + (size / 1048576).toFixed(2) + " MB (JS " + (Buffer.byteLength(js) / 1024).toFixed(0) + " KB)");
console.log("  mở bằng: open " + pathToFileURL(OUT).href);
