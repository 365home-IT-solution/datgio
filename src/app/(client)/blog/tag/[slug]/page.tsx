import {
  ArchivePage,
  archiveMetadata,
  archiveStaticParams,
} from "@/features/blog/components/archive";

export function generateStaticParams() {
  return archiveStaticParams("tag");
}

export function generateMetadata({ params }: PageProps<"/blog/tag/[slug]">) {
  return archiveMetadata("tag", params);
}

export default function Page({ params }: PageProps<"/blog/tag/[slug]">) {
  return <ArchivePage kind="tag" params={params} />;
}
