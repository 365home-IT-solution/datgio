import {
  ArchivePage,
  archiveMetadata,
  archiveStaticParams,
} from "@/features/blog/components/archive";

export function generateStaticParams() {
  return archiveStaticParams("tag", true);
}

export function generateMetadata({ params }: PageProps<"/blog/tag/[slug]/page/[page]">) {
  return archiveMetadata("tag", params);
}

export default function Page({ params }: PageProps<"/blog/tag/[slug]/page/[page]">) {
  return <ArchivePage kind="tag" params={params} />;
}
