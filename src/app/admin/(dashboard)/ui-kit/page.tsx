import type { Metadata } from "next";
import { requirePlatformAdmin } from "@/features/admin/admin-api";
import { UiShowcase } from "@/components/ui-showcase";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { JwPlayer } from "@/components/video/jw-player";
import { VideoJsPlayer } from "@/components/video/videojs-player";

// Video mẫu công khai từ tài liệu Video.js
const MUX_ID = "BV3YZtogl89mg9VcNBhhnHm02Y34zI1nlMuMQfAbl3dM";
const DEMO_VIDEO = `https://stream.mux.com/${MUX_ID}/highest.mp4`;
const DEMO_POSTER = `https://image.mux.com/${MUX_ID}/thumbnail.webp?time=2`;

export const metadata: Metadata = { title: "UI kit" };

/** Trang tham khảo component (shadcn/ui, Motion, video) cho đội phát triển. */
export default async function UiKitPage() {
  await requirePlatformAdmin();
  return (
    <>
      <AdminPageHeader
        title="UI kit"
        description={
          <>
            shadcn/ui (Radix UI) · Tailwind CSS · Motion · Video.js · JW Player. Thêm component mới:{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-sm">npx shadcn@latest add tên</code>
          </>
        }
      />
      <UiShowcase />
      <div className="grid grid-cols-1 gap-6 @4xl/main:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Video.js v10</CardTitle>
            <CardDescription>Tải khi gần viewport</CardDescription>
          </CardHeader>
          <CardContent>
            <VideoJsPlayer title="Video demo" src={DEMO_VIDEO} poster={DEMO_POSTER} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>JW Player</CardTitle>
            <CardDescription>Chỉ tải thư viện khi bấm play</CardDescription>
          </CardHeader>
          <CardContent>
            <JwPlayer
              title="Video demo"
              file={DEMO_VIDEO}
              poster={DEMO_POSTER}
              loadOn="interaction"
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
