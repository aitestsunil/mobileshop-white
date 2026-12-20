import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { StoreLayout } from "@client/components/store/StoreLayout";
import { useSiteConfig } from "@client/context/SiteConfigContext";
import { FormField, StatusBadge, useToast } from "@client/components/ui";
import { formatINR, whatsappLink } from "@client/lib/format";

function loadRazorpayScript(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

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
  const { showToast } = useToast();

  const [code, setCode] = useState(params.get("code") ?? "");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<TrackBooking | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    void fetch("/api/public/payment-config")
      .then((r) => r.json())
      .then((d: { razorpayEnabled?: boolean }) =>
        setRazorpayEnabled(Boolean(d.razorpayEnabled)),
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    const prefill = params.get("code");
    if (prefill) setCode(prefill);
  }, [params]);

  async function refreshBooking(bookingCode: string, phoneNum: string) {
    const res = await fetch(
      `/api/public/repairs/track?code=${encodeURIComponent(bookingCode)}&phone=${encodeURIComponent(phoneNum)}`,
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
  }

  async function handlePayBalance() {
    if (!booking) return;
    setPaying(true);
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error("Could not load Razorpay checkout.");
      }

      const res = await fetch("/api/payments/razorpay/repair-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingCode: booking.bookingCode }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        razorpayOrderId?: string;
        amount?: number;
        keyId?: string;
        error?: string;
      };
      if (!res.ok || !data.razorpayOrderId || !data.keyId) {
        throw new Error(data.error ?? "Could not start payment.");
      }

      const rzp = new window.Razorpay({
        key: data.keyId,
        amount: data.amount,
        currency: "INR",
        name: config.shopName,
        image: config.logoUrl ?? undefined,
        description: `Repair balance ${booking.bookingCode}`,
        order_id: data.razorpayOrderId,
        prefill: { name: booking.customerName, contact: phone.trim() },
        theme: { color: config.theme.primary },
        modal: { ondismiss: () => setPaying(false) },
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const vRes = await fetch("/api/payments/razorpay/repair-verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(resp),
            });
            if (!vRes.ok) throw new Error("Payment verification failed.");
            showToast("Balance paid successfully!", "success");
            await refreshBooking(booking.bookingCode, phone.trim());
          } catch (err) {
            showToast(err instanceof Error ? err.message : "Verify failed", "error");
          } finally {
            setPaying(false);
          }
        },
      });
      rzp.on("payment.failed", (resp) => {
        setPaying(false);
        showToast(resp.error?.description ?? "Payment failed.", "error");
      });
      rzp.open();
    } catch (err) {
      setPaying(false);
      showToast(err instanceof Error ? err.message : "Payment failed.", "error");
    }
  }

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
              {(() => {
                const totalPaise = booking.finalPrice ?? booking.quotedPrice ?? 0;
                const balancePaise = Math.max(0, totalPaise - (booking.advancePaid ?? 0));
                if (totalPaise <= 0) return null;
                return (
                  <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 border-t border-surface-border pt-2.5">
                    <div>
                      <p className="text-xs text-ink-muted">Payment Status</p>
                      {balancePaise <= 0 ? (
                        <StatusBadge variant="success">Paid</StatusBadge>
                      ) : (
                        <div className="flex items-center gap-2">
                          <StatusBadge variant="warning">Pending</StatusBadge>
                          <span className="text-xs font-bold text-ink">
                            Balance: {formatINR(balancePaise)}
                          </span>
                        </div>
                      )}
                    </div>
                    {razorpayEnabled && balancePaise > 0 ? (
                      <button
                        type="button"
                        disabled={paying}
                        onClick={() => void handlePayBalance()}
                        className="rounded-lg bg-brand-primary px-4 py-2 text-xs font-semibold text-ink-inverse disabled:opacity-60"
                      >
                        {paying ? "Processing..." : `Pay Balance (${formatINR(balancePaise)})`}
                      </button>
                    ) : null}
                  </div>
                );
              })()}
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
