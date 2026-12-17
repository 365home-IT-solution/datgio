import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { CmsForm } from "@/features/site-content/cms-form";
import { cn } from "@/lib/utils";
import { getPublicContact } from "@/services/backend/catalog";
import { getCmsForm } from "@/services/backend/public-content";
import { getPageSections, type SectionKey } from "@/services/backend/site-layout";
import { pageMetadata } from "@/services/wordpress/seo-pages";

/** SEO: WordPress → "SEO trang" có đường dẫn "/lien-he/". Thiếu thì dùng giá trị trong code. */
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata(routes.contact, {
    title: "Liên hệ",
    description: `Liên hệ ${siteConfig.name} để được hỗ trợ đặt sân, đổi lịch, hoàn tiền hoặc đưa sân của bạn lên hệ thống.`,
  });
}

/** Kênh liên hệ lấy từ cấu hình vận hành (điện thoại, Zalo, Messenger). */
export default function ContactPage() {
  return (
    <PageFrame
      trail={[{ name: "Liên hệ", path: routes.contact }]}
      title="Liên hệ"
      description="Cần hỗ trợ đặt sân, đổi lịch hoặc hoàn tiền? Liên hệ với chúng tôi qua các kênh dưới đây."
    >
      <Suspense fallback={<div className="mt-8 h-32" aria-hidden />}>
        <Channels />
      </Suspense>
    </PageFrame>
  );
}

async function Channels() {
  await connection();
  const contact = await getPublicContact();
  const channels = [
    contact.phone && {
      label: "Gọi điện thoại",
      text: contact.phone,
      href: `tel:${contact.phone.replace(/\s+/g, "")}`,
    },
    contact.zaloLink && { label: "Nhắn Zalo", text: "Chat Zalo", href: contact.zaloLink },
    contact.messengerLink && {
      label: "Nhắn Messenger",
      text: "Chat Messenger",
      href: contact.messengerLink,
    },
  ].filter((item): item is { label: string; text: string; href: string } => Boolean(item));

  const sections = await getPageSections("contact");
  const formFirst = sections[0] === "form";
  // Admin ẩn khối biểu mẫu thì coi như không có, để trang không nhắc tới nó
  const form =
    sections.includes("form") && contact.formId ? await getCmsForm(contact.formId) : null;
  const contactForm = form && (
    <section
      key="form"
      aria-labelledby="contact-form"
      className={cn("max-w-xl", formFirst ? "mt-8" : "mt-10")}
    >
      <h2 id="contact-form" className="mb-4 text-xl font-semibold">
        {form.name}
      </h2>
      <CmsForm form={form} />
    </section>
  );
  const channelList =
    channels.length === 0 ? (
      <p key="channels" className="mt-8 text-muted-foreground">
        {form
          ? `Gửi thông tin cho chúng tôi bằng biểu mẫu ${formFirst ? "ở trên" : "dưới đây"}.`
          : "Thông tin liên hệ đang được cập nhật. Vui lòng quay lại sau."}
      </p>
    ) : (
      <ul key="channels" className="mt-8 grid max-w-3xl gap-4 sm:grid-cols-3">
        {channels.map((channel) => (
          <li key={channel.label} className="flex flex-col gap-3 rounded-2xl border p-5">
            <h2 className="font-semibold">{channel.label}</h2>
            <p className="text-muted-foreground">{channel.text}</p>
            <Button asChild variant="outline" className="mt-auto rounded-xl">
              <a href={channel.href} rel="noopener noreferrer" target="_blank">
                Liên hệ
              </a>
            </Button>
          </li>
        ))}
      </ul>
    );
  const blocks: Record<SectionKey<"contact">, React.ReactNode> = {
    channels: channelList,
    form: contactForm,
  };
  return <>{sections.map((key) => blocks[key])}</>;
}
