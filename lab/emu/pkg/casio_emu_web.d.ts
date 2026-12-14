/* tslint:disable */
/* eslint-disable */

export class Emulator {
    free(): void;
    [Symbol.dispose](): void;
    cycles(): number;
    /**
     * Doc CSR + PC hien tai, tra [csr, pc_lo, pc_hi].
     */
    get_pc(): Uint8Array;
    /**
     * Height of the active model's LCD in dots.
     */
    lcd_height(): number;
    /**
     * Width of the active model's LCD in dots.
     */
    lcd_width(): number;
    /**
     * Nap anh RAM (giong tham so `ram=` cua CasioEmuX).
     */
    load_ram(data: Uint8Array | number[]): number;
    /**
     * Identifier of the model currently being emulated.
     */
    model_id(): string;
    /**
     * Human-readable name of the model currently being emulated.
     */
    model_name(): string;
    constructor(rom: Uint8Array | number[]);
    /**
     * Construct an emulator with an explicit model id (see `model_ids`).
     */
    static new_with_model(rom: Uint8Array | number[], id: string): Emulator;
    pc(): number;
    /**
     * Doc 1 byte tu vung RAM cua board (giong `data[addr]` cua CasioEmuX).
     * Ngoai vung RAM tra 0 — du de verify payload da nap dung.
     */
    peek(addr: number): number;
    /**
     * Ghi 1 byte (giong `data[addr] = v` trong Lua cua CasioEmuX).
     */
    poke(addr: number, value: number): boolean;
    /**
     * Ghi ca khoi byte vao RAM (nap payload). Tra so byte ghi duoc.
     */
    poke_block(addr: number, data: Uint8Array | number[]): number;
    press(ki: number, ko: number): void;
    psw(): number;
    /**
     * Base cua vung RAM board hien tai (ClassWiz = 0xD000).
     */
    ram_base(): number;
    /**
     * Kich thuoc vung RAM board hien tai (ClassWiz = 0x2000).
     */
    ram_size(): number;
    release(): void;
    /**
     * 96*32 bytes, one byte per pixel.
     */
    render(): Uint8Array;
    reset(): void;
    /**
     * Dat dia chi chay: CSR = segment (byte cao), PC = offset.
     */
    set_pc(addr: number): void;
    step(count: number): void;
}

/**
 * JSON description of the key matrix, used by the web frontend for
 * clickable on-screen keys.
 */
export function key_table_json(): string;

/**
 * JSON array of the model ids accepted by `new_with_model`.
 */
export function model_ids(): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_emulator_free: (a: number, b: number) => void;
    readonly emulator_cycles: (a: number) => number;
    readonly emulator_get_pc: (a: number) => [number, number];
    readonly emulator_lcd_height: (a: number) => number;
    readonly emulator_lcd_width: (a: number) => number;
    readonly emulator_load_ram: (a: number, b: number, c: number) => number;
    readonly emulator_model_id: (a: number) => [number, number];
    readonly emulator_model_name: (a: number) => [number, number];
    readonly emulator_new: (a: number, b: number) => number;
    readonly emulator_new_with_model: (a: number, b: number, c: number, d: number) => number;
    readonly emulator_pc: (a: number) => number;
    readonly emulator_peek: (a: number, b: number) => number;
    readonly emulator_poke: (a: number, b: number, c: number) => number;
    readonly emulator_poke_block: (a: number, b: number, c: number, d: number) => number;
    readonly emulator_press: (a: number, b: number, c: number) => void;
    readonly emulator_psw: (a: number) => number;
    readonly emulator_ram_base: (a: number) => number;
    readonly emulator_ram_size: (a: number) => number;
    readonly emulator_release: (a: number) => void;
    readonly emulator_render: (a: number) => [number, number];
    readonly emulator_reset: (a: number) => void;
    readonly emulator_set_pc: (a: number, b: number) => void;
    readonly emulator_step: (a: number, b: number) => void;
    readonly key_table_json: () => [number, number];
    readonly model_ids: () => [number, number];
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
