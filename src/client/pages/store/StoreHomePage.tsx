import { useEffect, useState } from "react";
import { StoreLayout } from "@client/components/store/StoreLayout";
import {
  BlockRenderer,
  type ContentBlock,
} from "@client/components/store/BlockRenderer";
import { useSiteConfig } from "@client/context/SiteConfigContext";

export function StoreHomePage() {
  const { config } = useSiteConfig();
  const [blocks, setBlocks] = useState<ContentBlock[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetch("/api/public/pages/home")
      .then((r) => r.json())
      .then((data: { page?: { blocks?: ContentBlock[] } }) => {
        setBlocks(data.page?.blocks ?? []);
      })
      .catch(() => setBlocks([]))
      .finally(() => setLoading(false));
  }, []);

  const defaultBlocks: ContentBlock[] = [
    {
      type: "hero",
      data: {
        heading: config.shopName,
        subheading: config.tagline,
      },
    },
    {
      type: "featured_products",
      data: { type: "preowned_phone", count: 4, heading: "Pre-Owned Phones" },
    },
    {
      type: "featured_products",
      data: { type: "accessory", count: 4, heading: "Accessories" },
    },
    {
      type: "repair_services_grid",
      data: { heading: "Repair Services" },
    },
  ];

  const blocksToRender =
    blocks.length > 0
      ? [
          ...blocks,
          ...(blocks.some((b) => b.type === "featured_products")
            ? []
            : [
                {
                  type: "featured_products",
                  data: {
                    type: "preowned_phone",
                    count: 4,
                    heading: "Pre-Owned Phones",
                  },
                },
                {
                  type: "featured_products",
                  data: {
                    type: "accessory",
                    count: 4,
                    heading: "Accessories",
                  },
                },
              ]),
          ...(blocks.some((b) => b.type === "repair_services_grid")
            ? []
            : [
                {
                  type: "repair_services_grid",
                  data: { heading: "Repair Services" },
                },
              ]),
        ]
      : defaultBlocks;

  return (
    <StoreLayout>
      {loading ? (
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-12 sm:px-6">
          <div className="h-44 animate-pulse rounded-2xl bg-surface-muted" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="aspect-[3/4] animate-pulse rounded-xl bg-surface-muted" />
            ))}
          </div>
        </div>
      ) : (
        <BlockRenderer blocks={blocksToRender} />
      )}
    </StoreLayout>
  );
}
