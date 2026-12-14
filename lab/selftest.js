const fs=require("fs");
const html=fs.readFileSync(__dirname+"/index.html","utf8");
const code=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).filter(c=>c.includes("Bảng opcode"))[0];
const els={};
const mk=id=>els[id]||=({id,textContent:"",innerHTML:"",value:"",children:[],style:{},href:"",
  classList:{add(){},remove(){},toggle(){}},
  querySelectorAll:()=>[],querySelector:()=>null,
  appendChild(c){this.children.push(c)},addEventListener(){},onclick:null,dataset:{},
  click(){ this._clicked=true; },});
global.document={getElementById:mk,querySelectorAll:()=>[],querySelector:()=>null,
  createElement:(t)=>Object.assign(mk("el"+Math.random()),{tagName:t,
    getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})}),
  addEventListener(){},body:{appendChild(){}}};
global.window={}; global.prompt=()=>null; global.setTimeout=()=>0; global.clearTimeout=()=>{};
global.URL={createObjectURL:()=>"blob:x",revokeObjectURL(){}}; global.Blob=class{}; global.TextDecoder=TextDecoder;
new Function("window","document","prompt","setTimeout","clearTimeout","URL","Blob","TextDecoder",
  code + "\n;Object.assign(globalThis,{disassemble,decodeAt,getState:()=>state});")(window,document,prompt,setTimeout,clearTimeout,URL,Blob,TextDecoder);

const E = id => els[id] || mk(id);
let pass=0, fail=0;
const t=(n,f)=>{ try{ const r=f(); console.log("  ✓ "+n+(r?"  -> "+r:"")); pass++; }catch(e){ console.log("  ✗ "+n+" -> "+e.message); fail++; } };

console.log("\n[1] Nạp dữ liệu mặc định");
t("payload 768 byte", ()=> window.__FLAPPY_PAYLOAD.length===768 || (()=>{throw 0})());
t("launcher 76 byte", ()=>{ if(window.__FLAPPY_LAUNCHER.length!==76) throw 0; });
t("base 0xE9E0, end 0xECDF", ()=> E("s-end").textContent.includes("ECDF")||(()=>{throw 0})());
t("trong RAM 0xD000-0xEFFF", ()=> E("s-ram").innerHTML.includes("ok")||(()=>{throw 0})());
t("hex dump 48 dòng", ()=>{ const n=(E("dump").innerHTML.match(/<span class="a">/g)||[]).length; if(n!==48) throw new Error("n="+n); return n+" dòng"; });

console.log("\n[2] Disassemble");
E("disBase").value="0xE9E0"; E("disOrder").value="le";
t("bấm Dịch ngược", ()=> E("doDis").onclick() );
t("tỉ lệ dịch được", ()=> { const p=E("d-pct").innerHTML.replace(/<[^>]+>/g,""); if(!/\d+%/.test(p)) throw 0; return p; });
t("có bảng lệnh", ()=>{ if(!E("disOut").innerHTML.includes("<table>")) throw 0; return "ok"; });
t("lệnh đọc được > 300", ()=> { const n=+E("d-ok").textContent; if(!(n>300)) throw new Error("n="+n); return n+" lệnh"; });
t("byte lạ đúng 131", ()=> { const n=+E("d-bad").textContent; if(n!==131) throw new Error("n="+n); return n+" byte"; });

console.log("\n[3] Chạy thử (mini CPU)");
E("entry").value="0xE9E0"; E("budget").value="5000";
t("bấm Chạy", ()=> E("runBtn").onclick());
t("có lý do dừng", ()=>{ const s=E("runState").innerHTML.replace(/<[^>]+>/g,""); if(!s) throw 0; return s.slice(0,60); });
t("trace có nội dung", ()=>{ if(E("runTrace").textContent==="—") throw 0; return E("runTrace").textContent.split("\n").length+" dòng"; });
t("số bước > 0", ()=>{ if(!(+E("runSteps").textContent>0)) throw 0; return E("runSteps").textContent+" bước"; });

console.log("\n[4] Sprite");
E("spFrom").value="0x2B0"; E("spTo").value="0x2FF"; E("spW").value="8";
t("vẽ sprite", ()=> E("spRender").onclick());
t("10 ô sprite", ()=>{ const n=E("spOut").children.length; if(n!==10) throw new Error("n="+n); return n+" ô"; });

console.log("\n[5] Sửa byte + xuất file");
t("xuất .hex (tạo download)", ()=>{ E("export").onclick(); return "ok"; });
t("xuất .bin", ()=>{ E("exportBin").onclick(); return "ok"; });
t("khôi phục bản gốc", ()=>{ E("reset").onclick(); if(getState().mods.size!==0) throw 0; return "mods=0"; });

console.log("\n[6] Đổi mẫu sang launcher");
E("sample").value="flappy-launcher";
t("nạp launcher", ()=> E("loadSample").onclick());
t("base 0xD180", ()=>{ if(getState().base!==0xD180) throw new Error("base="+getState().base); return "0xD180"; });
t("76 byte", ()=>{ if(getState().mem.length!==76) throw new Error("len="+getState().mem.length); return "76 B"; });

console.log(`\n===== ${pass} pass / ${fail} fail =====`);
process.exit(fail?1:0);
