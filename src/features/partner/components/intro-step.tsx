import type { LucideIcon } from "lucide-react";

/**
 * Màn hình mở đầu mỗi phần ("Bước 1", "Bước 2"...): chữ bên trái, minh hoạ bên phải. Có `video` thì
 * phát video một lần rồi dừng ở khung cuối (không tiếng, không thanh điều khiển, như Airbnb), không thì hiện lưới biểu tượng.
 */
export function IntroStep({
  phase,
  title,
  description,
  icons = [],
  video,
}: {
  phase: number;
  title: string;
  description: string;
  icons?: LucideIcon[];
  /** Đường dẫn video trong `public/videos/` */
  video?: string;
}) {
  return (
    <div className="mx-auto grid w-full max-w-[1600px] items-center gap-10 py-6 lg:min-h-[calc(100dvh-14rem)] lg:grid-cols-2 lg:gap-24 lg:py-0">
      <div className="flex flex-col gap-4">
        <p className="font-medium">Bước {phase}</p>
        <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">{title}</h1>
        <p className="text-lg text-muted-foreground">{description}</p>
      </div>
      {video ? (
        <div
          aria-hidden
          // Cắt 3% trên và dưới của video (viền xám); logo của công cụ tạo video ở góc phải dưới
          // được che bằng ô nền, vì cắt thêm sẽ mất bậc thang của ngôi nhà
          className="pointer-events-none relative aspect-[100/94] w-full lg:h-[min(70dvh,700px)] lg:w-auto lg:justify-self-center"
        >
          <video
            tabIndex={-1}
            autoPlay
            muted
            playsInline
            disablePictureInPicture
            disableRemotePlayback
            preload="auto"
            src={video}
            className="size-full object-cover mix-blend-multiply"
          />
          <span className="absolute right-0 bottom-0 h-[5%] w-[19%] bg-background" />
        </div>
      ) : (
        <div
          aria-hidden
          className="grid aspect-[4/3] grid-cols-2 gap-3 rounded-3xl bg-muted p-6 sm:gap-4 sm:p-10 lg:aspect-auto lg:h-[min(65dvh,640px)]"
        >
          {icons.map((Icon, index) => (
            <div
              key={index}
              className="flex items-center justify-center rounded-2xl bg-card text-primary shadow-sm"
            >
              <Icon className="size-10 sm:size-14" strokeWidth={1.5} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
