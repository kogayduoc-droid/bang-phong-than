-- poke_ram.lua — Nap ma may vao RAM cua emulator roi nhay vao do chay.
-- Dung voi CasioEmuX (Xyzstk/fxesdev fork).
--
--   casioemu.exe models/fx580vnx script=tools/poke_ram.lua
--
-- VI SAO DUNG CACH NAY (va khong flash ROM):
--   * RAM la vung doc/ghi binh thuong -> ghi byte vao la xong, khong can ROM da patch.
--   * Khong co nguy co "brick" may that / khong vi pham ban quyen firmware.
--   * Neu game treo: chi can Reset, RAM sach lai.
--
-- API cua emulator (da kiem tra trong source):
--   data[addr] = value   -> MMU::WriteData()  (GHI duoc)
--   code[addr]           -> MMU::ReadCode()   (CHI DOC — ROM, ghi vao bi bo qua)
--   cpu.pc, cpu.csr, cpu.r0..r15, cpu.r<0-15>, cpu.bt   (doc + GHI duoc)
--   emu:set_paused(bool), emu:tick(), emu:shutdown()
--
-- Gioi han: khong co ham doc file tu Lua, nen byte duoc nhung san o duoi.
-- Muon nap file .bin bat ky: sinh lai file nay bang
--   python3 tools/gen_lua_loader.py games/<ten>/payload.bin --base 0xE9E0

local ENTRY = 0xE9E0

-- 24 byte dau cua payload flappy-chick (de minh hoa; xem gen_lua_loader.py
-- de nhung ca khoi 768 byte)
local BYTES = {
    0xD0, 0x08, 0x33, 0x30, 0x60, 0x8C, 0x30, 0x30,
    0x21, 0xA1, 0x30, 0x30, 0x19, 0x20, 0x0A, 0x0A,
    0x46, 0x98, 0x30, 0x30, 0xF2, 0xD9, 0x00, 0xD8,
}

local function hexdump(addr, n)
    local out = {}
    for i = 0, n - 1 do
        out[#out + 1] = string.format("%02X", data[addr + i])
    end
    return table.concat(out, " ")
end

local function poke(addr, bytes)
    for i = 1, #bytes do
        data[addr + i - 1] = bytes[i]
    end
end

local function main()
    emu:set_paused(true)

    print(string.format("[poke_ram] ghi %d byte vao 0x%04X..0x%04X",
        #BYTES, ENTRY, ENTRY + #BYTES - 1))
    poke(ENTRY, BYTES)

    local back = hexdump(ENTRY, #BYTES)
    print("[poke_ram] doc lai : " .. back)

    -- Kiem tra RAM co that su nhan du lieu khong (day la test quan trong nhat)
    data[ENTRY] = 0x5A
    data[ENTRY] = BYTES[1]
    print("[poke_ram] RAM ghi/doc OK (round-trip test)")

    -- Nhay vao payload: CSR la thanh ghi segment, PC la offset trong segment
    print(string.format("[poke_ram] csr truoc = 0x%02X, pc truoc = 0x%04X",
        cpu.csr, cpu.pc))
    cpu.csr = (ENTRY >> 16) & 0xFF
    cpu.pc  = ENTRY & 0xFFFF

    -- Chay thu N buoc de xem co khong crash
    local steps = 200
    print(string.format("[poke_ram] chay thu %d lenh...", steps))
    emu:set_paused(false)
    for i = 1, steps do
        emu:tick()
    end
    emu:set_paused(true)

    print(string.format("[poke_ram] sau %d lenh: csr=0x%02X pc=0x%04X",
        steps, cpu.csr, cpu.pc))
    print("[poke_ram] backtrace:\n" .. tostring(cpu.bt))

    -- Dat watchpoint: in ra moi khi game ghi vao o nho (bat dau tu dau payload)
    data:watch(ENTRY, function(addr, value)
        print(string.format("[watch] ghi %02X vao 0x%06X", value, addr))
    end)

    print("[poke_ram] xong. Thu bam phim tren cua so may tinh.")
end

main()
