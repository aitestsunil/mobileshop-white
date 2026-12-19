import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FormField, PageHeader, useToast } from "@client/components/ui";
import { formatINR } from "@client/lib/format";

interface ProductOption {
  id: string;
  title: string;
  brand: string;
  price: number;
  stock: number;
}

interface LineItem {
  product: ProductOption;
  qty: number;
}

export function NewOrderPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [search, setSearch] = useState("");
  const [results, setResults] = useState<ProductOption[]>([]);
  const [cart, setCart] = useState<LineItem[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"pay_at_shop" | "cod">("pay_at_shop");
  const [markPaid, setMarkPaid] = useState(true);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams({ status: "active", limit: "20" });
    if (search.trim()) params.set("search", search.trim());
    void fetch(`/api/admin/products?${params.toString()}`)
      .then((r) => r.json())
      .then((d: { items?: ProductOption[] }) => setResults(d.items ?? []))
      .catch(() => undefined);
  }, [search]);

  function addProduct(p: ProductOption) {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === p.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === p.id
            ? { ...i, qty: Math.min(p.stock, i.qty + 1) }
            : i,
        );
      }
      return [...prev, { product: p, qty: 1 }];
    });
  }

  function updateQty(id: string, qty: number) {
    setCart((prev) =>
      prev
        .map((i) => (i.product.id === id ? { ...i, qty: Math.min(i.product.stock, qty) } : i))
        .filter((i) => i.qty > 0),
    );
  }

  const total = cart.reduce((sum, i) => sum + i.product.price * i.qty, 0);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (cart.length === 0) {
      showToast("Add at least one product.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          paymentMethod,
          paymentStatus: markPaid ? "paid" : "unpaid",
          notes: notes.trim() || undefined,
          items: cart.map((i) => ({ productId: i.product.id, qty: i.qty })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to create order");
      showToast("Order created.", "success");
      navigate(data.id ? `/admin/orders/${data.id}` : "/admin/orders", { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to create order", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="New Order"
        description="Create an in-shop sale and deduct stock automatically."
        actions={
          <Link to="/admin/orders" className="rounded-lg border border-surface-border px-3 py-2 text-xs font-semibold">
            Back
          </Link>
        }
      />

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-xl border border-surface-border bg-surface-base p-4 space-y-3">
            <h2 className="text-sm font-semibold text-ink">1. Pick Products</h2>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products by title, brand, IMEI..."
              className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm"
            />
            <div className="max-h-60 space-y-1.5 overflow-y-auto">
              {results.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-lg border border-surface-border px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{p.title}</p>
                    <p className="text-xs text-ink-muted">
                      {formatINR(p.price)} &middot; Stock: {p.stock}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={p.stock <= 0}
                    onClick={() => addProduct(p)}
                    className="rounded-lg bg-brand-primary px-3 py-1 text-xs font-semibold text-ink-inverse disabled:opacity-40"
                  >
                    Add
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-surface-border bg-surface-base p-4 space-y-3">
            <h2 className="text-sm font-semibold text-ink">2. Customer Details</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField id="no-name" label="Customer name" required>
                <input id="no-name" required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
              </FormField>
              <FormField id="no-phone" label="Phone" required>
                <input id="no-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit phone" className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
              </FormField>
            </div>
            <FormField id="no-notes" label="Notes (optional)">
              <input id="no-notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </FormField>
          </div>
        </div>

        <div className="self-start rounded-xl border border-surface-border bg-surface-base p-4 space-y-4">
          <h2 className="text-sm font-semibold text-ink">Order Summary</h2>
          {cart.length === 0 ? (
            <p className="text-xs text-ink-muted">No products added yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {cart.map((i) => (
                <li key={i.product.id} className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{i.product.title}</p>
                    <p className="text-xs text-ink-muted">{formatINR(i.product.price)}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => updateQty(i.product.id, i.qty - 1)} className="rounded border border-surface-border px-2 text-xs">-</button>
                    <span className="w-5 text-center text-xs">{i.qty}</span>
                    <button type="button" onClick={() => updateQty(i.product.id, i.qty + 1)} className="rounded border border-surface-border px-2 text-xs">+</button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="flex justify-between border-t border-surface-border pt-3 text-base font-bold">
            <span>Total</span>
            <span>{formatINR(total)}</span>
          </div>

          <FormField id="no-pay" label="Payment method">
            <select id="no-pay" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as "pay_at_shop" | "cod")} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm">
              <option value="pay_at_shop">Pay at Shop</option>
              <option value="cod">Cash on Delivery</option>
            </select>
          </FormField>

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={markPaid} onChange={(e) => setMarkPaid(e.target.checked)} className="h-4 w-4" />
            <span>Mark as Paid</span>
          </label>

          <button type="submit" disabled={submitting || cart.length === 0} className="w-full rounded-lg bg-brand-primary py-2.5 text-sm font-semibold text-ink-inverse disabled:opacity-60">
            {submitting ? "Creating..." : "Create Order"}
          </button>
        </div>
      </form>
    </div>
  );
}
