#!/usr/bin/env python3
"""
patch_lib.py — them API "ghi RAM / dat PC" vao web/src/lib.rs cua casio-emu-rs.

Fork goc chi cho nap ROM qua `new(rom)`; no khong co cach nao de:
  - ghi byte vao RAM dang chay  (can de nap payload game RAM)
  - dat PC/CSR                  (can de nhay vao payload)
  - doc lai RAM                 (can de verify patch)

Script nay lam 2 viec:
  1. Chen API ghi RAM / dat PC vao `impl Emulator` (web/src/lib.rs):
       peek, poke, poke_block, ram_base, ram_size, load_ram,
       set_pc, get_pc, set_sp, get_sp, peek_data, poke_data
  2. Sua `Cpu::fetch` (src/cpu.rs) cho giong phan cung / CasioEmuX:
       nX-U8/100 bo qua bit 0 cua PC khi fetch lenh (`if (reg_pc & 1) reg_pc &= ~1`).
     Payload ROP goi dia chi le kieu 0xA121 (setlr_pc/printline...) va dua vao
     viec phan cung tu mask thanh 0xA120; core goc khong mask nen doc nua lenh
     -> lenh la -> dung hinh (treo o 0xA147). Sua o day de `emu.step(n)` chay
     dung luon, khong phai mask PC tung buoc tu JS.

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

    /// Core nay da duoc patch mask bit 0 cua PC khi fetch chua (src/cpu.rs).
    /// runner.js do ham nay de biet co phai mask PC tung buoc tu JS khong.
    pub fn has_odd_pc_mask(&self) -> bool {
        true
    }

'''

ANCHORS = [
    "    pub fn cycles(&self) -> f64 {",
    "    pub fn pc(&self) -> u16 {",
]

# --- src/cpu.rs: mask odd PC on instruction fetch (giong CasioEmuX CPU::Fetch) ---
OLD_FETCH = """    pub fn fetch(&mut self, bus: &mut dyn Bus) -> u16 {
        let word = bus.read_code(self.regs.csr, self.regs.pc, 2) as u16;
        self.regs.pc = self.regs.pc.wrapping_add(2);
        word
    }"""

NEW_FETCH = """    pub fn fetch(&mut self, bus: &mut dyn Bus) -> u16 {
        // nX-U8/100 bo qua bit 0 cua PC khi doc lenh (CasioEmuX CPU::Fetch:
        // `if (reg_pc.raw & 1) reg_pc.raw &= ~1;`). Payload ROP goi cac dia chi
        // le nhu 0xA121 va tru vao phan cung tu mask -> 0xA120; thieu dong nay
        // core doc lech nua lenh, gap opcode la va dung hinh.
        self.regs.pc &= !1;
        let word = bus.read_code(self.regs.csr, self.regs.pc, 2) as u16;
        self.regs.pc = self.regs.pc.wrapping_add(2);
        word
    }"""


def patch_cpu(cpu_rs: Path) -> int:
    if not cpu_rs.exists():
        print(f"KHONG thay {cpu_rs}")
        return 1
    src = cpu_rs.read_text(encoding="utf-8")
    if "self.regs.pc &= !1;" in src:
        print(f"da patch odd-PC roi — bo qua ({cpu_rs})")
        return 0
    if OLD_FETCH not in src:
        print(f"KHONG khop Cpu::fetch trong {cpu_rs} (nguon da doi?)")
        return 1
    cpu_rs.write_text(src.replace(OLD_FETCH, NEW_FETCH, 1), encoding="utf-8")
    print(f"da patch odd-PC mask (Cpu::fetch) trong {cpu_rs}")
    return 0


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    path = Path(sys.argv[1])
    if not path.exists():
        print(f"khong thay {path}")
        return 1

    src = path.read_text(encoding="utf-8")

    # 0. patch src/cpu.rs (odd PC) — lib.rs nam o <repo>/web/src/lib.rs
    cpu_rs = path.resolve().parents[2] / "src" / "cpu.rs"
    rc = patch_cpu(cpu_rs)
    if rc != 0:
        return rc

    if "fn poke(" in src:
        print("da patch impl Emulator roi — bo qua")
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
    print("  them: peek, poke, poke_block, ram_base, ram_size, load_ram, set_pc, get_pc, set_sp, get_sp, peek_data, poke_data, has_odd_pc_mask")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
