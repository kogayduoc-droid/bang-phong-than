#!/usr/bin/env python3
"""
gen_lua_loader.py — Sinh file Lua nap TRON khoi payload vao RAM emulator.

  python3 tools/gen_lua_loader.py games/flappy-chick/payload.bin \\
          --base 0xE9E0 --entry 0xE9E0 -o games/flappy-chick/run.lua

Sau do:
  ./casioemu models/fx580vnx script=games/flappy-chick/run.lua

Vi sao can script sinh tu dong: Lua trong CasioEmuX khong co API doc file,
nen byte phai duoc nhung san vao script.
"""
from __future__ import annotations

import argparse
from pathlib import Path

TEMPLATE = """\
-- TU SINH boi tools/gen_lua_loader.py — dung sua tay.
-- Nguon : {src}
-- Khoi  : 0x{base:04X} - 0x{end:04X}  ({size} byte)
-- Entry : 0x{entry:04X}

local ENTRY = 0x{entry:04X}
local BASE  = 0x{base:04X}

local BYTES = {{
{rows}
}}

local function poke(addr, bytes)
    for i = 1, #bytes do
        data[addr + i - 1] = bytes[i]
    end
end

local function memcmp_self(addr, bytes)
    for i = 1, #bytes do
        if data[addr + i - 1] ~= bytes[i] then
            return false, i - 1
        end
    end
    return true
end

local function main()
    emu:set_paused(true)
    print(string.format("[loader] nap %d byte -> 0x%04X", #BYTES, BASE))

    poke(BASE, BYTES)

    local same, bad_at = memcmp_self(BASE, BYTES)
    if same then
        print("[loader] verify OK: RAM khop 100% voi payload")
    else
        error(string.format("[loader] verify THAT BAI tai offset 0x%04X "
            .. "(RAM co the bi chan hoac dia chi nam ngoai vung ghi duoc)", bad_at))
    end

    print(string.format("[loader] csr=0x%02X pc=0x%04X -> nhay vao 0x%04X",
        cpu.csr, cpu.pc, ENTRY))
    cpu.csr = (ENTRY >> 16) & 0xFF
    cpu.pc  = ENTRY & 0xFFFF

    emu:set_paused(false)
    print("[loader] dang chay. Esc de pause, xem cua so debugger.")
end

main()
"""


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("payload", type=Path)
    ap.add_argument("--base", default="0xE9E0", help="dia chi nap khoi")
    ap.add_argument("--entry", default=None, help="dia chi bat dau chay (mac dinh = base)")
    ap.add_argument("-o", "--out", type=Path, required=True)
    args = ap.parse_args()

    data = args.payload.read_bytes()
    base = int(args.base, 0)
    entry = int(args.entry, 0) if args.entry else base

    rows = []
    for off in range(0, len(data), 12):
        chunk = ", ".join(f"0x{b:02X}" for b in data[off:off + 12])
        rows.append("    " + chunk + ",")

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(TEMPLATE.format(
        src=args.payload.name, base=base, end=base + len(data) - 1,
        size=len(data), entry=entry, rows="\n".join(rows),
    ), encoding="utf-8")

    kb = len(data) / 1024
    print(f"da ghi {args.out}  ({len(data)} byte -> {args.out.stat().st_size / 1024:.1f} KB Lua)")
    if kb > 64:
        print(f"  [!] khoi {kb:.0f} KB — Lua se cham khi nap; can nhac dung --chunk")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
