import {
  ArchivePage,
  archiveMetadata,
  archiveStaticParams,
} from "@/features/blog/components/archive";

export function generateStaticParams() {
  return archiveStaticParams("author");
}

export function generateMetadata({ params }: PageProps<"/blog/author/[slug]">) {
  return archiveMetadata("author", params);
}

export default function Page({ params }: PageProps<"/blog/author/[slug]">) {
  return <ArchivePage kind="author" params={params} />;
}
