import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EmptyState, PageHeader, StatusBadge, useToast } from "@client/components/ui";
import { formatINR } from "@client/lib/format";

interface OrderRow {
  id: string;
  orderNumber: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  total: number;
  createdAt: string;
  customerName: string;
  customerPhone: string;
}

const TABS = ["all", "pending", "confirmed", "packed", "shipped", "delivered", "cancelled"] as const;

export function OrdersListPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [status, setStatus] = useState("all");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [items, setItems] = useState<OrderRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (status !== "all") params.set("status", status);
      if (paymentStatus) params.set("paymentStatus", paymentStatus);
      if (search.trim()) params.set("search", search.trim());
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      const res = await fetch(`/api/admin/orders?${params.toString()}`);
      const data = (await res.json()) as {
        items?: OrderRow[];
        counts?: Record<string, number>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Load failed");
      setItems(data.items ?? []);
      setCounts(data.counts ?? {});
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Load failed", "error");
    } finally {
      setLoading(false);
    }
  }, [status, paymentStatus, search, fromDate, toDate, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <PageHeader
        title="Orders"
        description="Track, fulfill, and invoice customer orders."
        actions={
          <>
            <a
              href={`/api/admin/orders/export?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`}
              className="rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface-muted"
            >
              Export CSV
            </a>
            <a
              href="/admin/orders/new"
              className="rounded-lg bg-brand-primary px-3.5 py-2 text-xs font-semibold text-ink-inverse hover:bg-brand-primary-hover"
            >
              New Order
            </a>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search order #, name, or phone..."
          className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm sm:flex-1"
        />
        <select
          aria-label="Payment status filter"
          value={paymentStatus}
          onChange={(e) => setPaymentStatus(e.target.value)}
          className="rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-sm"
        >
          <option value="">All payments</option>
          <option value="paid">Paid</option>
          <option value="unpaid">Unpaid / Pending</option>
          <option value="refunded">Refunded</option>
        </select>
        <input
          type="date"
          aria-label="From date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-sm"
        />
        <input
          type="date"
          aria-label="To date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-sm"
        />
      </div>

      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-surface-border pb-px">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setStatus(t)}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-xs font-semibold capitalize ${
              status === t
                ? "border-brand-primary text-brand-primary"
                : "border-transparent text-ink-muted hover:text-ink"
            }`}
          >
            {t} ({counts[t] ?? 0})
          </button>
        ))}
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-ink-muted">Loading orders...</p>
      ) : items.length === 0 ? (
        <EmptyState title="No orders found" description="Customer orders will appear here." />
      ) : (
        <div className="space-y-3">
          {items.map((o) => (
            <div
              key={o.id}
              onClick={() => navigate(`/admin/orders/${o.id}`)}
              className="cursor-pointer rounded-xl border border-surface-border bg-surface-base p-4 hover:bg-surface-muted/50"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-brand-primary">{o.orderNumber}</p>
                  <p className="text-sm font-medium text-ink">
                    {o.customerName}{" "}
                    <span className="text-xs text-ink-muted">({o.customerPhone})</span>
                  </p>
                  <p className="text-xs text-ink-muted">
                    {new Date(o.createdAt).toLocaleString()} &middot;{" "}
                    {o.paymentMethod === "razorpay"
                      ? "Razorpay"
                      : o.paymentMethod === "cod"
                        ? "COD"
                        : "Pay at Shop"}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-sm font-bold text-ink">{formatINR(o.total)}</span>
                  <div className="flex gap-1.5">
                    <StatusBadge variant={o.paymentStatus === "paid" ? "success" : "warning"}>
                      {o.paymentStatus}
                    </StatusBadge>
                    <StatusBadge variant={o.status === "delivered" ? "success" : o.status === "cancelled" ? "danger" : "info"}>
                      {o.status}
                    </StatusBadge>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
