import { Link } from "react-router-dom";
import { StoreLayout } from "@client/components/store/StoreLayout";

export function NotFoundPage() {
  return (
    <StoreLayout>
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <p className="text-5xl font-bold text-brand-primary">404</p>
        <h1 className="mt-3 text-2xl font-bold text-ink">Page not found</h1>
        <p className="mt-2 text-sm text-ink-muted">
          The page you are looking for does not exist or has been moved.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse"
        >
          Back to Home
        </Link>
      </div>
    </StoreLayout>
  );
}
