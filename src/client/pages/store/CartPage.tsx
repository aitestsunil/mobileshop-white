import { useEffect } from "react";
import { Link } from "react-router-dom";
import { StoreLayout } from "@client/components/store/StoreLayout";
import { useCart } from "@client/context/CartContext";
import { formatINR } from "@client/lib/format";
import { EmptyState } from "@client/components/ui";

export function CartPage() {
  const { items, subtotal, updateQty, removeItem, revalidateCart } = useCart();

  useEffect(() => {
    void revalidateCart();
  }, [revalidateCart]);

  return (
    <StoreLayout>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <h1 className="mb-6 text-2xl font-bold text-ink">Your Cart</h1>

        {items.length === 0 ? (
          <EmptyState
            title="Your cart is empty"
            description="Explore our pre-owned phones and accessories."
            action={
              <Link
                to="/phones"
                className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse"
              >
                Shop Phones
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <ul className="space-y-3 md:col-span-2">
              {items.map((item) => (
                <li
                  key={item.productId}
                  className="flex gap-4 rounded-xl border border-surface-border bg-surface-base p-3"
                >
                  {item.thumbnailUrl ? (
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      className="h-20 w-20 shrink-0 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-xs text-ink-muted">
                      Img
                    </div>
                  )}
                  <div className="flex flex-1 flex-col justify-between">
                    <div>
                      <Link
                        to={`/product/${item.slug}`}
                        className="text-sm font-semibold text-ink hover:text-brand-primary"
                      >
                        {item.title}
                      </Link>
                      <p className="mt-0.5 text-sm font-bold text-ink">
                        {formatINR(item.price)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="inline-flex items-center rounded-lg border border-surface-border">
                        <button
                          type="button"
                          onClick={() => updateQty(item.productId, item.qty - 1)}
                          className="px-2.5 py-1 text-sm"
                        >
                          -
                        </button>
                        <span className="px-2.5 text-xs font-medium">{item.qty}</span>
                        <button
                          type="button"
                          disabled={item.qty >= item.stock}
                          onClick={() => updateQty(item.productId, item.qty + 1)}
                          className="px-2.5 py-1 text-sm disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.productId)}
                        className="text-xs font-medium text-red-600"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="self-start rounded-xl border border-surface-border bg-surface-base p-5 space-y-4">
              <h2 className="text-base font-semibold text-ink">Order Summary</h2>
              <div className="flex justify-between text-sm">
                <span className="text-ink-muted">Subtotal</span>
                <span className="font-bold text-ink">{formatINR(subtotal)}</span>
              </div>
              <Link
                to="/checkout"
                className="block w-full rounded-lg bg-brand-primary py-3 text-center text-sm font-semibold text-ink-inverse hover:bg-brand-primary-hover"
              >
                Proceed to Checkout
              </Link>
            </div>
          </div>
        )}
      </div>
    </StoreLayout>
  );
}
