import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { StoreLayout } from "@client/components/store/StoreLayout";
import {
  BlockRenderer,
  type ContentBlock,
} from "@client/components/store/BlockRenderer";
import { NotFoundPage } from "./NotFoundPage";

export function CustomPage({ slugOverride }: { slugOverride?: string }) {
  const params = useParams<{ slug: string }>();
  const slug = slugOverride ?? params.slug ?? "";

  const [blocks, setBlocks] = useState<ContentBlock[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    void fetch(`/api/public/pages/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        if (!r.ok) {
          setNotFound(true);
          return;
        }
        const data = (await r.json()) as {
          page?: { blocks?: ContentBlock[] };
        };
        setBlocks(data.page?.blocks ?? []);
      })
      .finally(() => setLoading(false));
  }, [slug]);

  if (notFound) return <NotFoundPage />;

  return (
    <StoreLayout>
      {loading ? (
        <div className="mx-auto max-w-4xl space-y-4 px-4 py-12">
          <div className="h-10 w-1/3 animate-pulse rounded-lg bg-surface-muted" />
          <div className="h-32 animate-pulse rounded-xl bg-surface-muted" />
        </div>
      ) : (
        <BlockRenderer blocks={blocks} />
      )}
    </StoreLayout>
  );
}
