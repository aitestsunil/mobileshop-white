import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { FormField, Modal, PageHeader, useToast } from "@client/components/ui";
import { formatINR } from "@client/lib/format";

interface PriceRow {
  id: string;
  brand: string;
  model: string;
  issue: string;
  priceFrom: number;
  priceTo: number;
  estTime: string;
}

export function RepairPricesPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState<PriceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState("");

  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [issue, setIssue] = useState("screen");
  const [fromR, setFromR] = useState("");
  const [toR, setToR] = useState("");
  const [estTime, setEstTime] = useState("1–2 hours");

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/repairs/prices");
      const data = (await res.json()) as { items?: PriceRow[] };
      setItems(data.items ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/repairs/prices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        brand: brand.trim(),
        model: model.trim(),
        issue,
        priceFrom: Math.round((Number.parseFloat(fromR) || 0) * 100),
        priceTo: Math.round((Number.parseFloat(toR) || 0) * 100),
        estTime: estTime.trim(),
      }),
    });
    if (!res.ok) {
      showToast("Failed to save price.", "error");
      return;
    }
    showToast("Price added.", "success");
    setModalOpen(false);
    setBrand("");
    setModel("");
    setFromR("");
    setToR("");
    await load();
  }

  async function handleDelete(id: string) {
    await fetch(`/api/admin/repairs/prices/${id}`, { method: "DELETE" });
    showToast("Price removed.", "success");
    await load();
  }

  async function handleImport() {
    const res = await fetch("/api/admin/repairs/prices/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csv: csvText }),
    });
    const data = (await res.json().catch(() => ({}))) as { imported?: number; error?: string };
    if (!res.ok) {
      showToast(data.error ?? "Import failed.", "error");
      return;
    }
    showToast(`Imported ${data.imported ?? 0} row(s).`, "success");
    setCsvOpen(false);
    setCsvText("");
    await load();
  }

  return (
    <div>
      <PageHeader
        title="Repair Prices"
        description="Manage estimated repair prices shown in the booking wizard."
        actions={
          <>
            <Link to="/admin/repairs" className="rounded-lg border border-surface-border px-3 py-2 text-xs font-semibold">Back</Link>
            <a href="/api/admin/repairs/prices/export" className="rounded-lg border border-surface-border px-3 py-2 text-xs font-semibold">Export CSV</a>
            <button type="button" onClick={() => setCsvOpen(true)} className="rounded-lg border border-surface-border px-3 py-2 text-xs font-semibold">Import CSV</button>
            <button type="button" onClick={() => setModalOpen(true)} className="rounded-lg bg-brand-primary px-3 py-2 text-xs font-semibold text-ink-inverse">Add Price</button>
          </>
        }
      />

      {loading ? (
        <p className="text-sm text-ink-muted">Loading prices...</p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-surface-border bg-surface-base">
          <ul className="divide-y divide-surface-border">
            {items.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div>
                  <p className="font-semibold text-ink">{r.brand} {r.model} &middot; <span className="capitalize">{r.issue.replace(/_/g, " ")}</span></p>
                  <p className="text-xs text-ink-muted">{formatINR(r.priceFrom)} – {formatINR(r.priceTo)} &middot; {r.estTime}</p>
                </div>
                <button type="button" onClick={() => void handleDelete(r.id)} className="text-xs font-medium text-red-600">Delete</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Modal open={modalOpen} title="Add Repair Price" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleAdd} className="space-y-3">
          <FormField id="p-brand" label="Brand" required><input id="p-brand" required value={brand} onChange={(e) => setBrand(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
          <FormField id="p-model" label="Model" required><input id="p-model" required value={model} onChange={(e) => setModel(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
          <FormField id="p-issue" label="Issue"><select id="p-issue" value={issue} onChange={(e) => setIssue(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"><option value="screen">screen</option><option value="battery">battery</option><option value="charging">charging</option><option value="camera">camera</option><option value="speaker">speaker</option><option value="water_damage">water_damage</option><option value="software">software</option><option value="other">other</option></select></FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField id="p-from" label="From (₹)"><input id="p-from" type="number" value={fromR} onChange={(e) => setFromR(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
            <FormField id="p-to" label="To (₹)"><input id="p-to" type="number" value={toR} onChange={(e) => setToR(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
          </div>
          <FormField id="p-time" label="Est. time"><input id="p-time" value={estTime} onChange={(e) => setEstTime(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
          <button type="submit" className="w-full rounded-lg bg-brand-primary py-2 text-sm font-semibold text-ink-inverse">Save</button>
        </form>
      </Modal>

      <Modal open={csvOpen} title="Import CSV" onClose={() => setCsvOpen(false)}>
        <div className="space-y-3">
          <p className="text-xs text-ink-muted">Columns: brand,model,issue,price_from_rupees,price_to_rupees,est_time</p>
          <textarea rows={6} value={csvText} onChange={(e) => setCsvText(e.target.value)} className="w-full rounded-lg border border-surface-border p-2 font-mono text-xs" />
          <button type="button" onClick={() => void handleImport()} className="w-full rounded-lg bg-brand-primary py-2 text-sm font-semibold text-ink-inverse">Import</button>
        </div>
      </Modal>
    </div>
  );
}
