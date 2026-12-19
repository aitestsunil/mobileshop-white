import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { StoreLayout } from "@client/components/store/StoreLayout";
import { useCart } from "@client/context/CartContext";
import { useSiteConfig } from "@client/context/SiteConfigContext";
import { FormField, useToast } from "@client/components/ui";
import { formatINR } from "@client/lib/format";

type PaymentMethodId = "cod" | "pay_at_shop";

interface PaymentMethodOption {
  id: PaymentMethodId;
  label: string;
  description: string;
  enabled: boolean;
}

export function CheckoutPage() {
  const { config } = useSiteConfig();
  const { items, subtotal, clearCart } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  // Pluggable payment methods list (Razorpay can be appended here later)
  const paymentMethods: PaymentMethodOption[] = [
    {
      id: "cod" as const,
      label: "Cash on Delivery",
      description: "Pay when your order is delivered.",
      enabled: config.features.enableCod,
    },
    {
      id: "pay_at_shop" as const,
      label: "Pay at Shop",
      description: "Reserve online and pay when picking up in store.",
      enabled: config.features.enablePayAtShop,
    },
  ].filter((m) => m.enabled);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>(
    paymentMethods[0]?.id ?? "cod",
  );
  const [submitting, setSubmitting] = useState(false);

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

    setSubmitting(true);
    try {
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
          paymentMethod,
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
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to place order.",
        "error",
      );
    } finally {
      setSubmitting(false);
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
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="space-y-4 rounded-xl border border-surface-border bg-surface-base p-5 md:col-span-2">
            <h2 className="text-base font-semibold text-ink">Customer Details</h2>
            <FormField id="co-name" label="Full name" required>
              <input
                id="co-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm text-ink"
              />
            </FormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="co-phone" label="Mobile number (10 digits)" required>
                <input
                  id="co-phone"
                  type="tel"
                  required
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                  placeholder="9876543210"
                  className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm text-ink"
                />
              </FormField>
              <FormField id="co-email" label="Email (optional)">
                <input
                  id="co-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm text-ink"
                />
              </FormField>
            </div>

            <FormField id="co-address" label="Address" required>
              <textarea
                id="co-address"
                rows={2}
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm text-ink"
              />
            </FormField>

            <div className="grid grid-cols-2 gap-4">
              <FormField id="co-city" label="City" required>
                <input
                  id="co-city"
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm text-ink"
                />
              </FormField>
              <FormField id="co-pincode" label="Pincode" required>
                <input
                  id="co-pincode"
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                  className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm text-ink"
                />
              </FormField>
            </div>

            <FormField id="co-notes" label="Order notes (optional)">
              <input
                id="co-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm text-ink"
              />
            </FormField>

            <div className="pt-2">
              <h3 className="mb-2 text-sm font-semibold text-ink">
                Payment Method
              </h3>
              <div className="space-y-2">
                {paymentMethods.map((m) => (
                  <label
                    key={m.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${
                      paymentMethod === m.id
                        ? "border-brand-primary bg-brand-primary/5"
                        : "border-surface-border"
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === m.id}
                      onChange={() => setPaymentMethod(m.id)}
                      className="mt-0.5"
                    />
                    <div>
                      <p className="text-sm font-semibold text-ink">{m.label}</p>
                      <p className="text-xs text-ink-muted">{m.description}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="self-start rounded-xl border border-surface-border bg-surface-base p-5 space-y-4">
            <h2 className="text-base font-semibold text-ink">Summary</h2>
            <ul className="space-y-2 text-sm">
              {items.map((item) => (
                <li key={item.productId} className="flex justify-between gap-2">
                  <span className="truncate text-ink-muted">
                    {item.title} &times; {item.qty}
                  </span>
                  <span className="shrink-0 font-medium text-ink">
                    {formatINR(item.price * item.qty)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex justify-between border-t border-surface-border pt-3 text-base font-bold text-ink">
              <span>Total</span>
              <span>{formatINR(subtotal)}</span>
            </div>
            <button
              type="submit"
              disabled={submitting || paymentMethods.length === 0}
              className="w-full rounded-lg bg-brand-primary py-3 text-sm font-semibold text-ink-inverse hover:bg-brand-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Placing Order..." : "Place Order"}
            </button>
          </div>
        </form>
      </div>
    </StoreLayout>
  );
}
