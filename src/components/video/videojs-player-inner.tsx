"use client";

import "@videojs/react/video/skin.css";
import NextImage from "next/image";
import { Video, VideoPlayer, VideoSkin } from "@videojs/react/video";

type Props = { src: string; title: string; poster?: string; autoPlay?: boolean };

/** Phần player thật — chỉ được import động từ `VideoJsPlayer`. */
export default function VideoJsPlayerInner({ src, title, poster, autoPlay }: Props) {
  return (
    <VideoPlayer poster={poster}>
      <VideoSkin
        style={{ width: "100%", height: "100%" }}
        renderPoster={(props, { src: posterSrc }) =>
          posterSrc ? (
            <NextImage
              {...props}
              src={posterSrc}
              alt=""
              fill
              sizes="(min-width: 1024px) 960px, 100vw"
              className="object-cover"
            />
          ) : null
        }
      >
        <Video src={src} title={title} playsInline preload="metadata" autoPlay={autoPlay} />
      </VideoSkin>
    </VideoPlayer>
  );
}
