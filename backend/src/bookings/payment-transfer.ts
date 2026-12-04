/** Nhà cung cấp báo biến động số dư: mỗi nhà có không gian mã giao dịch riêng nên khoá chống trùng gắn kèm tên nhà */
export type TransferProvider = "pay2s" | "sepay" | "payos";

/** Khoá chống ghi trùng của một giao dịch, vd `sepay:1234`; bỏ trống nhà cung cấp là Pay2S */
export const transferRef = (tx: { provider?: TransferProvider; id: string }) =>
  `${tx.provider ?? "pay2s"}:${tx.id}`;

/** Thông tin để khách chuyển khoản trả một đơn đặt sân (mã VietQR, số tiền và nội dung đã điền sẵn) */
export type TransferInfo = {
  bankName: string | null;
  bankBin: string;
  accountNumber: string;
  accountHolder: string;
  /** Số tiền còn phải chuyển (tiền cọc trừ phần đã trả) */
  amount: number;
  /** Nội dung chuyển khoản: mã đơn, để đối chiếu khi ghi nhận thu tiền */
  content: string;
  /** Ảnh mã VietQR (dịch vụ img.vietqr.io, tải ở trình duyệt khách) */
  qrUrl: string;
  /** Hạn thanh toán: quá hạn thì đơn tự huỷ */
  dueBy: string | null;
  /** Có thể thanh toán qua PayOS (đối tác hoặc nền tảng đã có khoá PayOS) */
  payos?: boolean;
  /** Biên lai chuyển khoản: null chưa có, pending chờ duyệt, rejected bị từ chối, approved đã duyệt */
  proofStatus: string | null;
};

export type BankAccount = {
  bankName: string | null;
  bankBin: string;
  accountNumber: string;
  accountHolder: string;
};

/** Ảnh VietQR theo chuẩn img.vietqr.io: `/image/<BIN>-<số tài khoản>-compact2.png` kèm số tiền, nội dung, tên chủ tài khoản */
export function vietQrUrl(account: BankAccount, amount: number, content: string): string {
  const query = new URLSearchParams({
    amount: String(amount),
    addInfo: content,
    accountName: account.accountHolder,
  });
  return `https://img.vietqr.io/image/${account.bankBin}-${account.accountNumber}-compact2.png?${query}`;
}
