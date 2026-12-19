import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useSiteConfig } from "@client/context/SiteConfigContext";

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: "owner" | "staff";
}

export function AdminHomePage() {
  const { config } = useSiteConfig();
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function loadMe() {
      try {
        const res = await fetch("/api/admin/me", {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { admin: AdminUser };
        setAdmin(data.admin);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadMe();
    return () => controller.abort();
  }, []);

  return (
    <div className="min-h-screen bg-surface-muted px-4 py-10">
      <div className="mx-auto max-w-2xl rounded-2xl border border-surface-border bg-surface-base p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">
          {config.shopName}
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">
          Admin Dashboard
        </h1>

        {loading ? (
          <p className="mt-4 text-sm text-ink-muted">Loading session...</p>
        ) : admin ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-lg border border-surface-border bg-surface-muted p-4 text-sm">
              <p className="font-medium text-ink">Signed in as {admin.name}</p>
              <p className="mt-1 text-ink-muted">
                {admin.email} &middot; Role: {admin.role}
              </p>
            </div>
            <Link
              to="/"
              className="inline-flex items-center justify-center rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-ink-inverse transition-colors hover:bg-brand-primary-hover"
            >
              View Storefront
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-ink-muted">
              You are not signed in. If this is a fresh install, complete the
              one-time owner setup first.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/admin/setup"
                className="inline-flex items-center justify-center rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-ink-inverse transition-colors hover:bg-brand-primary-hover"
              >
                Go to Setup
              </Link>
              <Link
                to="/"
                className="inline-flex items-center justify-center rounded-lg border border-surface-border bg-surface-base px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-surface-muted"
              >
                Back to Storefront
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
