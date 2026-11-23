"use client";

import { preconnect } from "react-dom";
import { useEffect, useId, useRef, useState } from "react";
import { useInView } from "@/hooks/use-in-view";
import { loadScript } from "@/lib/load-script";
import { cn } from "@/lib/utils";
import { VideoFacade } from "./video-facade";

/** API tối thiểu của JW Player (thư viện cloud-hosted gắn license key). */
type JwPlayerInstance = {
  setup(config: Record<string, unknown>): JwPlayerInstance;
  on(event: string, cb: (...args: unknown[]) => void): JwPlayerInstance;
  play(): void;
  remove(): void;
};
declare global {
  interface Window {
    jwplayer?: (id: string) => JwPlayerInstance;
  }
}

const JW_CDN = "https://cdn.jwplayer.com";

export type JwPlayerProps = {
  title: string;
  /** Media ID trên JW Player dashboard (ưu tiên). */
  mediaId?: string;
  /** Hoặc URL file video / HLS. */
  file?: string;
  poster?: string;
  priority?: boolean;
  /** Mặc định đọc từ NEXT_PUBLIC_JWPLAYER_LIBRARY_URL. */
  libraryUrl?: string;
  loadOn?: "visible" | "interaction";
  className?: string;
};

export function JwPlayer({
  title,
  mediaId,
  file,
  poster,
  priority,
  libraryUrl = process.env.NEXT_PUBLIC_JWPLAYER_LIBRARY_URL,
  loadOn = "visible",
  className,
}: JwPlayerProps) {
  // Resource hint: mở sẵn kết nối tới CDN của JW (React hoist <link rel="preconnect"> vào <head>)
  preconnect(JW_CDN);

  const elementId = `jw-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const { ref, inView } = useInView<HTMLDivElement>();
  const [activated, setActivated] = useState(false);
  const [status, setStatus] = useState<"pending" | "ready" | "error">("pending");
  const playerRef = useRef<JwPlayerInstance | null>(null);
  const shouldLoad = activated || (loadOn === "visible" && inView);
  const isLoading = shouldLoad && status === "pending";

  const resolvedPoster =
    poster ?? (mediaId ? `${JW_CDN}/v2/media/${mediaId}/poster.jpg?width=1280` : undefined);

  useEffect(() => {
    if (!shouldLoad || !libraryUrl) return;
    let cancelled = false;

    loadScript(libraryUrl)
      .then(() => {
        if (cancelled || !window.jwplayer) return;
        playerRef.current = window
          .jwplayer(elementId)
          .setup({
            ...(mediaId ? { playlist: `${JW_CDN}/v2/media/${mediaId}` } : { file, title }),
            image: resolvedPoster,
            width: "100%",
            aspectratio: "16:9",
            autostart: activated,
            mute: false,
          })
          .on("ready", () => setStatus("ready"))
          .on("setupError", () => setStatus("error"));
      })
      .catch(() => !cancelled && setStatus("error"));

    return () => {
      cancelled = true;
      playerRef.current?.remove();
      playerRef.current = null;
    };
    // `activated` chỉ ảnh hưởng autostart lần đầu — không setup lại khi đổi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldLoad, libraryUrl, mediaId, file, elementId]);

  if (!libraryUrl) {
    return (
      <div
        className={cn(
          "grid aspect-video place-items-center rounded-3xl border text-sm text-muted-foreground",
          className,
        )}
      >
        Thiếu NEXT_PUBLIC_JWPLAYER_LIBRARY_URL
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className={cn("relative aspect-video w-full overflow-hidden rounded-3xl bg-black", className)}
    >
      {shouldLoad && <div id={elementId} className="absolute inset-0" />}
      {status !== "ready" && (
        <VideoFacade
          poster={resolvedPoster}
          title={title}
          priority={priority}
          loading={isLoading}
          onActivate={() => {
            setActivated(true);
            playerRef.current?.play();
          }}
        />
      )}
      {status === "error" && (
        <p
          role="alert"
          className="absolute inset-x-0 bottom-0 bg-danger px-3 py-2 text-sm text-white"
        >
          Không tải được JW Player.
        </p>
      )}
    </div>
  );
}
