"use client";

import { useState } from "react";
import { PlusIcon } from "lucide-react";
import { FadeIn } from "@/components/motion/fade-in";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/** Mẫu component shadcn/ui (Radix UI) + Motion dùng trong dự án. */
export function UiShowcase() {
  const [enabled, setEnabled] = useState(true);

  return (
    <div className="grid gap-6">
      <FadeIn>
        <Card>
          <CardHeader>
            <CardTitle>Button & Badge</CardTitle>
            <CardDescription>`@/components/ui/button`, `@/components/ui/badge`</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Button>Mặc định</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="destructive">Xoá</Button>
            <Button size="icon" variant="outline" aria-label="Thêm">
              <PlusIcon />
            </Button>
            <Badge>Badge</Badge>
            <Badge variant="secondary">Secondary</Badge>
            <Badge variant="outline">Outline</Badge>
            <Badge variant="destructive">Lỗi</Badge>
          </CardContent>
        </Card>
      </FadeIn>

      <FadeIn delay={0.1}>
        <Card>
          <CardHeader>
            <CardTitle>Field & Input</CardTitle>
            <CardDescription>Nhãn, mô tả, trạng thái lỗi dùng chung cho form</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup className="max-w-sm">
              <Field>
                <FieldLabel htmlFor="demo-email">Email</FieldLabel>
                <Input id="demo-email" type="email" placeholder="ban@vidu.vn" />
                <FieldDescription>Chúng tôi không chia sẻ email của bạn.</FieldDescription>
              </Field>
              <Field orientation="horizontal">
                <Switch id="demo-notify" checked={enabled} onCheckedChange={setEnabled} />
                <FieldLabel htmlFor="demo-notify">Nhận thông báo</FieldLabel>
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>
      </FadeIn>

      <FadeIn delay={0.2}>
        <Card>
          <CardHeader>
            <CardTitle>Dialog & Tooltip</CardTitle>
            <CardDescription>Radix UI: focus trap, Esc để đóng, hỗ trợ bàn phím</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline">Mở dialog</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Xin chào</DialogTitle>
                  <DialogDescription>Dialog của shadcn/ui dựa trên Radix UI.</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button>Đóng</Button>
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline">Di chuột vào đây</Button>
                </TooltipTrigger>
                <TooltipContent>
                  {enabled ? "Thông báo đang bật" : "Thông báo đang tắt"}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </CardContent>
        </Card>
      </FadeIn>
    </div>
  );
}
