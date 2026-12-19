import { EmptyState, PageHeader } from "@client/components/ui";

interface AdminSectionPageProps {
  title: string;
  description: string;
}

export function AdminSectionPage({ title, description }: AdminSectionPageProps) {
  return (
    <div>
      <PageHeader title={title} description={description} />
      <EmptyState
        title={title}
        description={`This ${title.toLowerCase()} workspace is ready to be connected to live data.`}
      />
    </div>
  );
}
