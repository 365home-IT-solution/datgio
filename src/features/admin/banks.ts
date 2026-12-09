/**
 * Ngân hàng hay dùng để nhận tiền: mã ngắn và BIN do Napas cấp (6 số). BIN là phần dựng mã VietQR nên phải đúng; ngân
 * hàng chưa có trong danh sách thì chọn "Khác" rồi nhập tay mã và BIN.
 */
export const BANKS = [
  { code: "VCB", name: "Vietcombank", bin: "970436" },
  { code: "CTG", name: "VietinBank", bin: "970415" },
  { code: "BIDV", name: "BIDV", bin: "970418" },
  { code: "VBA", name: "Agribank", bin: "970405" },
  { code: "TCB", name: "Techcombank", bin: "970407" },
  { code: "MB", name: "MB Bank", bin: "970422" },
  { code: "ACB", name: "ACB", bin: "970416" },
  { code: "VPB", name: "VPBank", bin: "970432" },
  { code: "TPB", name: "TPBank", bin: "970423" },
  { code: "STB", name: "Sacombank", bin: "970403" },
  { code: "HDB", name: "HDBank", bin: "970437" },
  { code: "VIB", name: "VIB", bin: "970441" },
  { code: "SHB", name: "SHB", bin: "970443" },
  { code: "OCB", name: "OCB", bin: "970448" },
  { code: "MSB", name: "MSB", bin: "970426" },
  { code: "SEAB", name: "SeABank", bin: "970440" },
  { code: "EIB", name: "Eximbank", bin: "970431" },
  { code: "LPB", name: "LPBank", bin: "970449" },
  { code: "NAB", name: "Nam A Bank", bin: "970428" },
  { code: "BAB", name: "Bac A Bank", bin: "970409" },
  { code: "ABB", name: "ABBank", bin: "970425" },
  { code: "PVCB", name: "PVcomBank", bin: "970412" },
  { code: "NCB", name: "NCB", bin: "970419" },
  { code: "KLB", name: "Kienlongbank", bin: "970452" },
] as const;

export const OTHER_BANK = "other";

/** Ngân hàng trong danh sách khớp cả mã lẫn BIN; không khớp thì là "Khác" */
export const bankKey = (code: string, bin: string) =>
  BANKS.find((bank) => bank.code === code && bank.bin === bin)?.code ?? OTHER_BANK;
