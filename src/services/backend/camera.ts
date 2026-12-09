import "server-only";
import type {
  Camera,
  CameraAlertPage,
  CameraInput,
  CameraLive,
  CameraPlayback,
  CameraSettings,
  CameraSettingsInput,
  CameraSummaryDay,
} from "@/types/camera";
import { backendFetch } from "./client";

const query = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
};

/** Gọi API camera an ninh của backend (chỉ từ server, kèm token admin) */
export const cameraApi = {
  list: (token: string, params: { courtId?: number } = {}) =>
    backendFetch<{ items: Camera[] }>(`/admin/cameras${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  create: (token: string, body: CameraInput) =>
    backendFetch<Camera>("/admin/cameras", { method: "POST", body, accessToken: token }),
  update: (token: string, id: number, body: CameraInput) =>
    backendFetch<Camera>(`/admin/cameras/${id}`, { method: "PUT", body, accessToken: token }),
  remove: (token: string, id: number) =>
    backendFetch<{ id: number }>(`/admin/cameras/${id}`, { method: "DELETE", accessToken: token }),

  live: (token: string, id: number) =>
    backendFetch<CameraLive>(`/admin/cameras/${id}/live`, { method: "GET", accessToken: token }),
  summary: (token: string, id: number) =>
    backendFetch<{ camera: { id: number; name: string }; days: CameraSummaryDay[] }>(
      `/admin/cameras/${id}/recordings/summary`,
      { method: "GET", accessToken: token },
    ),
  playback: (token: string, id: number, after: number, before: number) =>
    backendFetch<CameraPlayback>(`/admin/cameras/${id}/playback-url${query({ after, before })}`, {
      method: "GET",
      accessToken: token,
    }),
  startRecording: (token: string, id: number, duration: number) =>
    backendFetch<{ eventId: string; duration: number }>(`/admin/cameras/${id}/recording/start`, {
      method: "POST",
      body: { duration },
      accessToken: token,
    }),
  stopRecording: (token: string, id: number, eventId: string) =>
    backendFetch<{ ok: true }>(
      `/admin/cameras/${id}/recording/${encodeURIComponent(eventId)}/stop`,
      { method: "POST", body: {}, accessToken: token },
    ),

  settings: (token: string) =>
    backendFetch<CameraSettings>("/admin/camera-settings", { method: "GET", accessToken: token }),
  saveSettings: (token: string, body: CameraSettingsInput) =>
    backendFetch<CameraSettings>("/admin/camera-settings", {
      method: "PUT",
      body,
      accessToken: token,
    }),
  test: (token: string) =>
    backendFetch<{ ok: true; version: string }>("/admin/camera-settings/test", {
      method: "POST",
      accessToken: token,
    }),

  alerts: (token: string, params: { status?: string; page?: number; cameraId?: number } = {}) =>
    backendFetch<CameraAlertPage>(`/admin/camera-alerts${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  acknowledge: (token: string, id: number, note: string | null) =>
    backendFetch<{ id: number; acknowledged: true }>(`/admin/camera-alerts/${id}/acknowledge`, {
      method: "POST",
      body: { note },
      accessToken: token,
    }),
};
