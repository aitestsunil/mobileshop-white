import { Link } from "react-router-dom";
import { conditionLabel, discountPercent, formatINR } from "@client/lib/format";

export interface PublicProductCardData {
  id: string;
  type: "preowned_phone" | "accessory";
  title: string;
  slug: string;
  brand: string;
  price: number;
  mrp: number;
  stock: number;
  condition: "like_new" | "good" | "fair" | null;
  status: "active" | "sold";
  thumbnailUrl: string | null;
}

export function ProductCard({ product }: { product: PublicProductCardData }) {
  const off = discountPercent(product.price, product.mrp);
  const cond = conditionLabel(product.condition);
  const isSold = product.status === "sold" || product.stock <= 0;

  return (
    <Link
      to={`/product/${product.slug}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-surface-border bg-surface-base transition-shadow hover:shadow-md"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-surface-muted">
        {product.thumbnailUrl ? (
          <img
            src={product.thumbnailUrl}
            alt={product.title}
            loading="lazy"
            className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
              isSold ? "opacity-60 grayscale" : ""
            }`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-ink-muted">
            No image
          </div>
        )}

        {isSold ? (
          <span className="absolute left-2 top-2 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
            Sold
          </span>
        ) : off > 0 ? (
          <span className="absolute left-2 top-2 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
            {off}% OFF
          </span>
        ) : null}

        {cond && !isSold ? (
          <span className="absolute bottom-2 left-2 rounded-full bg-surface-base/90 px-2 py-0.5 text-[10px] font-medium text-ink shadow-sm backdrop-blur">
            {cond}
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-3">
        <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">
          {product.brand}
        </p>
        <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold text-ink">
          {product.title}
        </h3>
        <div className="mt-auto flex flex-wrap items-baseline gap-1.5 pt-2">
          <span className="text-sm font-bold text-ink sm:text-base">
            {formatINR(product.price)}
          </span>
          {product.mrp > product.price ? (
            <span className="text-xs text-ink-muted line-through">
              {formatINR(product.mrp)}
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}
