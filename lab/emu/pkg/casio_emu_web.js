/* @ts-self-types="./casio_emu_web.d.ts" */

export class Emulator {
    static __wrap(ptr) {
        const obj = Object.create(Emulator.prototype);
        obj.__wbg_ptr = ptr;
        EmulatorFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        EmulatorFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_emulator_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    cycles() {
        const ret = wasm.emulator_cycles(this.__wbg_ptr);
        return ret;
    }
    /**
     * Doc CSR + PC hien tai, tra [csr, pc_lo, pc_hi].
     * @returns {Uint8Array}
     */
    get_pc() {
        const ret = wasm.emulator_get_pc(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * Doc SP hien tai.
     * @returns {number}
     */
    get_sp() {
        const ret = wasm.emulator_get_sp(this.__wbg_ptr);
        return ret;
    }
    /**
     * Core nay da duoc patch mask bit 0 cua PC khi fetch chua (src/cpu.rs).
     * runner.js do ham nay de biet co phai mask PC tung buoc tu JS khong.
     * @returns {boolean}
     */
    has_odd_pc_mask() {
        const ret = wasm.emulator_has_odd_pc_mask(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Height of the active model's LCD in dots.
     * @returns {number}
     */
    lcd_height() {
        const ret = wasm.emulator_lcd_height(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Width of the active model's LCD in dots.
     * @returns {number}
     */
    lcd_width() {
        const ret = wasm.emulator_lcd_width(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Nap anh RAM (giong tham so `ram=` cua CasioEmuX).
     * @param {Uint8Array | number[]} data
     * @returns {number}
     */
    load_ram(data) {
        const ptr0 = passArray8ToWasm0(data, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.emulator_load_ram(this.__wbg_ptr, ptr0, len0);
        return ret >>> 0;
    }
    /**
     * Identifier of the model currently being emulated.
     * @returns {string}
     */
    model_id() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.emulator_model_id(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Human-readable name of the model currently being emulated.
     * @returns {string}
     */
    model_name() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.emulator_model_name(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @param {Uint8Array | number[]} rom
     */
    constructor(rom) {
        const ptr0 = passArray8ToWasm0(rom, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.emulator_new(ptr0, len0);
        this.__wbg_ptr = ret;
        EmulatorFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * Construct an emulator with an explicit model id (see `model_ids`).
     * @param {Uint8Array | number[]} rom
     * @param {string} id
     * @returns {Emulator}
     */
    static new_with_model(rom, id) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passArray8ToWasm0(rom, wasm.__wbindgen_malloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.emulator_new_with_model(ptr0, len0, ptr1, len1);
        return Emulator.__wrap(ret);
    }
    /**
     * @returns {number}
     */
    pc() {
        const ret = wasm.emulator_pc(this.__wbg_ptr);
        return ret;
    }
    /**
     * Doc 1 byte tu vung RAM cua board (giong `data[addr]` cua CasioEmuX).
     * Ngoai vung RAM tra 0 — du de verify payload da nap dung.
     * @param {number} addr
     * @returns {number}
     */
    peek(addr) {
        const ret = wasm.emulator_peek(this.__wbg_ptr, addr);
        return ret;
    }
    /**
     * Doc 1 byte tu data space day du (RAM, SFR, ROM) — de debug trang thai
     * man hinh (SCREEN_MODE o 0xF0xx) va cac thanh ghi ngoai vi.
     * @param {number} addr
     * @returns {number}
     */
    peek_data(addr) {
        const ret = wasm.emulator_peek_data(this.__wbg_ptr, addr);
        return ret;
    }
    /**
     * Ghi 1 byte (giong `data[addr] = v` trong Lua cua CasioEmuX).
     * @param {number} addr
     * @param {number} value
     * @returns {boolean}
     */
    poke(addr, value) {
        const ret = wasm.emulator_poke(this.__wbg_ptr, addr, value);
        return ret !== 0;
    }
    /**
     * Ghi ca khoi byte vao RAM (nap payload). Tra so byte ghi duoc.
     * @param {number} addr
     * @param {Uint8Array | number[]} data
     * @returns {number}
     */
    poke_block(addr, data) {
        const val2 = +addr;
        const ptr0 = passArray8ToWasm0(data, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.emulator_poke_block(this.__wbg_ptr, val2, ptr0, len0);
        return ret >>> 0;
    }
    /**
     * Ghi 1 byte vao data space day du (RAM/SFR), khong chi vung RAM.
     * @param {number} addr
     * @param {number} value
     */
    poke_data(addr, value) {
        wasm.emulator_poke_data(this.__wbg_ptr, addr, value);
    }
    /**
     * @param {number} ki
     * @param {number} ko
     */
    press(ki, ko) {
        wasm.emulator_press(this.__wbg_ptr, ki, ko);
    }
    /**
     * @returns {number}
     */
    psw() {
        const ret = wasm.emulator_psw(this.__wbg_ptr);
        return ret;
    }
    /**
     * Base cua vung RAM board hien tai (ClassWiz = 0xD000).
     * @returns {number}
     */
    ram_base() {
        const ret = wasm.emulator_ram_base(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Kich thuoc vung RAM board hien tai (ClassWiz = 0x2000).
     * @returns {number}
     */
    ram_size() {
        const ret = wasm.emulator_ram_size(this.__wbg_ptr);
        return ret >>> 0;
    }
    release() {
        wasm.emulator_release(this.__wbg_ptr);
    }
    /**
     * 96*32 bytes, one byte per pixel.
     * @returns {Uint8Array}
     */
    render() {
        const ret = wasm.emulator_render(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    reset() {
        wasm.emulator_reset(this.__wbg_ptr);
    }
    /**
     * Dat dia chi chay: CSR = segment (byte cao), PC = offset.
     * @param {number} addr
     */
    set_pc(addr) {
        wasm.emulator_set_pc(this.__wbg_ptr, addr);
    }
    /**
     * Dat con tro stack (SP = dia chi trong data space).
     * ROP chain nam tren stack: SP = dau chain, PC = gadget `pop pc`
     * (fx-580VN X: 0x20D64) thi gadget dau tien trong chain duoc goi.
     * @param {number} addr
     */
    set_sp(addr) {
        wasm.emulator_set_sp(this.__wbg_ptr, addr);
    }
    /**
     * @param {number} count
     */
    step(count) {
        wasm.emulator_step(this.__wbg_ptr, count);
    }
}
if (Symbol.dispose) Emulator.prototype[Symbol.dispose] = Emulator.prototype.free;

/**
 * JSON description of the key matrix, used by the web frontend for
 * clickable on-screen keys.
 * @returns {string}
 */
export function key_table_json() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.key_table_json();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * JSON array of the model ids accepted by `new_with_model`.
 * @returns {string}
 */
export function model_ids() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.model_ids();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_throw_4c88d8bf264fd984: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_error_757e9472f8410341: function(arg0, arg1) {
            let deferred0_0;
            let deferred0_1;
            try {
                deferred0_0 = arg0;
                deferred0_1 = arg1;
                console.error(getStringFromWasm0(arg0, arg1));
            } finally {
                wasm.__wbindgen_free(deferred0_0, deferred0_1, 1);
            }
        },
        __wbg_new_bb74001155cb8ca8: function() {
            const ret = new Error();
            return ret;
        },
        __wbg_stack_575c4e0918581b9c: function(arg0, arg1) {
            const ret = arg1.stack;
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
            getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            table.set(0, undefined);
            table.set(1024, undefined);
            table.set(1025, null);
            table.set(1026, true);
            table.set(1027, false);
        },
    };
    return {
        __proto__: null,
        "./casio_emu_web_bg.js": import0,
    };
}

const EmulatorFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_emulator_free(ptr, 1));

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(bytes) {
    numBytesDecoded += bytes.length;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
        cachedTextDecoder.decode();
        numBytesDecoded = bytes.length;
    }
    return cachedTextDecoder.decode(bytes);
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

let __wbg_init_promise;
async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;
    if (__wbg_init_promise === undefined) {
        __wbg_init_promise = __wbg_init_once(module_or_path);
        __wbg_init_promise.catch(() => { __wbg_init_promise = undefined; });
    }
    return __wbg_init_promise;
}

async function __wbg_init_once(module_or_path) {

    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('casio_emu_web_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
