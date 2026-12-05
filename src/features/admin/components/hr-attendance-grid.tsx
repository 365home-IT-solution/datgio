"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { HrAttendanceMonth, HrAttendanceStatus } from "@/types/admin";
import { useHrCall } from "./hr-ui";

const ORDER: HrAttendanceStatus[] = ["present", "late", "absent", "leave", "day_off"];
const CELL: Record<HrAttendanceStatus, { code: string; label: string; tone: string }> = {
  present: { code: "C", label: "Có mặt", tone: "bg-emerald-100 text-emerald-900" },
  late: { code: "T", label: "Đi trễ", tone: "bg-amber-100 text-amber-900" },
  absent: { code: "V", label: "Vắng", tone: "bg-red-100 text-red-900" },
  leave: { code: "P", label: "Nghỉ phép", tone: "bg-sky-100 text-sky-900" },
  day_off: { code: "N", label: "Ngày nghỉ", tone: "bg-muted text-muted-foreground" },
};

/** Bảng chấm công theo tháng: bấm một ô để đổi trạng thái theo vòng, sau ô cuối là xoá ô */
export function HrAttendanceGrid({
  month,
  data,
  locked,
}: {
  month: string;
  data: HrAttendanceMonth;
  locked: boolean;
}) {
  const router = useRouter();
  const { busy, error, call } = useHrCall(() => router.refresh());
  const [year, index] = month.split("-").map(Number) as [number, number];
  const days = new Date(year, index, 0).getDate();
  const byKey = new Map(data.records.map((r) => [`${r.employeeId}|${r.workDate.slice(0, 10)}`, r]));

  const cycle = (employeeId: number, day: string) => {
    const current = byKey.get(`${employeeId}|${day}`);
    if (!current)
      return call({ op: "attendanceSave", body: { employeeId, workDate: day, status: "present" } });
    const next = ORDER[ORDER.indexOf(current.status) + 1];
    if (!next) return call({ op: "attendanceDelete", id: current.id });
    return call({ op: "attendanceSave", body: { employeeId, workDate: day, status: next } });
  };

  const total = (employeeId: number, status: HrAttendanceStatus) =>
    data.records.filter((r) => r.employeeId === employeeId && r.status === status).length;

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-wrap gap-2 text-xs">
        {ORDER.map((status) => (
          <li key={status} className={cn("rounded-full px-3 py-1", CELL[status].tone)}>
            {CELL[status].code}: {CELL[status].label}
          </li>
        ))}
      </ul>
      {locked && (
        <p className="text-sm text-muted-foreground">
          Kỳ lương tháng này đã chốt. Mở lại kỳ lương nếu cần sửa chấm công.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="overflow-x-auto rounded-2xl border">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-muted/70">
              <th className="sticky left-0 min-w-40 bg-muted px-3 py-2 text-left font-medium">
                Nhân viên
              </th>
              {Array.from({ length: days }, (_, i) => (
                <th
                  key={i}
                  className="min-w-8 px-0.5 py-2 text-center font-normal text-muted-foreground"
                >
                  {i + 1}
                </th>
              ))}
              <th className="px-2 py-2 text-center font-medium">Công</th>
            </tr>
          </thead>
          <tbody>
            {data.employees.length === 0 && (
              <tr>
                <td colSpan={days + 2} className="px-3 py-6 text-center text-muted-foreground">
                  Đối tác này chưa có nhân viên đang làm.
                </td>
              </tr>
            )}
            {data.employees.map((employee) => (
              <tr key={employee.id} className="border-t">
                <th className="sticky left-0 bg-background px-3 py-1.5 text-left font-medium">
                  {employee.name}
                  {employee.code && (
                    <span className="block text-[11px] font-normal text-muted-foreground">
                      {employee.code}
                    </span>
                  )}
                </th>
                {Array.from({ length: days }, (_, i) => {
                  const day = `${month}-${String(i + 1).padStart(2, "0")}`;
                  const record = byKey.get(`${employee.id}|${day}`);
                  return (
                    <td key={day} className="p-0.5 text-center">
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={busy || locked}
                        aria-label={`${employee.name} ngày ${i + 1}: ${record ? CELL[record.status].label : "chưa chấm"}`}
                        className={cn(
                          "h-7 w-7 min-w-0 rounded-md p-0 text-xs",
                          record ? CELL[record.status].tone : "text-muted-foreground/40",
                        )}
                        onClick={() => void cycle(employee.id, day)}
                      >
                        {record ? CELL[record.status].code : "·"}
                      </Button>
                    </td>
                  );
                })}
                <td className="px-2 py-1.5 text-center tabular-nums">
                  {total(employee.id, "present") + total(employee.id, "late")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
