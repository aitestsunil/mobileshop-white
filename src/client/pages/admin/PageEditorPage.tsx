import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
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
import { ConfirmDialog, FormField, PageHeader, useToast } from "@client/components/ui";
import { BlockRenderer, type ContentBlock } from "@client/components/store/BlockRenderer";

interface EditorBlock extends ContentBlock {
  _id: string;
}

const BLOCK_TYPES = [
  "hero",
  "rich_text",
  "image",
  "featured_products",
  "repair_services_grid",
  "faq",
  "map",
  "contact_info",
  "cta_button",
  "spacer",
] as const;

function SortableBlockItem({
  block,
  index,
  total,
  onChange,
  onMove,
  onDelete,
}: {
  block: EditorBlock;
  index: number;
  total: number;
  onChange: (data: Record<string, unknown>) => void;
  onMove: (from: number, to: number) => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: block._id,
  });
  const d = block.data ?? {};

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="rounded-xl border border-surface-border bg-surface-base p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="cursor-grab rounded bg-surface-muted px-2 py-1 text-xs font-bold text-ink-muted"
            aria-label="Drag to reorder"
          >
            &#8942;&#8942;
          </button>
          <span className="text-xs font-bold uppercase tracking-wide text-brand-primary">
            {block.type.replace(/_/g, " ")}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" disabled={index === 0} onClick={() => onMove(index, index - 1)} className="rounded border border-surface-border px-2 py-0.5 text-xs disabled:opacity-40">&uarr;</button>
          <button type="button" disabled={index === total - 1} onClick={() => onMove(index, index + 1)} className="rounded border border-surface-border px-2 py-0.5 text-xs disabled:opacity-40">&darr;</button>
          <button type="button" onClick={onDelete} className="rounded px-2 py-0.5 text-xs font-medium text-red-600 hover:bg-red-50">Delete</button>
        </div>
      </div>

      {block.type === "hero" || block.type === "rich_text" || block.type === "text" || block.type === "contact_info" ? (
        <div className="space-y-2">
          <input
            value={typeof d.heading === "string" ? d.heading : ""}
            onChange={(e) => onChange({ ...d, heading: e.target.value })}
            placeholder="Heading"
            className="w-full rounded-lg border border-surface-border px-3 py-1.5 text-sm"
          />
          {block.type === "hero" ? (
            <input
              value={typeof d.subheading === "string" ? d.subheading : ""}
              onChange={(e) => onChange({ ...d, subheading: e.target.value })}
              placeholder="Subheading"
              className="w-full rounded-lg border border-surface-border px-3 py-1.5 text-sm"
            />
          ) : null}
          {block.type === "rich_text" || block.type === "text" ? (
            <textarea
              rows={3}
              value={typeof d.body === "string" ? d.body : ""}
              onChange={(e) => onChange({ ...d, body: e.target.value })}
              placeholder="Content text..."
              className="w-full rounded-lg border border-surface-border px-3 py-1.5 text-sm"
            />
          ) : null}
        </div>
      ) : null}

      {block.type === "cta_button" ? (
        <div className="grid grid-cols-2 gap-2">
          <input value={typeof d.label === "string" ? d.label : ""} onChange={(e) => onChange({ ...d, label: e.target.value })} placeholder="Button label" className="rounded-lg border border-surface-border px-3 py-1.5 text-sm" />
          <input value={typeof d.url === "string" ? d.url : ""} onChange={(e) => onChange({ ...d, url: e.target.value })} placeholder="/phones" className="rounded-lg border border-surface-border px-3 py-1.5 text-sm" />
        </div>
      ) : null}

      {block.type === "featured_products" ? (
        <div className="grid grid-cols-2 gap-2">
          <select value={typeof d.type === "string" ? d.type : "preowned_phone"} onChange={(e) => onChange({ ...d, type: e.target.value })} className="rounded-lg border border-surface-border px-3 py-1.5 text-sm">
            <option value="preowned_phone">Pre-Owned Phones</option>
            <option value="accessory">Accessories</option>
          </select>
          <input type="number" min={1} max={12} value={typeof d.count === "number" ? d.count : 4} onChange={(e) => onChange({ ...d, count: Number.parseInt(e.target.value, 10) || 4 })} placeholder="Count" className="rounded-lg border border-surface-border px-3 py-1.5 text-sm" />
        </div>
      ) : null}

      {block.type === "image" ? (
        <input value={typeof d.url === "string" ? d.url : ""} onChange={(e) => onChange({ ...d, url: e.target.value })} placeholder="Image URL (/media/...)" className="w-full rounded-lg border border-surface-border px-3 py-1.5 text-sm" />
      ) : null}
    </div>
  );
}

