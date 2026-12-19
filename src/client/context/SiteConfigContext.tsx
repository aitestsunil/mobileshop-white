import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_SITE_CONFIG,
  type SiteConfig,
  type ThemeConfig,
} from "@shared/config";

interface SiteConfigContextValue {
  config: SiteConfig;
  loading: boolean;
  error: string | null;
}

const SiteConfigContext = createContext<SiteConfigContextValue | null>(null);

function hexToRgbChannels(hex: string): string | null {
  const cleaned = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return null;
  }
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : cleaned;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

function applyThemeToDocument(theme: ThemeConfig): void {
  const root = document.documentElement;
  const colorMap: Array<[string, string]> = [
    ["--color-primary", theme.primary],
    ["--color-primary-hover", theme.primaryHover],
    ["--color-secondary", theme.secondary],
    ["--color-accent", theme.accent],
    ["--color-surface-base", theme.surfaceBase],
    ["--color-surface-muted", theme.surfaceMuted],
    ["--color-surface-border", theme.surfaceBorder],
    ["--color-ink", theme.ink],
    ["--color-ink-muted", theme.inkMuted],
    ["--color-ink-inverse", theme.inkInverse],
  ];

  for (const [cssVar, hexValue] of colorMap) {
    const channels = hexToRgbChannels(hexValue);
    if (channels) {
      root.style.setProperty(cssVar, channels);
    }
  }

  root.style.setProperty("--font-sans", theme.fontSans);
  root.style.setProperty("--radius", theme.borderRadius || "0.5rem");

  // Dynamically load selected Google Font if recognized
  const fontName = theme.fontSans.split(",")[0]?.replace(/['"]/g, "").trim();
  const googleFonts = ["Inter", "Poppins", "DM Sans", "Plus Jakarta Sans", "Nunito"];
  if (fontName && googleFonts.includes(fontName)) {
    const id = "ms-google-font";
    let link = document.getElementById(id) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.id = id;
      link.rel = "stylesheet";
      document.head.appendChild(link);
    }
    const familyParam = encodeURIComponent(fontName).replace(/%20/g, "+");
    link.href = `https://fonts.googleapis.com/css2?family=${familyParam}:wght@400;500;600;700&display=swap`;
  }
}

function applyDocumentMetadata(config: SiteConfig): void {
  document.title = config.seo.title || config.shopName;

  if (config.faviconUrl) {
    let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    link.href = config.faviconUrl;
  }
}

export function SiteConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const fetchedRef = useRef(false);

  useEffect(() => {
    if (fetchedRef.current) return;
    fetchedRef.current = true;

    const controller = new AbortController();

    async function loadConfig() {
      try {
        const res = await fetch("/api/public/config", {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        if (!res.ok) {
          throw new Error(`Failed to load config (${res.status})`);
        }
        const data = (await res.json()) as SiteConfig;
        setConfig(data);
        applyThemeToDocument(data.theme);
        applyDocumentMetadata(data);
      } catch (err) {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error ? err.message : "Unable to load site configuration";
        setError(message);
        applyThemeToDocument(DEFAULT_SITE_CONFIG.theme);
        applyDocumentMetadata(DEFAULT_SITE_CONFIG);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadConfig();

    return () => {
      controller.abort();
    };
  }, []);

  return (
    <SiteConfigContext.Provider value={{ config, loading, error }}>
      {children}
    </SiteConfigContext.Provider>
  );
}

export function useSiteConfig(): SiteConfigContextValue {
  const ctx = useContext(SiteConfigContext);
  if (!ctx) {
    throw new Error("useSiteConfig must be used inside SiteConfigProvider");
  }
  return ctx;
}
