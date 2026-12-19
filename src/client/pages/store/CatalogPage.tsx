import { useCallback, useEffect, useState } from "react";
import { StoreLayout } from "@client/components/store/StoreLayout";
import {
  ProductCard,
  type PublicProductCardData,
} from "@client/components/store/ProductCard";
import { EmptyState } from "@client/components/ui";

interface FiltersResponse {
  brands: string[];
  storages: string[];
  categories: Array<{ id: string; name: string; type: string }>;
}

export function CatalogPage({
  productType,
  title,
}: {
  productType: "preowned_phone" | "accessory";
  title: string;
}) {
  const [items, setItems] = useState<PublicProductCardData[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [filters, setFilters] = useState<FiltersResponse>({
    brands: [],
    storages: [],
    categories: [],
  });
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [brand, setBrand] = useState("");
  const [category, setCategory] = useState("");
  const [condition, setCondition] = useState("");
  const [storage, setStorage] = useState("");
  const [sort, setSort] = useState("newest");

  useEffect(() => {
    void fetch("/api/public/filters")
      .then((r) => r.json())
      .then((data: FiltersResponse) => setFilters(data))
      .catch(() => undefined);
  }, []);

  const fetchProducts = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const params = new URLSearchParams();
        params.set("type", productType);
        params.set("includeSold", "true");
        params.set("sort", sort);
        params.set("page", String(targetPage));
        params.set("limit", "12");
        if (brand) params.set("brand", brand);
        if (category) params.set("category", category);
        if (condition && productType === "preowned_phone") {
          params.set("condition", condition);
        }
        if (storage && productType === "preowned_phone") {
          params.set("storage", storage);
        }

        const res = await fetch(`/api/public/products?${params.toString()}`);
        const data = (await res.json()) as {
          items?: PublicProductCardData[];
          total?: number;
          totalPages?: number;
        };
        const nextItems = data.items ?? [];
        setItems((prev) => (append ? [...prev, ...nextItems] : nextItems));
        setTotal(data.total ?? 0);
        setTotalPages(data.totalPages ?? 1);
        setPage(targetPage);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [productType, sort, brand, category, condition, storage],
  );

  useEffect(() => {
    void fetchProducts(1, false);
  }, [fetchProducts]);

  const relevantCategories = filters.categories.filter((c) =>
    productType === "preowned_phone" ? c.type === "phone" : c.type === "accessory",
  );

  const filterControls = (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase text-ink-muted">
          Brand
        </label>
        <select
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          className="mt-1 w-full rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-sm text-ink"
        >
          <option value="">All Brands</option>
          {filters.brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </div>

      {relevantCategories.length > 0 ? (
        <div>
          <label className="block text-xs font-semibold uppercase text-ink-muted">
            Category
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="mt-1 w-full rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-sm text-ink"
          >
            <option value="">All Categories</option>
            {relevantCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {productType === "preowned_phone" ? (
        <>
          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted">
              Condition
            </label>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              className="mt-1 w-full rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-sm text-ink"
            >
              <option value="">Any Condition</option>
              <option value="like_new">Like New</option>
              <option value="good">Good</option>
              <option value="fair">Fair</option>
            </select>
          </div>

          {filters.storages.length > 0 ? (
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted">
                Storage
              </label>
              <select
                value={storage}
                onChange={(e) => setStorage(e.target.value)}
                className="mt-1 w-full rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-sm text-ink"
              >
                <option value="">All Storage</option>
                {filters.storages.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </>
      ) : null}

      <button
        type="button"
        onClick={() => {
          setBrand("");
          setCategory("");
          setCondition("");
          setStorage("");
        }}
        className="w-full rounded-lg border border-surface-border py-2 text-xs font-semibold text-ink hover:bg-surface-muted"
      >
        Clear Filters
      </button>
    </div>
  );

  return (
    <StoreLayout>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
            <p className="text-xs text-ink-muted">{total} items</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-xs font-semibold text-ink lg:hidden"
            >
              Filters
            </button>
            <select
              aria-label="Sort products"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-xs font-medium text-ink"
            >
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          <aside className="hidden rounded-xl border border-surface-border bg-surface-base p-4 lg:block lg:self-start">
            {filterControls}
          </aside>

          <div className="lg:col-span-3">
            {loading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="aspect-[3/4] animate-pulse rounded-xl bg-surface-muted" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <EmptyState
                title="No products found"
                description="Try clearing some filters to see more products."
              />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">
                  {items.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
                {page < totalPages ? (
                  <div className="mt-8 text-center">
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={() => void fetchProducts(page + 1, true)}
                      className="rounded-lg border border-surface-border bg-surface-base px-6 py-2.5 text-sm font-semibold text-ink hover:bg-surface-muted disabled:opacity-60"
                    >
                      {loadingMore ? "Loading..." : "Load More"}
                    </button>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>

      {drawerOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-surface-base p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-ink">Filters</h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1 text-ink-muted"
              >
                &times;
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{filterControls}</div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="mt-4 w-full rounded-lg bg-brand-primary py-2.5 text-sm font-semibold text-ink-inverse"
            >
              Apply Filters
            </button>
          </div>
        </div>
      ) : null}
    </StoreLayout>
  );
}
