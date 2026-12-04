"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { declareSkill, removeSkill, requestSkillAssessment } from "@/features/player-skill/actions";
import type { MySkills } from "@/types/player-skill";

const SELECT = "h-9 min-w-0 flex-1 rounded-xl border bg-background px-2 text-sm";

/**
 * Trình độ người chơi (như `GET /player-skills` của 365sport): khách tự khai trình độ chung và theo từng môn, dùng để ghép
 * kèo "Tìm bạn chơi". Trình độ do nhân viên sân xác nhận thì khách không tự đổi được, chỉ xin đánh giá lại.
 */
export function SkillCard({ data }: { data: MySkills }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const bySport = new Map(data.skills.map((skill) => [skill.sportType, skill]));

  const run = async (sport: string, work: () => Promise<{ ok: boolean; message?: string }>) => {
    setBusy(sport);
    setError("");
    const result = await work().catch(() => null);
    setBusy(null);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) setError(result.message ?? "Không lưu được.");
  };

  return (
    <div className="mt-5 border-t pt-4">
      <h3 className="font-semibold">Trình độ của bạn</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        Khai trình độ để ghép kèo phù hợp. Nhân viên sân có thể xác nhận lại cho đúng thực tế.
      </p>
      <ul className="mt-3 flex flex-col gap-3">
        {data.sports.map((sport) => {
          const skill = bySport.get(sport.sportType);
          const locked = skill?.verified ?? false;
          return (
            <li key={sport.sportType} className="text-sm">
              <label className="flex items-center gap-2">
                <span className="w-24 shrink-0 text-muted-foreground">{sport.name}</span>
                <select
                  className={SELECT}
                  aria-label={`Trình độ ${sport.name}`}
                  value={skill?.level ?? ""}
                  disabled={busy === sport.sportType || locked}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (!value)
                      return void run(sport.sportType, () => removeSkill(sport.sportType));
                    void run(sport.sportType, () =>
                      declareSkill(sport.sportType, { level: value, note: null }),
                    );
                  }}
                >
                  <option value="">Chưa khai</option>
                  {data.levels.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              {skill && (
                <p className="mt-1 flex flex-wrap items-center gap-2 pl-26 text-xs text-muted-foreground">
                  {locked ? (
                    <span>Đã được nhân viên sân xác nhận</span>
                  ) : skill.assessmentRequestedAt ? (
                    <span>Đã gửi yêu cầu đánh giá</span>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 rounded-lg px-2 text-xs"
                      disabled={busy === sport.sportType}
                      onClick={() =>
                        void run(sport.sportType, () => requestSkillAssessment(sport.sportType))
                      }
                    >
                      Xin nhân viên đánh giá
                    </Button>
                  )}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
