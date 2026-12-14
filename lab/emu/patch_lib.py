#!/usr/bin/env python3
"""
patch_lib.py — them API "ghi RAM / dat PC" vao web/src/lib.rs cua casio-emu-rs.

Fork goc chi cho nap ROM qua `new(rom)`; no khong co cach nao de:
  - ghi byte vao RAM dang chay  (can de nap payload game RAM)
  - dat PC/CSR                  (can de nhay vao payload)
  - doc lai RAM                 (can de verify patch)

Script nay chen cac ham vao `impl Emulator`, khong sua loi CPU cua emulator:
  peek, poke, poke_block, ram_base, ram_size, load_ram,
  set_pc, get_pc, set_sp, get_sp, peek_data, poke_data

Dung:
  python3 lab/emu/patch_lib.py /path/to/casio-emu-rs/web/src/lib.rs
"""
import sys
from pathlib import Path

METHODS = '''    /// Doc 1 byte tu vung RAM cua board (giong `data[addr]` cua CasioEmuX).
    /// Ngoai vung RAM tra 0 — du de verify payload da nap dung.
    pub fn peek(&self, addr: u32) -> u8 {
        let base = self.machine.ram_base();
        let size = self.machine.ram_size();
        if addr >= base && (addr as usize) < base as usize + size {
            return self.machine.ram[(addr - base) as usize];
        }
        0
    }

    /// Ghi 1 byte (giong `data[addr] = v` trong Lua cua CasioEmuX).
    pub fn poke(&mut self, addr: u32, value: u8) -> bool {
        let base = self.machine.ram_base();
        let size = self.machine.ram_size();
        if addr >= base && (addr as usize) < base as usize + size {
            self.machine.ram[(addr - base) as usize] = value;
            return true;
        }
        self.machine
            .write_data((addr >> 16) as u8, (addr & 0xFFFF) as u16, 1, value as u64);
        true
    }

    /// Ghi ca khoi byte vao RAM (nap payload). Tra so byte ghi duoc.
    pub fn poke_block(&mut self, addr: u32, data: &[u8]) -> usize {
        let mut n = 0usize;
        for (i, b) in data.iter().enumerate() {
            if self.poke(addr + i as u32, *b) {
                n += 1;
            }
        }
        n
    }

    /// Base cua vung RAM board hien tai (ClassWiz = 0xD000).
    pub fn ram_base(&self) -> u32 {
        self.machine.ram_base()
    }

    /// Kich thuoc vung RAM board hien tai (ClassWiz = 0x2000).
    pub fn ram_size(&self) -> usize {
        self.machine.ram_size()
    }

    /// Nap anh RAM (giong tham so `ram=` cua CasioEmuX).
    pub fn load_ram(&mut self, data: &[u8]) -> usize {
        self.machine.load_ram(data)
    }

    /// Dat dia chi chay: CSR = segment (byte cao), PC = offset.
    pub fn set_pc(&mut self, addr: u32) {
        self.cpu.regs.csr = (addr >> 16) as u8;
        self.cpu.regs.pc = (addr & 0xFFFF) as u16;
    }

    /// Doc CSR + PC hien tai, tra [csr, pc_lo, pc_hi].
    pub fn get_pc(&self) -> Vec<u8> {
        let pc = self.cpu.regs.pc;
        vec![self.cpu.regs.csr, (pc & 0xFF) as u8, (pc >> 8) as u8]
    }

    /// Dat con tro stack (SP = dia chi trong data space).
    /// ROP chain nam tren stack: SP = dau chain, PC = gadget `pop pc`
    /// (fx-580VN X: 0x20D64) thi gadget dau tien trong chain duoc goi.
    pub fn set_sp(&mut self, addr: u32) {
        self.cpu.regs.sp = (addr & 0xFFFF) as u16;
    }

    /// Doc SP hien tai.
    pub fn get_sp(&self) -> u16 {
        self.cpu.regs.sp
    }

    /// Doc 1 byte tu data space day du (RAM, SFR, ROM) — de debug trang thai
    /// man hinh (SCREEN_MODE o 0xF0xx) va cac thanh ghi ngoai vi.
    pub fn peek_data(&mut self, addr: u32) -> u8 {
        self.machine
            .read_data((addr >> 16) as u8, (addr & 0xFFFF) as u16, 1) as u8
    }

    /// Ghi 1 byte vao data space day du (RAM/SFR), khong chi vung RAM.
    pub fn poke_data(&mut self, addr: u32, value: u8) {
        self.machine
            .write_data((addr >> 16) as u8, (addr & 0xFFFF) as u16, 1, value as u64);
    }

'''

ANCHORS = [
    "    pub fn cycles(&self) -> f64 {",
    "    pub fn pc(&self) -> u16 {",
]


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    path = Path(sys.argv[1])
    if not path.exists():
        print(f"khong thay {path}")
        return 1

    src = path.read_text(encoding="utf-8")

    if "fn poke(" in src:
        print("da patch roi — bo qua")
        return 0

    anchor = next((a for a in ANCHORS if a in src), None)
    if anchor is None:
        print("KHONG tim thay moc chen (lib.rs da doi cau truc?)")
        print("can kiem tra tay: web/src/lib.rs -> impl Emulator")
        return 1

    # write_data/read_data den tu trait Bus -> phai import
    if "Bus" not in src.split("pub struct Emulator")[0]:
        src = src.replace(
            "use casio_emu_rs::cpu::Cpu;",
            "use casio_emu_rs::cpu::{Bus, Cpu};",
            1,
        )
        print("  them: use casio_emu_rs::cpu::{Bus, Cpu};")

    src = src.replace(anchor, METHODS + anchor, 1)
    path.write_text(src, encoding="utf-8")

    print(f"da patch {path}")
    print("  them: peek, poke, poke_block, ram_base, ram_size, load_ram, set_pc, get_pc, set_sp, get_sp, peek_data, poke_data")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
