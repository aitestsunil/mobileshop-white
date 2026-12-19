import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSiteConfig } from "@client/context/SiteConfigContext";
import { FormField } from "@client/components/ui";

export function AdminLoginPage() {
  const { config } = useSiteConfig();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Invalid email or password.");
      }
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to sign in right now.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-muted px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-surface-border bg-surface-base p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <div className="mb-3 flex items-center gap-2.5">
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
            <span className="text-sm font-semibold text-ink">
              {config.shopName}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Admin sign in
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Sign in to manage orders, repairs, products, and store settings.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {error}
            </div>
          ) : null}

          <FormField id="login-email" label="Email address" required>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
            />
          </FormField>

          <FormField id="login-password" label="Password" required>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2.5 pr-16 text-sm text-ink outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute inset-y-0 right-0 px-3 text-xs font-medium text-ink-muted hover:text-ink"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </FormField>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-brand-primary px-4 py-2.5 text-sm font-semibold text-ink-inverse transition-colors hover:bg-brand-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div className="mt-6 border-t border-surface-border pt-4 text-center">
          <Link
            to="/"
            className="text-xs font-medium text-ink-muted hover:text-brand-primary"
          >
            &larr; Back to storefront
          </Link>
        </div>
      </div>
    </div>
  );
}
