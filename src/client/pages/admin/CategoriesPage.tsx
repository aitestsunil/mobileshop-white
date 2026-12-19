import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  ConfirmDialog,
  EmptyState,
  FormField,
  Modal,
  PageHeader,
  StatusBadge,
  useToast,
} from "@client/components/ui";
import { useAdminAuth } from "@client/components/AdminAuthGuard";

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  type: "phone" | "accessory";
  sortOrder: number;
}

export function CategoriesPage() {
  const { admin } = useAdminAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryItem | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<"phone" | "accessory">("phone");
  const [sortOrder, setSortOrder] = useState("0");
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CategoryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function loadCategories() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/categories");
      const data = (await res.json()) as { items?: CategoryItem[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to load categories");
      setItems(data.items ?? []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Load failed", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCategories();
  }, []);

  function openAdd() {
    setEditing(null);
    setName("");
    setType("phone");
    setSortOrder("0");
    setModalOpen(true);
  }

  function openEdit(item: CategoryItem) {
    setEditing(item);
    setName(item.name);
    setType(item.type);
    setSortOrder(String(item.sortOrder));
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing
        ? `/api/admin/categories/${editing.id}`
        : "/api/admin/categories";
      const method = editing ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          type,
          sortOrder: Number.parseInt(sortOrder, 10) || 0,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Save failed");

      showToast(editing ? "Category updated." : "Category added.", "success");
      setModalOpen(false);
      await loadCategories();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/categories/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Delete failed");

      showToast("Category deleted.", "success");
      setDeleteTarget(null);
      await loadCategories();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Categories"
        description="Organize pre-owned phones and accessories."
        actions={
          <>
            <Link
              to="/admin/products"
              className="rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm font-medium text-ink hover:bg-surface-muted"
            >
              Back to Products
            </Link>
            <button
              type="button"
              onClick={openAdd}
              className="rounded-lg bg-brand-primary px-3.5 py-2 text-sm font-semibold text-ink-inverse hover:bg-brand-primary-hover"
            >
              Add Category
            </button>
          </>
        }
      />

      {loading ? (
        <p className="text-sm text-ink-muted">Loading categories...</p>
      ) : items.length === 0 ? (
        <EmptyState
          title="No categories yet"
          description="Create categories to group your phones and accessories."
          action={
            <button
              type="button"
              onClick={openAdd}
              className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-ink-inverse hover:bg-brand-primary-hover"
            >
              Add Category
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-surface-border bg-surface-base">
          <ul className="divide-y divide-surface-border">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-ink">
                      {item.name}
                    </span>
                    <StatusBadge
                      variant={item.type === "phone" ? "info" : "neutral"}
                    >
                      {item.type === "phone" ? "Phone" : "Accessory"}
                    </StatusBadge>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    /{item.slug} &middot; Sort: {item.sortOrder}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="rounded-lg border border-surface-border bg-surface-base px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
                  >
                    Rename
                  </button>
                  {admin.role === "owner" ? (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                    >
                      Delete
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? "Edit Category" : "Add Category"}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-surface-border bg-surface-base px-4 py-2 text-sm font-medium text-ink hover:bg-surface-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="category-form"
              disabled={saving}
              className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-ink-inverse hover:bg-brand-primary-hover disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </>
        }
      >
        <form id="category-form" onSubmit={handleSave} className="space-y-4">
          <FormField id="cat-name" label="Category name" required>
            <input
              id="cat-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Apple iPhones"
              className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
            />
          </FormField>

          <FormField id="cat-type" label="Type" required>
            <select
              id="cat-type"
              value={type}
              onChange={(e) =>
                setType(e.target.value === "accessory" ? "accessory" : "phone")
              }
              className="w-full rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-sm text-ink outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
            >
              <option value="phone">Phone</option>
              <option value="accessory">Accessory</option>
            </select>
          </FormField>

          <FormField id="cat-sort" label="Sort order">
            <input
              id="cat-sort"
              type="number"
              min={0}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm text-ink outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
            />
          </FormField>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete category"
        message={`Delete "${deleteTarget?.name ?? ""}"? Products in this category will remain intact.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
