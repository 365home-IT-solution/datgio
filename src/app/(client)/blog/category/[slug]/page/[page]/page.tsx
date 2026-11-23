import {
  ArchivePage,
  archiveMetadata,
  archiveStaticParams,
} from "@/features/blog/components/archive";

export function generateStaticParams() {
  return archiveStaticParams("category", true);
}

export function generateMetadata({ params }: PageProps<"/blog/category/[slug]/page/[page]">) {
  return archiveMetadata("category", params);
}

export default function Page({ params }: PageProps<"/blog/category/[slug]/page/[page]">) {
  return <ArchivePage kind="category" params={params} />;
}
