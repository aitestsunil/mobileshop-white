import { Link } from "react-router-dom";
import { useSiteConfig } from "@client/context/SiteConfigContext";

export function Header() {
  const { config } = useSiteConfig();

  return (
    <header className="sticky top-0 z-10 border-b border-surface-border bg-surface-base/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 text-ink">
          {config.logoUrl ? (
            <img
              src={config.logoUrl}
              alt={config.shopName}
              className="h-8 w-auto object-contain"
            />
          ) : (
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-primary text-sm font-bold text-ink-inverse">
              {config.shopName.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="text-base font-semibold tracking-tight sm:text-lg">
            {config.shopName}
          </span>
        </Link>

        <nav className="flex items-center gap-4 text-sm font-medium text-ink-muted">
          <a
            href="#services"
            className="transition-colors hover:text-brand-primary"
          >
            Services
          </a>
          <a
            href="#contact"
            className="rounded-lg bg-brand-primary px-3.5 py-2 text-ink-inverse transition-colors hover:bg-brand-primary-hover"
          >
            Contact
          </a>
        </nav>
      </div>
    </header>
  );
}
