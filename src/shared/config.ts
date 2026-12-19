export interface ThemeConfig {
  /** Primary brand color as hex (e.g. "#2563eb") */
  primary: string;
  /** Primary hover color as hex */
  primaryHover: string;
  /** Secondary brand color as hex */
  secondary: string;
  /** Accent color as hex */
  accent: string;
  /** Base page background color as hex */
  surfaceBase: string;
  /** Muted card/section background color as hex */
  surfaceMuted: string;
  /** Subtle border color as hex */
  surfaceBorder: string;
  /** Primary body text color as hex */
  ink: string;
  /** Secondary muted text color as hex */
  inkMuted: string;
  /** Inverse text color (e.g. on primary buttons) as hex */
  inkInverse: string;
  /** CSS font-family stack */
  fontSans: string;
}

export interface SiteContact {
  email: string;
  phone: string;
  address: string;
  city: string;
}

export interface SiteConfig {
  shopName: string;
  tagline: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  theme: ThemeConfig;
  contact: SiteContact;
  seo: {
    title: string;
    description: string;
  };
  footerText: string;
}

export interface HealthResponse {
  status: "ok";
  timestamp: string;
  environment: string;
  bindings: {
    db: boolean;
    media: boolean;
  };
}

export const DEFAULT_THEME: ThemeConfig = {
  primary: "#2563eb",
  primaryHover: "#1d4ed8",
  secondary: "#0f172a",
  accent: "#0ea5e9",
  surfaceBase: "#ffffff",
  surfaceMuted: "#f8fafc",
  surfaceBorder: "#e2e8f0",
  ink: "#0f172a",
  inkMuted: "#475569",
  inkInverse: "#ffffff",
  fontSans: "Inter, system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
};

/**
 * Fallback configuration returned while D1 settings are not yet populated.
 * Replace values via the database `site_settings` table / admin panel.
 */
export const DEFAULT_SITE_CONFIG: SiteConfig = {
  shopName: "Your Shop Name",
  tagline: "Expert device repairs, certified pre-owned phones, and quality accessories.",
  logoUrl: null,
  faviconUrl: null,
  theme: DEFAULT_THEME,
  contact: {
    email: "hello@example.com",
    phone: "+1 (555) 000-0000",
    address: "123 Main Street",
    city: "Your City",
  },
  seo: {
    title: "Your Shop Name",
    description: "Fast mobile repairs, certified pre-owned phones, and accessories.",
  },
  footerText: "All rights reserved.",
};
