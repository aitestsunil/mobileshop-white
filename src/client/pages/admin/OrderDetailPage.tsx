import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { FormField, PageHeader, StatusBadge, useToast } from "@client/components/ui";
import { useSiteConfig } from "@client/context/SiteConfigContext";
import { formatINR, whatsappLink } from "@client/lib/format";

interface OrderDetailData {
  order: {
    id: string;
    orderNumber: string;
    status: string;
    paymentMethod: string;
    paymentStatus: string;
    subtotal: number;
    discount: number;
    total: number;
    notes: string | null;
    createdAt: string;
  };
  customer: {
    name: string;
    phone: string;
    address: string | null;
    city: string | null;
    pincode: string | null;
  } | null;
  items: Array<{
    id: string;
    titleSnapshot: string;
    price: number;
    qty: number;
    thumbnailUrl: string | null;
  }>;
  logs: Array<{ id: string; status: string; note: string | null; createdAt: string }>;
  templates: Record<string, string>;
}

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { config } = useSiteConfig();
  const { showToast } = useToast();

  const [data, setData] = useState<OrderDetailData | null>(null);
  const [status, setStatus] = useState("pending");
  const [paymentStatus, setPaymentStatus] = useState("unpaid");
  const [notes, setNotes] = useState("");
  const [logNote, setLogNote] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const res = await fetch(`/api/admin/orders/${id}`);
    if (!res.ok) return;
    const d = (await res.json()) as OrderDetailData;
    setData(d);
    setStatus(d.order.status);
    setPaymentStatus(d.order.paymentStatus);
    setNotes(d.order.notes ?? "");
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/orders/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, paymentStatus, notes, logNote }),
      });
      if (!res.ok) throw new Error("Update failed");
      setLogNote("");
      showToast("Order updated.", "success");
      await load();
    } catch {
      showToast("Failed to update order.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (!data) return <p className="text-sm text-ink-muted">Loading order...</p>;

  const { order, customer, items, logs, templates } = data;
  const tpl =
    templates[order.status]?.trim() ||
    `Hi {{name}}, your order {{order}} at {{shop}} is now ${order.status}. Total: {{total}}.`;
  const waMsg = tpl
    .replace(/\{\{name\}\}|\{name\}/g, customer?.name ?? "Customer")
    .replace(/\{\{order\}\}|\{\{code\}\}|\{code\}/g, order.orderNumber)
    .replace(/\{\{shop\}\}|\{\{shop_name\}\}|\{shop_name\}/g, config.shopName)
    .replace(/\{\{total\}\}|\{\{price\}\}|\{price\}/g, formatINR(order.total));

  return (
    <div className="space-y-6">
      <PageHeader
        title={order.orderNumber}
        description={new Date(order.createdAt).toLocaleString()}
        actions={
          <>
            <Link to="/admin/orders" className="rounded-lg border border-surface-border px-3 py-2 text-xs font-semibold print:hidden">Back</Link>
            <button type="button" onClick={() => { document.body.setAttribute("data-print-size", "a4"); window.print(); }} className="rounded-lg border border-surface-border px-3 py-2 text-xs font-semibold print:hidden">Print A4</button>
            <button type="button" onClick={() => { document.body.setAttribute("data-print-size", "80mm"); window.print(); }} className="rounded-lg border border-surface-border px-3 py-2 text-xs font-semibold print:hidden">Print 80mm</button>
            {customer?.phone ? (
              <a href={whatsappLink(customer.phone, waMsg)} target="_blank" rel="noreferrer" className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white print:hidden">
                WhatsApp Update
              </a>
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-surface-border bg-surface-base p-5">
            <h2 className="mb-3 text-base font-semibold text-ink">Items</h2>
            <ul className="divide-y divide-surface-border">
              {items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="flex items-center gap-3">
                    {item.thumbnailUrl ? (
                      <img src={item.thumbnailUrl} alt="" className="h-12 w-12 rounded-lg object-cover" />
                    ) : (
                      <div className="h-12 w-12 rounded-lg bg-surface-muted" />
                    )}
                    <div>
                      <p className="font-semibold text-ink">{item.titleSnapshot}</p>
                      <p className="text-xs text-ink-muted">{formatINR(item.price)} &times; {item.qty}</p>
                    </div>
                  </div>
                  <span className="font-bold text-ink">{formatINR(item.price * item.qty)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between border-t border-surface-border pt-3 text-base font-bold text-ink">
              <span>Total</span>
              <span>{formatINR(order.total)}</span>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-4 rounded-xl border border-surface-border bg-surface-base p-5 print:hidden">
            <h2 className="text-base font-semibold text-ink">Update Order</h2>
            <div className="grid grid-cols-2 gap-3">
              <FormField id="o-status" label="Status">
                <select id="o-status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm">
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="packed">Packed</option>
                  <option value="shipped">Shipped</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled (restores stock)</option>
                </select>
              </FormField>
              <FormField id="o-pay" label="Payment">
                <select id="o-pay" value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm">
                  <option value="unpaid">Unpaid</option>
                  <option value="paid">Paid</option>
                  <option value="refunded">Refunded</option>
                </select>
              </FormField>
            </div>
            <FormField id="o-log" label="Status note">
              <input id="o-log" value={logNote} onChange={(e) => setLogNote(e.target.value)} placeholder="Optional note" className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </FormField>
            <FormField id="o-notes" label="Internal notes">
              <textarea id="o-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </FormField>
            <button type="submit" disabled={saving} className="w-full rounded-lg bg-brand-primary py-2.5 text-sm font-semibold text-ink-inverse disabled:opacity-60">
              {saving ? "Saving..." : "Save Order"}
            </button>
          </form>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-surface-border bg-surface-base p-5 text-sm">
            <h2 className="mb-2 text-base font-semibold text-ink">Customer</h2>
            <p className="font-semibold">{customer?.name}</p>
            <p className="text-ink-muted">{customer?.phone}</p>
            {customer?.address ? (
              <p className="mt-2 text-xs text-ink-muted">
                {customer.address}, {customer.city} {customer.pincode}
              </p>
            ) : null}
            {customer?.phone ? (
              <div className="mt-3 flex gap-2 print:hidden">
                <a href={`tel:${customer.phone}`} className="rounded-lg border border-surface-border px-3 py-1 text-xs font-semibold">Call</a>
                <a href={whatsappLink(customer.phone)} target="_blank" rel="noreferrer" className="rounded-lg border border-emerald-600 px-3 py-1 text-xs font-semibold text-emerald-700">WhatsApp</a>
              </div>
            ) : null}
          </div>

          <div className="rounded-xl border border-surface-border bg-surface-base p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-ink">Timeline</h2>
              <StatusBadge>{order.status}</StatusBadge>
            </div>
            <ol className="space-y-2.5 border-l-2 border-surface-border pl-3 text-xs">
              {logs.length === 0 ? (
                <li className="text-ink-muted">No status changes logged yet.</li>
              ) : (
                logs.map((l) => (
                  <li key={l.id}>
                    <p className="font-semibold capitalize text-ink">{l.status}</p>
                    {l.note ? <p className="text-ink-muted">{l.note}</p> : null}
                    <p className="text-[11px] text-ink-muted">{new Date(l.createdAt).toLocaleString()}</p>
                  </li>
                ))
              )}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
