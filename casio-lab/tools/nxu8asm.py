#!/usr/bin/env python3
"""
nxu8asm.py — Trinh dich nguoc (disassembler) toi gian cho nX-U8/100.

Dung cho: doc ma may hex cua cac "game RAM" Casio (payload kieu
FLAPPY BIRD ON CASIO 580: khoi hex @ 0xE9E0 + launcher @ 0xD180).

QUY UOC BYTE ORDER — quan trong, de bi sai:
  Ma may nX-U8 la LITTLE-ENDIAN: byte thap dung TRUOC.
  Vi du opcode 0x9030 ("L R0, @...") duoc viet trong file hex la:
      30 90
  Nhung nhieu ban hex do nguoi dung go tay lai viet nhu WORD
  (dang: 30 30, 31 30, 32 30...) — tuc la da bi swap 2 byte.
  => Dung --swap de doi lai truoc khi dich.

Khong phu thuoc thu vien ngoai. Chay: python3 tools/nxu8asm.py --help
"""
from __future__ import annotations

import argparse
import sys
import re
from pathlib import Path

# ---------------------------------------------------------------------------
# Bang opcode nX-U8/100 (theo nX-U8_is.txt cua disas-cpp, da doi sang LE).
# Moi entry: (mask, value, dang_lenh, so_byte_toan_hang)
#   mask/value so khop tren WORD (2 byte, little-endian).
# ---------------------------------------------------------------------------
# nguon: codeload.github.com/coder114514/CasioEmuX-win -> disas-cpp/nX-U8_is.txt
# Ghi chu: day la MUC TOM TAT cac lenh pho bien — du de doc 80-90% code game.
# Bang day du (hang tram entry) o examples/nX-U8_is.full.txt

OPS = [
    # --- format 1 byte (2 nibble): OP r#, #imm8 ---
    (0xF000, 0x0000, "MOV  R{s}, #{d8}", 2),
    (0xF000, 0x1000, "ADD  R{s}, #{d8}", 2),
    (0xF000, 0x2000, "AND  R{s}, #{d8}", 2),
    (0xF000, 0x3000, "OR   R{s}, #{d8}", 2),
    (0xF000, 0x4000, "XOR  R{s}, #{d8}", 2),
    (0xF000, 0x5000, "SUBC R{s}, #{d8}", 2),
    (0xF000, 0x6000, "ADDC R{s}, #{d8}", 2),
    (0xF000, 0x7000, "SUB  R{s}, #{d8}", 2),
    # --- format 2 nibble: OP r#, r# ---
    (0xFF00, 0x0800, "MOV  R{s}, R{d}", 1),
    (0xFF00, 0x1800, "ADD  R{s}, R{d}", 1),
    (0xFF00, 0x2800, "AND  R{s}, R{d}", 1),
    (0xFF00, 0x3800, "OR   R{s}, R{d}", 1),
    (0xFF00, 0x4800, "XOR  R{s}, R{d}", 1),
    (0xFF00, 0x5800, "SUBC R{s}, R{d}", 1),
    (0xFF00, 0x6800, "ADDC R{s}, R{d}", 1),
    (0xFF00, 0x7800, "SUB  R{s}, R{d}", 1),
    (0xFF00, 0x8800, "CMP  R{d}, R{s}", 1),
    # --- load/store qua thanh ghi dia chi ---
    (0xFF00, 0x9000, "L    R{d}, [{s}]", 1),
    (0xFF00, 0xA000, "ST   R{s}, [{d}]", 1),
    # --- 2 byte ---
    (0xFFE0, 0x9020, "L    R{d}, @{d16}", 2),
    (0xFFE0, 0xA020, "ST   R{s}, @{d16}", 2),
    (0xFFE0, 0x9040, "L    R{d}, @{d16}+", 2),
    (0xFFE0, 0xA040, "ST   R{s}, @{d16}+", 2),
    (0xFFE0, 0x9050, "L    R{d}, @{d16}~", 2),
    (0xFFE0, 0xA050, "ST   R{s}, @{d16}~", 2),
    (0xFFF0, 0xC000, "MOV  R{d}, #{d16}", 2),
    (0xFFF0, 0xC800, "ADD  R{d}, #{d16}", 2),
    (0xFFF0, 0xD000, "L    R{d}, {d16}[BP]", 2),
    (0xFFF0, 0xD800, "ST   R{s}, {d16}[BP]", 2),
    (0xFFF0, 0xE000, "MOV  R{d}, #{d16}", 2),
    (0xFFF0, 0xE800, "ADD  R{d}, #{d16}", 2),
    (0xFFF0, 0xF000, "L    R{d}, {d16}[FP]", 2),
    (0xFFF0, 0xF800, "ST   R{s}, {d16}[FP]", 2),
    # --- control flow ---
    (0xFF00, 0xFA00, "B    {rel8}", 2),
    (0xFF00, 0xFB00, "BL   {rel8}", 2),
    (0xFF00, 0xFC00, "RT   ", 2),
    (0xFF00, 0xFD00, "B    r{d}  ; indirect / ROP trampoline", 2),
]


