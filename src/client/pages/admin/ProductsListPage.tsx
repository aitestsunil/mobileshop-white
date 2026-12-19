import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ConfirmDialog,
  EmptyState,
  PageHeader,
  StatusBadge,
  useToast,
  type BadgeVariant,
} from "@client/components/ui";
import type { CategoryItem } from "./CategoriesPage";

interface ProductRow {
  id: string;
  type: "preowned_phone" | "accessory";
  title: string;
  slug: string;
  brand: string;
  model: string | null;
  price: number;
  mrp: number;
  stock: number;
  status: "draft" | "active" | "sold";
  thumbnailUrl: string | null;
}

type TabKey = "all" | "phones" | "accessories" | "draft" | "active" | "sold";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "phones", label: "Phones" },
  { key: "accessories", label: "Accessories" },
  { key: "draft", label: "Draft" },
  { key: "active", label: "Active" },
  { key: "sold", label: "Sold" },
];

function formatRupees(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(rupees);
}

function statusBadgeVariant(status: ProductRow["status"]): BadgeVariant {
  if (status === "active") return "success";
  if (status === "sold") return "danger";
  return "neutral";
}

export function ProductsListPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [tab, setTab] = useState<TabKey>("all");
  const [search, setSearch] = useState("");
  const [brand, setBrand] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<ProductRow[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", "20");

      if (tab === "phones") params.set("type", "preowned_phone");
      if (tab === "accessories") params.set("type", "accessory");
      if (tab === "draft" || tab === "active" || tab === "sold") {
        params.set("status", tab);
      }
      if (search.trim()) params.set("search", search.trim());
      if (brand) params.set("brand", brand);
      if (category) params.set("category", category);

      const res = await fetch(`/api/admin/products?${params.toString()}`);
      const data = (await res.json()) as {
        items?: ProductRow[];
        total?: number;
        totalPages?: number;
        brands?: string[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Failed to load products");
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
      setTotalPages(data.totalPages ?? 1);
      setBrands(data.brands ?? []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Load failed", "error");
    } finally {
      setLoading(false);
    }
  }, [tab, search, brand, category, page, showToast]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    void fetch("/api/admin/categories")
      .then((r) => r.json())
      .then((data: { items?: CategoryItem[] }) => {
        setCategories(data.items ?? []);
      })
      .catch(() => undefined);
  }, []);

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleSelectAll() {
    if (selectedIds.length === items.length && items.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((i) => i.id));
    }
  }

  async function runBulkAction(
    action: "activate" | "draft" | "mark_sold" | "delete",
  ) {
    if (selectedIds.length === 0) return;
    if (action === "delete") setBulkDeleting(true);
    try {
      const res = await fetch("/api/admin/products/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds, action }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Bulk action failed");

      showToast(`Updated ${selectedIds.length} product(s).`, "success");
      setSelectedIds([]);
      setConfirmBulkDelete(false);
      await loadProducts();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Bulk action failed",
        "error",
      );
    } finally {
      setBulkDeleting(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Products"
        description={`${total} product${total === 1 ? "" : "s"} in catalog`}
        actions={
          <>
            <Link
              to="/admin/products/categories"
              className="rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm font-medium text-ink hover:bg-surface-muted"
            >
              Categories
            </Link>
            <Link
              to="/admin/products/new"
              className="rounded-lg bg-brand-primary px-3.5 py-2 text-sm font-semibold text-ink-inverse hover:bg-brand-primary-hover"
            >
              Add Product
            </Link>
          </>
        }
      />

      {/* Tabs */}
      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-surface-border pb-px">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setTab(t.key);
              setPage(1);
              setSelectedIds([]);
            }}
            className={`whitespace-nowrap border-b-2 px-3.5 py-2 text-sm font-medium transition-colors ${
              tab === t.key
                ? "border-brand-primary text-brand-primary"
                : "border-transparent text-ink-muted hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search title, brand, model, or IMEI..."
          className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 sm:flex-1"
        />
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <select
            aria-label="Filter by brand"
            value={brand}
            onChange={(e) => {
              setBrand(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-sm text-ink outline-none focus:border-brand-primary"
          >
            <option value="">All brands</option>
            {brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-sm text-ink outline-none focus:border-brand-primary"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Bulk action bar */}
      {selectedIds.length > 0 ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-primary/30 bg-brand-primary/5 px-4 py-2.5 text-sm">
          <span className="font-medium text-ink">
            {selectedIds.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void runBulkAction("activate")}
              className="rounded-lg border border-surface-border bg-surface-base px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              Activate
            </button>
            <button
              type="button"
              onClick={() => void runBulkAction("draft")}
              className="rounded-lg border border-surface-border bg-surface-base px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              Set Draft
            </button>
            <button
              type="button"
              onClick={() => void runBulkAction("mark_sold")}
              className="rounded-lg border border-surface-border bg-surface-base px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              Mark Sold
            </button>
            <button
              type="button"
              onClick={() => setConfirmBulkDelete(true)}
              className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
            >
              Delete
            </button>
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-xl border border-surface-border bg-surface-base p-10 text-center text-sm text-ink-muted">
          Loading products...
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No products found"
          description="Try adjusting your filters or add a new product."
          action={
            <Link
              to="/admin/products/new"
              className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-ink-inverse hover:bg-brand-primary-hover"
            >
              Add Product
            </Link>
          }
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-xl border border-surface-border bg-surface-base md:block">
            <table className="min-w-full divide-y divide-surface-border text-left text-sm">
              <thead className="bg-surface-muted text-xs font-semibold uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={
                        items.length > 0 && selectedIds.length === items.length
                      }
                      onChange={toggleSelectAll}
                      aria-label="Select all products"
                      className="h-4 w-4 rounded border-surface-border"
                    />
                  </th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => navigate(`/admin/products/${item.id}`)}
                    className="cursor-pointer transition-colors hover:bg-surface-muted/60"
                  >
                    <td
                      className="px-4 py-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(item.id)}
                        onChange={() => toggleSelect(item.id)}
                        aria-label={`Select ${item.title}`}
                        className="h-4 w-4 rounded border-surface-border"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt={item.title}
                            className="h-10 w-10 rounded-lg border border-surface-border object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-surface-border bg-surface-muted text-xs text-ink-muted">
                            Img
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">
                            {item.title}
                          </p>
                          <p className="truncate text-xs text-ink-muted">
                            {item.brand}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">
                      {item.type === "preowned_phone" ? "Phone" : "Accessory"}
                    </td>
                    <td className="px-4 py-3 font-medium text-ink">
                      {formatRupees(item.price)}
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{item.stock}</td>
                    <td className="px-4 py-3">
                      <StatusBadge variant={statusBadgeVariant(item.status)}>
                        {item.status}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {items.map((item) => (
              <div
                key={item.id}
                onClick={() => navigate(`/admin/products/${item.id}`)}
                className="flex items-center gap-3 rounded-xl border border-surface-border bg-surface-base p-3 shadow-sm active:bg-surface-muted"
              >
                <div onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(item.id)}
                    onChange={() => toggleSelect(item.id)}
                    aria-label={`Select ${item.title}`}
                    className="h-4 w-4 rounded border-surface-border"
                  />
                </div>
                {item.thumbnailUrl ? (
                  <img
                    src={item.thumbnailUrl}
                    alt={item.title}
                    className="h-14 w-14 shrink-0 rounded-lg border border-surface-border object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-surface-border bg-surface-muted text-xs text-ink-muted">
                    No img
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">
                    {item.title}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {item.brand} &middot;{" "}
                    {item.type === "preowned_phone" ? "Phone" : "Accessory"}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-ink">
                      {formatRupees(item.price)}
                    </span>
                    <StatusBadge variant={statusBadgeVariant(item.status)}>
                      {item.status}
                    </StatusBadge>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 ? (
            <div className="mt-4 flex items-center justify-between text-sm">
              <span className="text-ink-muted">
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-lg border border-surface-border bg-surface-base px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-surface-border bg-surface-base px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          ) : null}
        </>
      )}

      <ConfirmDialog
        open={confirmBulkDelete}
        title="Delete selected products"
        message={`Permanently delete ${selectedIds.length} selected product(s) and their uploaded images?`}
        confirmLabel="Delete"
        destructive
        loading={bulkDeleting}
        onConfirm={() => void runBulkAction("delete")}
        onCancel={() => setConfirmBulkDelete(false)}
      />
    </div>
  );
}
