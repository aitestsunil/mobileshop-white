import { Header } from "@client/components/Header";
import { useSiteConfig } from "@client/context/SiteConfigContext";

const SERVICE_CARDS = [
  {
    title: "Repair Booking",
    description: "Fast diagnostics and certified screen, battery, and port repairs.",
  },
  {
    title: "Pre-Owned Phones",
    description: "Inspected, unlocked smartphones ready for everyday use.",
  },
  {
    title: "Accessories",
    description: "Protective cases, fast chargers, cables, and screen guards.",
  },
] as const;

export function HomePage() {
  const { config, loading, error } = useSiteConfig();

  return (
    <div className="flex min-h-screen flex-col bg-surface-base text-ink">
      <Header />

      <main className="flex-1">
        <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-20">
          {error ? (
            <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Showing default configuration: {error}
            </div>
          ) : null}

          <div className="max-w-2xl">
            <p className="mb-3 inline-flex items-center rounded-full bg-surface-muted px-3 py-1 text-xs font-medium text-brand-primary ring-1 ring-inset ring-surface-border">
              {loading ? "Loading configuration..." : "White-label platform ready"}
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-5xl">
              {config.shopName}
            </h1>
            <p className="mt-4 text-base leading-relaxed text-ink-muted sm:text-lg">
              {config.tagline}
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                href="#services"
                className="inline-flex items-center justify-center rounded-lg bg-brand-primary px-5 py-3 text-sm font-semibold text-ink-inverse transition-colors hover:bg-brand-primary-hover"
              >
                Explore services
              </a>
              <a
                href="#contact"
                className="inline-flex items-center justify-center rounded-lg border border-surface-border bg-surface-base px-5 py-3 text-sm font-semibold text-ink transition-colors hover:bg-surface-muted"
              >
                Get in touch
              </a>
            </div>
          </div>
        </section>

        <section
          id="services"
          className="border-t border-surface-border bg-surface-muted py-12 sm:py-16"
        >
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <h2 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              What we offer
            </h2>
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6">
              {SERVICE_CARDS.map((card) => (
                <article
                  key={card.title}
                  className="rounded-xl border border-surface-border bg-surface-base p-6"
                >
                  <h3 className="text-base font-semibold text-ink">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                    {card.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="contact" className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
          <div className="rounded-xl border border-surface-border bg-surface-base p-6 sm:p-8">
            <h2 className="text-lg font-semibold text-ink">Contact</h2>
            <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="font-medium text-ink-muted">Address</dt>
                <dd className="mt-1 text-ink">
                  {config.contact.address}, {config.contact.city}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-ink-muted">Phone</dt>
                <dd className="mt-1 text-ink">{config.contact.phone}</dd>
              </div>
              <div>
                <dt className="font-medium text-ink-muted">Email</dt>
                <dd className="mt-1 text-ink">{config.contact.email}</dd>
              </div>
            </dl>
          </div>
        </section>
      </main>

      <footer className="border-t border-surface-border bg-surface-muted py-6">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 px-4 text-xs text-ink-muted sm:flex-row sm:px-6">
          <span>
            &copy; {new Date().getFullYear()} {config.shopName}
          </span>
          <span>{config.footerText}</span>
        </div>
      </footer>
    </div>
  );
}
