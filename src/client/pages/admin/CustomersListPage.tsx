import { useEffect, useState } from "react";
import { EmptyState, PageHeader } from "@client/components/ui";
import { formatINR } from "@client/lib/format";

interface CustomerRow {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  city: string | null;
  totalOrders: number;
  totalRepairs: number;
  totalSpent: number;
  lastVisit: string;
}

export function CustomersListPage() {
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
    void fetch(`/api/admin/customers${params}`)
      .then((r) => r.json())
      .then((d: { items?: CustomerRow[] }) => setItems(d.items ?? []))
      .finally(() => setLoading(false));
  }, [search]);

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Browse customer profiles, orders, and repair history."
        actions={
          <a
            href="/api/admin/customers/export"
            className="rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface-muted"
          >
            Export CSV
          </a>
        }
      />

      <div className="mb-4">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, phone, or email..."
          className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm sm:max-w-sm"
        />
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-ink-muted">Loading customers...</p>
      ) : items.length === 0 ? (
        <EmptyState title="No customers yet" description="Customers appear here after placing an order or repair booking." />
      ) : (
        <div className="space-y-3">
          {items.map((c) => (
            <div key={c.id} className="rounded-xl border border-surface-border bg-surface-base p-4 hover:bg-surface-muted/40">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <a href={`/admin/customers/${c.id}`} className="text-sm font-bold text-brand-primary hover:underline">{c.name}</a>
                  <p className="text-xs text-ink-muted">
                    {c.phone} {c.email ? `· ${c.email}` : ""} {c.city ? `· ${c.city}` : ""}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="text-sm font-bold text-ink">{formatINR(c.totalSpent)}</p>
                  <p className="text-ink-muted">
                    {c.totalOrders} orders &middot; {c.totalRepairs} repairs
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
