import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { StoreLayout } from "@client/components/store/StoreLayout";
import { useCart } from "@client/context/CartContext";
import { useSiteConfig } from "@client/context/SiteConfigContext";
import { FormField, useToast } from "@client/components/ui";
import { formatINR } from "@client/lib/format";

type PaymentMethodId = "razorpay" | "cod" | "pay_at_shop";

interface PaymentConfig {
  razorpayEnabled: boolean;
  codEnabled: boolean;
  keyId: string;
}

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (res: { error?: { description?: string } }) => void) => void;
    };
  }
}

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

export function CheckoutPage() {
  const { config } = useSiteConfig();
  const { items, subtotal, clearCart } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [payCfg, setPayCfg] = useState<PaymentConfig>({
    razorpayEnabled: false,
    codEnabled: true,
    keyId: "",
  });
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>("cod");
  const [submitting, setSubmitting] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/public/payment-config")
      .then((r) => r.json())
      .then((d: Partial<PaymentConfig>) => {
        const next: PaymentConfig = {
          razorpayEnabled: Boolean(d.razorpayEnabled),
          codEnabled: d.codEnabled !== false,
          keyId: d.keyId ?? "",
        };
        setPayCfg(next);
        setPaymentMethod(next.razorpayEnabled ? "razorpay" : "cod");
      })
      .catch(() => {});
  }, []);

  async function placeCodOrder(overrideMethod: "cod" | "pay_at_shop") {
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        city: city.trim(),
        pincode: pincode.trim(),
        notes: notes.trim(),
        paymentMethod: overrideMethod,
        items: items.map((i) => ({ productId: i.productId, qty: i.qty })),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      orderNumber?: string;
      error?: string;
    };
    if (!res.ok || !data.orderNumber) {
      throw new Error(data.error ?? "Failed to place order.");
    }
    clearCart();
    navigate(
      `/order/${encodeURIComponent(data.orderNumber)}?phone=${encodeURIComponent(phone.trim())}`,
      { replace: true },
    );
  }

  async function startRazorpayPayment() {
    setPayError(null);
    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) {
      throw new Error("Could not load Razorpay checkout. Check your connection.");
    }

    const res = await fetch("/api/payments/razorpay/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        city: city.trim(),
        pincode: pincode.trim(),
        items: items.map((i) => ({ productId: i.productId, qty: i.qty })),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      orderId?: string;
      orderNumber?: string;
      razorpayOrderId?: string;
      amount?: number;
      keyId?: string;
      error?: string;
    };
    if (!res.ok || !data.razorpayOrderId || !data.keyId) {
      throw new Error(data.error ?? "Failed to start online payment.");
    }

    const rzp = new window.Razorpay({
      key: data.keyId,
      amount: data.amount,
      currency: "INR",
      name: config.shopName,
      image: config.logoUrl ?? undefined,
      description: `Order ${data.orderNumber ?? ""}`,
      order_id: data.razorpayOrderId,
      prefill: {
        name: name.trim(),
        contact: phone.trim(),
        email: email.trim() || undefined,
      },
      theme: { color: config.theme.primary },
      modal: {
        ondismiss: () => {
          setSubmitting(false);
          setPayError(
            "Payment window was closed before completing payment. You can retry or choose Pay at Shop instead.",
          );
        },
      },
      handler: async (resp: RazorpayResponse) => {
        try {
          const verifyRes = await fetch("/api/payments/razorpay/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              orderId: data.orderId,
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            }),
          });
          const vData = (await verifyRes.json().catch(() => ({}))) as {
            orderNumber?: string;
            error?: string;
          };
          if (!verifyRes.ok) {
            throw new Error(vData.error ?? "Payment verification failed.");
          }
          clearCart();
          navigate(
            `/order/${encodeURIComponent(vData.orderNumber ?? data.orderNumber ?? "")}?phone=${encodeURIComponent(phone.trim())}&paid=1`,
            { replace: true },
          );
        } catch (err) {
          setSubmitting(false);
          setPayError(
            err instanceof Error ? err.message : "Payment verification failed.",
          );
        }
      },
    });

    rzp.on("payment.failed", (resp) => {
      setSubmitting(false);
      setPayError(
        resp.error?.description ?? "Payment failed. Please retry or pay at shop.",
      );
    });
    rzp.open();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      showToast("Enter a valid 10-digit Indian mobile number.", "error");
      return;
    }
    if (!/^\d{6}$/.test(pincode.trim())) {
      showToast("Enter a valid 6-digit pincode.", "error");
      return;
    }

    setPayError(null);
    setSubmitting(true);
    try {
      if (paymentMethod === "razorpay" && payCfg.razorpayEnabled) {
        await startRazorpayPayment();
      } else {
        await placeCodOrder(paymentMethod === "pay_at_shop" ? "pay_at_shop" : "cod");
        setSubmitting(false);
      }
    } catch (err) {
      setSubmitting(false);
      showToast(err instanceof Error ? err.message : "Order failed.", "error");
    }
  }

  if (items.length === 0) {
    return (
      <StoreLayout>
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <h1 className="text-2xl font-bold text-ink">Your cart is empty</h1>
          <Link
            to="/phones"
            className="mt-4 inline-flex rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse"
          >
            Browse Products
          </Link>
        </div>
      </StoreLayout>
    );
  }

  return (
    <StoreLayout>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <h1 className="mb-6 text-2xl font-bold text-ink">Checkout</h1>

        {payError ? (
          <div className="mb-5 space-y-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
            <p className="font-semibold">{payError}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setSubmitting(true);
                  void startRazorpayPayment().catch((err) => {
                    setSubmitting(false);
                    setPayError(err instanceof Error ? err.message : "Retry failed.");
                  });
                }}
                className="rounded-lg bg-brand-primary px-4 py-2 text-xs font-semibold text-ink-inverse"
              >
                Retry Payment
              </button>
              {payCfg.codEnabled ? (
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod("pay_at_shop");
                    setPayError(null);
                    setSubmitting(true);
                    void placeCodOrder("pay_at_shop")
                      .catch((err) =>
                        showToast(err instanceof Error ? err.message : "Order failed.", "error"),
                      )
                      .finally(() => setSubmitting(false));
                  }}
                  className="rounded-lg border border-surface-border bg-white px-4 py-2 text-xs font-semibold text-ink"
                >
                  Pay at Shop Instead
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="space-y-4 rounded-xl border border-surface-border bg-surface-base p-5 md:col-span-2">
            <h2 className="text-base font-semibold text-ink">Customer Details</h2>
            <FormField id="co-name" label="Full name" required>
              <input id="co-name" type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm text-ink" />
            </FormField>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="co-phone" label="Mobile number (10 digits)" required>
                <input id="co-phone" type="tel" required inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} placeholder="9876543210" className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm text-ink" />
              </FormField>
              <FormField id="co-email" label="Email (optional)">
                <input id="co-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm text-ink" />
              </FormField>
            </div>
            <FormField id="co-address" label="Address" required>
              <textarea id="co-address" rows={2} required value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm text-ink" />
            </FormField>
            <div className="grid grid-cols-2 gap-4">
              <FormField id="co-city" label="City" required>
                <input id="co-city" type="text" required value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm text-ink" />
              </FormField>
              <FormField id="co-pincode" label="Pincode" required>
                <input id="co-pincode" type="text" required inputMode="numeric" maxLength={6} value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))} className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm text-ink" />
              </FormField>
            </div>
            <FormField id="co-notes" label="Order notes (optional)">
              <input id="co-notes" type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm text-ink" />
            </FormField>

            <div className="space-y-2.5 pt-2">
              <h2 className="text-base font-semibold text-ink">Payment Method</h2>
              {payCfg.razorpayEnabled ? (
                <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${paymentMethod === "razorpay" ? "border-brand-primary bg-brand-primary/5" : "border-surface-border"}`}>
                  <input type="radio" name="pay" checked={paymentMethod === "razorpay"} onChange={() => setPaymentMethod("razorpay")} className="mt-1 h-4 w-4" />
                  <div>
                    <p className="text-sm font-semibold text-ink">Pay Online (UPI, Card, Netbanking)</p>
                    <p className="text-xs text-ink-muted">Instant confirmation via Razorpay.</p>
                  </div>
                </label>
              ) : null}
              {payCfg.codEnabled ? (
                <>
                  <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${paymentMethod === "cod" ? "border-brand-primary bg-brand-primary/5" : "border-surface-border"}`}>
                    <input type="radio" name="pay" checked={paymentMethod === "cod"} onChange={() => setPaymentMethod("cod")} className="mt-1 h-4 w-4" />
                    <div>
                      <p className="text-sm font-semibold text-ink">Cash on Delivery</p>
                      <p className="text-xs text-ink-muted">Pay when your order is delivered.</p>
                    </div>
                  </label>
                  <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${paymentMethod === "pay_at_shop" ? "border-brand-primary bg-brand-primary/5" : "border-surface-border"}`}>
                    <input type="radio" name="pay" checked={paymentMethod === "pay_at_shop"} onChange={() => setPaymentMethod("pay_at_shop")} className="mt-1 h-4 w-4" />
                    <div>
                      <p className="text-sm font-semibold text-ink">Pay at Shop</p>
                      <p className="text-xs text-ink-muted">Reserve online and pay on pickup.</p>
                    </div>
                  </label>
                </>
              ) : null}
            </div>
          </div>

          <div className="h-fit space-y-4 rounded-xl border border-surface-border bg-surface-base p-5">
            <h2 className="text-base font-semibold text-ink">Order Summary</h2>
            <ul className="divide-y divide-surface-border text-sm">
              {items.map((item) => (
                <li key={item.productId} className="flex justify-between gap-2 py-2">
                  <span className="truncate text-ink">{item.title} &times; {item.qty}</span>
                  <span className="shrink-0 font-medium text-ink">{formatINR(item.price * item.qty)}</span>
                </li>
              ))}
            </ul>
            <div className="flex justify-between border-t border-surface-border pt-3 text-base font-bold text-ink">
              <span>Total</span>
              <span>{formatINR(subtotal)}</span>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-brand-primary py-3.5 text-sm font-bold text-ink-inverse disabled:opacity-60"
            >
              {submitting
                ? "Processing..."
                : paymentMethod === "razorpay" && payCfg.razorpayEnabled
                  ? `Pay ${formatINR(subtotal)}`
                  : "Place Order"}
            </button>
          </div>
        </form>
      </div>
    </StoreLayout>
  );
}
