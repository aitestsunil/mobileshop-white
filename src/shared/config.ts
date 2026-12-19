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
  /** Base border radius (e.g. "0.5rem") */
  borderRadius: string;
}

export interface SiteContact {
  email: string;
  phone: string;
  whatsapp: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  mapEmbedUrl: string;
  businessHours: string;
}

export interface SiteSocial {
  instagram: string;
  facebook: string;
  youtube: string;
}

export interface SiteFeatures {
  enableShop: boolean;
  enableRepairs: boolean;
  enablePickup: boolean;
  enableCod: boolean;
  enablePayAtShop: boolean;
}

export interface PublicMenuItem {
  label: string;
  url: string;
  sortOrder: number;
}

export interface SiteConfig {
  shopName: string;
  tagline: string;
  logoUrl: string | null;
  logoDarkUrl: string | null;
  faviconUrl: string | null;
  currency: string;
  theme: ThemeConfig;
  contact: SiteContact;
  social: SiteSocial;
  features: SiteFeatures;
  seo: {
    title: string;
    description: string;
    ogImageUrl: string | null;
  };
  menus: {
    header: PublicMenuItem[];
    footer: PublicMenuItem[];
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
  borderRadius: "0.5rem",
};

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  shopName: "My Mobile Shop",
  tagline: "Expert device repairs, certified pre-owned phones, and quality accessories.",
  logoUrl: null,
  logoDarkUrl: null,
  faviconUrl: null,
  currency: "INR",
  theme: DEFAULT_THEME,
  contact: {
    email: "",
    phone: "",
    whatsapp: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    mapEmbedUrl: "",
    businessHours: "",
  },
  social: {
    instagram: "",
    facebook: "",
    youtube: "",
  },
  features: {
    enableShop: true,
    enableRepairs: true,
    enablePickup: true,
    enableCod: true,
    enablePayAtShop: true,
  },
  seo: {
    title: "My Mobile Shop",
    description: "Fast mobile repairs, certified pre-owned phones, and accessories.",
    ogImageUrl: null,
  },
  menus: {
    header: [
      { label: "Home", url: "/", sortOrder: 1 },
      { label: "Phones", url: "/phones", sortOrder: 2 },
      { label: "Accessories", url: "/accessories", sortOrder: 3 },
      { label: "About", url: "/about", sortOrder: 4 },
      { label: "Contact", url: "/contact", sortOrder: 5 },
    ],
    footer: [],
  },
  footerText: "All rights reserved.",
};
