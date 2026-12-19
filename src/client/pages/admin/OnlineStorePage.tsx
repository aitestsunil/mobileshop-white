import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { FormField, PageHeader, useToast } from "@client/components/ui";
import { useAdminAuth } from "@client/components/AdminAuthGuard";
import { compressImageToWebp } from "@client/lib/imageCompress";

type TabKey = "branding" | "theme" | "pages" | "navigation" | "banners";

const GOOGLE_FONTS = [
  "Inter, system-ui, -apple-system, sans-serif",
  "Poppins, system-ui, sans-serif",
  "DM Sans, system-ui, sans-serif",
  "Plus Jakarta Sans, system-ui, sans-serif",
  "Nunito, system-ui, sans-serif",
];

interface MenuItemRow {
  _id: string;
  label: string;
  url: string;
  sort_order: number;
}

interface BannerRow {
  id: string;
  title: string;
  subtitle: string | null;
  imageKey: string | null;
  buttonText: string | null;
  buttonUrl: string | null;
  placement: "announcement_bar" | "home_hero" | "home_middle";
  active: boolean;
  sortOrder: number;
  startsAt: string | null;
  endsAt: string | null;
}

function SortableMenuItem({
  item,
  onChangeLabel,
  onChangeUrl,
  onDelete,
}: {
  item: MenuItemRow;
  onChangeLabel: (v: string) => void;
  onChangeUrl: (v: string) => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: item._id,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="flex flex-wrap items-center gap-2 rounded-lg border border-surface-border bg-surface-base p-2.5"
    >
      <button type="button" {...attributes} {...listeners} className="cursor-grab rounded bg-surface-muted px-2 py-1 text-xs font-bold text-ink-muted">
        &#8942;&#8942;
      </button>
      <input value={item.label} onChange={(e) => onChangeLabel(e.target.value)} placeholder="Label" className="w-32 rounded border border-surface-border px-2.5 py-1.5 text-sm sm:w-40" />
      <input value={item.url} onChange={(e) => onChangeUrl(e.target.value)} placeholder="/phones" className="min-w-0 flex-1 rounded border border-surface-border px-2.5 py-1.5 text-sm" />
      <button type="button" onClick={onDelete} className="rounded px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50">Delete</button>
    </div>
  );
}

