"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useInView } from "@/hooks/use-in-view";
import { cn } from "@/lib/utils";
import { VideoFacade } from "./video-facade";

// JS + CSS của Video.js nằm ở chunk riêng, chỉ tải khi cần (không SSR)
const VideoJsPlayerInner = dynamic(() => import("./videojs-player-inner"), { ssr: false });

export type VideoJsPlayerProps = {
  src: string;
  title: string;
  poster?: string;
  /** Video ở đầu trang (LCP) → poster ưu tiên cao. */
  priority?: boolean;
  /**
   * "visible": tải player khi gần viewport (mặc định).
   * "interaction": chỉ tải khi người dùng bấm play — tiết kiệm nhất.
   */
  loadOn?: "visible" | "interaction";
  className?: string;
};

/** Video.js v10 (`@videojs/react`) với facade + lazy load. */
export function VideoJsPlayer({
  src,
  title,
  poster,
  priority,
  loadOn = "visible",
  className,
}: VideoJsPlayerProps) {
  const { ref, inView } = useInView<HTMLDivElement>();
  const [activated, setActivated] = useState(false);
  const shouldLoad = activated || (loadOn === "visible" && inView);

  return (
    <div
      ref={ref}
      className={cn("relative aspect-video w-full overflow-hidden rounded-3xl bg-black", className)}
    >
      {shouldLoad ? (
        <VideoJsPlayerInner src={src} title={title} poster={poster} autoPlay={activated} />
      ) : (
        <VideoFacade
          poster={poster}
          title={title}
          priority={priority}
          onActivate={() => setActivated(true)}
        />
      )}
    </div>
  );
}
