import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useSiteConfig } from "@client/context/SiteConfigContext";
import { formatINR } from "@client/lib/format";
import {
  ProductCard,
  type PublicProductCardData,
} from "@client/components/store/ProductCard";

export interface ContentBlock {
  type: string;
  data?: Record<string, unknown>;
}

function FeaturedProductsBlock({
  productType,
  category,
  count = 4,
  heading,
}: {
  productType?: string;
  category?: string;
  count?: number;
  heading?: string;
}) {
  const [items, setItems] = useState<PublicProductCardData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const params = new URLSearchParams();
    params.set("limit", String(count));
    if (productType) params.set("type", productType);
    if (category) params.set("category", category);

    void fetch(`/api/public/products?${params.toString()}`)
      .then((r) => r.json())
      .then((data: { items?: PublicProductCardData[] }) => {
        setItems(data.items ?? []);
      })
      .finally(() => setLoading(false));
  }, [productType, category, count]);

  if (!loading && items.length === 0) return null;

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">
          {heading || (productType === "accessory" ? "Accessories" : "Featured Phones")}
        </h2>
        <Link
          to={productType === "accessory" ? "/accessories" : "/phones"}
          className="text-sm font-semibold text-brand-primary hover:underline"
        >
          View all &rarr;
        </Link>
      </div>
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="aspect-[3/4] animate-pulse rounded-xl bg-surface-muted" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">
          {items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </section>
  );
}

interface RepairServiceRow {
  id: string;
  brand: string;
  model: string;
  issue: string;
  priceFrom: number;
  priceTo: number;
  estTime: string;
}

