import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSiteConfig } from "@client/context/SiteConfigContext";
import { useCart } from "@client/context/CartContext";
import { formatINR, whatsappLink } from "@client/lib/format";

interface AnnouncementBanner {
  id: string;
  title: string;
  buttonUrl: string | null;
}

export function StoreLayout({ children }: { children: ReactNode }) {
  const { config } = useSiteConfig();
  const { items, count, subtotal, drawerOpen, setDrawerOpen, updateQty, removeItem, revalidateCart } = useCart();
  const navigate = useNavigate();

  const [announcements, setAnnouncements] = useState<AnnouncementBanner[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    void fetch("/api/public/banners?placement=announcement_bar")
      .then((r) => r.json())
      .then((data: { items?: AnnouncementBanner[] }) => {
        setAnnouncements(data.items ?? []);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (drawerOpen) {
      void revalidateCart();
    }
  }, [drawerOpen, revalidateCart]);

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearchOpen(false);
    navigate(`/search?q=${encodeURIComponent(q)}`);
  }

  const announcement = announcements[0];

  return (
    <div className="flex min-h-screen flex-col bg-surface-base text-ink">
      {/* Announcement Bar */}
      {announcement ? (
        <div className="bg-brand-primary px-4 py-2 text-center text-xs font-medium text-ink-inverse">
          {announcement.buttonUrl ? (
            <Link to={announcement.buttonUrl} className="underline-offset-2 hover:underline">
              {announcement.title}
            </Link>
          ) : (
            announcement.title
          )}
        </div>
      ) : null}

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-surface-border bg-surface-base/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-surface-border text-ink-muted hover:bg-surface-muted md:hidden"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            <Link to="/" className="flex items-center gap-2 min-w-0">
              {config.logoUrl ? (
                <img
                  src={config.logoUrl}
                  alt={config.shopName}
                  className="h-8 w-auto object-contain"
                />
              ) : (
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-primary text-sm font-bold text-ink-inverse">
                  {config.shopName.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="truncate text-base font-bold tracking-tight text-ink">
                {config.shopName}
              </span>
            </Link>
          </div>

          <nav className="hidden items-center gap-5 md:flex">
            {config.menus.header.map((item) => (
              <Link
                key={`${item.label}-${item.url}`}
                to={item.url}
                className="text-sm font-medium text-ink-muted transition-colors hover:text-brand-primary"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search products"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </button>

            {config.features.enableShop ? (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open cart"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                  <path d="M3 6h18" />
                  <path d="M16 10a4 4 0 0 1-8 0" />
                </svg>
                {count > 0 ? (
                  <span className="absolute right-0.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-primary px-1 text-[10px] font-bold text-ink-inverse">
                    {count}
                  </span>
                ) : null}
              </button>
            ) : null}
          </div>
        </div>

        {searchOpen ? (
          <form
            onSubmit={handleSearchSubmit}
            className="border-t border-surface-border bg-surface-base px-4 py-3"
          >
            <div className="mx-auto flex max-w-2xl gap-2">
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search phones, brands, accessories..."
                className="flex-1 rounded-lg border border-surface-border bg-surface-muted px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary"
              />
              <button
                type="submit"
                className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-ink-inverse"
              >
                Search
              </button>
            </div>
          </form>
        ) : null}
      </header>

      {/* Mobile Navigation Drawer */}
      {menuOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <div className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-surface-base shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-surface-border px-4">
              <span className="font-bold text-ink">{config.shopName}</span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted"
              >
                &times;
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {config.menus.header.map((item) => (
                <Link
                  key={`m-${item.label}-${item.url}`}
                  to={item.url}
                  onClick={() => setMenuOpen(false)}
                  className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-surface-muted"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      ) : null}

      {/* Main content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="border-t border-surface-border bg-surface-muted py-10">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 sm:grid-cols-3 sm:px-6">
          <div>
            <p className="text-base font-bold text-ink">{config.shopName}</p>
            <p className="mt-2 text-sm text-ink-muted">{config.tagline}</p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Contact
            </p>
            <div className="mt-2 space-y-1 text-sm text-ink-muted">
              {config.contact.address ? (
                <p>
                  {config.contact.address}
                  {config.contact.city ? `, ${config.contact.city}` : ""}
                  {config.contact.pincode ? ` - ${config.contact.pincode}` : ""}
                </p>
              ) : null}
              {config.contact.phone ? <p>Phone: {config.contact.phone}</p> : null}
              {config.contact.businessHours ? (
                <p>{config.contact.businessHours}</p>
              ) : null}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Links
            </p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {config.menus.footer.map((item) => (
                <li key={`f-${item.label}-${item.url}`}>
                  <Link
                    to={item.url}
                    className="text-ink-muted hover:text-brand-primary"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex gap-3 text-xs font-medium text-ink-muted">
              {config.social.instagram ? (
                <a href={config.social.instagram} target="_blank" rel="noreferrer" className="hover:text-brand-primary">
                  Instagram
                </a>
              ) : null}
              {config.social.facebook ? (
                <a href={config.social.facebook} target="_blank" rel="noreferrer" className="hover:text-brand-primary">
                  Facebook
                </a>
              ) : null}
              {config.social.youtube ? (
                <a href={config.social.youtube} target="_blank" rel="noreferrer" className="hover:text-brand-primary">
                  YouTube
                </a>
              ) : null}
            </div>
          </div>
        </div>
        <div className="mx-auto mt-8 max-w-6xl border-t border-surface-border px-4 pt-5 text-center text-xs text-ink-muted sm:px-6">
          &copy; {new Date().getFullYear()} {config.shopName}. {config.footerText}
        </div>
      </footer>

      {/* Floating WhatsApp Button */}
      {config.contact.whatsapp ? (
        <a
          href={whatsappLink(
            config.contact.whatsapp,
            `Hi ${config.shopName}, I have a question.`,
          )}
          target="_blank"
          rel="noreferrer"
          aria-label="Chat on WhatsApp"
          className="fixed bottom-5 right-5 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition-transform hover:scale-105"
        >
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.8 14.2c-.2.7-1.4 1.3-2 1.4-.5.1-1.2.1-1.9-.1-.4-.1-1-.3-1.8-.7-3.1-1.3-5.1-4.5-5.3-4.7-.1-.2-1.2-1.6-1.2-3.1s.8-2.2 1-2.5c.3-.3.6-.4.8-.4h.6c.2 0 .4-.1.7.5.2.6.8 2 .9 2.1.1.2.1.4 0 .6-.1.2-.2.4-.3.5l-.4.5c-.2.2-.3.4-.1.7.2.4.9 1.5 2 2.4 1.4 1.2 2.5 1.6 2.9 1.7.3.1.5.1.7-.1.2-.2.9-1 1.1-1.4.2-.4.5-.3.8-.2.3.1 2 .9 2.3 1.1.3.2.6.3.7.4.1.2.1 1-.2 1.6Z" />
          </svg>
        </a>
      ) : null}

      {/* Cart Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 flex h-full w-full max-w-sm flex-col bg-surface-base shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-surface-border px-4">
              <h2 className="text-base font-semibold text-ink">Your Cart ({count})</h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted"
              >
                &times;
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {items.length === 0 ? (
                <p className="py-10 text-center text-sm text-ink-muted">
                  Your cart is empty.
                </p>
              ) : (
                <ul className="space-y-3">
                  {items.map((item) => (
                    <li
                      key={item.productId}
                      className="flex gap-3 rounded-xl border border-surface-border p-2.5"
                    >
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.title}
                          className="h-16 w-16 shrink-0 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-xs text-ink-muted">
                          Img
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">
                          {item.title}
                        </p>
                        <p className="text-sm font-bold text-ink">
                          {formatINR(item.price)}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between">
                          <div className="inline-flex items-center rounded-lg border border-surface-border">
                            <button
                              type="button"
                              onClick={() => updateQty(item.productId, item.qty - 1)}
                              className="px-2 py-0.5 text-sm text-ink"
                            >
                              -
                            </button>
                            <span className="px-2 text-xs font-medium">{item.qty}</span>
                            <button
                              type="button"
                              onClick={() => updateQty(item.productId, item.qty + 1)}
                              disabled={item.qty >= item.stock}
                              className="px-2 py-0.5 text-sm text-ink disabled:opacity-40"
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
              )}
            </div>

            {items.length > 0 ? (
              <div className="border-t border-surface-border p-4 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-ink-muted">Subtotal</span>
                  <span className="text-base font-bold text-ink">
                    {formatINR(subtotal)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/cart"
                    onClick={() => setDrawerOpen(false)}
                    className="rounded-lg border border-surface-border py-2.5 text-center text-sm font-semibold text-ink"
                  >
                    View Cart
                  </Link>
                  <Link
                    to="/checkout"
                    onClick={() => setDrawerOpen(false)}
                    className="rounded-lg bg-brand-primary py-2.5 text-center text-sm font-semibold text-ink-inverse"
                  >
                    Checkout
                  </Link>
                </div>
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
