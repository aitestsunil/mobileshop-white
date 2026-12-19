import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ConfirmDialog,
  FormField,
  PageHeader,
  useToast,
} from "@client/components/ui";
import { compressImageToWebp } from "@client/lib/imageCompress";
import type { CategoryItem } from "./CategoriesPage";

interface ProductImageItem {
  id?: string;
  r2Key: string;
  url: string;
}

function autoSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function rupeesToPaise(val: string): number {
  const num = Number.parseFloat(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

export function ProductFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [type, setType] = useState<"preowned_phone" | "accessory">("preowned_phone");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [description, setDescription] = useState("");
  const [priceRupees, setPriceRupees] = useState("");
  const [mrpRupees, setMrpRupees] = useState("");
  const [stock, setStock] = useState("1");
  const [status, setStatus] = useState<"draft" | "active" | "sold">("draft");
  const [categoryId, setCategoryId] = useState("");

  // Phone-only fields
  const [condition, setCondition] = useState<"like_new" | "good" | "fair">("good");
  const [storage, setStorage] = useState("");
  const [ram, setRam] = useState("");
  const [color, setColor] = useState("");
  const [batteryHealth, setBatteryHealth] = useState("");
  const [imei, setImei] = useState("");
  const [warrantyMonths, setWarrantyMonths] = useState("0");

  // SEO fields
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");

  // Images
  const [images, setImages] = useState<ProductImageItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [deleteImageTarget, setDeleteImageTarget] =
    useState<ProductImageItem | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);
  const [confirmDeleteProduct, setConfirmDeleteProduct] = useState(false);
  const dragIndexRef = useRef<number | null>(null);

  useEffect(() => {
    void fetch("/api/admin/categories")
      .then((r) => r.json())
      .then((data: { items?: CategoryItem[] }) => setCategories(data.items ?? []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!isEdit || !id) return;
    setLoading(true);
    void fetch(`/api/admin/products/${id}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          product?: {
            type: "preowned_phone" | "accessory";
            title: string;
            slug: string;
            brand: string;
            model: string | null;
            description: string;
            price: number;
            mrp: number;
            stock: number;
            condition: "like_new" | "good" | "fair" | null;
            storage: string | null;
            ram: string | null;
            color: string | null;
            batteryHealth: number | null;
            warrantyMonths: number;
            imei: string | null;
            seoTitle: string | null;
            seoDescription: string | null;
            status: "draft" | "active" | "sold";
            categoryId: string | null;
          };
          images?: ProductImageItem[];
          error?: string;
        };
        if (!res.ok || !data.product) {
          throw new Error(data.error ?? "Product not found");
        }
        const p = data.product;
        setType(p.type);
        setTitle(p.title);
        setSlug(p.slug);
        setSlugTouched(true);
        setBrand(p.brand);
        setModel(p.model ?? "");
        setDescription(p.description);
        setPriceRupees(String(p.price / 100));
        setMrpRupees(String(p.mrp / 100));
        setStock(String(p.stock));
        setStatus(p.status);
        setCategoryId(p.categoryId ?? "");
        setCondition(p.condition ?? "good");
        setStorage(p.storage ?? "");
        setRam(p.ram ?? "");
        setColor(p.color ?? "");
        setBatteryHealth(p.batteryHealth != null ? String(p.batteryHealth) : "");
        setImei(p.imei ?? "");
        setWarrantyMonths(String(p.warrantyMonths ?? 0));
        setSeoTitle(p.seoTitle ?? "");
        setSeoDescription(p.seoDescription ?? "");
        setImages(data.images ?? []);
        setDirty(false);
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : "Load failed", "error");
        navigate("/admin/products", { replace: true });
      })
      .finally(() => setLoading(false));
  }, [isEdit, id, navigate, showToast]);

  // Warn user about unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  function markDirty() {
    if (!dirty) setDirty(true);
  }

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    e.target.value = "";
    setUploading(true);
    setUploadProgress(0);

    try {
      const uploaded: ProductImageItem[] = [];
      for (let i = 0; i < files.length; i++) {
        const raw = files[i];
        if (!raw) continue;
        const compressed = await compressImageToWebp(raw);
        const formData = new FormData();
        formData.append("file", compressed);

        const res = await fetch("/api/admin/uploads", {
          method: "POST",
          body: formData,
        });
        const data = (await res.json().catch(() => ({}))) as {
          key?: string;
          url?: string;
          error?: string;
        };
        if (!res.ok || !data.key || !data.url) {
          throw new Error(data.error ?? "Upload failed");
        }
        uploaded.push({ r2Key: data.key, url: data.url });
        setUploadProgress(Math.round(((i + 1) / files.length) * 100));
      }

      setImages((prev) => [...prev, ...uploaded]);
      markDirty();
      showToast(`Uploaded ${uploaded.length} image(s).`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed", "error");
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  }

  async function persistImageOrder(nextImages: ProductImageItem[]) {
    setImages(nextImages);
    if (!isEdit || !id) return;
    const imageIds = nextImages
      .map((img) => img.id)
      .filter((x): x is string => Boolean(x));
    if (imageIds.length === 0) return;
    try {
      await fetch(`/api/admin/products/${id}/images`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageIds }),
      });
    } catch {
      showToast("Failed to save image order.", "error");
    }
  }

  function moveImage(from: number, to: number) {
    if (to < 0 || to >= images.length || from === to) return;
    const next = [...images];
    const [moved] = next.splice(from, 1);
    if (!moved) return;
    next.splice(to, 0, moved);
    void persistImageOrder(next);
  }

  async function confirmRemoveImage() {
    if (!deleteImageTarget) return;
    try {
      if (isEdit && id && deleteImageTarget.id) {
        const res = await fetch(
          `/api/admin/products/${id}/images/${deleteImageTarget.id}`,
          { method: "DELETE" },
        );
        if (!res.ok) throw new Error("Delete failed");
      }
      setImages((prev) =>
        prev.filter((img) => img.r2Key !== deleteImageTarget.r2Key),
      );
      showToast("Image removed.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setDeleteImageTarget(null);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        type,
        title: title.trim(),
        slug: slug.trim() || undefined,
        brand: brand.trim(),
        model: model.trim() || null,
        description: description.trim(),
        price: rupeesToPaise(priceRupees),
        mrp: rupeesToPaise(mrpRupees || priceRupees),
        stock: Number.parseInt(stock, 10) || 0,
        status,
        categoryId: categoryId || null,
        condition: type === "preowned_phone" ? condition : null,
        storage: type === "preowned_phone" ? storage.trim() || null : null,
        ram: type === "preowned_phone" ? ram.trim() || null : null,
        color: type === "preowned_phone" ? color.trim() || null : null,
        batteryHealth:
          type === "preowned_phone" && batteryHealth.trim() !== ""
            ? Number.parseInt(batteryHealth, 10)
            : null,
        imei: type === "preowned_phone" ? imei.trim() || null : null,
        warrantyMonths: Number.parseInt(warrantyMonths, 10) || 0,
        seoTitle: seoTitle.trim() || null,
        seoDescription: seoDescription.trim() || null,
        imageKeys: images.map((i) => i.r2Key),
      };

      const url = isEdit ? `/api/admin/products/${id}` : "/api/admin/products";
      const method = isEdit ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Failed to save product");

      setDirty(false);
      showToast(isEdit ? "Product updated." : "Product created.", "success");
      navigate("/admin/products", { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteProduct() {
    if (!id) return;
    setDeletingProduct(true);
    try {
      const res = await fetch(`/api/admin/products/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      setDirty(false);
      showToast("Product deleted.", "success");
      navigate("/admin/products", { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setDeletingProduct(false);
      setConfirmDeleteProduct(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-ink-muted">Loading product...</p>;
  }

  const filteredCategories = categories.filter((c) =>
    type === "preowned_phone" ? c.type === "phone" : c.type === "accessory",
  );

  return (
    <form onSubmit={handleSubmit} className="pb-24 sm:pb-6">
      <PageHeader
        title={isEdit ? "Edit Product" : "Add Product"}
        description={
          isEdit
            ? "Update product details, pricing, and images."
            : "Add a pre-owned phone or accessory to your catalog."
        }
        actions={
          <Link
            to="/admin/products"
            className="rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm font-medium text-ink hover:bg-surface-muted"
          >
            Back
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main column */}
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-surface-border bg-surface-base p-5 space-y-4">
            <div className="flex gap-2">
              {(["preowned_phone", "accessory"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setType(t);
                    setCategoryId("");
                    markDirty();
                  }}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors ${
                    type === t
                      ? "border-brand-primary bg-brand-primary/10 text-brand-primary"
                      : "border-surface-border bg-surface-base text-ink-muted hover:bg-surface-muted"
                  }`}
                >
                  {t === "preowned_phone" ? "Pre-Owned Phone" : "Accessory"}
                </button>
              ))}
            </div>

            <FormField id="prod-title" label="Title" required>
              <input
                id="prod-title"
                type="text"
                required
                value={title}
                onChange={(e) => {
                  const v = e.target.value;
                  setTitle(v);
                  if (!slugTouched) setSlug(autoSlug(v));
                  markDirty();
                }}
                placeholder={
                  type === "preowned_phone"
                    ? "e.g. iPhone 13 128GB Midnight"
                    : "e.g. 20W USB-C Fast Charger"
                }
                className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary"
              />
            </FormField>

            <FormField
              id="prod-slug"
              label="URL slug"
              hint="Auto-generated from title. Must be unique."
            >
              <input
                id="prod-slug"
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(autoSlug(e.target.value));
                  markDirty();
                }}
                className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary"
              />
            </FormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="prod-brand" label="Brand" required>
                <input
                  id="prod-brand"
                  type="text"
                  required
                  value={brand}
                  onChange={(e) => {
                    setBrand(e.target.value);
                    markDirty();
                  }}
                  placeholder="e.g. Apple"
                  className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary"
                />
              </FormField>

              <FormField
                id="prod-model"
                label={
                  type === "preowned_phone" ? "Model" : "Compatible models"
                }
              >
                <input
                  id="prod-model"
                  type="text"
                  value={model}
                  onChange={(e) => {
                    setModel(e.target.value);
                    markDirty();
                  }}
                  placeholder={
                    type === "preowned_phone"
                      ? "e.g. iPhone 13"
                      : "e.g. iPhone 13, 14, USB-C phones"
                  }
                  className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary"
                />
              </FormField>
            </div>

            <FormField id="prod-desc" label="Description">
              <textarea
                id="prod-desc"
                rows={4}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  markDirty();
                }}
                placeholder="Describe condition, included accessories, and warranty details."
                className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary"
              />
            </FormField>
          </div>

          {/* Pricing & Inventory */}
          <div className="rounded-xl border border-surface-border bg-surface-base p-5 space-y-4">
            <h2 className="text-base font-semibold text-ink">
              Pricing &amp; Inventory
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField id="prod-price" label="Price (₹)" required>
                <input
                  id="prod-price"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={priceRupees}
                  onChange={(e) => {
                    setPriceRupees(e.target.value);
                    markDirty();
                  }}
                  placeholder="0"
                  className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary"
                />
              </FormField>
              <FormField id="prod-mrp" label="MRP (₹)">
                <input
                  id="prod-mrp"
                  type="number"
                  step="0.01"
                  min="0"
                  value={mrpRupees}
                  onChange={(e) => {
                    setMrpRupees(e.target.value);
                    markDirty();
                  }}
                  placeholder="0"
                  className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary"
                />
              </FormField>
              <FormField id="prod-stock" label="Stock quantity" required>
                <input
                  id="prod-stock"
                  type="number"
                  min="0"
                  required
                  value={stock}
                  onChange={(e) => {
                    setStock(e.target.value);
                    markDirty();
                  }}
                  className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary"
                />
              </FormField>
            </div>
          </div>

          {/* Phone-only specs */}
          {type === "preowned_phone" ? (
            <div className="rounded-xl border border-surface-border bg-surface-base p-5 space-y-4">
              <h2 className="text-base font-semibold text-ink">
                Phone Specifications
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField id="prod-condition" label="Condition">
                  <select
                    id="prod-condition"
                    value={condition}
                    onChange={(e) => {
                      setCondition(
                        e.target.value as "like_new" | "good" | "fair",
                      );
                      markDirty();
                    }}
                    className="w-full rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-sm text-ink outline-none focus:border-brand-primary"
                  >
                    <option value="like_new">Like New</option>
                    <option value="good">Good</option>
                    <option value="fair">Fair</option>
                  </select>
                </FormField>
                <FormField id="prod-storage" label="Storage">
                  <input
                    id="prod-storage"
                    type="text"
                    value={storage}
                    onChange={(e) => {
                      setStorage(e.target.value);
                      markDirty();
                    }}
                    placeholder="e.g. 128GB"
                    className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary"
                  />
                </FormField>
                <FormField id="prod-ram" label="RAM">
                  <input
                    id="prod-ram"
                    type="text"
                    value={ram}
                    onChange={(e) => {
                      setRam(e.target.value);
                      markDirty();
                    }}
                    placeholder="e.g. 8GB"
                    className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary"
                  />
                </FormField>
                <FormField id="prod-color" label="Color">
                  <input
                    id="prod-color"
                    type="text"
                    value={color}
                    onChange={(e) => {
                      setColor(e.target.value);
                      markDirty();
                    }}
                    placeholder="e.g. Midnight"
                    className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary"
                  />
                </FormField>
                <FormField id="prod-battery" label="Battery health (%)">
                  <input
                    id="prod-battery"
                    type="number"
                    min="0"
                    max="100"
                    value={batteryHealth}
                    onChange={(e) => {
                      setBatteryHealth(e.target.value);
                      markDirty();
                    }}
                    placeholder="e.g. 92"
                    className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary"
                  />
                </FormField>
                <FormField id="prod-warranty" label="Warranty (months)">
                  <input
                    id="prod-warranty"
                    type="number"
                    min="0"
                    value={warrantyMonths}
                    onChange={(e) => {
                      setWarrantyMonths(e.target.value);
                      markDirty();
                    }}
                    className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary"
                  />
                </FormField>
              </div>
              <FormField
                id="prod-imei"
                label="IMEI (admin only)"
                hint="Never shown on the public storefront."
              >
                <input
                  id="prod-imei"
                  type="text"
                  value={imei}
                  onChange={(e) => {
                    setImei(e.target.value);
                    markDirty();
                  }}
                  placeholder="15-digit IMEI number"
                  className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary"
                />
              </FormField>
            </div>
          ) : null}

          {/* Images */}
          <div className="rounded-xl border border-surface-border bg-surface-base p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">Images</h2>
              <label className="cursor-pointer rounded-lg border border-surface-border bg-surface-muted px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface-border/40">
                {uploading ? `Uploading ${uploadProgress}%...` : "Add Photos"}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploading}
                  onChange={(e) => void handleFileSelect(e)}
                  className="hidden"
                />
              </label>
            </div>

            {uploading ? (
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                <div
                  className="h-full bg-brand-primary transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            ) : null}

            {images.length === 0 ? (
              <p className="rounded-lg border border-dashed border-surface-border p-6 text-center text-sm text-ink-muted">
                Upload from camera or gallery. Photos are compressed to WebP
                automatically before upload.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {images.map((img, idx) => (
                  <div
                    key={img.r2Key}
                    draggable
                    onDragStart={() => {
                      dragIndexRef.current = idx;
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIndexRef.current !== null) {
                        moveImage(dragIndexRef.current, idx);
                        dragIndexRef.current = null;
                      }
                    }}
                    className="group relative overflow-hidden rounded-xl border border-surface-border bg-surface-muted"
                  >
                    <img
                      src={img.url}
                      alt={`Product image ${idx + 1}`}
                      className="aspect-square w-full object-cover"
                    />
                    {idx === 0 ? (
                      <span className="absolute left-2 top-2 rounded-full bg-brand-primary px-2 py-0.5 text-[10px] font-semibold text-ink-inverse">
                        Cover
                      </span>
                    ) : null}
                    <div className="flex items-center justify-between gap-1 border-t border-surface-border bg-surface-base p-1.5 text-[11px]">
                      <div className="flex items-center gap-1">
                        {idx > 0 ? (
                          <button
                            type="button"
                            onClick={() => moveImage(idx, 0)}
                            className="rounded px-1.5 py-0.5 font-medium text-brand-primary hover:bg-brand-primary/10"
                          >
                            Cover
                          </button>
                        ) : null}
                        {idx > 0 ? (
                          <button
                            type="button"
                            onClick={() => moveImage(idx, idx - 1)}
                            aria-label="Move left"
                            className="rounded px-1.5 py-0.5 text-ink-muted hover:bg-surface-muted"
                          >
                            &larr;
                          </button>
                        ) : null}
                        {idx < images.length - 1 ? (
                          <button
                            type="button"
                            onClick={() => moveImage(idx, idx + 1)}
                            aria-label="Move right"
                            className="rounded px-1.5 py-0.5 text-ink-muted hover:bg-surface-muted"
                          >
                            &rarr;
                          </button>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => setDeleteImageTarget(img)}
                        className="rounded px-1.5 py-0.5 font-medium text-red-600 hover:bg-red-50"
                      >
                        Del
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar column */}
        <div className="space-y-6">
          <div className="rounded-xl border border-surface-border bg-surface-base p-5 space-y-4">
            <FormField id="prod-status" label="Status">
              <select
                id="prod-status"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value as "draft" | "active" | "sold");
                  markDirty();
                }}
                className="w-full rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-sm text-ink outline-none focus:border-brand-primary"
              >
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="sold">Sold</option>
              </select>
            </FormField>

            <FormField id="prod-category" label="Category">
              <select
                id="prod-category"
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-sm text-ink outline-none focus:border-brand-primary"
              >
                <option value="">Uncategorized</option>
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="space-y-3 rounded-xl border border-surface-border bg-surface-base p-4">
            <h2 className="text-sm font-semibold text-ink">SEO (Optional)</h2>
            <FormField
              id="p-seo-title"
              label={`SEO Title (${seoTitle.length}/60)`}
            >
              <input
                id="p-seo-title"
                type="text"
                maxLength={120}
                value={seoTitle}
                onChange={(e) => {
                  setSeoTitle(e.target.value);
                  markDirty();
                }}
                placeholder="Defaults to Product Title | Shop Name"
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </FormField>
            <FormField
              id="p-seo-desc"
              label={`SEO Description (${seoDescription.length}/160)`}
            >
              <textarea
                id="p-seo-desc"
                rows={3}
                maxLength={320}
                value={seoDescription}
                onChange={(e) => {
                  setSeoDescription(e.target.value);
                  markDirty();
                }}
                placeholder="Defaults to product description"
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </FormField>
          </div>

          <div className="hidden space-y-2 sm:block">
            <button
              type="submit"
              disabled={saving || uploading}
              className="w-full rounded-lg bg-brand-primary px-4 py-2.5 text-sm font-semibold text-ink-inverse hover:bg-brand-primary-hover disabled:opacity-60"
            >
              {saving ? "Saving..." : isEdit ? "Save Changes" : "Create Product"}
            </button>
            {isEdit ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteProduct(true)}
                className="w-full rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100"
              >
                Delete Product
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Sticky mobile save bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-surface-border bg-surface-base p-3 shadow-lg sm:hidden">
        {isEdit ? (
          <button
            type="button"
            onClick={() => setConfirmDeleteProduct(true)}
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700"
          >
            Delete
          </button>
        ) : null}
        <button
          type="submit"
          disabled={saving || uploading}
          className="flex-1 rounded-lg bg-brand-primary px-4 py-2.5 text-sm font-semibold text-ink-inverse disabled:opacity-60"
        >
          {saving ? "Saving..." : isEdit ? "Save Changes" : "Create Product"}
        </button>
      </div>

      <ConfirmDialog
        open={Boolean(deleteImageTarget)}
        title="Delete image"
        message="Remove this image from the product and storage?"
        confirmLabel="Delete"
        destructive
        onConfirm={() => void confirmRemoveImage()}
        onCancel={() => setDeleteImageTarget(null)}
      />

      <ConfirmDialog
        open={confirmDeleteProduct}
        title="Delete product"
        message="Permanently delete this product and all its images?"
        confirmLabel="Delete"
        destructive
        loading={deletingProduct}
        onConfirm={() => void handleDeleteProduct()}
        onCancel={() => setConfirmDeleteProduct(false)}
      />
    </form>
  );
}
