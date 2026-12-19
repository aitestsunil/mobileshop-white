import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { StoreLayout } from "@client/components/store/StoreLayout";
import {
  ProductCard,
  type PublicProductCardData,
} from "@client/components/store/ProductCard";
import { useCart } from "@client/context/CartContext";
import { useSiteConfig } from "@client/context/SiteConfigContext";
import {
  conditionLabel,
  discountPercent,
  formatINR,
  whatsappLink,
} from "@client/lib/format";

interface ProductDetail {
  id: string;
  type: "preowned_phone" | "accessory";
  title: string;
  slug: string;
  brand: string;
  model: string | null;
  description: string;
  price: number;
  mrp: number;
  stock: number;
  condition: "like_new" | "good" | "fair" | null;
  storage: string | null;
  ram: string | null;
  color: string | null;
  batteryHealth: number | null;
  warrantyMonths: number;
  status: "active" | "sold";
  thumbnailUrl: string | null;
}

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { config } = useSiteConfig();
  const { addItem } = useCart();

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [images, setImages] = useState<Array<{ id: string; url: string | null }>>([]);
  const [related, setRelated] = useState<PublicProductCardData[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setActiveIdx(0);
    void fetch(`/api/public/products/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            product?: ProductDetail;
            images?: Array<{ id: string; url: string | null }>;
            related?: PublicProductCardData[];
          } | null,
        ) => {
          setProduct(data?.product ?? null);
          setImages(data?.images ?? []);
          setRelated(data?.related ?? []);
        },
      )
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <StoreLayout>
        <div className="mx-auto max-w-6xl px-4 py-10">
          <div className="h-80 animate-pulse rounded-2xl bg-surface-muted" />
        </div>
      </StoreLayout>
    );
  }

  if (!product) {
    return (
      <StoreLayout>
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <h1 className="text-2xl font-bold text-ink">Product not found</h1>
          <Link
            to="/phones"
            className="mt-4 inline-flex rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse"
          >
            Browse Phones
          </Link>
        </div>
      </StoreLayout>
    );
  }

  const off = discountPercent(product.price, product.mrp);
  const cond = conditionLabel(product.condition);
  const isSold = product.status === "sold" || product.stock <= 0;
  const activeUrl =
    images[activeIdx]?.url ?? product.thumbnailUrl ?? null;

  const specs: Array<[string, string]> = [];
  if (product.brand) specs.push(["Brand", product.brand]);
  if (product.model) specs.push([product.type === "accessory" ? "Compatible Models" : "Model", product.model]);
  if (cond) specs.push(["Condition", cond]);
  if (product.storage) specs.push(["Storage", product.storage]);
  if (product.ram) specs.push(["RAM", product.ram]);
  if (product.color) specs.push(["Color", product.color]);
  if (product.batteryHealth != null) specs.push(["Battery Health", `${product.batteryHealth}%`]);
  if (product.warrantyMonths > 0) specs.push(["Warranty", `${product.warrantyMonths} months`]);

  return (
    <StoreLayout>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          {/* Gallery */}
          <div className="space-y-3">
            <div className="overflow-hidden rounded-2xl border border-surface-border bg-surface-muted">
              {activeUrl ? (
                <img
                  src={activeUrl}
                  alt={product.title}
                  className="aspect-square w-full object-cover transition-transform duration-300 hover:scale-105"
                />
              ) : (
                <div className="flex aspect-square items-center justify-center text-sm text-ink-muted">
                  No image available
                </div>
              )}
            </div>
            {images.length > 1 ? (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {images.map((img, idx) =>
                  img.url ? (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveIdx(idx)}
                      className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${
                        idx === activeIdx
                          ? "border-brand-primary"
                          : "border-transparent"
                      }`}
                    >
                      <img
                        src={img.url}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ) : null,
                )}
              </div>
            ) : null}
          </div>

          {/* Info */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">
              {product.brand}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {product.title}
            </h1>

            <div className="mt-4 flex flex-wrap items-baseline gap-2.5">
              <span className="text-2xl font-bold text-ink sm:text-3xl">
                {formatINR(product.price)}
              </span>
              {product.mrp > product.price ? (
                <span className="text-base text-ink-muted line-through">
                  {formatINR(product.mrp)}
                </span>
              ) : null}
              {off > 0 ? (
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  {off}% OFF
                </span>
              ) : null}
            </div>

            {isSold ? (
              <p className="mt-4 inline-flex rounded-full bg-red-50 px-3 py-1 text-xs font-bold uppercase text-red-700">
                Sold Out
              </p>
            ) : (
              <p className="mt-2 text-xs font-medium text-emerald-700">
                In stock ({product.stock} available)
              </p>
            )}

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              {config.features.enableShop ? (
                <button
                  type="button"
                  disabled={isSold}
                  onClick={() =>
                    addItem({
                      productId: product.id,
                      slug: product.slug,
                      title: product.title,
                      price: product.price,
                      stock: product.stock,
                      thumbnailUrl: product.thumbnailUrl,
                    })
                  }
                  className="flex-1 rounded-lg bg-brand-primary px-5 py-3 text-sm font-semibold text-ink-inverse hover:bg-brand-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSold ? "Sold Out" : "Add to Cart"}
                </button>
              ) : null}

              {config.contact.whatsapp ? (
                <a
                  href={whatsappLink(
                    config.contact.whatsapp,
                    `Hi ${config.shopName}, I'm interested in ${product.title} (${formatINR(product.price)}). ${window.location.href}`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex flex-1 items-center justify-center rounded-lg border border-emerald-600 bg-emerald-50 px-5 py-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  Buy on WhatsApp
                </a>
              ) : null}
            </div>

            {product.description ? (
              <p className="mt-6 whitespace-pre-line text-sm leading-relaxed text-ink-muted">
                {product.description}
              </p>
            ) : null}

            {specs.length > 0 ? (
              <div className="mt-6 overflow-hidden rounded-xl border border-surface-border">
                <table className="min-w-full divide-y divide-surface-border text-sm">
                  <tbody className="divide-y divide-surface-border bg-surface-base">
                    {specs.map(([label, value]) => (
                      <tr key={label}>
                        <td className="w-2/5 bg-surface-muted px-4 py-2.5 font-medium text-ink-muted">
                          {label}
                        </td>
                        <td className="px-4 py-2.5 text-ink">{value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        </div>

        {related.length > 0 ? (
          <section className="mt-14">
            <h2 className="mb-5 text-xl font-bold text-ink">Related Products</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">
              {related.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </StoreLayout>
  );
}