function RepairServicesGridBlock({ heading }: { heading?: string }) {
  const [items, setItems] = useState<RepairServiceRow[]>([]);

  useEffect(() => {
    void fetch("/api/public/repair-services")
      .then((r) => r.json())
      .then((data: { items?: RepairServiceRow[] }) => setItems(data.items ?? []))
      .catch(() => undefined);
  }, []);

  if (items.length === 0) return null;

  return (
    <section className="border-t border-surface-border bg-surface-muted py-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 className="mb-5 text-xl font-bold tracking-tight text-ink sm:text-2xl">
          {heading || "Repair Services"}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.slice(0, 6).map((svc) => (
            <div
              key={svc.id}
              className="rounded-xl border border-surface-border bg-surface-base p-4"
            >
              <p className="text-xs font-medium uppercase text-brand-primary">
                {svc.brand} &middot; {svc.model}
              </p>
              <p className="mt-1 text-base font-semibold capitalize text-ink">
                {svc.issue.replace(/_/g, " ")}
              </p>
              <p className="mt-2 text-sm font-bold text-ink">
                {formatINR(svc.priceFrom)} – {formatINR(svc.priceTo)}
              </p>
              <p className="mt-1 text-xs text-ink-muted">Est. time: {svc.estTime}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FaqBlock({ items }: { items: Array<{ q: string; a: string }> }) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  return (
    <section className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h2 className="mb-5 text-xl font-bold text-ink">Frequently Asked Questions</h2>
      <div className="divide-y divide-surface-border rounded-xl border border-surface-border bg-surface-base">
        {items.map((item, idx) => (
          <div key={item.q}>
            <button
              type="button"
              onClick={() => setOpenIdx(openIdx === idx ? null : idx)}
              className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-semibold text-ink"
            >
              <span>{item.q}</span>
              <span>{openIdx === idx ? "−" : "+"}</span>
            </button>
            {openIdx === idx ? (
              <p className="px-4 pb-4 text-sm text-ink-muted">{item.a}</p>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}

export function BlockRenderer({ blocks }: { blocks: ContentBlock[] }) {
  const { config } = useSiteConfig();

  return (
    <div>
      {blocks.map((block, index) => {
        const d = block.data ?? {};
        switch (block.type) {
          case "hero":
            return (
              <section
                key={index}
                className="bg-surface-muted px-4 py-14 sm:px-6 sm:py-20"
              >
                <div className="mx-auto max-w-4xl text-center">
                  <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-5xl">
                    {typeof d.heading === "string" ? d.heading : config.shopName}
                  </h1>
                  <p className="mx-auto mt-4 max-w-2xl text-base text-ink-muted sm:text-lg">
                    {typeof d.subheading === "string"
                      ? d.subheading
                      : config.tagline}
                  </p>
                  <div className="mt-7 flex flex-wrap justify-center gap-3">
                    {config.features.enableShop ? (
                      <Link
                        to="/phones"
                        className="rounded-lg bg-brand-primary px-5 py-3 text-sm font-semibold text-ink-inverse hover:bg-brand-primary-hover"
                      >
                        Shop Pre-Owned Phones
                      </Link>
                    ) : null}
                    {config.features.enableShop ? (
                      <Link
                        to="/accessories"
                        className="rounded-lg border border-surface-border bg-surface-base px-5 py-3 text-sm font-semibold text-ink hover:bg-surface-muted"
                      >
                        Browse Accessories
                      </Link>
                    ) : null}
                  </div>
                </div>
              </section>
            );

          case "rich_text":
          case "text":
            return (
              <section key={index} className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
                {typeof d.heading === "string" ? (
                  <h2 className="text-2xl font-bold tracking-tight text-ink">
                    {d.heading}
                  </h2>
                ) : null}
                {typeof d.body === "string" ? (
                  <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-muted sm:text-base">
                    {d.body}
                  </p>
                ) : null}
              </section>
            );

          case "image":
            return typeof d.url === "string" ? (
              <section key={index} className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
                <img
                  src={d.url}
                  alt={typeof d.alt === "string" ? d.alt : ""}
                  loading="lazy"
                  className="w-full rounded-xl object-cover"
                />
              </section>
            ) : null;

          case "featured_products":
            if (!config.features.enableShop) return null;
            return (
              <FeaturedProductsBlock
                key={index}
                productType={typeof d.type === "string" ? d.type : undefined}
                category={typeof d.category === "string" ? d.category : undefined}
                count={typeof d.count === "number" ? d.count : 4}
                heading={typeof d.heading === "string" ? d.heading : undefined}
              />
            );

          case "repair_services_grid":
            if (!config.features.enableRepairs) return null;
            return (
              <RepairServicesGridBlock
                key={index}
                heading={typeof d.heading === "string" ? d.heading : undefined}
              />
            );

          case "faq":
            return Array.isArray(d.items) ? (
              <FaqBlock
                key={index}
                items={d.items as Array<{ q: string; a: string }>}
              />
            ) : null;

          case "map":
            return config.contact.mapEmbedUrl ? (
              <section key={index} className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
                <iframe
                  title="Shop location map"
                  src={config.contact.mapEmbedUrl}
                  className="h-72 w-full rounded-xl border border-surface-border"
                  loading="lazy"
                />
              </section>
            ) : null;

          case "contact_info":
            return (
              <section key={index} className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
                <div className="rounded-xl border border-surface-border bg-surface-base p-6 sm:p-8">
                  <h2 className="text-xl font-bold text-ink">
                    {typeof d.heading === "string" ? d.heading : "Contact Us"}
                  </h2>
                  <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                    {config.contact.address ? (
                      <div>
                        <dt className="font-medium text-ink-muted">Address</dt>
                        <dd className="mt-1 text-ink">
                          {config.contact.address}, {config.contact.city}{" "}
                          {config.contact.pincode}
                        </dd>
                      </div>
                    ) : null}
                    {config.contact.phone ? (
                      <div>
                        <dt className="font-medium text-ink-muted">Phone</dt>
                        <dd className="mt-1 text-ink">{config.contact.phone}</dd>
                      </div>
                    ) : null}
                    {config.contact.email ? (
                      <div>
                        <dt className="font-medium text-ink-muted">Email</dt>
                        <dd className="mt-1 text-ink">{config.contact.email}</dd>
                      </div>
                    ) : null}
                    {config.contact.businessHours ? (
                      <div>
                        <dt className="font-medium text-ink-muted">Hours</dt>
                        <dd className="mt-1 text-ink">
                          {config.contact.businessHours}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                </div>
              </section>
            );

          case "cta_button":
            return (
              <section key={index} className="px-4 py-8 text-center">
                <Link
                  to={typeof d.url === "string" ? d.url : "/phones"}
                  className="inline-flex rounded-lg bg-brand-primary px-6 py-3 text-sm font-semibold text-ink-inverse hover:bg-brand-primary-hover"
                >
                  {typeof d.label === "string" ? d.label : "Explore"}
                </Link>
              </section>
            );

          case "spacer":
            return <div key={index} className="h-8" />;

          default:
            return null;
        }
      })}
    </div>
  );
}
