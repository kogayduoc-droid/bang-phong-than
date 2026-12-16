#!/usr/bin/env python3
"""
casio_ramgame.py — Dong goi / kiem tra "game RAM" Casio (khong can ROM).

BOI CANH
--------
Cac game nhu FLAPPY CHICK BIRD tren fx-580VN X KHONG phai file cai dat, ma la:
  1. mot khoi MA MAY (hex) nap thang vao RAM  (~768 byte @ 0xE9E0)
  2. mot LAUNCHER nho (hex) dat vao PRGM, go tay vao may, de ROM goc nhay
     vao dia chi RAM do (dung ROP / B r-register)  (~76 byte @ 0xD180)
=> Khong can dump ROM, khong xam pham ban quyen firmware. Chi dung bo nho.

LENH
----
  tools/casio_ramgame.py check  <payload.hex> --base 0xE9E0
  tools/casio_ramgame.py pack   <payload.hex> --base 0xE9E0 -o game.bin
  tools/casio_ramgame.py unpack <game.bin> -o game.hex
  tools/casio_ramgame.py map    --base 0xE9E0 --size 768

`check` kiem tra: do dai co chan khong, co vuot vung RAM khong, byte-order
co dung khong (dua tren ti le lenh dich duoc), va co chuoi "Score:" khong.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

# Vung RAM cua HardwareBackedRAM theo hardware_id (tu CasioEmuX BatteryBackedRAM.cpp)
RAM_REGIONS = {
    "fx570esplus (ES PLUS)": (0x8000, 0x0E00),
    "fx580vnx (ClassWiz)": (0xD000, 0x2000),
    "fx991cncw (ClassWiz II)": (0x9000, 0x6000),
    "fx5800p": (0x8000, 0x8E00),
}

sys.path.insert(0, str(Path(__file__).parent))
from nxu8asm import disassemble, load_hex, swap16  # noqa: E402


def read_payload(path: Path) -> bytes:
    raw = path.read_bytes()
    text = raw.decode("latin-1")
    if re.search(r"[0-9A-Fa-f]{2}[\s,]+[0-9A-Fa-f]{2}", text):
        return load_hex(text)
    return raw


def cmd_check(args) -> int:
    data = read_payload(args.file)
    base = int(args.base, 0)
    print(f"file      : {args.file}")
    print(f"kich thuoc: {len(data)} byte (0x{len(data):X})  |  so word: {len(data)//2}")
    print(f"base      : 0x{base:04X}  ->  ket thuc 0x{base + len(data) - 1:04X}")

    ok = True
    if len(data) % 2:
        print("  [!] So byte LE — ma nX-U8 phai chan (moi lenh 2 byte). File bi cat?")
        ok = False
    else:
        print("  [ok] So byte chan (chia het 2)")

    # Byte-order: chon chieu cho ti le lenh dich duoc cao hon
    a = disassemble(data, base)
    b = disassemble(swap16(data), base)
    ua = sum(1 for ln in a if ".DB 0x" in ln)
    ub = sum(1 for ln in b if ".DB 0x" in ln)
    print(f"  byte-order: nhu-file {ua} byte la, swap {ub} byte la "
          f"-> nen dung {'--swap' if ub < ua else 'nhu-file'}")
    if min(ua, ub) > len(data) * 0.15:
        print("  [!] Ti le lenh la cao >15% — co the la du lieu/anh, khong phai code thuan")
        ok = False
    else:
        print(f"  [ok] Dich duoc {100 - 100 * min(ua, ub) / len(data):.0f}% byte")

    for name, (start, size) in RAM_REGIONS.items():
        inside = start <= base and base + len(data) <= start + size
        if inside:
            print(f"  [ok] Nam trong RAM cua {name}: 0x{start:04X}-0x{start + size - 1:04X}")
    if not any(s <= base and base + len(data) <= s + z for s, z in RAM_REGIONS.values()):
        print("  [!] KHONG nam trong vung RAM nao — khong the chay bang launcher RAM")
        ok = False

    for m in re.finditer(rb"[ -~]{4,}", data):
        print(f"  chuoi @0x{base + m.start():04X}: {m.group()!r}")
    return 0 if ok else 1


def cmd_pack(args) -> int:
    data = read_payload(args.file)
    if args.swap:
        data = swap16(data)
    args.out.write_bytes(data)
    print(f"da ghi {args.out} ({len(data)} byte)")
    return 0


def cmd_unpack(args) -> int:
    data = args.file.read_bytes()
    if args.swap:
        data = swap16(data)
    words = " ".join(f"{b:02X}" for b in data)
    lines, cur = [], []
    for tok in words.split():
        cur.append(tok)
        if len(cur) == 16:
            lines.append(" ".join(cur))
            cur = []
    if cur:
        lines.append(" ".join(cur))
    args.out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"da ghi {args.out} ({len(lines)} dong x 16 byte)")
    return 0


def cmd_map(args) -> int:
    base, size = int(args.base, 0), int(args.size, 0)
    print(f"khoi: 0x{base:04X} - 0x{base + size - 1:04X}  ({size} byte)\n")
    for name, (start, rsize) in RAM_REGIONS.items():
        end = start + rsize - 1
        fits = start <= base and base + size <= start + rsize
        print(f"{name:24s} RAM 0x{start:04X}-0x{end:04X} ({rsize:>5} B)  "
              f"{'VUA' if fits else 'KHONG VUA'}")
    return 0


def main(argv) -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("check", help="kiem tra tinh hop le cua payload")
    p.add_argument("file", type=Path)
    p.add_argument("--base", default="0xE9E0")
    p.set_defaults(func=cmd_check)

    p = sub.add_parser("pack", help="hex -> binary")
    p.add_argument("file", type=Path)
    p.add_argument("-o", "--out", type=Path, required=True)
    p.add_argument("--swap", action="store_true")
    p.set_defaults(func=cmd_pack)

    p = sub.add_parser("unpack", help="binary -> hex 16 byte/dong")
    p.add_argument("file", type=Path)
    p.add_argument("-o", "--out", type=Path, required=True)
    p.add_argument("--swap", action="store_true")
    p.set_defaults(func=cmd_unpack)

    p = sub.add_parser("map", help="khoi nay co vua RAM cua model nao")
    p.add_argument("--base", default="0xE9E0")
    p.add_argument("--size", default="768")
    p.set_defaults(func=cmd_map)

    args = ap.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
