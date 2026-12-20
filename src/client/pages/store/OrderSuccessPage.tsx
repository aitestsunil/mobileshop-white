import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { StoreLayout } from "@client/components/store/StoreLayout";
import { useSiteConfig } from "@client/context/SiteConfigContext";
import { formatINR, whatsappLink } from "@client/lib/format";

interface OrderDetail {
  orderNumber: string;
  status: string;
  paymentMethod: string;
  paymentStatus?: string;
  total: number;
  items: Array<{ id: string; title: string; price: number; qty: number }>;
  customer: { name: string; phone: string };
}

export function OrderSuccessPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const [params] = useSearchParams();
  const phone = params.get("phone") ?? "";
  const { config } = useSiteConfig();

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orderNumber || !phone) {
      setLoading(false);
      return;
    }
    void fetch(
      `/api/public/orders/${encodeURIComponent(orderNumber)}?phone=${encodeURIComponent(phone)}`,
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { order?: OrderDetail } | null) => {
        setOrder(data?.order ?? null);
      })
      .finally(() => setLoading(false));
  }, [orderNumber, phone]);

  return (
    <StoreLayout>
      <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-surface-border bg-surface-base p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-xl text-emerald-700">
            &#10003;
          </div>
          <h1 className="text-2xl font-bold text-ink">Order Confirmed!</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Order #{orderNumber}
          </p>

          {loading ? (
            <p className="mt-4 text-sm text-ink-muted">Loading order details...</p>
          ) : order ? (
            <div className="mt-6 space-y-3 rounded-xl bg-surface-muted p-4 text-left text-sm">
              <p className="font-semibold text-ink">
                Thank you, {order.customer.name}!
              </p>
              <ul className="space-y-1.5 border-y border-surface-border py-2">
                {order.items.map((item) => (
                  <li key={item.id} className="flex justify-between">
                    <span>
                      {item.title} &times; {item.qty}
                    </span>
                    <span className="font-medium">
                      {formatINR(item.price * item.qty)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="flex justify-between font-bold text-ink">
                <span>Total</span>
                <span>{formatINR(order.total)}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                <span>
                  Method:{" "}
                  {order.paymentMethod === "razorpay"
                    ? "Online (Razorpay)"
                    : order.paymentMethod === "cod"
                      ? "Cash on Delivery"
                      : "Pay at Shop"}
                </span>
                {(() => {
                  const raw =
                    params.get("paid") === "1"
                      ? "paid"
                      : (order.paymentStatus ?? "unpaid").toLowerCase();
                  const label =
                    raw === "paid"
                      ? "Paid"
                      : raw === "refunded"
                        ? "Refunded"
                        : raw === "failed"
                          ? "Failed"
                          : "Pending";
                  const cls =
                    raw === "paid"
                      ? "bg-emerald-100 text-emerald-800"
                      : raw === "refunded"
                        ? "bg-amber-100 text-amber-800"
                        : raw === "failed"
                          ? "bg-red-100 text-red-800"
                          : "bg-slate-200 text-slate-700";
                  return (
                    <span className={`rounded-full px-2.5 py-0.5 font-semibold ${cls}`}>
                      {label}
                    </span>
                  );
                })()}
              </div>
            </div>
          ) : null}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            {config.contact.whatsapp ? (
              <a
                href={whatsappLink(
                  config.contact.whatsapp,
                  `Hi ${config.shopName}, I just placed order #${orderNumber}.`,
                )}
                target="_blank"
                rel="noreferrer"
                className="flex-1 rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white"
              >
                Message on WhatsApp
              </a>
            ) : null}
            <Link
              to="/"
              className="flex-1 rounded-lg border border-surface-border py-2.5 text-sm font-semibold text-ink"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    </StoreLayout>
  );
}
