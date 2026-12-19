import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { StoreLayout } from "@client/components/store/StoreLayout";
import { useSiteConfig } from "@client/context/SiteConfigContext";
import { FormField, StatusBadge } from "@client/components/ui";
import { formatINR, whatsappLink } from "@client/lib/format";

interface TrackBooking {
  bookingCode: string;
  brand: string;
  model: string;
  issue: string;
  serviceType: string;
  preferredDate: string | null;
  preferredSlot: string | null;
  status: string;
  quotedPrice: number | null;
  finalPrice: number | null;
  advancePaid: number;
  estimatedReadyAt: string | null;
  customerName: string;
}

interface TimelineItem {
  id: string;
  status: string;
  note: string | null;
  createdAt: string;
}

export function TrackRepairPage() {
  const [params] = useSearchParams();
  const { config } = useSiteConfig();

  const [code, setCode] = useState(params.get("code") ?? "");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<TrackBooking | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);

  useEffect(() => {
    const prefill = params.get("code");
    if (prefill) setCode(prefill);
  }, [params]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBooking(null);
    setLoading(true);
    try {
      const res = await fetch(
        `/api/public/repairs/track?code=${encodeURIComponent(code.trim())}&phone=${encodeURIComponent(phone.trim())}`,
      );
      const data = (await res.json().catch(() => ({}))) as {
        booking?: TrackBooking;
        timeline?: TimelineItem[];
        error?: string;
      };
      if (!res.ok || !data.booking) {
        throw new Error(data.error ?? "Booking not found. Check your code and phone.");
      }
      setBooking(data.booking);
      setTimeline(data.timeline ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to track booking.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <StoreLayout>
      <div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-bold text-ink">Track Your Repair</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Enter your booking code and mobile number to see live status updates.
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-6 space-y-4 rounded-2xl border border-surface-border bg-surface-base p-5"
        >
          {error ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}
          <FormField id="trk-code" label="Booking code" required>
            <input
              id="trk-code"
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. RPR-1234567"
              className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm"
            />
          </FormField>
          <FormField id="trk-phone" label="Mobile number" required>
            <input
              id="trk-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
              placeholder="10-digit mobile number"
              className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm"
            />
          </FormField>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-brand-primary py-2.5 text-sm font-semibold text-ink-inverse disabled:opacity-60"
          >
            {loading ? "Checking..." : "Track Status"}
          </button>
        </form>

        {booking ? (
          <div className="mt-6 space-y-5 rounded-2xl border border-surface-border bg-surface-base p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-ink-muted">
                  {booking.bookingCode}
                </p>
                <h2 className="text-lg font-bold text-ink">
                  {booking.brand} {booking.model}
                </h2>
                <p className="text-xs capitalize text-ink-muted">
                  {booking.issue.replace(/_/g, " ")}
                </p>
              </div>
              <StatusBadge variant={booking.status === "ready" || booking.status === "delivered" ? "success" : "info"}>
                {booking.status.replace(/_/g, " ")}
              </StatusBadge>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl bg-surface-muted p-3 text-sm">
              <div>
                <p className="text-xs text-ink-muted">Quoted Price</p>
                <p className="font-semibold text-ink">
                  {booking.quotedPrice != null ? formatINR(booking.quotedPrice) : "Pending"}
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Final Price</p>
                <p className="font-semibold text-ink">
                  {booking.finalPrice != null ? formatINR(booking.finalPrice) : "Pending"}
                </p>
              </div>
              {booking.estimatedReadyAt ? (
                <div className="col-span-2">
                  <p className="text-xs text-ink-muted">Estimated Ready</p>
                  <p className="font-medium text-ink">{booking.estimatedReadyAt}</p>
                </div>
              ) : null}
            </div>

            <div>
              <h3 className="mb-3 text-sm font-semibold text-ink">Status Timeline</h3>
              <ol className="space-y-3 border-l-2 border-surface-border pl-4">
                {timeline.map((item, idx) => (
                  <li key={item.id} className="relative">
                    <span
                      className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ${
                        idx === timeline.length - 1 ? "bg-brand-primary" : "bg-surface-border"
                      }`}
                    />
                    <p className="text-sm font-semibold capitalize text-ink">
                      {item.status.replace(/_/g, " ")}
                    </p>
                    {item.note ? (
                      <p className="text-xs text-ink-muted">{item.note}</p>
                    ) : null}
                    <p className="text-[11px] text-ink-muted">
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </li>
                ))}
              </ol>
            </div>

            {config.contact.whatsapp ? (
              <a
                href={whatsappLink(
                  config.contact.whatsapp,
                  `Hi ${config.shopName}, I have a question about repair booking ${booking.bookingCode}.`,
                )}
                target="_blank"
                rel="noreferrer"
                className="block w-full rounded-lg bg-emerald-600 py-2.5 text-center text-sm font-semibold text-white"
              >
                Contact Shop on WhatsApp
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </StoreLayout>
  );
}
