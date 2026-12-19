import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { PageHeader, StatusBadge } from "@client/components/ui";
import { formatINR } from "@client/lib/format";

interface DashboardData {
  stats: {
    todaySales: number;
    todayOrders: number;
    weekSales: number;
    weekOrders: number;
    monthSales: number;
    monthOrders: number;
    pendingOrders: number;
    readyRepairs: number;
    newRepairsToday: number;
  };
  salesChart: Array<{ day: string; salesRupees: number }>;
  latestOrders: Array<{
    id: string;
    orderNumber: string;
    total: number;
    status: string;
    customerName: string;
  }>;
  latestRepairs: Array<{
    id: string;
    bookingCode: string;
    brand: string;
    model: string;
    status: string;
    customerName: string;
  }>;
  lowStock: Array<{ id: string; title: string; stock: number }>;
  waitingApproval: Array<{
    id: string;
    bookingCode: string;
    brand: string;
    model: string;
  }>;
}

export function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetch("/api/admin/dashboard")
      .then((r) => r.json())
      .then((d: DashboardData) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div>
        <PageHeader title="Dashboard" description="Loading overview..." />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-xl bg-surface-base" />
          ))}
        </div>
      </div>
    );
  }

  const s = data.stats;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Live overview of sales, orders, and repairs."
      />

      {/* Metric cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border border-surface-border bg-surface-base p-4">
          <p className="text-xs font-medium text-ink-muted">Today Sales</p>
          <p className="mt-1 text-xl font-bold text-ink">{formatINR(s.todaySales)}</p>
          <p className="text-[11px] text-ink-muted">{s.todayOrders} order(s)</p>
        </div>
        <div className="rounded-xl border border-surface-border bg-surface-base p-4">
          <p className="text-xs font-medium text-ink-muted">This Week</p>
          <p className="mt-1 text-xl font-bold text-ink">{formatINR(s.weekSales)}</p>
          <p className="text-[11px] text-ink-muted">{s.weekOrders} order(s)</p>
        </div>
        <div className="rounded-xl border border-surface-border bg-surface-base p-4">
          <p className="text-xs font-medium text-ink-muted">This Month</p>
          <p className="mt-1 text-xl font-bold text-ink">{formatINR(s.monthSales)}</p>
          <p className="text-[11px] text-ink-muted">{s.monthOrders} order(s)</p>
        </div>
        <div className="rounded-xl border border-surface-border bg-surface-base p-4">
          <p className="text-xs font-medium text-ink-muted">Pending Orders</p>
          <p className="mt-1 text-xl font-bold text-brand-primary">{s.pendingOrders}</p>
          <Link to="/admin/orders" className="text-[11px] font-medium text-brand-primary hover:underline">
            View orders &rarr;
          </Link>
        </div>
        <div className="rounded-xl border border-surface-border bg-surface-base p-4">
          <p className="text-xs font-medium text-ink-muted">Repairs Ready</p>
          <p className="mt-1 text-xl font-bold text-emerald-700">{s.readyRepairs}</p>
          <p className="text-[11px] text-ink-muted">{s.newRepairsToday} new today</p>
        </div>
      </div>

      {/* 30-day Sales Chart */}
      <div className="rounded-xl border border-surface-border bg-surface-base p-5">
        <h2 className="mb-4 text-base font-semibold text-ink">Sales (Last 30 Days)</h2>
        {data.salesChart.length === 0 ? (
          <p className="py-10 text-center text-sm text-ink-muted">No sales data yet.</p>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.salesChart}>
                <XAxis dataKey="day" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip />
                <Bar dataKey="salesRupees" fill="rgb(var(--color-primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Lists */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-surface-border bg-surface-base p-5">
          <h2 className="mb-3 text-sm font-semibold text-ink">Latest Orders</h2>
          {data.latestOrders.length === 0 ? (
            <p className="text-xs text-ink-muted">No orders yet.</p>
          ) : (
            <ul className="divide-y divide-surface-border text-sm">
              {data.latestOrders.map((o) => (
                <li key={o.id} className="flex items-center justify-between py-2.5">
                  <Link to={`/admin/orders/${o.id}`} className="font-medium text-ink hover:text-brand-primary">
                    {o.orderNumber} <span className="text-xs text-ink-muted">&middot; {o.customerName}</span>
                  </Link>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold">{formatINR(o.total)}</span>
                    <StatusBadge>{o.status}</StatusBadge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-surface-border bg-surface-base p-5">
          <h2 className="mb-3 text-sm font-semibold text-ink">Latest Repairs</h2>
          {data.latestRepairs.length === 0 ? (
            <p className="text-xs text-ink-muted">No repairs yet.</p>
          ) : (
            <ul className="divide-y divide-surface-border text-sm">
              {data.latestRepairs.map((r) => (
                <li key={r.id} className="flex items-center justify-between py-2.5">
                  <Link to={`/admin/repairs/${r.id}`} className="font-medium text-ink hover:text-brand-primary">
                    {r.bookingCode} <span className="text-xs text-ink-muted">&middot; {r.brand} {r.model}</span>
                  </Link>
                  <StatusBadge>{r.status.replace(/_/g, " ")}</StatusBadge>
                </li>
              ))}
            </ul>
          )}
        </div>

        {data.lowStock.length > 0 ? (
          <div className="rounded-xl border border-surface-border bg-surface-base p-5">
            <h2 className="mb-3 text-sm font-semibold text-ink">Low-Stock Accessories</h2>
            <ul className="divide-y divide-surface-border text-sm">
              {data.lowStock.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-2">
                  <Link to={`/admin/products/${p.id}`} className="hover:text-brand-primary">{p.title}</Link>
                  <StatusBadge variant="warning">{p.stock} left</StatusBadge>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {data.waitingApproval.length > 0 ? (
          <div className="rounded-xl border border-surface-border bg-surface-base p-5">
            <h2 className="mb-3 text-sm font-semibold text-ink">Repairs Waiting Approval</h2>
            <ul className="divide-y divide-surface-border text-sm">
              {data.waitingApproval.map((r) => (
                <li key={r.id} className="flex items-center justify-between py-2">
                  <Link to={`/admin/repairs/${r.id}`} className="font-medium hover:text-brand-primary">
                    {r.bookingCode} &middot; {r.brand} {r.model}
                  </Link>
                  <StatusBadge variant="info">Approval</StatusBadge>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
