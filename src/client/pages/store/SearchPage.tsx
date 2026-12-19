import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { StoreLayout } from "@client/components/store/StoreLayout";
import {
  ProductCard,
  type PublicProductCardData,
} from "@client/components/store/ProductCard";
import { EmptyState } from "@client/components/ui";

export function SearchPage() {
  const [params] = useSearchParams();
  const q = params.get("q")?.trim() ?? "";

  const [items, setItems] = useState<PublicProductCardData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!q) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    void fetch(`/api/public/products?search=${encodeURIComponent(q)}&limit=24`)
      .then((r) => r.json())
      .then((data: { items?: PublicProductCardData[] }) => setItems(data.items ?? []))
      .finally(() => setLoading(false));
  }, [q]);

  return (
    <StoreLayout>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <h1 className="mb-6 text-2xl font-bold text-ink">
          {q ? `Search results for "${q}"` : "Search"}
        </h1>
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="aspect-[3/4] animate-pulse rounded-xl bg-surface-muted" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No matching products"
            description="Try searching with a different keyword or brand."
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">
            {items.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </div>
    </StoreLayout>
  );
}
