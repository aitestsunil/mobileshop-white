import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Navigate } from "react-router-dom";

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: "owner" | "staff";
}

interface AdminAuthContextValue {
  admin: AdminUser;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error("useAdminAuth must be used inside AdminAuthGuard");
  }
  return ctx;
}

type AuthState =
  | { status: "loading" }
  | { status: "needs_setup" }
  | { status: "unauthenticated" }
  | { status: "authenticated"; admin: AdminUser };

export function AdminAuthGuard({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();

    async function verify() {
      try {
        const meRes = await fetch("/api/admin/me", {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        if (meRes.ok) {
          const data = (await meRes.json()) as { admin: AdminUser };
          setState({ status: "authenticated", admin: data.admin });
          return;
        }

        const setupRes = await fetch("/api/admin/setup/status", {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        if (setupRes.ok) {
          const setupData = (await setupRes.json()) as { needsSetup: boolean };
          if (setupData.needsSetup) {
            setState({ status: "needs_setup" });
            return;
          }
        }

        setState({ status: "unauthenticated" });
      } catch {
        if (!controller.signal.aborted) {
          setState({ status: "unauthenticated" });
        }
      }
    }

    void verify();
    return () => controller.abort();
  }, []);

  if (state.status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-muted px-4">
        <p className="text-sm text-ink-muted">Checking admin session...</p>
      </div>
    );
  }

  if (state.status === "needs_setup") {
    return <Navigate to="/admin/setup" replace />;
  }

  if (state.status === "unauthenticated") {
    return <Navigate to="/admin/login" replace />;
  }

  return (
    <AdminAuthContext.Provider value={{ admin: state.admin }}>
      {children}
    </AdminAuthContext.Provider>
  );
}