export function PageEditorPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === "new";
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [status, setStatus] = useState<"draft" | "published">("published");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [blocks, setBlocks] = useState<EditorBlock[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [newBlockType, setNewBlockType] = useState<string>("rich_text");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
  );

  useEffect(() => {
    if (isNew || !id) return;
    void fetch("/api/admin/pages")
      .then((r) => r.json())
      .then((d: { items?: Array<{ id: string; title: string; slug: string; status: "draft" | "published"; seoTitle: string | null; seoDescription: string | null; blocks: string }> }) => {
        const found = (d.items ?? []).find((p) => p.id === id);
        if (!found) return;
        setTitle(found.title);
        setSlug(found.slug);
        setStatus(found.status);
        setSeoTitle(found.seoTitle ?? "");
        setSeoDescription(found.seoDescription ?? "");
        try {
          const parsed = JSON.parse(found.blocks) as ContentBlock[];
          setBlocks(parsed.map((b) => ({ ...b, _id: crypto.randomUUID() })));
        } catch {
          setBlocks([]);
        }
      });
  }, [id, isNew]);

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setBlocks((prev) => {
      const oldIdx = prev.findIndex((b) => b._id === active.id);
      const newIdx = prev.findIndex((b) => b._id === over.id);
      return arrayMove(prev, oldIdx, newIdx);
    });
  }

  function addBlock() {
    setBlocks((prev) => [...prev, { _id: crypto.randomUUID(), type: newBlockType, data: {} }]);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        slug: slug.trim() || undefined,
        status,
        seoTitle: seoTitle.trim() || null,
        seoDescription: seoDescription.trim() || null,
        blocks: blocks.map(({ _id: _, ...rest }) => rest),
      };
      const url = isNew ? "/api/admin/pages" : `/api/admin/pages/${id}`;
      const res = await fetch(url, {
        method: isNew ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Save failed");
      showToast("Page saved.", "success");
      navigate("/admin/online-store");
    } catch {
      showToast("Failed to save page.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={isNew ? "New Page" : "Edit Page"}
        description="Visual block editor with live mobile preview."
        actions={<Link to="/admin/online-store" className="rounded-lg border border-surface-border px-3 py-2 text-xs font-semibold">Back</Link>}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="rounded-xl border border-surface-border bg-surface-base p-4 space-y-3">
            <FormField id="pg-title" label="Page Title" required>
              <input id="pg-title" required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField id="pg-slug" label="Slug">
                <input id="pg-slug" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="auto-from-title" className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
              </FormField>
              <FormField id="pg-status" label="Status">
                <select id="pg-status" value={status} onChange={(e) => setStatus(e.target.value as "draft" | "published")} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm">
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
              </FormField>
            </div>
            <FormField id="pg-seo-t" label="SEO Title">
              <input id="pg-seo-t" value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </FormField>
            <FormField id="pg-seo-d" label="SEO Description">
              <textarea id="pg-seo-d" rows={2} value={seoDescription} onChange={(e) => setSeoDescription(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </FormField>
          </div>

          <div className="flex gap-2">
            <select value={newBlockType} onChange={(e) => setNewBlockType(e.target.value)} className="flex-1 rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-sm">
              {BLOCK_TYPES.map((bt) => (
                <option key={bt} value={bt}>{bt.replace(/_/g, " ")}</option>
              ))}
            </select>
            <button type="button" onClick={addBlock} className="rounded-lg bg-surface-base border border-surface-border px-4 py-2 text-sm font-semibold text-ink hover:bg-surface-muted">
              + Add Block
            </button>
          </div>

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={blocks.map((b) => b._id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-3">
                {blocks.map((b, idx) => (
                  <SortableBlockItem
                    key={b._id}
                    block={b}
                    index={idx}
                    total={blocks.length}
                    onChange={(nextData) =>
                      setBlocks((prev) => prev.map((x) => (x._id === b._id ? { ...x, data: nextData } : x)))
                    }
                    onMove={(from, to) =>
                      setBlocks((prev) => arrayMove(prev, from, to))
                    }
                    onDelete={() => setDeleteTarget(b._id)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>

          <button type="submit" disabled={saving} className="w-full rounded-lg bg-brand-primary py-2.5 text-sm font-semibold text-ink-inverse disabled:opacity-60">
            {saving ? "Saving..." : "Save Page"}
          </button>
        </form>

        {/* Live phone-sized preview */}
        <div className="hidden xl:block">
          <p className="mb-2 text-xs font-semibold uppercase text-ink-muted">Mobile Preview</p>
          <div className="mx-auto max-h-[75vh] w-[375px] overflow-y-auto rounded-[2rem] border-8 border-ink bg-surface-base shadow-xl">
            <BlockRenderer blocks={blocks} />
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove block"
        message="Remove this block from the page?"
        confirmLabel="Remove"
        destructive
        onConfirm={() => {
          setBlocks((prev) => prev.filter((b) => b._id !== deleteTarget));
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