function ImageUploadBox({
  label,
  imageKey,
  onUploaded,
  onRemove,
}: {
  label: string;
  imageKey: string | null;
  onUploaded: (key: string) => void;
  onRemove: () => void;
}) {
  const { showToast } = useToast();
  const [uploading, setUploading] = useState(false);

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setUploading(true);
    try {
      const compressed = await compressImageToWebp(file);
      const fd = new FormData();
      fd.append("file", compressed);
      const res = await fetch("/api/admin/uploads", { method: "POST", body: fd });
      const data = (await res.json()) as { key?: string; error?: string };
      if (!res.ok || !data.key) throw new Error(data.error ?? "Upload failed");
      onUploaded(data.key);
      showToast(`${label} uploaded.`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed", "error");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium text-ink">{label}</p>
      <div className="flex items-center gap-3 rounded-lg border border-surface-border bg-surface-muted/50 p-3">
        {imageKey ? (
          <img src={`/media/${imageKey}`} alt={label} className="h-12 w-12 rounded-lg border border-surface-border bg-white object-contain" />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-dashed border-surface-border text-[10px] text-ink-muted">
            None
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <label className="cursor-pointer rounded-lg border border-surface-border bg-surface-base px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-muted">
            {uploading ? "Uploading..." : imageKey ? "Replace" : "Upload"}
            <input type="file" accept="image/*" disabled={uploading} onChange={(e) => void handleFile(e)} className="hidden" />
          </label>
          {imageKey ? (
            <button type="button" onClick={onRemove} className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700">
              Remove
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function SortableBannerItem({
  banner,
  onToggle,
  onDelete,
}: {
  banner: BannerRow;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id: banner.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  return (
    <li
      ref={setNodeRef}
      style={style}
      className="flex flex-wrap items-center justify-between gap-2 bg-surface-base px-4 py-3 text-sm"
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="cursor-grab touch-none px-1 text-ink-muted hover:text-ink"
          aria-label="Drag to reorder banner"
        >
          &#x2630;
        </button>
        {banner.imageKey ? (
          <img
            src={`/media/${banner.imageKey}`}
            alt=""
            className="h-10 w-10 rounded object-cover"
          />
        ) : null}
        <div>
          <p className="font-semibold text-ink">{banner.title}</p>
          <p className="text-xs text-ink-muted">{banner.placement}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggle}
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            banner.active
              ? "bg-emerald-50 text-emerald-700"
              : "bg-surface-muted text-ink-muted"
          }`}
        >
          {banner.active ? "Active" : "Paused"}
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="text-xs font-medium text-red-600"
        >
          Delete
        </button>
      </div>
    </li>
  );
}

export function OnlineStorePage() {
  const { admin } = useAdminAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState<TabKey>("branding");

  const [brand, setBrand] = useState<{
    shop_name: string;
    tagline: string;
    logo_key: string | null;
    logo_dark_key: string | null;
    favicon_key: string | null;
  }>({
    shop_name: "",
    tagline: "",
    logo_key: null,
    logo_dark_key: null,
    favicon_key: null,
  });
  const [seo, setSeo] = useState<{
    default_title: string;
    default_description: string;
    og_image_key: string | null;
  }>({ default_title: "", default_description: "", og_image_key: null });
  const [theme, setTheme] = useState({
    primary_color: "#2563eb",
    secondary_color: "#0f172a",
    accent_color: "#0ea5e9",
    font: GOOGLE_FONTS[0] ?? "Inter, system-ui, sans-serif",
    border_radius: "0.5rem",
  });

  const [pages, setPages] = useState<Array<{ id: string; title: string; slug: string; status: string }>>([]);
  const [menuLoc, setMenuLoc] = useState<"header" | "footer">("header");
  const [headerMenu, setHeaderMenu] = useState<MenuItemRow[]>([]);
  const [footerMenu, setFooterMenu] = useState<MenuItemRow[]>([]);
  const [banners, setBanners] = useState<BannerRow[]>([]);

  const [newBannerTitle, setNewBannerTitle] = useState("");
  const [newBannerPlacement, setNewBannerPlacement] = useState<BannerRow["placement"]>("announcement_bar");
  const [newBannerImageKey, setNewBannerImageKey] = useState<string | null>(null);
  const [newBannerStart, setNewBannerStart] = useState("");
  const [newBannerEnd, setNewBannerEnd] = useState("");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
  );

  useEffect(() => {
    if (admin.role !== "owner") return;
    void fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((d: { settings?: Record<string, Record<string, unknown>> }) => {
        if (d.settings?.brand) {
          const b = d.settings.brand;
          setBrand({
            shop_name: String(b.shop_name ?? ""),
            tagline: String(b.tagline ?? ""),
            logo_key: typeof b.logo_key === "string" ? b.logo_key : null,
            logo_dark_key: typeof b.logo_dark_key === "string" ? b.logo_dark_key : null,
            favicon_key: typeof b.favicon_key === "string" ? b.favicon_key : null,
          });
        }
        if (d.settings?.seo) {
          const s = d.settings.seo;
          setSeo({
            default_title: String(s.default_title ?? ""),
            default_description: String(s.default_description ?? ""),
            og_image_key: typeof s.og_image_key === "string" ? s.og_image_key : null,
          });
        }
        if (d.settings?.theme) {
          setTheme((prev) => ({ ...prev, ...(d.settings?.theme as typeof prev) }));
        }
      });
    void fetch("/api/admin/pages")
      .then((r) => r.json())
      .then((d: { items?: Array<{ id: string; title: string; slug: string; status: string }> }) => setPages(d.items ?? []));
    void fetch("/api/admin/menus")
      .then((r) => r.json())
      .then((d: { items?: Array<{ location: string; items: Array<{ label: string; url?: string; sort_order?: number }> }> }) => {
        const hdr = d.items?.find((m) => m.location === "header")?.items ?? [];
        const ftr = d.items?.find((m) => m.location === "footer")?.items ?? [];
        setHeaderMenu(hdr.map((i, idx) => ({ _id: crypto.randomUUID(), label: i.label, url: i.url ?? "/", sort_order: i.sort_order ?? idx })));
        setFooterMenu(ftr.map((i, idx) => ({ _id: crypto.randomUUID(), label: i.label, url: i.url ?? "/", sort_order: i.sort_order ?? idx })));
      });
    void fetch("/api/admin/banners")
      .then((r) => r.json())
      .then((d: { items?: BannerRow[] }) => setBanners(d.items ?? []));
  }, [admin.role]);

  if (admin.role !== "owner") {
    return <PageHeader title="Online Store" description="Only the shop owner can edit the online store." />;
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

  const activeMenu = menuLoc === "header" ? headerMenu : footerMenu;
  const setActiveMenu = menuLoc === "header" ? setHeaderMenu : setFooterMenu;

  async function saveMenu() {
    const payload = activeMenu.map((item, idx) => ({
      label: item.label.trim() || "Link",
      url: item.url.trim() || "/",
      sort_order: idx + 1,
    }));
    const res = await fetch(`/api/admin/menus/${menuLoc}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: payload }),
    });
    if (!res.ok) {
      showToast("Failed to save menu.", "error");
      return;
    }
    showToast(`${menuLoc === "header" ? "Header" : "Footer"} menu saved.`, "success");
  }

  function handleMenuDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setActiveMenu((prev) => {
      const oldIdx = prev.findIndex((i) => i._id === active.id);
      const newIdx = prev.findIndex((i) => i._id === over.id);
      return arrayMove(prev, oldIdx, newIdx);
    });
  }

  async function handleBannerDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = banners.findIndex((b) => b.id === active.id);
    const newIdx = banners.findIndex((b) => b.id === over.id);
    if (oldIdx < 0 || newIdx < 0) return;

    const prev = banners;
    const reordered = arrayMove(banners, oldIdx, newIdx);
    setBanners(reordered);

    try {
      await Promise.all(
        reordered.map((b, idx) =>
          fetch(`/api/admin/banners/${b.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sortOrder: idx }),
          }).then((r) => {
            if (!r.ok) throw new Error("Failed to save order");
          }),
        ),
      );
      showToast("Banner order saved.", "success");
    } catch {
      setBanners(prev);
      showToast("Failed to save banner order.", "error");
    }
  }

  async function handleAddBanner(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/banners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newBannerTitle.trim(),
        placement: newBannerPlacement,
        imageKey: newBannerImageKey,
        active: true,
        sortOrder: banners.length,
        startsAt: newBannerStart || null,
        endsAt: newBannerEnd || null,
      }),
    });
    if (!res.ok) {
      showToast("Failed to add banner.", "error");
      return;
    }
    setNewBannerTitle("");
    setNewBannerImageKey(null);
    setNewBannerStart("");
    setNewBannerEnd("");
    showToast("Banner added.", "success");
    const d = (await fetch("/api/admin/banners").then((r) => r.json())) as { items?: BannerRow[] };
    setBanners(d.items ?? []);
  }

  async function toggleBannerActive(b: BannerRow) {
    await fetch(`/api/admin/banners/${b.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...b, active: !b.active }),
    });
    setBanners((prev) => prev.map((x) => (x.id === b.id ? { ...x, active: !b.active } : x)));
  }

  async function deleteBanner(id: string) {
    await fetch(`/api/admin/banners/${id}`, { method: "DELETE" });
    setBanners((prev) => prev.filter((b) => b.id !== id));
    showToast("Banner deleted.", "success");
  }

  return (
    <div>
      <PageHeader title="Online Store" description="Customize branding, theme, pages, navigation, and banners." />

      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-surface-border">
        {(["branding", "theme", "pages", "navigation", "banners"] as TabKey[]).map((t) => (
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
          <ImageUploadBox label="Logo" imageKey={brand.logo_key} onUploaded={(k) => setBrand({ ...brand, logo_key: k })} onRemove={() => setBrand({ ...brand, logo_key: null })} />
          <ImageUploadBox label="Dark Logo" imageKey={brand.logo_dark_key} onUploaded={(k) => setBrand({ ...brand, logo_dark_key: k })} onRemove={() => setBrand({ ...brand, logo_dark_key: null })} />
          <ImageUploadBox label="Favicon" imageKey={brand.favicon_key} onUploaded={(k) => setBrand({ ...brand, favicon_key: k })} onRemove={() => setBrand({ ...brand, favicon_key: null })} />
          <ImageUploadBox label="OG Share Image" imageKey={seo.og_image_key} onUploaded={(k) => setSeo({ ...seo, og_image_key: k })} onRemove={() => setSeo({ ...seo, og_image_key: null })} />
          <button
            type="button"
            onClick={() => {
              void saveSetting("brand", brand);
              void saveSetting("seo", seo);
            }}
            className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse"
          >
            Save Branding
          </button>
        </div>
      ) : null}

      {tab === "theme" ? (
        <div className="max-w-xl space-y-4 rounded-xl border border-surface-border bg-surface-base p-5">
          <div className="grid grid-cols-3 gap-3">
            <FormField id="t-pri" label="Primary"><input id="t-pri" type="color" value={theme.primary_color} onChange={(e) => setTheme({ ...theme, primary_color: e.target.value })} className="h-10 w-full cursor-pointer rounded border border-surface-border" /></FormField>
            <FormField id="t-sec" label="Secondary"><input id="t-sec" type="color" value={theme.secondary_color} onChange={(e) => setTheme({ ...theme, secondary_color: e.target.value })} className="h-10 w-full cursor-pointer rounded border border-surface-border" /></FormField>
            <FormField id="t-acc" label="Accent"><input id="t-acc" type="color" value={theme.accent_color} onChange={(e) => setTheme({ ...theme, accent_color: e.target.value })} className="h-10 w-full cursor-pointer rounded border border-surface-border" /></FormField>
          </div>
          <FormField id="t-font" label="Google Font">
            <select id="t-font" value={theme.font} onChange={(e) => setTheme({ ...theme, font: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm">
              {GOOGLE_FONTS.map((f) => (
                <option key={f} value={f}>{f.split(",")[0]}</option>
              ))}
            </select>
          </FormField>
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
            <a href="/admin/online-store/pages/new" className="rounded-lg bg-brand-primary px-4 py-2 text-xs font-semibold text-ink-inverse">+ New Page</a>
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

      {tab === "navigation" ? (
        <div className="max-w-2xl space-y-4">
          <div className="flex items-center gap-2">
            {(["header", "footer"] as const).map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => setMenuLoc(loc)}
                className={`rounded-lg border px-4 py-2 text-xs font-semibold capitalize ${
                  menuLoc === loc ? "border-brand-primary bg-brand-primary/10 text-brand-primary" : "border-surface-border bg-surface-base text-ink-muted"
                }`}
              >
                {loc} Menu
              </button>
            ))}
          </div>

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleMenuDragEnd}>
            <SortableContext items={activeMenu.map((i) => i._id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-2">
                {activeMenu.map((item) => (
                  <SortableMenuItem
                    key={item._id}
                    item={item}
                    onChangeLabel={(v) => setActiveMenu((prev) => prev.map((x) => (x._id === item._id ? { ...x, label: v } : x)))}
                    onChangeUrl={(v) => setActiveMenu((prev) => prev.map((x) => (x._id === item._id ? { ...x, url: v } : x)))}
                    onDelete={() => setActiveMenu((prev) => prev.filter((x) => x._id !== item._id))}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setActiveMenu((prev) => [...prev, { _id: crypto.randomUUID(), label: "Phones", url: "/phones", sort_order: prev.length + 1 }])} className="rounded-lg border border-surface-border bg-surface-base px-3 py-1.5 text-xs font-semibold">+ Phones</button>
            <button type="button" onClick={() => setActiveMenu((prev) => [...prev, { _id: crypto.randomUUID(), label: "Accessories", url: "/accessories", sort_order: prev.length + 1 }])} className="rounded-lg border border-surface-border bg-surface-base px-3 py-1.5 text-xs font-semibold">+ Accessories</button>
            <button type="button" onClick={() => setActiveMenu((prev) => [...prev, { _id: crypto.randomUUID(), label: "Repairs", url: "/repair", sort_order: prev.length + 1 }])} className="rounded-lg border border-surface-border bg-surface-base px-3 py-1.5 text-xs font-semibold">+ Repairs</button>
            <button type="button" onClick={() => setActiveMenu((prev) => [...prev, { _id: crypto.randomUUID(), label: "Track", url: "/track", sort_order: prev.length + 1 }])} className="rounded-lg border border-surface-border bg-surface-base px-3 py-1.5 text-xs font-semibold">+ Track</button>
            <button type="button" onClick={() => setActiveMenu((prev) => [...prev, { _id: crypto.randomUUID(), label: "New Link", url: "/", sort_order: prev.length + 1 }])} className="rounded-lg border border-surface-border bg-surface-base px-3 py-1.5 text-xs font-semibold">+ Custom</button>
          </div>

          <button type="button" onClick={() => void saveMenu()} className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse">
            Save {menuLoc === "header" ? "Header" : "Footer"} Menu
          </button>
        </div>
      ) : null}

      {tab === "banners" ? (
        <div className="space-y-4">
          <form onSubmit={handleAddBanner} className="space-y-3 rounded-xl border border-surface-border bg-surface-base p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField id="bn-title" label="Banner text / title" required>
                <input id="bn-title" required value={newBannerTitle} onChange={(e) => setNewBannerTitle(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
              </FormField>
              <FormField id="bn-place" label="Placement">
                <select id="bn-place" value={newBannerPlacement} onChange={(e) => setNewBannerPlacement(e.target.value as BannerRow["placement"])} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm">
                  <option value="announcement_bar">Announcement Bar</option>
                  <option value="home_hero">Home Hero</option>
                  <option value="home_middle">Home Middle</option>
                </select>
              </FormField>
              <FormField id="bn-start" label="Start date (optional)">
                <input id="bn-start" type="datetime-local" value={newBannerStart} onChange={(e) => setNewBannerStart(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
              </FormField>
              <FormField id="bn-end" label="End date (optional)">
                <input id="bn-end" type="datetime-local" value={newBannerEnd} onChange={(e) => setNewBannerEnd(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
              </FormField>
            </div>
            <ImageUploadBox label="Banner Image (optional)" imageKey={newBannerImageKey} onUploaded={setNewBannerImageKey} onRemove={() => setNewBannerImageKey(null)} />
            <button type="submit" className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-ink-inverse">Add Banner</button>
          </form>

          <div className="overflow-hidden rounded-xl border border-surface-border bg-surface-base">
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => void handleBannerDragEnd(e)}>
              <SortableContext items={banners.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                <ul className="divide-y divide-surface-border">
                  {banners.map((b) => (
                    <SortableBannerItem
                      key={b.id}
                      banner={b}
                      onToggle={() => void toggleBannerActive(b)}
                      onDelete={() => void deleteBanner(b.id)}
                    />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          </div>
        </div>
      ) : null}
    </div>
  );
}
