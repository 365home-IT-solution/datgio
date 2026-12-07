"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { savePlanMatrix } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import type { PlanMatrix } from "@/types/admin";

type Plans = PlanMatrix["plans"];

/** Ma trận tính năng: hàng là tính năng, cột là gói; lưu một lần cho mọi gói */
export function PlanMatrixForm({
  features,
  plans,
}: {
  features: PlanMatrix["features"];
  plans: Plans;
}) {
  const [rows, setRows] = useState<Plans>(plans);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const toggle = (planId: number, key: string, on: boolean) =>
    setRows((list) =>
      list.map((plan) =>
        plan.id === planId
          ? {
              ...plan,
              features: on ? [...plan.features, key] : plan.features.filter((item) => item !== key),
            }
          : plan,
      ),
    );
  const setMax = (planId: number, value: string) => {
    const clean = value.replace(/[^\d]/g, "");
    setRows((list) =>
      list.map((plan) =>
        plan.id === planId ? { ...plan, maxBranches: clean === "" ? null : Number(clean) } : plan,
      ),
    );
  };

  const submit = async () => {
    setBusy(true);
    setMessage(null);
    const result = await savePlanMatrix({
      plans: rows.map(({ id, maxBranches, features: list }) => ({
        id,
        maxBranches: maxBranches && maxBranches > 0 ? maxBranches : null,
        features: list,
      })),
    }).catch(() => null);
    setBusy(false);
    if (!result) return setMessage({ ok: false, text: "Không lưu được. Vui lòng thử lại." });
    setMessage(
      result.ok
        ? { ok: true, text: "Đã lưu tính năng theo gói." }
        : { ok: false, text: result.message },
    );
  };

  if (rows.length === 0) {
    return (
      <p className="rounded-3xl bg-background p-8 text-center text-sm text-muted-foreground">
        Chưa có gói dịch vụ nào. Tạo gói ở mục Gói dịch vụ trước.
      </p>
    );
  }

  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-background p-5">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="py-3 pr-4 font-medium">Tính năng</th>
              {rows.map((plan) => (
                <th key={plan.id} className="px-3 py-3 text-center font-medium">
                  {plan.name}
                  {!plan.isActive && (
                    <span className="block text-xs font-normal text-muted-foreground">
                      Ngừng bán
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b">
              <td className="py-3 pr-4">
                Số chi nhánh tối đa
                <span className="block text-xs text-muted-foreground">
                  Để trống là không giới hạn
                </span>
              </td>
              {rows.map((plan) => (
                <td key={plan.id} className="px-3 py-3 text-center">
                  <Input
                    inputMode="numeric"
                    aria-label={`Số chi nhánh tối đa của ${plan.name}`}
                    value={plan.maxBranches === null ? "" : String(plan.maxBranches)}
                    onChange={(event) => setMax(plan.id, event.target.value)}
                    className="mx-auto h-10 w-24 text-center"
                  />
                </td>
              ))}
            </tr>
            {features.map((feature) => (
              <tr key={feature.key} className="border-b last:border-0">
                <td className="py-3 pr-4">{feature.label}</td>
                {rows.map((plan) => (
                  <td key={plan.id} className="px-3 py-3 text-center">
                    <Checkbox
                      aria-label={`${feature.label} - ${plan.name}`}
                      checked={plan.features.includes(feature.key)}
                      onCheckedChange={(on) => toggle(plan.id, feature.key, on === true)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          disabled={busy}
          onClick={() => void submit()}
          className="h-11 rounded-full bg-foreground px-6 text-background hover:bg-foreground/90"
        >
          {busy && <LoaderCircle aria-hidden className="animate-spin" />}
          Lưu
        </Button>
        {message && (
          <p
            role={message.ok ? "status" : "alert"}
            className={message.ok ? "text-sm" : "text-sm text-destructive"}
          >
            {message.text}
          </p>
        )}
      </div>
    </section>
  );
}
