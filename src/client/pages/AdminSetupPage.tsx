import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSiteConfig } from "@client/context/SiteConfigContext";

export function AdminSetupPage() {
  const { config } = useSiteConfig();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function checkStatus() {
      try {
        const res = await fetch("/api/admin/setup/status", {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        if (!res.ok) {
          throw new Error("Unable to verify setup status.");
        }
        const data = (await res.json()) as { needsSetup: boolean };
        setNeedsSetup(data.needsSetup);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Unable to check setup status.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setChecking(false);
        }
      }
    }

    void checkStatus();
    return () => controller.abort();
  }, []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        if (res.status === 403) {
          setNeedsSetup(false);
        }
        throw new Error(data.error ?? "Failed to complete setup.");
      }
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to complete setup.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-muted px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-surface-border bg-surface-base p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">
            {config.shopName}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">
            Initial Owner Setup
          </h1>
        </div>

        {checking ? (
          <p className="text-sm text-ink-muted">Checking setup status...</p>
        ) : needsSetup === false ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-surface-border bg-surface-muted p-4 text-sm text-ink">
              Setup has already been completed and is permanently disabled.
            </div>
            <Link
              to="/"
              className="inline-flex w-full items-center justify-center rounded-lg bg-brand-primary px-4 py-2.5 text-sm font-semibold text-ink-inverse transition-colors hover:bg-brand-primary-hover"
            >
              Return to Storefront
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-sm text-ink-muted">
              Create your owner account. Once submitted, this setup page is
              permanently disabled.
            </p>

            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="owner-name"
                className="block text-sm font-medium text-ink"
              >
                Owner name
              </label>
              <input
                id="owner-name"
                type="text"
                required
                minLength={2}
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                className="mt-1 w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
              />
            </div>

            <div>
              <label
                htmlFor="owner-email"
                className="block text-sm font-medium text-ink"
              >
                Email address
              </label>
              <input
                id="owner-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
              />
            </div>

            <div>
              <label
                htmlFor="owner-password"
                className="block text-sm font-medium text-ink"
              >
                Password (min 8 characters)
              </label>
              <input
                id="owner-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="mt-1 w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-brand-primary px-4 py-2.5 text-sm font-semibold text-ink-inverse transition-colors hover:bg-brand-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Creating account..." : "Create Owner Account"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
