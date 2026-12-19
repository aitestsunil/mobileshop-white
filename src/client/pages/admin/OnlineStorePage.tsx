import { useEffect, useState, type FormEvent } from "react";
import { FormField, PageHeader, useToast } from "@client/components/ui";
import { useAdminAuth } from "@client/components/AdminAuthGuard";

type TabKey = "branding" | "theme" | "pages" | "banners";

export function OnlineStorePage() {
  const { admin } = useAdminAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState<TabKey>("branding");

  const [brand, setBrand] = useState({ shop_name: "", tagline: "" });
  const [theme, setTheme] = useState({
    primary_color: "#2563eb",
    secondary_color: "#0f172a",
    accent_color: "#0ea5e9",
    font: "Inter, system-ui, -apple-system, sans-serif",
    border_radius: "0.5rem",
  });
  const [pages, setPages] = useState<Array<{ id: string; title: string; slug: string; status: string }>>([]);
  const [banners, setBanners] = useState<Array<{ id: string; title: string; placement: string; active: boolean }>>([]);

  const [newBannerTitle, setNewBannerTitle] = useState("");
  const [newBannerPlacement, setNewBannerPlacement] = useState<"announcement_bar" | "home_hero" | "home_middle">("announcement_bar");

  useEffect(() => {
    if (admin.role !== "owner") return;
    void fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((d: { settings?: Record<string, Record<string, string>> }) => {
        if (d.settings?.brand) {
          setBrand({
            shop_name: d.settings.brand.shop_name ?? "",
            tagline: d.settings.brand.tagline ?? "",
          });
        }
        if (d.settings?.theme) {
          setTheme((prev) => ({ ...prev, ...d.settings?.theme }));
        }
      });
    void fetch("/api/admin/pages")
      .then((r) => r.json())
      .then((d: { items?: Array<{ id: string; title: string; slug: string; status: string }> }) => setPages(d.items ?? []));
    void fetch("/api/admin/banners")
      .then((r) => r.json())
      .then((d: { items?: Array<{ id: string; title: string; placement: string; active: boolean }> }) => setBanners(d.items ?? []));
  }, [admin.role]);

  if (admin.role !== "owner") {
    return (
      <PageHeader
        title="Online Store"
        description="Only the shop owner can edit branding, theme, pages, and banners."
      />
    );
  }

  async function saveSetting(key: string, value: unknown) {
    const res = await fetch(`/api/admin/settings/${key}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(value),
    });
    if (!res.ok) {
      showToast("Save failed.", "error");
      return;
    }
    showToast("Saved! Refresh storefront to see changes.", "success");
  }

  async function handleAddBanner(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/banners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newBannerTitle.trim(),
        placement: newBannerPlacement,
        active: true,
        sortOrder: 0,
      }),
    });
    if (!res.ok) {
      showToast("Failed to add banner.", "error");
      return;
    }
    setNewBannerTitle("");
    showToast("Banner added.", "success");
    const d = (await fetch("/api/admin/banners").then((r) => r.json())) as {
      items?: Array<{ id: string; title: string; placement: string; active: boolean }>;
    };
    setBanners(d.items ?? []);
  }

  async function handleDeleteBanner(id: string) {
    await fetch(`/api/admin/banners/${id}`, { method: "DELETE" });
    setBanners((prev) => prev.filter((b) => b.id !== id));
    showToast("Banner deleted.", "success");
  }

  return (
    <div>
      <PageHeader title="Online Store" description="Customize branding, theme colors, pages, and banners." />

      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-surface-border">
        {(["branding", "theme", "pages", "banners"] as TabKey[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold capitalize ${
              tab === t ? "border-brand-primary text-brand-primary" : "border-transparent text-ink-muted"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "branding" ? (
        <div className="max-w-xl space-y-4 rounded-xl border border-surface-border bg-surface-base p-5">
          <FormField id="b-name" label="Shop name">
            <input id="b-name" value={brand.shop_name} onChange={(e) => setBrand({ ...brand, shop_name: e.target.value })} className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm" />
          </FormField>
          <FormField id="b-tag" label="Tagline">
            <input id="b-tag" value={brand.tagline} onChange={(e) => setBrand({ ...brand, tagline: e.target.value })} className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm" />
          </FormField>
          <button type="button" onClick={() => void saveSetting("brand", brand)} className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse">
            Save Branding
          </button>
        </div>
      ) : null}

      {tab === "theme" ? (
        <div className="max-w-xl space-y-4 rounded-xl border border-surface-border bg-surface-base p-5">
          <div className="grid grid-cols-3 gap-3">
            <FormField id="t-pri" label="Primary">
              <input id="t-pri" type="color" value={theme.primary_color} onChange={(e) => setTheme({ ...theme, primary_color: e.target.value })} className="h-10 w-full cursor-pointer rounded border border-surface-border" />
            </FormField>
            <FormField id="t-sec" label="Secondary">
              <input id="t-sec" type="color" value={theme.secondary_color} onChange={(e) => setTheme({ ...theme, secondary_color: e.target.value })} className="h-10 w-full cursor-pointer rounded border border-surface-border" />
            </FormField>
            <FormField id="t-acc" label="Accent">
              <input id="t-acc" type="color" value={theme.accent_color} onChange={(e) => setTheme({ ...theme, accent_color: e.target.value })} className="h-10 w-full cursor-pointer rounded border border-surface-border" />
            </FormField>
          </div>
          <FormField id="t-rad" label="Border radius">
            <select id="t-rad" value={theme.border_radius} onChange={(e) => setTheme({ ...theme, border_radius: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm">
              <option value="0.25rem">Sharp (4px)</option>
              <option value="0.5rem">Rounded (8px)</option>
              <option value="0.75rem">Soft (12px)</option>
              <option value="1rem">Pill (16px)</option>
            </select>
          </FormField>
          <button type="button" onClick={() => void saveSetting("theme", theme)} className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse">
            Save Theme
          </button>
        </div>
      ) : null}

      {tab === "pages" ? (
        <div className="space-y-3">
          <div className="flex justify-end">
            <a href="/admin/online-store/pages/new" className="rounded-lg bg-brand-primary px-4 py-2 text-xs font-semibold text-ink-inverse">
              + New Page
            </a>
          </div>
          <div className="overflow-hidden rounded-xl border border-surface-border bg-surface-base">
            <ul className="divide-y divide-surface-border">
              {pages.map((p) => (
                <li key={p.id} className="flex items-center justify-between px-4 py-3 text-sm">
                  <a href={`/admin/online-store/pages/${p.id}`} className="group">
                    <p className="font-semibold text-ink group-hover:text-brand-primary">{p.title}</p>
                    <p className="text-xs text-ink-muted">/p/{p.slug}</p>
                  </a>
                  <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-medium capitalize text-ink-muted">{p.status}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {tab === "banners" ? (
        <div className="space-y-4">
          <form onSubmit={handleAddBanner} className="flex flex-col gap-2 rounded-xl border border-surface-border bg-surface-base p-4 sm:flex-row">
            <input required value={newBannerTitle} onChange={(e) => setNewBannerTitle(e.target.value)} placeholder="Announcement text or banner title..." className="flex-1 rounded-lg border border-surface-border px-3 py-2 text-sm" />
            <select value={newBannerPlacement} onChange={(e) => setNewBannerPlacement(e.target.value as "announcement_bar" | "home_hero" | "home_middle")} className="rounded-lg border border-surface-border px-3 py-2 text-sm">
              <option value="announcement_bar">Announcement Bar</option>
              <option value="home_hero">Home Hero</option>
              <option value="home_middle">Home Middle</option>
            </select>
            <button type="submit" className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-ink-inverse">Add</button>
          </form>

          <div className="overflow-hidden rounded-xl border border-surface-border bg-surface-base">
            <ul className="divide-y divide-surface-border">
              {banners.map((b) => (
                <li key={b.id} className="flex items-center justify-between px-4 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-ink">{b.title}</p>
                    <p className="text-xs text-ink-muted">{b.placement}</p>
                  </div>
                  <button type="button" onClick={() => void handleDeleteBanner(b.id)} className="text-xs font-medium text-red-600">Delete</button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}
