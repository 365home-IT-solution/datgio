import {
  ArchivePage,
  archiveMetadata,
  archiveStaticParams,
} from "@/features/blog/components/archive";

export function generateStaticParams() {
  return archiveStaticParams("author", true);
}

export function generateMetadata({ params }: PageProps<"/blog/author/[slug]/page/[page]">) {
  return archiveMetadata("author", params);
}

export default function Page({ params }: PageProps<"/blog/author/[slug]/page/[page]">) {
  return <ArchivePage kind="author" params={params} />;
}
