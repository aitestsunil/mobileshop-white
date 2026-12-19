import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { FormField, PageHeader, StatusBadge, useToast } from "@client/components/ui";
import { formatINR, whatsappLink } from "@client/lib/format";

interface CustomerDetailData {
  customer: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    address: string | null;
    city: string | null;
    pincode: string | null;
  };
  orders: Array<{ id: string; orderNumber: string; total: number; status: string; createdAt: string }>;
  repairs: Array<{ id: string; bookingCode: string; brand: string; model: string; status: string; createdAt: string }>;
}

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const [data, setData] = useState<CustomerDetailData | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const res = await fetch(`/api/admin/customers/${id}`);
    if (!res.ok) return;
    const d = (await res.json()) as CustomerDetailData;
    setData(d);
    setName(d.customer.name);
    setEmail(d.customer.email ?? "");
    setAddress(d.customer.address ?? "");
    setCity(d.customer.city ?? "");
    setPincode(d.customer.pincode ?? "");
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/customers/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, address, city, pincode }),
      });
      if (!res.ok) throw new Error("Save failed");
      showToast("Customer updated.", "success");
      await load();
    } catch {
      showToast("Failed to update customer.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (!data) return <p className="text-sm text-ink-muted">Loading customer...</p>;

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.customer.name}
        description={data.customer.phone}
        actions={
          <>
            <Link to="/admin/customers" className="rounded-lg border border-surface-border px-3 py-2 text-xs font-semibold">Back</Link>
            <a href={`tel:${data.customer.phone}`} className="rounded-lg border border-surface-border px-3 py-2 text-xs font-semibold">Call</a>
            <a href={whatsappLink(data.customer.phone)} target="_blank" rel="noreferrer" className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white">WhatsApp</a>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form onSubmit={handleSave} className="space-y-3 rounded-xl border border-surface-border bg-surface-base p-5">
          <h2 className="text-base font-semibold text-ink">Edit Customer</h2>
          <FormField id="cu-name" label="Name" required>
            <input id="cu-name" required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
          </FormField>
          <FormField id="cu-email" label="Email">
            <input id="cu-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
          </FormField>
          <FormField id="cu-addr" label="Address">
            <textarea id="cu-addr" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField id="cu-city" label="City">
              <input id="cu-city" value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </FormField>
            <FormField id="cu-pin" label="Pincode">
              <input id="cu-pin" value={pincode} onChange={(e) => setPincode(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </FormField>
          </div>
          <button type="submit" disabled={saving} className="w-full rounded-lg bg-brand-primary py-2 text-sm font-semibold text-ink-inverse disabled:opacity-60">
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </form>

        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-xl border border-surface-border bg-surface-base p-5">
            <h2 className="mb-3 text-base font-semibold text-ink">Orders ({data.orders.length})</h2>
            {data.orders.length === 0 ? (
              <p className="text-xs text-ink-muted">No orders yet.</p>
            ) : (
              <ul className="divide-y divide-surface-border text-sm">
                {data.orders.map((o) => (
                  <li key={o.id} className="flex items-center justify-between py-2.5">
                    <Link to={`/admin/orders/${o.id}`} className="font-semibold text-brand-primary hover:underline">
                      {o.orderNumber}
                    </Link>
                    <div className="flex items-center gap-2">
                      <span className="font-bold">{formatINR(o.total)}</span>
                      <StatusBadge>{o.status}</StatusBadge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-surface-border bg-surface-base p-5">
            <h2 className="mb-3 text-base font-semibold text-ink">Repairs ({data.repairs.length})</h2>
            {data.repairs.length === 0 ? (
              <p className="text-xs text-ink-muted">No repairs yet.</p>
            ) : (
              <ul className="divide-y divide-surface-border text-sm">
                {data.repairs.map((r) => (
                  <li key={r.id} className="flex items-center justify-between py-2.5">
                    <Link to={`/admin/repairs/${r.id}`} className="font-semibold text-brand-primary hover:underline">
                      {r.bookingCode} &middot; {r.brand} {r.model}
                    </Link>
                    <StatusBadge>{r.status.replace(/_/g, " ")}</StatusBadge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
