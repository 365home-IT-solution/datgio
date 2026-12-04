"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { BackendError } from "@/services/backend/client";
import { teamApi } from "@/services/backend/team";
import type { TeamMessage, TeamSummary } from "@/types/team";

export type TeamResult<T = null> = { ok: true; data: T } | { ok: false; message: string };

const NEED_LOGIN = "Vui lòng đăng nhập tài khoản khách hàng.";
const INVALID = "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.";
const code = z.string().trim().length(8);
const memberId = z.number().int().positive();

async function run<T>(work: (token: string) => Promise<T>, reload = true): Promise<TeamResult<T>> {
  try {
    const account = await getAccount();
    const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
    if (!token) throw new BackendError(401, "unauthorized", NEED_LOGIN);
    const data = await work(token);
    if (reload) refresh();
    return { ok: true, data };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) return { ok: false, message: INVALID };
    throw error;
  }
}

export async function createTeam(input: unknown): Promise<TeamResult<TeamSummary>> {
  return run((token) => {
    const body = z
      .object({
        name: z.string().trim().min(2).max(100),
        description: z.string().trim().max(500).nullable(),
      })
      .parse(input);
    return teamApi.create(token, body);
  });
}

export async function updateTeam(teamCode: string, input: unknown) {
  return run((token) => {
    const body = z
      .object({
        name: z.string().trim().min(2).max(100),
        description: z.string().trim().max(500).nullable(),
      })
      .parse(input);
    return teamApi.update(token, code.parse(teamCode), body);
  });
}

/** Xin vào nhóm bằng mã; đang được mời thì vào luôn */
export async function joinTeam(teamCode: string) {
  return run((token) => teamApi.join(token, code.parse(teamCode.toUpperCase())));
}

export async function cancelTeamRequest(teamCode: string) {
  return run((token) => teamApi.cancelRequest(token, code.parse(teamCode)));
}

export async function respondTeamInvite(teamCode: string, decision: "accept" | "decline") {
  return run((token) =>
    teamApi.respond(token, code.parse(teamCode), z.enum(["accept", "decline"]).parse(decision)),
  );
}

export async function inviteTeamMember(teamCode: string, phone: string) {
  return run((token) =>
    teamApi.invite(token, code.parse(teamCode), z.string().trim().min(9).max(20).parse(phone)),
  );
}

export async function decideTeamMember(
  teamCode: string,
  id: number,
  decision: "approved" | "rejected",
) {
  return run((token) =>
    teamApi.decide(
      token,
      code.parse(teamCode),
      memberId.parse(id),
      z.enum(["approved", "rejected"]).parse(decision),
    ),
  );
}

export async function removeTeamMember(teamCode: string, id: number) {
  return run((token) => teamApi.removeMember(token, code.parse(teamCode), memberId.parse(id)));
}

export async function leaveTeam(teamCode: string) {
  return run((token) => teamApi.leave(token, code.parse(teamCode)));
}

export async function disbandTeam(teamCode: string) {
  return run((token) => teamApi.disband(token, code.parse(teamCode)));
}

/** Tin mới hơn `afterId` (hoặc tin gần nhất) để chat nhóm hỏi lại định kỳ; không làm mới trang */
export async function pollTeamMessages(
  teamCode: string,
  afterId?: number,
): Promise<TeamResult<TeamMessage[]>> {
  return run(async (token) => {
    const result = await teamApi.messages(token, code.parse(teamCode), {
      afterId: afterId ? memberId.parse(afterId) : undefined,
    });
    return result.items;
  }, false);
}

export async function sendTeamMessage(
  teamCode: string,
  text: string,
): Promise<TeamResult<TeamMessage>> {
  return run(
    (token) =>
      teamApi.sendMessage(
        token,
        code.parse(teamCode),
        z.string().trim().min(1).max(1000).parse(text),
      ),
    false,
  );
}