def load_hex(text: str) -> bytes:
    """Doc hex tu text (bo qua moi ky tu khong phai hex)."""
    clean = re.sub(r"[^0-9A-Fa-f]", "", text)
    if len(clean) % 2:
        raise ValueError("So ky tu hex le — file hex bi cat cut?")
    return bytes.fromhex(clean)


def swap16(data: bytes) -> bytes:
    out = bytearray(data)
    for i in range(0, len(data) - 1, 2):
        out[i], out[i + 1] = out[i + 1], out[i]
    return bytes(out)


def s8(v: int) -> int:
    return v - 0x100 if v & 0x80 else v


def s16(v: int) -> int:
    return v - 0x10000 if v & 0x8000 else v


def decode_word(word: int) -> tuple[str, int] | None:
    """Tra word (2 byte LE) -> (dang lenh, so byte). None neu khong biet."""
    for mask, value, fmt, length in OPS:
        if (word & mask) == value:
            return fmt, length
    return None


def disassemble(data: bytes, base: int = 0) -> list[str]:
    """Dich nguoc data (byte-order dung chuan LE). Tra ve list dong."""
    lines: list[str] = []
    ip = 0
    n = len(data)
    while ip < n:
        word = data[ip] | (data[ip + 1] << 8 if ip + 1 < n else 0)
        hit = decode_word(word)
        if hit is None:
            lines.append(f"{base + ip:06X}   {data[ip]:02X}          .DB 0x{data[ip]:02X}")
            ip += 1
            continue
        fmt, length = hit
        raw = data[ip:ip + length]
        addr = f"{base + ip:06X}"
        raw_hex = " ".join(f"{b:02X}" for b in raw).ljust(8)
        if length == 1:
            s = (word >> 8) & 0xF
            d = (word >> 4) & 0xF
            txt = fmt.format(s=s, d=d)
        elif length == 2:
            imm16 = data[ip]
            rel = s8(data[ip])
            target = (base + ip) & 0xFF00 | ((data[ip]) if False else 0)
            txt = fmt.format(
                s=(word >> 8) & 0xF,
                d=(word >> 4) & 0xF,
                d8=data[ip],
                d16=imm16,
                rel8=rel,
            )
        else:
            txt = fmt.format(s=(word >> 8) & 0xF, d=(word >> 4) & 0xF)
        lines.append(f"{addr}   {raw_hex} {txt}")
        ip += length
    return lines


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(
        description="Disassembler nX-U8/100 (cho payload game RAM Casio)",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="Vi du:\n"
               "  python3 tools/nxu8asm.py payload.hex --base 0xE9E0\n"
               "  python3 tools/nxu8asm.py payload.hex --base 0xE9E0 --swap",
    )
    ap.add_argument("file", type=Path, help="file hex (vd: payload.txt) hoac .bin")
    ap.add_argument("--base", default="0", help="dia chi nap (hex), vd 0xE9E0")
    ap.add_argument("--swap", action="store_true",
                    help="doi 2 byte moi word (dung khi hex goc viet kieu word)")
    ap.add_argument("--out", type=Path, help="ghi ket qua ra file")
    args = ap.parse_args(argv)

    raw = args.file.read_bytes()
    text = raw.decode("latin-1")
    if re.search(r"[0-9A-Fa-f]{2}[\s,]+[0-9A-Fa-f]{2}", text):
        data = load_hex(text)
    else:
        data = raw
    if args.swap:
        data = swap16(data)

    base = int(str(args.base), 0)
    lines = [
        f"; {args.file.name}  |  {len(data)} byte  |  base 0x{base:04X}"
        f"  |  ket thuc 0x{base + len(data) - 1:04X}"
        f"  |  swap={args.swap}",
        "",
    ] + disassemble(data, base)

    out = "\n".join(lines)
    if args.out:
        args.out.write_text(out, encoding="utf-8")
        print(f"da ghi {args.out} ({len(lines)} dong)")
    else:
        print(out)

    unknown = sum(1 for ln in lines if ".DB 0x" in ln)
    print(f"\n[thong ke] {unknown}/{len(data)} byte khong dich duoc "
          f"({100 * unknown / max(len(data), 1):.0f}%)", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
