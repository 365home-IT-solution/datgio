import type { Metadata } from "next";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CmsPager } from "@/features/admin/components/cms-pager";
import { EmptyRows, ListCard, TableHead, TableRow } from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";
import type { GuestRow, Paged } from "@/features/admin/insight-types";

export const metadata: Metadata = { title: "Khách vãng lai" };

const COLS = "md:grid-cols-[minmax(0,1.2fr)_9rem_minmax(0,1fr)_minmax(0,1.2fr)_10rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function Guests({ searchParams }: Pick<PageProps<"/admin/guest-customers">, "searchParams">) {
  const params = await searchParams;
  const page = Math.max(1, Number(one(params.page)) || 1);
  const list = await loadAdmin((api, token) =>
    api.cmsList<Paged<GuestRow>>(token, "guest-customers", { page }),
  );

  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="text-xl font-semibold">Khách vãng lai</h1>
        <p className="text-sm text-muted-foreground">
          Khách dùng app chưa đăng nhập, nhận diện theo thiết bị. Khi họ đăng ký tài khoản thì hiện
          tài khoản đã liên kết.
        </p>
      </section>
      <ListCard label="Khách vãng lai">
        <TableHead
          cols={COLS}
          labels={["Họ tên", "Điện thoại", "Tỉnh thành", "Tài khoản liên kết", "Tạo lúc"]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có khách vãng lai nào.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0 truncate text-sm font-medium">
                {item.fullName ?? "Chưa có tên"}
              </span>
              <span className="hidden text-sm md:block">{item.phone ?? ""}</span>
              <span className="hidden min-w-0 truncate text-sm md:block">
                {item.provinceName ?? ""}
              </span>
              <span className="hidden min-w-0 truncate text-sm md:block">
                {item.accountName ? `${item.accountName} · ${item.accountPhone}` : "Chưa đăng ký"}
              </span>
              <span className="hidden text-sm md:block">
                {item.createdAt ? formatDateTime(item.createdAt) : ""}
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
      <CmsPager
        page={page}
        total={list.total}
        limit={list.limit}
        href={(next) => `${routes.adminGuestCustomers}?page=${next}`}
      />
    </>
  );
}

export default function GuestCustomersPage(props: PageProps<"/admin/guest-customers">) {
  return (
    <Suspense>
      <Guests searchParams={props.searchParams} />
    </Suspense>
  );
}
