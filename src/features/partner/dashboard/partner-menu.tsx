"use client";

import { House, IdCard, LogOut, Menu, Plus, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { routes } from "@/constants/routes";
import { BottomDialogContent } from "@/features/partner/dashboard/bottom-dialog";
import { partnerLabel, signOutAccount, usePartnerAccount } from "@/features/auth/use-account";

const LINKS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: routes.partnerAccount, label: "Tài khoản và doanh nghiệp", icon: IdCard },
  { href: routes.partner, label: "Tạo bài đăng mới", icon: Plus },
  { href: routes.home, label: "Về trang chủ datgio.vn", icon: House },
];

/** Mục "Menu" trên thanh điều hướng dưới cùng (điện thoại): tài khoản, tạo bài đăng, đăng xuất. */
export function PartnerMenu() {
  const [open, setOpen] = useState(false);
  const { partner } = usePartnerAccount();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="h-16 flex-col gap-1 rounded-none px-0 text-xs font-normal text-muted-foreground"
        >
          <Menu aria-hidden className="size-5" />
          Menu
        </Button>
      </DialogTrigger>
      <BottomDialogContent title="Menu" description="Tài khoản và các lối tắt">
        <p className="flex flex-col pb-3">
          <span className="text-sm text-muted-foreground">Tài khoản đối tác</span>
          <span className="truncate text-lg font-medium tabular-nums">
            {partner ? partnerLabel(partner) : ""}
          </span>
        </p>
        <ul className="flex flex-col border-t">
          {LINKS.map((item) => (
            <li key={item.href}>
              <Button
                asChild
                variant="ghost"
                className="h-14 w-full justify-start gap-4 rounded-xl px-2 text-base font-normal"
              >
                <Link href={item.href} onClick={() => setOpen(false)}>
                  <item.icon aria-hidden className="size-5" />
                  {item.label}
                </Link>
              </Button>
            </li>
          ))}
          <li className="border-t">
            <Button
              type="button"
              variant="ghost"
              className="h-14 w-full justify-start gap-4 rounded-xl px-2 text-base font-normal"
              onClick={() => {
                setOpen(false);
                void signOutAccount();
              }}
            >
              <LogOut aria-hidden className="size-5" />
              Đăng xuất
            </Button>
          </li>
        </ul>
      </BottomDialogContent>
    </Dialog>
  );
}
