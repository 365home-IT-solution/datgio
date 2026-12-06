"use client";

import { Circle, Play, Radio, Square, Video } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  cameraLive,
  cameraPlayback,
  cameraStartRecording,
  cameraStopRecording,
  cameraSummary,
} from "@/features/camera/actions";
import type { CameraSummaryDay } from "@/types/camera";

type Item = { id: number; name: string; courtName: string };

/** Link ký sẵn từ backend → đi qua route proxy của Next */
const proxied = (url: string) => url.replace(/^\/public\/camera-(live|media)\//, "/api/camera/$1/");

export function CameraMonitor({ cameras }: { cameras: Item[] }) {
  if (cameras.length === 0) {
    return (
      <p className="rounded-3xl bg-background p-8 text-center text-sm text-muted-foreground">
        Chưa có camera nào đang bật.
      </p>
    );
  }
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {cameras.map((camera) => (
        <CameraTile key={camera.id} camera={camera} />
      ))}
    </div>
  );
}

function CameraTile({ camera }: { camera: Item }) {
  const [stream, setStream] = useState<string | null>(null);
  const [eventId, setEventId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const toggleLive = () => {
    if (stream) {
      setStream(null);
      return;
    }
    start(async () => {
      const result = await cameraLive(camera.id);
      if (result.ok) {
        setMessage(null);
        setStream(proxied(result.data.streamUrl));
      } else setMessage(result.message);
    });
  };

  const toggleRecord = () =>
    start(async () => {
      if (eventId) {
        const result = await cameraStopRecording(camera.id, eventId);
        setMessage(result.ok ? "Đã dừng ghi hình." : result.message);
        if (result.ok) setEventId(null);
        return;
      }
      const result = await cameraStartRecording(camera.id, 300);
      if (result.ok) {
        setEventId(result.data.eventId);
        setMessage("Đang ghi hình (tối đa 5 phút).");
      } else setMessage(result.message);
    });

  return (
    <section className="space-y-3 rounded-3xl bg-background p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold">{camera.name}</h2>
          <p className="truncate text-xs text-muted-foreground">{camera.courtName}</p>
        </div>
        {eventId && <span className="text-xs font-medium text-destructive">Đang ghi</span>}
      </div>
      <div className="flex aspect-video items-center justify-center overflow-hidden rounded-2xl bg-muted">
        {stream ? (
          // eslint-disable-next-line @next/next/no-img-element -- luồng MJPEG không qua tối ưu ảnh
          <img src={stream} alt={`Trực tiếp ${camera.name}`} className="size-full object-contain" />
        ) : (
          <Video aria-hidden className="size-8 text-muted-foreground" />
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={stream ? "secondary" : "default"}
          onClick={toggleLive}
          disabled={pending}
        >
          {stream ? <Square aria-hidden /> : <Radio aria-hidden />}
          {stream ? "Dừng xem" : "Xem trực tiếp"}
        </Button>
        <Button size="sm" variant="outline" onClick={toggleRecord} disabled={pending}>
          {eventId ? <Square aria-hidden /> : <Circle aria-hidden />}
          {eventId ? "Dừng ghi" : "Ghi hình"}
        </Button>
        <PlaybackDialog camera={camera} />
      </div>
      {message && <p className="text-xs text-muted-foreground">{message}</p>}
    </section>
  );
}

function PlaybackDialog({ camera }: { camera: Item }) {
  const [days, setDays] = useState<CameraSummaryDay[] | null>(null);
  const [video, setVideo] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const load = (open: boolean) => {
    if (!open) {
      setVideo(null);
      return;
    }
    start(async () => {
      const result = await cameraSummary(camera.id);
      if (result.ok) setDays(result.data.days);
      else setMessage(result.message);
    });
  };

  const play = (day: string, hour: string) =>
    start(async () => {
      const after = Math.floor(
        new Date(`${day}T${hour.padStart(2, "0")}:00:00+07:00`).getTime() / 1000,
      );
      const result = await cameraPlayback(camera.id, after, after + 3600);
      if (result.ok) {
        setMessage(null);
        setVideo(proxied(result.data.url));
      } else setMessage(result.message);
    });

  return (
    <Dialog onOpenChange={load}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Play aria-hidden />
          Xem lại
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Xem lại: {camera.name}</DialogTitle>
        </DialogHeader>
        {video && <video key={video} src={video} controls autoPlay className="w-full rounded-xl" />}
        {message && <p className="text-sm text-destructive">{message}</p>}
        {days === null ? (
          <p className="text-sm text-muted-foreground">{pending ? "Đang tải..." : ""}</p>
        ) : days.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có video ghi hình.</p>
        ) : (
          <div className="max-h-60 space-y-3 overflow-y-auto">
            {days.map((entry) => (
              <div key={entry.day}>
                <p className="mb-1 text-xs font-medium text-muted-foreground">{entry.day}</p>
                <div className="flex flex-wrap gap-1.5">
                  {entry.hours.map((hour) => (
                    <Button
                      key={hour.hour}
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() => play(entry.day, hour.hour)}
                    >
                      {hour.hour.padStart(2, "0")}:00
                    </Button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
