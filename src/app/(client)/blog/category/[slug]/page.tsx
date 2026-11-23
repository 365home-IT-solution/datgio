import {
  ArchivePage,
  archiveMetadata,
  archiveStaticParams,
} from "@/features/blog/components/archive";

export function generateStaticParams() {
  return archiveStaticParams("category");
}

export function generateMetadata({ params }: PageProps<"/blog/category/[slug]">) {
  return archiveMetadata("category", params);
}

export default function Page({ params }: PageProps<"/blog/category/[slug]">) {
  return <ArchivePage kind="category" params={params} />;
}
