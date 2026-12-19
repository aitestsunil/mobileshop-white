import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { FormField, PageHeader, StatusBadge, useToast } from "@client/components/ui";
import { useSiteConfig } from "@client/context/SiteConfigContext";
import { formatINR, whatsappLink } from "@client/lib/format";

interface BookingDetail {
  id: string;
  bookingCode: string;
  brand: string;
  model: string;
  issue: string;
  description: string | null;
  serviceType: string;
  preferredDate: string | null;
  preferredSlot: string | null;
  status: string;
  quotedPrice: number | null;
  finalPrice: number | null;
  advancePaid: number;
  pickupAddress: string | null;
  deviceColor: string | null;
  devicePasswordNote: string | null;
  estimatedReadyAt: string | null;
  cancelReason: string | null;
  technicianNotes: string | null;
  createdAt: string;
}

interface LogRow {
  id: string;
  status: string;
  note: string | null;
  createdAt: string;
}

export function RepairDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { config } = useSiteConfig();
  const { showToast } = useToast();

  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [customer, setCustomer] = useState<{ name: string; phone: string } | null>(null);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [templates, setTemplates] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [showPass, setShowPass] = useState(false);

  const [status, setStatus] = useState("booked");
  const [note, setNote] = useState("");
  const [quoted, setQuoted] = useState("");
  const [finalP, setFinalP] = useState("");
  const [advance, setAdvance] = useState("0");
  const [estReady, setEstReady] = useState("");
  const [techNotes, setTechNotes] = useState("");
  const [passNote, setPassNote] = useState("");
  const [saving, setSaving] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/repairs/${id}`);
      const data = (await res.json()) as {
        booking?: BookingDetail;
        customer?: { name: string; phone: string } | null;
        logs?: LogRow[];
        templates?: Record<string, string>;
        error?: string;
      };
      if (!res.ok || !data.booking) throw new Error(data.error ?? "Not found");
      const b = data.booking;
      setBooking(b);
      setCustomer(data.customer ?? null);
      setLogs(data.logs ?? []);
      setTemplates(data.templates ?? {});
      setStatus(b.status);
      setQuoted(b.quotedPrice != null ? String(b.quotedPrice / 100) : "");
      setFinalP(b.finalPrice != null ? String(b.finalPrice / 100) : "");
      setAdvance(String((b.advancePaid ?? 0) / 100));
      setEstReady(b.estimatedReadyAt ?? "");
      setTechNotes(b.technicianNotes ?? "");
      setPassNote(b.devicePasswordNote ?? "");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Load failed", "error");
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/repairs/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          note: note.trim(),
          quotedPrice: quoted ? Math.round(Number.parseFloat(quoted) * 100) : null,
          finalPrice: finalP ? Math.round(Number.parseFloat(finalP) * 100) : null,
          advancePaid: Math.round((Number.parseFloat(advance) || 0) * 100),
          estimatedReadyAt: estReady.trim() || null,
          technicianNotes: techNotes.trim() || null,
          devicePasswordNote: passNote.trim() || null,
        }),
      });
      if (!res.ok) throw new Error("Save failed");
      setNote("");
      showToast("Booking updated.", "success");
      await loadDetail();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading || !booking) {
    return <p className="text-sm text-ink-muted">Loading booking...</p>;
  }

  const totalPaise = booking.finalPrice ?? booking.quotedPrice ?? 0;
  const balancePaise = Math.max(0, totalPaise - (booking.advancePaid ?? 0));
  const trackUrl = `${window.location.origin}/track?code=${encodeURIComponent(booking.bookingCode)}`;
  const rawTpl =
    templates[booking.status]?.trim() ||
    `Hi {{name}}, update on your repair {{code}} for {{device}} at {{shop}}. Status: ${booking.status}. Track: {{track_url}}`;
  const waMessage = rawTpl
    .replace(/\{\{name\}\}/g, customer?.name ?? "Customer")
    .replace(/\{\{code\}\}/g, booking.bookingCode)
    .replace(/\{\{device\}\}/g, `${booking.brand} ${booking.model}`)
    .replace(/\{\{shop\}\}/g, config.shopName)
    .replace(/\{\{price\}\}/g, totalPaise > 0 ? formatINR(totalPaise) : "TBD")
    .replace(/\{\{track_url\}\}/g, trackUrl);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${booking.bookingCode}`}
        description={`${booking.brand} ${booking.model} · ${booking.issue.replace(/_/g, " ")}`}
        actions={
          <>
            <Link
              to="/admin/repairs"
              className="rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-xs font-semibold text-ink print:hidden"
            >
              Back
            </Link>
            <button
              type="button"
              onClick={() => {
                document.body.setAttribute("data-print-size", "a4");
                window.print();
              }}
              className="rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-xs font-semibold text-ink print:hidden"
            >
              Print A4
            </button>
            <button
              type="button"
              onClick={() => {
                document.body.setAttribute("data-print-size", "80mm");
                window.print();
              }}
              className="rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-xs font-semibold text-ink print:hidden"
            >
              Print 80mm
            </button>
            {customer?.phone ? (
              <a
                href={whatsappLink(customer.phone, waMessage)}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white print:hidden"
              >
                Send WhatsApp Update
              </a>
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form onSubmit={handleSave} className="space-y-4 lg:col-span-2 print:hidden">
          <div className="rounded-xl border border-surface-border bg-surface-base p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-ink">Update Status &amp; Pricing</h2>
              <StatusBadge variant="info">{booking.status.replace(/_/g, " ")}</StatusBadge>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="d-status" label="Status">
                <select id="d-status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm">
                  <option value="booked">Booked</option>
                  <option value="received">Received</option>
                  <option value="diagnosing">Diagnosing</option>
                  <option value="awaiting_approval">Awaiting Approval</option>
                  <option value="repairing">Repairing</option>
                  <option value="ready">Ready</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </FormField>
              <FormField id="d-est" label="Estimated ready time">
                <input id="d-est" type="text" value={estReady} onChange={(e) => setEstReady(e.target.value)} placeholder="e.g. Today 6:00 PM" className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
              </FormField>
            </div>

            <FormField id="d-note" label="Status change note (shown to customer on /track)">
              <input id="d-note" type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note for this status update" className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </FormField>

            <div className="grid grid-cols-3 gap-3">
              <FormField id="d-quoted" label="Quoted (₹)">
                <input id="d-quoted" type="number" min="0" value={quoted} onChange={(e) => setQuoted(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
              </FormField>
              <FormField id="d-final" label="Final (₹)">
                <input id="d-final" type="number" min="0" value={finalP} onChange={(e) => setFinalP(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
              </FormField>
              <FormField id="d-adv" label="Advance (₹)">
                <input id="d-adv" type="number" min="0" value={advance} onChange={(e) => setAdvance(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
              </FormField>
            </div>

            <p className="text-sm font-semibold text-ink">
              Balance due: {formatINR(balancePaise)}
            </p>

            <FormField id="d-tech" label="Technician notes (private)">
              <textarea id="d-tech" rows={3} value={techNotes} onChange={(e) => setTechNotes(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </FormField>

            <FormField id="d-pass" label="Device password note (private)">
              <div className="flex gap-2">
                <input id="d-pass" type={showPass ? "text" : "password"} value={passNote} onChange={(e) => setPassNote(e.target.value)} className="flex-1 rounded-lg border border-surface-border px-3 py-2 text-sm" />
                <button type="button" onClick={() => setShowPass((v) => !v)} className="rounded-lg border border-surface-border px-3 text-xs font-semibold">
                  {showPass ? "Hide" : "Show"}
                </button>
              </div>
            </FormField>

            <button type="submit" disabled={saving} className="w-full rounded-lg bg-brand-primary py-2.5 text-sm font-semibold text-ink-inverse disabled:opacity-60">
              {saving ? "Saving..." : "Save Update"}
            </button>
          </div>
        </form>

        <div className="space-y-4">
          <div className="rounded-xl border border-surface-border bg-surface-base p-5 text-sm">
            <h2 className="mb-2 text-base font-semibold text-ink">Customer</h2>
            <p className="font-semibold">{customer?.name}</p>
            <p className="text-ink-muted">{customer?.phone}</p>
            {customer?.phone ? (
              <div className="mt-2 flex gap-2 print:hidden">
                <a href={`tel:${customer.phone}`} className="rounded-lg border border-surface-border px-3 py-1 text-xs font-semibold">Call</a>
                <a href={whatsappLink(customer.phone)} target="_blank" rel="noreferrer" className="rounded-lg border border-emerald-600 px-3 py-1 text-xs font-semibold text-emerald-700">WhatsApp</a>
              </div>
            ) : null}
            {booking.pickupAddress ? (
              <p className="mt-3 text-xs text-ink-muted">Pickup: {booking.pickupAddress}</p>
            ) : null}
          </div>

          <div className="rounded-xl border border-surface-border bg-surface-base p-5">
            <h2 className="mb-3 text-base font-semibold text-ink">Status History</h2>
            <ol className="space-y-2.5 border-l-2 border-surface-border pl-3 text-xs">
              {logs.map((l) => (
                <li key={l.id}>
                  <p className="font-semibold capitalize text-ink">{l.status.replace(/_/g, " ")}</p>
                  {l.note ? <p className="text-ink-muted">{l.note}</p> : null}
                  <p className="text-[11px] text-ink-muted">{new Date(l.createdAt).toLocaleString()}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
