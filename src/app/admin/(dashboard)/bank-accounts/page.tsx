import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import {
  BankAccountDialog,
  BankAccountToggles,
} from "@/features/admin/components/bank-account-dialog";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";

export const metadata: Metadata = { title: "Tài khoản ngân hàng" };

const COLS = "md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_6rem_14rem]";

/**
 * Tài khoản ngân hàng nhận tiền chuyển khoản của đối tác. Sân của đối tác dùng tài khoản đang bật này để dựng mã
 * VietQR cho khách và đối chiếu tiền về qua webhook Pay2S. Đối tác chưa có tài khoản thì dùng tài khoản mặc định của
 * nền tảng (cấu hình ở máy chủ).
 */
export default async function BankAccountsPage() {
  const [accounts, partners] = await loadAdmin(async (api, token) => {
    return Promise.all([api.bankAccounts(token), api.partners(token)]);
  });
  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Tài khoản ngân hàng</h1>
          <p className="text-sm text-muted-foreground">
            Tài khoản nhận tiền chuyển khoản đặt sân của từng đối tác (mã VietQR và tự xác nhận khi
            tiền về).
          </p>
        </div>
        <BankAccountDialog account={null} partners={partners} />
      </section>

      <ListCard label="Tài khoản ngân hàng">
        <TableHead
          cols={COLS}
          labels={["Đối tác", "Tài khoản", "Chủ tài khoản", "Trạng thái", ""]}
        />
        {accounts.length === 0 ? (
          <EmptyRows>
            Chưa có tài khoản nào. Sân của đối tác sẽ dùng tài khoản mặc định của nền tảng nếu có.
          </EmptyRows>
        ) : (
          accounts.map((account) => (
            <TableRow key={account.id} cols={COLS}>
              <span className="min-w-0 truncate text-sm font-medium">{account.partner.name}</span>
              <span className="hidden min-w-0 text-sm md:block">
                <span className="block truncate font-mono">{account.accountNumber}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {account.bankCode} · BIN {account.bankBin}
                </span>
              </span>
              <span className="hidden min-w-0 truncate text-sm md:block">
                {account.accountHolder}
              </span>
              <span>
                <StatusPill tone={account.isActive ? "good" : "neutral"}>
                  {account.isActive ? "Đang dùng" : "Đã tắt"}
                </StatusPill>
              </span>
              <span className="flex items-center justify-end gap-2">
                <BankAccountDialog
                  key={`${account.id}-${account.updatedAt}`}
                  account={account}
                  partners={partners}
                />
                <BankAccountToggles account={account} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
