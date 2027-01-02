import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { env } from "@/config/env";
import { routes } from "@/constants/routes";
import { AdminAccountMenu } from "@/features/admin/components/admin-account-menu";
import { AdminTopbar } from "@/features/admin/components/admin-topbar";
import { AdminNav } from "@/features/admin/components/admin-nav";
import { requireAdmin } from "@/features/auth/session";
import { adminApi } from "@/services/backend/admin";
import { adminToken } from "@/features/admin/admin-api";

/**
 * Khung admin theo mẫu dashboard: nền xám ấm, sidebar là thẻ bo tròn bên trái (logo, menu, thẻ tài
 * khoản), thanh trên chứa nút thêm phòng và menu tài khoản. Điện thoại không có sidebar mà dùng logo
 * ở thanh trên và thanh điều hướng dưới cùng. Phần cần session stream sau Suspense, luôn qua
 * requireAdmin(). Nội dung nằm trong container `@container/main` để các khối co giãn theo bề rộng thật.
 */
export default function DashboardLayout({ children }: LayoutProps<"/admin">) {
  const wordpressAdminUrl = env.wordpressUrl ? `${env.wordpressUrl}/wp-admin/` : null;

  return (
    <div className="flex flex-1 gap-4 bg-muted lg:px-4 lg:pb-4">
      <aside className="sticky top-4 hidden h-[calc(100dvh-2rem)] w-52 shrink-0 flex-col gap-4 rounded-[28px] bg-background p-3 lg:flex">
        <Link
          prefetch={false}
          href={routes.admin}
          aria-label="datgio.vn — trang quản trị"
          className="flex h-10 items-center px-2"
        >
          <Image
            src="/logo.webp"
            alt="datgio.vn"
            width={784}
            height={90}
            priority
            className="h-4 w-auto"
          />
        </Link>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <Suspense fallback={null}>
            <NavWithGrants variant="side" />
          </Suspense>
        </div>
        <Suspense fallback={<Skeleton className="h-14 w-full rounded-2xl" />}>
          <SidebarUser />
        </Suspense>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3 sm:p-4 lg:p-0 lg:pt-0">
        <Link
          prefetch={false}
          href={routes.admin}
          aria-label="datgio.vn — trang quản trị"
          className="w-fit px-1 lg:hidden"
        >
          <Image src="/logo.webp" alt="datgio.vn" width={784} height={90} className="h-4 w-auto" />
        </Link>
        <div className="sticky top-0 z-30 -mx-3 bg-muted px-3 py-2 sm:-mx-4 sm:px-4 lg:mx-0 lg:px-0 lg:pt-4 lg:pb-2">
          <Suspense fallback={<Skeleton className="h-12 w-full rounded-full" />}>
            <Topbar wordpressAdminUrl={wordpressAdminUrl} />
          </Suspense>
        </div>

        {/* Chừa chỗ cho thanh điều hướng dưới cùng trên điện thoại. Mỗi khối nội dung là một thẻ
            trắng riêng trên nền xám; Card bo 16px, viền nhạt, chân thẻ nền trong suốt. */}
        <main
          id="main"
          className="@container/main flex w-full min-w-0 flex-1 flex-col gap-4 pb-20 **:data-[slot=card]:rounded-2xl **:data-[slot=card]:ring-border **:data-[slot=card]:not-data-[size=sm]:[--card-spacing:--spacing(6)] **:data-[slot=card-footer]:bg-transparent md:pb-4"
        >
          <Suspense fallback={<Skeleton className="h-40 w-full rounded-3xl" />}>
            <AdminGate>{children}</AdminGate>
          </Suspense>
        </main>
      </div>

      <Suspense fallback={null}>
        <NavWithGrants variant="bottom" />
      </Suspense>
    </div>
  );
}

async function Topbar({ wordpressAdminUrl }: { wordpressAdminUrl: string | null }) {
  const admin = await requireAdmin();
  const firstName = admin.fullName?.trim().split(/\s+/).at(-1);
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hour12: false,
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(new Date()),
  );
  const salutation = hour < 12 ? "Chào buổi sáng" : hour < 18 ? "Chào buổi chiều" : "Chào buổi tối";
  return (
    <AdminTopbar
      partner={admin.kind === "partner"}
      greeting={firstName ? `${salutation}, ${firstName}` : salutation}
      account={
        <AdminAccountMenu
          name={admin.fullName}
          login={admin.email ?? admin.phone ?? ""}
          // Đối tác không có tài khoản WordPress, không quản lý bài viết
          wordpressAdminUrl={admin.kind === "partner" ? null : wordpressAdminUrl}
        />
      }
    />
  );
}

/** Thẻ người dùng ở chân sidebar, chữ cái đầu như avatar */
async function SidebarUser() {
  const admin = await requireAdmin();
  const login = admin.email ?? admin.phone ?? "";
  const name = admin.fullName?.trim() || "Quản trị viên";
  return (
    <div className="flex items-center gap-2 rounded-full bg-muted p-1.5 pr-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-semibold text-background">
        {name.split(/\s+/).at(-1)?.charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{name}</span>
        <span className="block truncate text-xs text-muted-foreground">{login}</span>
      </span>
    </div>
  );
}

/** Menu chỉ hiện các mục vai trò của tài khoản được xem */
async function NavWithGrants({ variant }: { variant: "side" | "bottom" }) {
  const [admin, token] = await Promise.all([requireAdmin(), adminToken()]);
  const grants = await adminApi.myPermissions(token).catch(() => null);
  return (
    <AdminNav variant={variant} grants={grants ?? undefined} partner={admin.kind === "partner"} />
  );
}

async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return children;
}
